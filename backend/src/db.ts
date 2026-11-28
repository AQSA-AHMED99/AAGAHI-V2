import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const { Pool } = pg;

export const isPostgres = Boolean(process.env.DATABASE_URL?.trim());

export const pool: pg.Pool | null = isPostgres
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.DATABASE_URL?.includes('localhost') || process.env.DATABASE_URL?.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
    })
  : null;

function resolveDefaultDataDir(): string {
  if (process.env.DATA_DIR) return path.resolve(process.env.DATA_DIR);
  if (process.env.AAGAHI_DATA_DIR) return path.resolve(process.env.AAGAHI_DATA_DIR);
  const cwdData = path.resolve(process.cwd(), 'data');
  if (fs.existsSync(cwdData)) return cwdData;
  const parentData = path.resolve(process.cwd(), '..', 'data');
  if (fs.existsSync(parentData)) return parentData;
  return cwdData;
}

function resolveDefaultUploadsDir(): string {
  if (process.env.UPLOAD_DIR) return path.resolve(process.env.UPLOAD_DIR);
  if (process.env.UPLOADS_DIR) return path.resolve(process.env.UPLOADS_DIR);
  if (process.env.AAGAHI_UPLOADS_DIR) return path.resolve(process.env.AAGAHI_UPLOADS_DIR);
  const cwdUploads = path.resolve(process.cwd(), 'uploads');
  if (fs.existsSync(cwdUploads)) return cwdUploads;
  const parentUploads = path.resolve(process.cwd(), '..', 'uploads');
  if (fs.existsSync(parentUploads)) return parentUploads;
  return cwdUploads;
}

export const DB_PATH = process.env.DB_PATH || process.env.AAGAHI_DB_PATH
  ? path.resolve(process.env.DB_PATH || process.env.AAGAHI_DB_PATH!)
  : path.join(resolveDefaultDataDir(), 'aagahi.db');

export const UPLOAD_ROOT = resolveDefaultUploadsDir();

const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(UPLOAD_ROOT)) {
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

export function toPgSql(sql: string): string {
  let paramIndex = 1;
  return sql.replace(/\?/g, () => `$${paramIndex++}`);
}

export async function dbQuery<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  if (isPostgres && pool) {
    const res = await pool.query(toPgSql(sql), params);
    return res.rows as T[];
  }
  return db.prepare(sql).all(...(params as any)) as T[];
}

export async function dbQueryOne<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
  if (isPostgres && pool) {
    const res = await pool.query(toPgSql(sql), params);
    return (res.rows[0] as T) || undefined;
  }
  return (db.prepare(sql).get(...(params as any)) as T) || undefined;
}

export async function dbRun(sql: string, params: any[] = []): Promise<{ changes: number }> {
  if (isPostgres && pool) {
    const res = await pool.query(toPgSql(sql), params);
    return { changes: res.rowCount ?? 0 };
  }
  const result = db.prepare(sql).run(...(params as any));
  return { changes: (result as any)?.changes ?? 1 };
}

export async function dbExec(sql: string): Promise<void> {
  if (isPostgres && pool) {
    await pool.query(sql);
    return;
  }
  db.exec(sql);
}

async function initPostgresSchema(): Promise<void> {
  if (!pool) return;
  await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        migration_name TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('citizen', 'lawyer', 'admin')),
        preferred_language TEXT NOT NULL DEFAULT 'en',
        province TEXT NOT NULL DEFAULT 'Federal / ICT',
        city TEXT NOT NULL DEFAULT 'Islamabad',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS email_otps (
        email TEXT PRIMARY KEY,
        otp_code TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_email_otps_exp ON email_otps(expires_at);

      CREATE TABLE IF NOT EXISTS system_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS lawyer_profiles (
        id TEXT PRIMARY KEY,
        user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        bar_council_no TEXT NOT NULL DEFAULT '',
        province TEXT NOT NULL,
        city TEXT NOT NULL,
        practice_areas_json TEXT NOT NULL DEFAULT '[]',
        languages_json TEXT NOT NULL DEFAULT '["Urdu", "English"]',
        consultation_mode TEXT NOT NULL DEFAULT 'Online & In-Person',
        experience_years INTEGER,
        verification_status TEXT NOT NULL DEFAULT 'incomplete'
          CHECK(verification_status IN ('incomplete', 'pending', 'approved', 'rejected', 'expired')),
        bio TEXT NOT NULL DEFAULT '',
        verified_by TEXT,
        verified_at TIMESTAMPTZ,
        is_demo INTEGER NOT NULL DEFAULT 0,
        verification_evidence TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS cases (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        jurisdiction TEXT NOT NULL,
        location TEXT NOT NULL DEFAULT '',
        parties_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'New',
        ai_summary TEXT NOT NULL DEFAULT '',
        user_confirmed_summary TEXT NOT NULL DEFAULT '',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS case_events (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        event_date TEXT NOT NULL,
        document_id TEXT,
        evidence_ref TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS case_tasks (
        id TEXT PRIMARY KEY,
        case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        due_date TEXT,
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'pending',
        source_type TEXT NOT NULL DEFAULT 'manual',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
        folder TEXT NOT NULL DEFAULT 'General',
        original_name TEXT NOT NULL,
        stored_path TEXT NOT NULL DEFAULT '',
        mime_type TEXT NOT NULL,
        size_bytes BIGINT NOT NULL,
        doc_type TEXT NOT NULL DEFAULT 'Other',
        language_detected TEXT NOT NULL DEFAULT 'Mixed',
        raw_extracted_text TEXT NOT NULL DEFAULT '',
        ocr_confidence TEXT NOT NULL DEFAULT 'medium',
        analysis_json TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0,
        sha256 TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS document_fields (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        field_key TEXT NOT NULL,
        field_label TEXT NOT NULL,
        raw_value TEXT NOT NULL DEFAULT '',
        confirmed_value TEXT NOT NULL DEFAULT '',
        confidence TEXT NOT NULL DEFAULT 'needs_confirmation',
        is_user_confirmed INTEGER NOT NULL DEFAULT 0,
        page_number INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS document_access_logs (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        actor_user_id TEXT NOT NULL,
        action TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS document_integrity_events (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        actor_user_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        recorded_sha256 TEXT NOT NULL DEFAULT '',
        observed_sha256 TEXT NOT NULL DEFAULT '',
        result TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS drafts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        draft_type TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'en',
        content TEXT NOT NULL,
        uncertain_highlights_json TEXT NOT NULL DEFAULT '[]',
        review_checklist_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'draft',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS draft_versions (
        id TEXT PRIMARY KEY,
        draft_id TEXT NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
        version_num INTEGER NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
        document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        due_date TEXT NOT NULL,
        date_type TEXT NOT NULL DEFAULT 'Other',
        source_label TEXT NOT NULL DEFAULT 'User entry',
        source_page INTEGER,
        confidence TEXT NOT NULL DEFAULT 'needs_confirmation',
        user_confirmed INTEGER NOT NULL DEFAULT 0,
        legally_verified INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'upcoming',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'en',
        category TEXT NOT NULL DEFAULT 'General',
        jurisdiction TEXT NOT NULL DEFAULT 'Federal',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        structured_json TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS consultation_requests (
        id TEXT PRIMARY KEY,
        citizen_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        lawyer_profile_id TEXT NOT NULL REFERENCES lawyer_profiles(id) ON DELETE CASCADE,
        case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
        shared_doc_ids_json TEXT NOT NULL DEFAULT '[]',
        shared_draft_ids_json TEXT NOT NULL DEFAULT '[]',
        consent_granted INTEGER NOT NULL DEFAULT 0,
        consent_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        citizen_note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK(status IN ('pending', 'accepted', 'declined', 'completed')),
        lawyer_notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS legal_sources (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        issuing_authority TEXT NOT NULL,
        official_url TEXT NOT NULL,
        jurisdiction TEXT NOT NULL,
        source_type TEXT NOT NULL,
        topic TEXT NOT NULL,
        publication_date TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        amendment_status TEXT NOT NULL,
        last_checked_date TEXT NOT NULL,
        review_status TEXT NOT NULL,
        summary TEXT NOT NULL,
        key_provisions TEXT NOT NULL,
        version TEXT NOT NULL DEFAULT '1.0',
        active INTEGER NOT NULL DEFAULT 1,
        category TEXT NOT NULL DEFAULT '',
        province TEXT NOT NULL DEFAULT '',
        document_content TEXT NOT NULL DEFAULT '',
        source_provenance TEXT NOT NULL DEFAULT 'Curated official metadata'
      );

      CREATE TABLE IF NOT EXISTS government_services (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        title_ur TEXT NOT NULL,
        category TEXT NOT NULL,
        jurisdiction TEXT NOT NULL,
        district TEXT NOT NULL,
        authority TEXT NOT NULL,
        official_url TEXT NOT NULL,
        eligibility TEXT NOT NULL,
        requirements_json TEXT NOT NULL,
        steps_json TEXT NOT NULL,
        fees TEXT NOT NULL,
        timeline TEXT NOT NULL,
        last_checked_date TEXT NOT NULL,
        source_status TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        contact_info TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS service_checklists (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        service_id TEXT NOT NULL REFERENCES government_services(id) ON DELETE CASCADE,
        checked_items_json TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, service_id)
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_user_id TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS reported_content (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        module TEXT NOT NULL,
        reference_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        admin_notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS legal_chunks (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL REFERENCES legal_sources(id) ON DELETE CASCADE,
        chunk_index INTEGER NOT NULL,
        section_ref TEXT NOT NULL DEFAULT '',
        article_ref TEXT NOT NULL DEFAULT '',
        heading TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL,
        jurisdiction TEXT NOT NULL,
        province TEXT NOT NULL DEFAULT '',
        source_status TEXT NOT NULL DEFAULT 'under_review',
        page_ref TEXT NOT NULL DEFAULT '',
        official_url TEXT NOT NULL DEFAULT '',
        keywords TEXT NOT NULL DEFAULT '',
        token_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS saved_research (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
        question TEXT NOT NULL,
        jurisdiction TEXT NOT NULL,
        answer_json TEXT NOT NULL,
        citations_json TEXT NOT NULL DEFAULT '[]',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS impact_events (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        event_name TEXT NOT NULL,
        module TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_cases_user ON cases(user_id);
      CREATE INDEX IF NOT EXISTS idx_docs_user ON documents(user_id);
      CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_id);
      CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
      CREATE INDEX IF NOT EXISTS idx_chunks_source ON legal_chunks(source_id);
      CREATE INDEX IF NOT EXISTS idx_chunks_jur ON legal_chunks(jurisdiction);
      CREATE INDEX IF NOT EXISTS idx_saved_research_user ON saved_research(user_id);
      CREATE INDEX IF NOT EXISTS idx_impact_events_demo ON impact_events(is_demo);
      CREATE INDEX IF NOT EXISTS idx_impact_events_name ON impact_events(event_name);
      CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);
      CREATE INDEX IF NOT EXISTS idx_document_integrity_events_doc ON document_integrity_events(document_id, created_at);
    `);
}

function initSqliteSchema(): void {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      migration_name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('citizen', 'lawyer', 'admin')),
      preferred_language TEXT NOT NULL DEFAULT 'en',
      province TEXT NOT NULL DEFAULT 'Federal / ICT',
      city TEXT NOT NULL DEFAULT 'Islamabad',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lawyer_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      bar_council_no TEXT NOT NULL DEFAULT '',
      province TEXT NOT NULL,
      city TEXT NOT NULL,
      practice_areas_json TEXT NOT NULL DEFAULT '[]',
      languages_json TEXT NOT NULL DEFAULT '["Urdu", "English"]',
      consultation_mode TEXT NOT NULL DEFAULT 'Online & In-Person',
      experience_years INTEGER,
      verification_status TEXT NOT NULL DEFAULT 'incomplete'
        CHECK(verification_status IN ('incomplete', 'pending', 'approved', 'rejected', 'expired')),
      bio TEXT NOT NULL DEFAULT '',
      verified_by TEXT,
      verified_at TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      jurisdiction TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      parties_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'New',
      ai_summary TEXT NOT NULL DEFAULT '',
      user_confirmed_summary TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS case_events (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      event_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS case_tasks (
      id TEXT PRIMARY KEY,
      case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      due_date TEXT,
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'pending',
      source_type TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
      folder TEXT NOT NULL DEFAULT 'General',
      original_name TEXT NOT NULL,
      stored_path TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      doc_type TEXT NOT NULL DEFAULT 'Other',
      language_detected TEXT NOT NULL DEFAULT 'Mixed',
      raw_extracted_text TEXT NOT NULL DEFAULT '',
      ocr_confidence TEXT NOT NULL DEFAULT 'medium',
      analysis_json TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_fields (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      field_key TEXT NOT NULL,
      field_label TEXT NOT NULL,
      raw_value TEXT NOT NULL DEFAULT '',
      confirmed_value TEXT NOT NULL DEFAULT '',
      confidence TEXT NOT NULL DEFAULT 'needs_confirmation',
      is_user_confirmed INTEGER NOT NULL DEFAULT 0,
      page_number INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS document_access_logs (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      actor_user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      draft_type TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      content TEXT NOT NULL,
      uncertain_highlights_json TEXT NOT NULL DEFAULT '[]',
      review_checklist_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'draft',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS draft_versions (
      id TEXT PRIMARY KEY,
      draft_id TEXT NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
      version_num INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
      document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      due_date TEXT NOT NULL,
      date_type TEXT NOT NULL DEFAULT 'Other',
      source_label TEXT NOT NULL DEFAULT 'User entry',
      source_page INTEGER,
      confidence TEXT NOT NULL DEFAULT 'needs_confirmation',
      user_confirmed INTEGER NOT NULL DEFAULT 0,
      legally_verified INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'upcoming',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      category TEXT NOT NULL DEFAULT 'General',
      jurisdiction TEXT NOT NULL DEFAULT 'Federal',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      structured_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consultation_requests (
      id TEXT PRIMARY KEY,
      citizen_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lawyer_profile_id TEXT NOT NULL REFERENCES lawyer_profiles(id) ON DELETE CASCADE,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      shared_doc_ids_json TEXT NOT NULL DEFAULT '[]',
      shared_draft_ids_json TEXT NOT NULL DEFAULT '[]',
      consent_granted INTEGER NOT NULL DEFAULT 0,
      consent_timestamp TEXT NOT NULL,
      citizen_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK(status IN ('pending', 'accepted', 'declined', 'completed')),
      lawyer_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS legal_sources (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      issuing_authority TEXT NOT NULL,
      official_url TEXT NOT NULL,
      jurisdiction TEXT NOT NULL,
      source_type TEXT NOT NULL,
      topic TEXT NOT NULL,
      publication_date TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      amendment_status TEXT NOT NULL,
      last_checked_date TEXT NOT NULL,
      review_status TEXT NOT NULL,
      summary TEXT NOT NULL,
      key_provisions TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT '1.0',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS government_services (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      title_ur TEXT NOT NULL,
      category TEXT NOT NULL,
      jurisdiction TEXT NOT NULL,
      district TEXT NOT NULL,
      authority TEXT NOT NULL,
      official_url TEXT NOT NULL,
      eligibility TEXT NOT NULL,
      requirements_json TEXT NOT NULL,
      steps_json TEXT NOT NULL,
      fees TEXT NOT NULL,
      timeline TEXT NOT NULL,
      last_checked_date TEXT NOT NULL,
      source_status TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS service_checklists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      service_id TEXT NOT NULL REFERENCES government_services(id) ON DELETE CASCADE,
      checked_items_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, service_id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reported_content (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      module TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS legal_chunks (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL REFERENCES legal_sources(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      section_ref TEXT NOT NULL DEFAULT '',
      article_ref TEXT NOT NULL DEFAULT '',
      heading TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      jurisdiction TEXT NOT NULL,
      province TEXT NOT NULL DEFAULT '',
      source_status TEXT NOT NULL DEFAULT 'under_review',
      page_ref TEXT NOT NULL DEFAULT '',
      official_url TEXT NOT NULL DEFAULT '',
      keywords TEXT NOT NULL DEFAULT '',
      token_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_research (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
      question TEXT NOT NULL,
      jurisdiction TEXT NOT NULL,
      answer_json TEXT NOT NULL,
      citations_json TEXT NOT NULL DEFAULT '[]',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS impact_events (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      event_name TEXT NOT NULL,
      module TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_cases_user ON cases(user_id);
    CREATE INDEX IF NOT EXISTS idx_docs_user ON documents(user_id);
    CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_id);
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_source ON legal_chunks(source_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_jur ON legal_chunks(jurisdiction);
    CREATE INDEX IF NOT EXISTS idx_saved_research_user ON saved_research(user_id);
    CREATE INDEX IF NOT EXISTS idx_impact_events_demo ON impact_events(is_demo);
    CREATE INDEX IF NOT EXISTS idx_impact_events_name ON impact_events(event_name);
    CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS email_otps (
      email TEXT PRIMARY KEY,
      otp_code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_otps_exp ON email_otps(expires_at);
  `);

  const ensureColumn = (table: string, col: string, defSql: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${defSql}`);
    }
  };

  ensureColumn('legal_sources', 'category', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('legal_sources', 'province', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('legal_sources', 'document_content', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('legal_sources', 'source_provenance', "TEXT NOT NULL DEFAULT 'Curated official metadata'");
  ensureColumn('government_services', 'contact_info', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lawyer_profiles', 'verification_evidence', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('case_events', 'document_id', 'TEXT REFERENCES documents(id) ON DELETE SET NULL');
  ensureColumn('case_events', 'evidence_ref', "TEXT NOT NULL DEFAULT ''");

  const evidenceMigration = db
    .prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get(1);
  if (!evidenceMigration) {
    ensureColumn('documents', 'sha256', "TEXT NOT NULL DEFAULT ''");
    db.exec(`
      CREATE TABLE IF NOT EXISTS document_integrity_events (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        actor_user_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        recorded_sha256 TEXT NOT NULL DEFAULT '',
        observed_sha256 TEXT NOT NULL DEFAULT '',
        result TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_document_integrity_events_doc
        ON document_integrity_events(document_id, created_at);
    `);
    db.prepare(
      'INSERT INTO schema_migrations (version, migration_name, applied_at) VALUES (?, ?, ?)'
    ).run(1, 'document-evidence-sha256-v1', new Date().toISOString());
  }
}

export async function initSchema(): Promise<void> {
  initSqliteSchema();
  if (isPostgres && pool) {
    await initPostgresSchema();
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function logAudit(
  actorUserId: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string,
  details = ''
) {
  if (isPostgres && pool) {
    pool
      .query(
        `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, details, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [newId('aud'), actorUserId, actorRole, action, targetType, targetId, details, new Date().toISOString()]
      )
      .catch((err) => console.error('Postgres audit log error:', err));
    return;
  }
  db.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(newId('aud'), actorUserId, actorRole, action, targetType, targetId, details, new Date().toISOString());
}

export function logDocumentIntegrityEvent(params: {
  documentId: string;
  actorUserId: string;
  eventType: string;
  recordedSha256?: string;
  observedSha256?: string;
  result?: string;
}) {
  if (isPostgres && pool) {
    pool
      .query(
        `INSERT INTO document_integrity_events (
          id, document_id, actor_user_id, event_type, recorded_sha256, observed_sha256, result, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          newId('evd'),
          params.documentId,
          params.actorUserId,
          params.eventType,
          params.recordedSha256 || '',
          params.observedSha256 || '',
          params.result || '',
          new Date().toISOString(),
        ]
      )
      .catch((err) => console.error('Postgres document integrity event error:', err));
    return;
  }
  db.prepare(
    `INSERT INTO document_integrity_events (
      id, document_id, actor_user_id, event_type, recorded_sha256, observed_sha256, result, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId('evd'),
    params.documentId,
    params.actorUserId,
    params.eventType,
    params.recordedSha256 || '',
    params.observedSha256 || '',
    params.result || '',
    new Date().toISOString()
  );
}
