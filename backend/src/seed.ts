import fs from 'node:fs';
import path from 'node:path';
import { db, hashPassword, UPLOAD_ROOT, isPostgres, pool } from './db.ts';
import { PAKISTAN_LEGAL_CORPUS, GOVERNMENT_SERVICES_SEED } from './corpus.ts';
import { rebuildAllLegalChunks } from './rag.ts';

const NOW = new Date().toISOString();

export async function seedKnowledgeBase() {
  if (isPostgres && pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const upsertSourcePg = `
        INSERT INTO legal_sources (
          id, title, issuing_authority, official_url, jurisdiction, province, source_type, topic, category,
          publication_date, effective_date, amendment_status, last_checked_date,
          review_status, summary, key_provisions, document_content, source_provenance, version, active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1)
        ON CONFLICT(id) DO UPDATE SET
          title = EXCLUDED.title,
          issuing_authority = EXCLUDED.issuing_authority,
          official_url = EXCLUDED.official_url,
          jurisdiction = EXCLUDED.jurisdiction,
          province = EXCLUDED.province,
          source_type = EXCLUDED.source_type,
          topic = EXCLUDED.topic,
          category = EXCLUDED.category,
          publication_date = EXCLUDED.publication_date,
          effective_date = EXCLUDED.effective_date,
          amendment_status = EXCLUDED.amendment_status,
          summary = EXCLUDED.summary,
          key_provisions = EXCLUDED.key_provisions,
          document_content = EXCLUDED.document_content,
          source_provenance = EXCLUDED.source_provenance,
          version = EXCLUDED.version
      `;

      for (const s of PAKISTAN_LEGAL_CORPUS) {
        await client.query(upsertSourcePg, [
          s.id,
          s.title,
          s.issuingAuthority,
          s.officialUrl,
          s.jurisdiction,
          s.province,
          s.sourceType,
          s.topic,
          s.category,
          s.publicationDate,
          s.effectiveDate,
          s.amendmentStatus,
          s.lastCheckedDate,
          s.reviewStatus,
          s.summary,
          s.keyProvisions,
          s.documentContent,
          s.sourceProvenance,
          s.version,
        ]);
      }

      await client.query("DELETE FROM legal_sources WHERE id = 'src_ict_rent_1991'");

      const upsertServicePg = `
        INSERT INTO government_services (
          id, title, title_ur, category, jurisdiction, district, authority, official_url, contact_info,
          eligibility, requirements_json, steps_json, fees, timeline, last_checked_date, source_status, active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 1)
        ON CONFLICT(id) DO UPDATE SET
          title = EXCLUDED.title,
          title_ur = EXCLUDED.title_ur,
          category = EXCLUDED.category,
          jurisdiction = EXCLUDED.jurisdiction,
          district = EXCLUDED.district,
          authority = EXCLUDED.authority,
          official_url = EXCLUDED.official_url,
          contact_info = EXCLUDED.contact_info,
          eligibility = EXCLUDED.eligibility,
          requirements_json = EXCLUDED.requirements_json,
          steps_json = EXCLUDED.steps_json,
          fees = EXCLUDED.fees,
          timeline = EXCLUDED.timeline,
          source_status = EXCLUDED.source_status
      `;

      for (const srv of GOVERNMENT_SERVICES_SEED) {
        await client.query(upsertServicePg, [
          srv.id,
          srv.title,
          srv.titleUr,
          srv.category,
          srv.jurisdiction,
          srv.district,
          srv.authority,
          srv.officialUrl,
          srv.contactInfo,
          srv.eligibility,
          JSON.stringify(srv.requirements),
          JSON.stringify(srv.steps),
          srv.fees,
          srv.timeline,
          srv.lastCheckedDate,
          srv.sourceStatus,
        ]);
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('PostgreSQL seedKnowledgeBase error:', err);
      throw err;
    } finally {
      client.release();
    }
    return;
  }

  const upsertSource = db.prepare(`
    INSERT INTO legal_sources (
      id, title, issuing_authority, official_url, jurisdiction, province, source_type, topic, category,
      publication_date, effective_date, amendment_status, last_checked_date,
      review_status, summary, key_provisions, document_content, source_provenance, version, active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      issuing_authority = excluded.issuing_authority,
      official_url = excluded.official_url,
      jurisdiction = excluded.jurisdiction,
      province = excluded.province,
      source_type = excluded.source_type,
      topic = excluded.topic,
      category = excluded.category,
      publication_date = excluded.publication_date,
      effective_date = excluded.effective_date,
      amendment_status = excluded.amendment_status,
      summary = excluded.summary,
      key_provisions = excluded.key_provisions,
      document_content = excluded.document_content,
      source_provenance = excluded.source_provenance,
      version = excluded.version
  `);

  for (const s of PAKISTAN_LEGAL_CORPUS) {
    upsertSource.run(
      s.id,
      s.title,
      s.issuingAuthority,
      s.officialUrl,
      s.jurisdiction,
      s.province,
      s.sourceType,
      s.topic,
      s.category,
      s.publicationDate,
      s.effectiveDate,
      s.amendmentStatus,
      s.lastCheckedDate,
      s.reviewStatus,
      s.summary,
      s.keyProvisions,
      s.documentContent,
      s.sourceProvenance,
      s.version
    );
  }

  db.prepare("DELETE FROM legal_sources WHERE id = 'src_ict_rent_1991'").run();

  // Ensure legal_chunks index matches updated corpus
  rebuildAllLegalChunks();

  const upsertService = db.prepare(`
    INSERT INTO government_services (
      id, title, title_ur, category, jurisdiction, district, authority, official_url, contact_info,
      eligibility, requirements_json, steps_json, fees, timeline, last_checked_date, source_status, active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      title_ur = excluded.title_ur,
      category = excluded.category,
      jurisdiction = excluded.jurisdiction,
      district = excluded.district,
      authority = excluded.authority,
      official_url = excluded.official_url,
      contact_info = excluded.contact_info,
      eligibility = excluded.eligibility,
      requirements_json = excluded.requirements_json,
      steps_json = excluded.steps_json,
      fees = excluded.fees,
      timeline = excluded.timeline,
      source_status = excluded.source_status
  `);

  for (const srv of GOVERNMENT_SERVICES_SEED) {
    upsertService.run(
      srv.id,
      srv.title,
      srv.titleUr,
      srv.category,
      srv.jurisdiction,
      srv.district,
      srv.authority,
      srv.officialUrl,
      srv.contactInfo,
      srv.eligibility,
      JSON.stringify(srv.requirements),
      JSON.stringify(srv.steps),
      srv.fees,
      srv.timeline,
      srv.lastCheckedDate,
      srv.sourceStatus
    );
  }
}

export function seedDemoData(forceReset = false) {
  if (isPostgres) {
    return;
  }
  const demoUserIds = ['demo_citizen_1', 'demo_lawyer_1', 'demo_lawyer_2', 'demo_admin_1'];
  const placeholders = demoUserIds.map(() => '?').join(',');

  if (forceReset) {
    const demoDocs = db
      .prepare(`SELECT stored_path FROM documents WHERE is_demo = 1 OR user_id IN (${placeholders})`)
      .all(...demoUserIds) as Array<{ stored_path: string }>;
    for (const d of demoDocs) {
      if (d.stored_path && d.stored_path.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(d.stored_path)) {
        try {
          fs.unlinkSync(d.stored_path);
        } catch {
          // ignore unlink errors
        }
      }
    }
    db.prepare(`DELETE FROM consultation_requests WHERE citizen_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare(`DELETE FROM conversations WHERE is_demo = 1 OR user_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare(`DELETE FROM reminders WHERE is_demo = 1 OR user_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare(`DELETE FROM drafts WHERE is_demo = 1 OR user_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare(`DELETE FROM documents WHERE is_demo = 1 OR user_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare(`DELETE FROM case_tasks WHERE user_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare(`DELETE FROM cases WHERE is_demo = 1 OR user_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare(`DELETE FROM service_checklists WHERE user_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare(`DELETE FROM reported_content WHERE user_id IN (${placeholders})`).run(...demoUserIds);
    db.prepare('DELETE FROM lawyer_profiles WHERE is_demo = 1').run();
  }

  const existingDemo = db.prepare("SELECT id FROM users WHERE id = 'demo_citizen_1'").get();
  if (existingDemo && !forceReset) return;

  const demoPass = hashPassword('DemoCitizen#2026');
  const upsertUser = db.prepare(`
    INSERT INTO users (id, email, name, password_hash, role, preferred_language, province, city, is_demo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    ON CONFLICT(id) DO UPDATE SET
      email = excluded.email,
      name = excluded.name,
      role = excluded.role,
      preferred_language = excluded.preferred_language,
      province = excluded.province,
      city = excluded.city
  `);

  upsertUser.run('demo_citizen_1', 'citizen.demo@aagahi.local', 'Tariq Mahmood (Demo Citizen)', demoPass, 'citizen', 'en', 'Punjab', 'Rawalpindi', NOW);
  upsertUser.run('demo_lawyer_1', 'lawyer.demo@aagahi.local', 'Adv. Ayesha Siddiqui (Demo)', demoPass, 'lawyer', 'en', 'Punjab', 'Lahore', NOW);
  upsertUser.run('demo_lawyer_2', 'lawyer2.demo@aagahi.local', 'Adv. Kamran Qureshi (Demo)', demoPass, 'lawyer', 'en', 'Islamabad Capital Territory', 'Islamabad', NOW);
  upsertUser.run('demo_admin_1', 'admin.demo@aagahi.local', 'Knowledge Steward (Demo Admin)', demoPass, 'admin', 'en', 'Federal / ICT', 'Islamabad', NOW);

  const insertLawyer = db.prepare(`
    INSERT INTO lawyer_profiles (
      id, user_id, full_name, bar_council_no, province, city, practice_areas_json,
      languages_json, consultation_mode, experience_years, verification_status, verification_evidence, bio, verified_by, verified_at, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertLawyer.run(
    'lp_demo_1',
    'demo_lawyer_1',
    'Adv. Ayesha Siddiqui (Demo Sample)',
    'DEMO-PBC-0001 (Synthetic)',
    'Punjab',
    'Lahore',
    JSON.stringify(['Property & Tenancy', 'Civil Disputes', 'Family Law']),
    JSON.stringify(['Urdu', 'English', 'Punjabi']),
    'Online & In-Person',
    8,
    'approved',
    'Demo synthetic verification note — Punjab Bar Council sample record',
    'Demo synthetic lawyer profile for reviewing tenant notices, property agreements, and civil matters in Punjab.',
    'demo_admin_1',
    NOW
  );

  insertLawyer.run(
    'lp_demo_2',
    'demo_lawyer_2',
    'Adv. Kamran Qureshi (Demo Sample)',
    'DEMO-IBC-0002 (Synthetic)',
    'Islamabad Capital Territory',
    'Islamabad',
    JSON.stringify(['Consumer Protection', 'Cybercrime (PECA)', 'Corporate / SECP']),
    JSON.stringify(['Urdu', 'English']),
    'Online Video Consultation',
    5,
    'pending',
    'Bar license card scan pending admin review (Demo)',
    'Demo synthetic lawyer profile currently marked Verification Pending to demonstrate real verification states.',
    null,
    null
  );

  // Demo Case 1: Legal Notice
  const case1Id = 'case_demo_notice_1';
  db.prepare(`
    INSERT INTO cases (
      id, user_id, title, category, description, jurisdiction, location, parties_json,
      status, ai_summary, user_confirmed_summary, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    case1Id,
    'demo_citizen_1',
    'Legal Notice Regarding House Rent & Eviction — Satellite Town',
    'Tenant or landlord matter',
    'Received a 14-day legal notice from landlord claiming two months unpaid rent and asking to vacate House #14-B, Satellite Town, Rawalpindi.',
    'Punjab',
    'Rawalpindi, Punjab',
    JSON.stringify(['Tariq Mahmood (Tenant / Recipient)', 'Ch. Manzoor Ahmed (Landlord / Sender)', 'M. Saleem Advocate (Sender Counsel)']),
    'Action Required',
    'User Facts: Citizen states rent for October was paid via bank transfer but receipt was not acknowledged.\nExtracted Document Info: Notice dated 12 Nov 2026 demands Rs. 90,000 arrears and vacation within 14 days.\nUnverified Assumptions: Whether tenancy agreement is registered with the Rent Registrar under Punjab Rented Premises Act, 2009.',
    'October rent of Rs. 45,000 was transferred via Meezan Bank on 05 Oct 2026; only November rent is pending discussion.',
    NOW,
    NOW
  );

  db.prepare(`INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    'evt_demo_1',
    case1Id,
    'document_uploaded',
    'Legal Notice Uploaded & Analyzed (Demo)',
    'Uploaded synthetic notice scan; 2 fields marked Needs Confirmation.',
    '2026-11-20',
    NOW
  );
  db.prepare(`INSERT INTO case_events (id, case_id, event_type, title, details, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    'evt_demo_2',
    case1Id,
    'source_matched',
    'Punjab Rented Premises Act, 2009 Linked',
    'Matched provincial tenancy rules for Rawalpindi, Punjab.',
    '2026-11-20',
    NOW
  );

  // Demo Case 2: Domicile Application
  const case2Id = 'case_demo_domicile_1';
  db.prepare(`
    INSERT INTO cases (
      id, user_id, title, category, description, jurisdiction, location, parties_json,
      status, ai_summary, user_confirmed_summary, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    case2Id,
    'demo_citizen_1',
    'Domicile Certificate Application — Islamabad (ICT)',
    'Government application',
    'Preparing required documents and affidavit for new ICT Domicile Certificate at Citizen Facilitation Center.',
    'Islamabad Capital Territory',
    'Islamabad (G-11/4)',
    JSON.stringify(['Tariq Mahmood (Applicant)']),
    'In Progress',
    'Preparing ICT domicile checklist. Residence proof and affidavit pending verification.',
    'CNIC and photos ready; utility bill copy needs attestation.',
    NOW,
    NOW
  );

  // Demo Document 1: Synthetic Legal Notice
  const doc1Id = 'doc_demo_notice_1';
  const sampleNoticeText = `LEGAL NOTICE UNDER SECTION 15 OF PUNJAB RENTED PREMISES ACT, 2009
Date: 12-11-2026
From: Muhammad Saleem, Advocate High Court, Chamber No. 18, District Courts Rawalpindi
On behalf of: Ch. Manzoor Ahmed (Landlord)
To: Tariq Mahmood, Tenant of House No. 14-B, Block D, Satellite Town, Rawalpindi

Subject: Notice for Payment of Arrears of Rent & Vacation of Rented Premises

Dear Sir,
1. That my client is the lawful owner/landlord of House No. 14-B, Block D, Satellite Town, Rawalpindi, rented to you at monthly rent of Rs. 45,000/-.
2. That you have allegedly defaulted in payment of rent for the months of October 2026 and November 2026, amounting to Rs. 90,000/-.
3. You are hereby called upon to clear the arrears of Rs. 90,000/- and hand over vacant possession within 14 days of receipt of this notice, failing which my client shall initiate eviction proceedings before the Rent Tribunal, Rawalpindi.

[Stamp & Signature Indicator Present — Page 1]`;

  const demoAnalysis = {
    documentOverview: 'This is a formal legal notice sent by an advocate on behalf of a landlord demanding unpaid rent (Rs. 90,000) and vacation of a rented house in Rawalpindi within 14 days.',
    whyReceived: 'The sender claims two months of rent (October and November 2026) are unpaid and is giving prior written warning before filing an eviction petition in the Rent Tribunal.',
    responsibilities: [
      'Check your bank transfers, receipts, and written tenancy agreement immediately.',
      'Do not ignore the notice; prepare a factual written reply with payment proof.',
      'Confirm whether the tenancy agreement was registered with the Rent Registrar.',
    ],
    potentialRisks: [
      'If left unanswered, the landlord may file an eviction application before the Rent Tribunal citing default.',
      'If the tenancy agreement is unregistered, procedural consequences under Punjab Rented Premises Act, 2009 may apply — verify with a lawyer.',
    ],
    missingOrUnclear: [
      'Registration status of the rent agreement with the Rent Registrar is not stated in the notice.',
      'Handwritten delivery date on envelope is unclear and needs user confirmation.',
    ],
    recommendedNextSteps: [
      'Confirm the extracted rent amount and notice receipt date below.',
      'Gather bank transfer proof for October 2026 rent.',
      'Send a factual preliminary reply via registered post / TCS after review.',
      'Consult a Punjab tenancy lawyer if eviction petition is threatened.',
    ],
    detectedDates: [
      { date: '2026-11-12', description: 'Notice issue date written on document', dateType: 'Document date', confidence: 'high', sourcePage: 1 },
      { date: '2026-11-26', description: '14-day response window mentioned by sender (needs receipt date confirmation)', dateType: 'Response period', confidence: 'needs_confirmation', sourcePage: 1 },
    ],
    relevantTopics: ['Property and tenancy', 'Punjab Rented Premises Act, 2009'],
    explanations: {
      en: {
        whatIsThis: 'A formal written legal notice from your landlord’s lawyer regarding alleged unpaid rent and a request to vacate.',
        whyReceived: 'The landlord claims October and November 2026 rent (Rs. 90,000 total) was not paid and warns of Rent Tribunal action.',
        whatItMeans: 'A legal notice is NOT a court order by itself. However, it is a formal warning that legal proceedings may follow if unresolved.',
        responsibilities: ['Verify your rent receipts and bank statements.', 'Prepare a written reply stating the true payment record.', 'Keep copies of all communications.'],
        importantDatesNote: 'The notice is dated 12 Nov 2026 and asks for action within 14 days. Because exact delivery date matters, confirm when you physically received it.',
        nextSteps: ['Confirm extracted amounts and dates.', 'Attach your October bank transfer receipt.', 'Generate a preliminary reply draft and have a lawyer review it.'],
        legalTerms: [
          { term: 'Legal Notice', simpleMeaning: 'A formal written warning sent before starting a court case — not a court judgment.' },
          { term: 'Rent Tribunal', simpleMeaning: 'Special court in Punjab that hears landlord and tenant disputes.' },
          { term: 'Arrears', simpleMeaning: 'Unpaid rent or money claimed to be overdue.' },
        ],
        potentialRisks: ['Possibility of an eviction case before the Rent Tribunal if rent dispute is not addressed.'],
        missingOrUnclear: ['Delivery receipt date is not visible on Page 1.', 'Tenancy agreement registration number is missing.'],
        sourceTextVsAiNote: 'Document text mentions Rs. 90,000 arrears and 14 days. Plain-language guidance above is AI-generated explanation — verify with a qualified lawyer.',
      },
      ur: {
        whatIsThis: 'یہ مالکِ مکان کے وکیل کی طرف سے بھیجا گیا ایک تحریری قانونی نوٹس ہے، جو عدالت کا حکم نہیں بلکہ ایک باضابطہ انتباہ ہے۔',
        whyReceived: 'بھیجنے والے کا دعویٰ ہے کہ اکتوبر اور نومبر 2026 کا کرایہ (کل 90,000 روپے) ادا نہیں ہوا اور 14 دن میں مکان خالی کرنے کا کہا گیا ہے۔',
        whatItMeans: 'قانونی نوٹس خود عدالتی فیصلہ نہیں ہوتا، لیکن اگر جواب نہ دیا جائے تو مالکِ مکان رینٹ ٹریبونل میں کیس دائر کر سکتا ہے۔',
        responsibilities: ['اکتوبر اور نومبر کے کرایے کی بینک رسیدیں یا تحریری ثبوت جمع کریں۔', 'اپنا تحریری کرایہ نامہ (Rent Agreement) چیک کریں۔', 'جواب دینے سے پہلے تمام حقائق کی تصدیق کریں۔'],
        importantDatesNote: 'نوٹس پر تاریخ 12 نومبر 2026 درج ہے اور 14 دن کی مہلت لکھی ہے۔ براہِ کرم وہ تاریخ کنفرم کریں جس دن یہ نوٹس آپ کو موصول ہوا۔',
        nextSteps: ['نیچے دیے گئے نکالے گئے نام، رقم اور تاریخ کی تصدیق کریں۔', 'اکتوبر کی بینک ٹرانسفر رسید محفوظ کریں۔', 'ابتدائی جواب کا مسودہ تیار کریں اور وکیل سے مشورہ کریں۔'],
        legalTerms: [
          { term: 'Legal Notice (قانونی نوٹس)', simpleMeaning: 'عدالت جانے سے پہلے بھیجا جانے والا تحریری انتباہ — یہ خود عدالت کا حکم نہیں ہوتا۔' },
          { term: 'Rent Tribunal (رینٹ ٹریبونل)', simpleMeaning: 'پنجاب میں مالکِ مکان اور کرایہ دار کے تنازعات سننے والی خصوصی عدالت۔' },
          { term: 'Arrears (بقایا جات)', simpleMeaning: 'وہ کرایہ یا رقم جو بقولِ دعویٰ ادا ہونا باقی ہو۔' },
        ],
        potentialRisks: ['جواب یا ثبوت نہ دینے کی صورت میں رینٹ ٹریبونل میں بے دخلی کی درخواست دائر ہو سکتی ہے۔'],
        missingOrUnclear: ['نوٹس موصول ہونے کی اصل تاریخ واضح نہیں ہے۔', 'کرایہ نامے کی رجسٹریشن کی تفصیل موجود نہیں ہے۔'],
        sourceTextVsAiNote: 'دستاویز میں 90,000 روپے اور 14 دن لکھا ہے۔ اوپر دی گئی وضاحت سادہ فہم کے لیے AI کا خلاصہ ہے، حتمی قانونی رائے کے لیے وکیل سے رجوع کریں۔',
      },
      roman: {
        whatIsThis: 'Yeh aap ke malik-e-makan ke wakeel ki taraf se bheja gaya aik formal legal notice hai. Yeh khud adalat ka faisla nahi, balke aik warning letter hai.',
        whyReceived: 'Sender ka dawa hai ke October aur November 2026 ka kiraya (total Rs. 90,000) ada nahi hua, aur 14 din mein ghar khali karne ka kaha gaya hai.',
        whatItMeans: 'Legal notice ka matlab yeh nahi ke case jeet liya gaya hai, lekin agar aap jawab na dein to malik-e-makan Rent Tribunal mein case kar sakta hai.',
        responsibilities: ['Apni bank transfer ya kiraye ki receipts check karein.', 'Apna rent agreement dekhein ke woh registered hai ya nahi.', 'Factual jawab tayyar karein.'],
        importantDatesNote: 'Notice par 12 Nov 2026 likha hai aur 14 din ka waqt manga gaya hai. Jis din aap ko yeh notice mila, us date ki tasdeeq zaroor karein.',
        nextSteps: ['Niche di gayi raqam aur dates confirm karein.', 'October ki bank receipt case mein save karein.', 'Preliminary jawab ka draft banayein aur lawyer se review karwayein.'],
        legalTerms: [
          { term: 'Legal Notice', simpleMeaning: 'Case file karne se pehle bheja jane wala rasmi warning letter.' },
          { term: 'Rent Tribunal', simpleMeaning: 'Punjab mein kirayedar aur malik-e-makan ke masail sunne wali khas adalat.' },
        ],
        potentialRisks: ['Jawab na dene par landlord Rent Tribunal mein eviction application de sakta hai.'],
        missingOrUnclear: ['Notice milne ki exact date document mein nahi likhi.', 'Rent agreement registration number wazeh nahi hai.'],
        sourceTextVsAiNote: 'Asal document mein Rs. 90,000 aur 14 din likha hai. Upar di gayi wazahat AI summary hai; hatmi mashwaray ke liye wakeel se ruju karein.',
      },
    },
  };

  db.prepare(`
    INSERT INTO documents (
      id, user_id, case_id, folder, original_name, stored_path, mime_type, size_bytes,
      doc_type, language_detected, raw_extracted_text, ocr_confidence, analysis_json, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    doc1Id,
    'demo_citizen_1',
    case1Id,
    'Legal Notices',
    'Demo_Legal_Notice_Rent_Rawalpindi.txt',
    '',
    'text/plain',
    sampleNoticeText.length,
    'Legal notice',
    'English',
    sampleNoticeText,
    'high',
    JSON.stringify(demoAnalysis),
    NOW
  );

  const insertField = db.prepare(`
    INSERT INTO document_fields (id, document_id, field_key, field_label, raw_value, confirmed_value, confidence, is_user_confirmed, page_number)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertField.run('fld_demo_1', doc1Id, 'sender', 'Sender / Landlord', 'Ch. Manzoor Ahmed (via M. Saleem Advocate)', 'Ch. Manzoor Ahmed (via M. Saleem Advocate)', 'high', 1, 1);
  insertField.run('fld_demo_2', doc1Id, 'recipient', 'Recipient', 'Tariq Mahmood', 'Tariq Mahmood', 'high', 1, 1);
  insertField.run('fld_demo_3', doc1Id, 'amount', 'Claimed Arrears', 'Rs. 90,000 (Oct & Nov 2026)', '', 'needs_confirmation', 0, 1);
  insertField.run('fld_demo_4', doc1Id, 'notice_date', 'Notice Issue Date', '2026-11-12', '2026-11-12', 'high', 1, 1);
  insertField.run('fld_demo_5', doc1Id, 'delivery_date', 'Actual Receipt Date', 'Not printed on notice', '', 'not_detected', 0, 1);

  // Demo Tasks & Reminders
  db.prepare(`
    INSERT INTO case_tasks (id, case_id, user_id, title, due_date, priority, status, source_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('tsk_demo_1', case1Id, 'demo_citizen_1', 'Upload Meezan Bank transfer screenshot for October rent', '2026-11-28', 'high', 'pending', 'document_analysis', NOW);

  db.prepare(`
    INSERT INTO case_tasks (id, case_id, user_id, title, due_date, priority, status, source_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('tsk_demo_2', case2Id, 'demo_citizen_1', 'Get utility bill copy attested for ICT Domicile', '2026-12-03', 'medium', 'pending', 'government_service', NOW);

  db.prepare(`
    INSERT INTO reminders (
      id, user_id, case_id, document_id, title, due_date, date_type, source_label,
      source_page, confidence, user_confirmed, legally_verified, status, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    'rem_demo_1',
    'demo_citizen_1',
    case1Id,
    doc1Id,
    'Review & send preliminary reply to landlord legal notice (14-day window from notice)',
    '2026-11-26',
    'Response period',
    'Extracted from Demo_Legal_Notice_Rent_Rawalpindi.txt (Page 1)',
    1,
    'needs_confirmation',
    0,
    0,
    'due_soon',
    NOW
  );

  db.prepare(`
    INSERT INTO reminders (
      id, user_id, case_id, document_id, title, due_date, date_type, source_label,
      source_page, confidence, user_confirmed, legally_verified, status, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    'rem_demo_2',
    'demo_citizen_1',
    case2Id,
    null,
    'Visit ICT Citizen Facilitation Center (G-11/4) with Domicile file',
    '2026-12-05',
    'Appointment',
    'User-created preparation reminder',
    null,
    'high',
    1,
    0,
    'upcoming',
    NOW
  );

  // Demo Draft
  const draft1Id = 'drf_demo_1';
  const draftContent = `PRELIMINARY REPLY TO LEGAL NOTICE DATED 12-11-2026
(AI-Generated Preliminary Draft — Review & Verify Facts Before Sending)

Date: [INSERT CURRENT DATE]
To: Mr. Muhammad Saleem, Advocate High Court,
Chamber No. 18, District Courts, Rawalpindi.
On behalf of: Ch. Manzoor Ahmed (Landlord)

From: Tariq Mahmood,
Resident / Tenant of House No. 14-B, Block D, Satellite Town, Rawalpindi.

Subject: Factual Reply to Legal Notice Dated 12-11-2026

Dear Sir,
Under instructions and on behalf of myself, I acknowledge receipt of your notice dated 12-11-2026 received on [INSERT ACTUAL RECEIPT DATE] and reply as under:

1. That it is correct that I am a lawful tenant in House No. 14-B, Block D, Satellite Town, Rawalpindi at a monthly rent of Rs. 45,000/-.
2. That the allegation of default for the month of October 2026 is factually incorrect. Rent for October 2026 (Rs. 45,000/-) was duly paid via bank transfer on [INSERT BANK TRANSFER DATE & TRANSACTION ID].
3. That regarding November 2026 rent, [STATE WHETHER TENDERED / READY TO PAY VIA BANK TRANSFER OR MONEY ORDER].
4. That I remain willing to abide by all lawful terms of the tenancy and reserve all legal rights under the Punjab Rented Premises Act, 2009.

Yours faithfully,
Tariq Mahmood
[Signature & CNIC Reference if advised by counsel]`;

  db.prepare(`
    INSERT INTO drafts (
      id, user_id, case_id, title, draft_type, language, content,
      uncertain_highlights_json, review_checklist_json, status, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    draft1Id,
    'demo_citizen_1',
    case1Id,
    'Preliminary Reply to Landlord Legal Notice (Rawalpindi)',
    'Preliminary legal notice response',
    'en',
    draftContent,
    JSON.stringify(['[INSERT ACTUAL RECEIPT DATE]', '[INSERT BANK TRANSFER DATE & TRANSACTION ID]', '[STATE WHETHER TENDERED / READY TO PAY]']),
    JSON.stringify([
      'Replace all bracketed [INSERT ...] placeholders with verified dates and bank transaction IDs.',
      'Attach copy of October 2026 bank transfer receipt.',
      'Have a qualified Punjab tenancy lawyer review before sending via registered post AD / courier.',
    ]),
    'ready_for_review',
    NOW,
    NOW
  );
  db.prepare(`INSERT INTO draft_versions (id, draft_id, version_num, content, created_at) VALUES (?, ?, 1, ?, ?)`).run(
    'drv_demo_1',
    draft1Id,
    draftContent,
    NOW
  );

  // Demo Consultation Request for Lawyer Workspace testing
  db.prepare(`
    INSERT INTO consultation_requests (
      id, citizen_id, lawyer_profile_id, case_id, shared_doc_ids_json, shared_draft_ids_json,
      consent_granted, consent_timestamp, citizen_note, status, lawyer_notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
  `).run(
    'req_demo_1',
    'demo_citizen_1',
    'lp_demo_1',
    case1Id,
    JSON.stringify([doc1Id]),
    JSON.stringify([draft1Id]),
    NOW,
    'Please review the landlord notice and my preliminary reply draft before I send it by courier.',
    'pending',
    '',
    NOW,
    NOW
  );

  // Demo Conversation
  db.prepare(`
    INSERT INTO conversations (id, user_id, case_id, title, language, category, jurisdiction, is_demo, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    'conv_demo_1',
    'demo_citizen_1',
    case1Id,
    'Legal Notice — Rent & Eviction Guidance',
    'ur',
    'Tenant or landlord matter',
    'Punjab',
    NOW,
    NOW
  );
  db.prepare(`INSERT INTO messages (id, conversation_id, role, content, structured_json, created_at) VALUES (?, ?, 'user', ?, NULL, ?)`).run(
    'msg_demo_1',
    'conv_demo_1',
    'Mujhe Rawalpindi mein malik-e-makan ki taraf se legal notice aya hai, mujhe samajh nahi aa raha kya karun.',
    NOW
  );
  db.prepare(`INSERT INTO messages (id, conversation_id, role, content, structured_json, created_at) VALUES (?, ?, 'assistant', ?, ?, ?)`).run(
    'msg_demo_2',
    'conv_demo_1',
    'Aap ko Punjab (Rawalpindi) mein landlord ki taraf se legal notice mila hai. Legal notice adalati hukam nahi hota, lekin waqt par haqaiq par mabni jawab dena zaroori hai.',
    JSON.stringify({
      category: 'Tenant or landlord matter',
      urgencyLevel: 'elevated',
      urgencyReason: 'Legal notices often include a 14-day or 30-day response period before a Rent Tribunal filing.',
      whatIUnderstood: 'You received a legal notice from your landlord in Rawalpindi, Punjab, and want to know what it means and what steps to take.',
      whatItMayMean: 'In Punjab, landlord-tenant disputes are governed by the Punjab Rented Premises Act, 2009. A notice is a formal warning, not an eviction order.',
      whatIsStillUnclear: ['Exact demands and notice date written on the paper', 'Whether you have a written registered rent agreement', 'Whether rent receipts or bank transfers exist'],
      clarifyingQuestion: 'Kya aap ke paas is notice ki photo ya PDF mojood hai taake hum is ke exact dates aur demands check kar sakein?',
      relevantInformation: [
        {
          point: 'Written tenancy agreements, eviction grounds, and Rent Tribunal procedures in Rawalpindi fall under the Punjab Rented Premises Act, 2009.',
          sourceTitle: 'The Punjab Rented Premises Act, 2009',
          sourceUrl: 'https://punjablaws.gov.pk/',
          jurisdiction: 'Punjab',
          verificationStatus: 'Official source (Curated Nov 2026)',
        },
      ],
      recommendedNextSteps: [
        'Upload the legal notice in Document Intelligence to extract names, dates, and demands.',
        'Collect bank transfer screenshots or rent receipts.',
        'Confirm the date you physically received the notice.',
        'Prepare a factual preliminary reply and consult a Punjab tenancy lawyer.',
      ],
      documentsToPrepare: ['Copy of legal notice & envelope', 'Written Rent Agreement', 'Bank transfer / rent payment receipts', 'CNIC copy'],
      whenToSeekProfessionalHelp: 'If the landlord threatens immediate unlawful lock-out, or you receive an actual summons from the Rent Tribunal, contact a qualified lawyer immediately.',
      suggestedModule: 'documents-intel',
    }),
    NOW
  );
}
