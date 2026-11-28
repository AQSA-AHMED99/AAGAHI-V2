import { db, newId } from './db.ts';
import { PAKISTAN_LEGAL_CORPUS } from './corpus.ts';

export interface LegalChunkHit {
  id: string;
  sourceId: string;
  sourceTitle: string;
  issuingAuthority: string;
  officialUrl: string;
  jurisdiction: string;
  province: string;
  category: string;
  topic: string;
  reviewStatus: string;
  amendmentStatus: string;
  lastCheckedDate: string;
  sectionRef: string;
  articleRef: string;
  heading: string;
  content: string;
  pageRef: string;
  score: number;
  matchReasons: string[];
}

export interface SearchLegalParams {
  query: string;
  jurisdiction?: string;
  topic?: string;
  category?: string;
  sectionQuery?: string;
  lawQuery?: string;
  statusFilter?: string;
  limit?: number;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'can', 'will', 'what', 'when', 'where',
  'how', 'who', 'why', 'into', 'onto', 'upon', 'about', 'under', 'any', 'all',
  'his', 'her', 'their', 'our', 'you', 'your', 'pakistan', 'law', 'legal',
  'kya', 'hai', 'hain', 'mein', 'ko', 'ka', 'ki', 'ke', 'aur', 'se', 'par',
  'mujhe', 'mera', 'meri', 'mere', 'karna', 'karein', 'karun', 'ho', 'hoga',
]);

const BILINGUAL_EXPANSIONS: Array<[RegExp, string[]]> = [
  [/\b(kiraya|kirayedar|kirayadar|malik|makan|ghar|evict|eviction|vacate|bedakhli|rent|tenancy|tenant|landlord)\b/i, ['rent', 'tenant', 'landlord', 'premises', 'eviction', 'amenities', 'default', 'tribunal', 'controller']],
  [/\b(fir|thana|parcha|police|22a|22-a|22b|arrest|lockup|roznamcha|cognizable|bail|zamanat)\b/i, ['police', 'fir', '154', '155', '22-a', '22-b', 'justice', 'peace', 'arrest', 'bail', '497', '498', 'crpc']],
  [/\b(talaq|divorce|khula|nikah|nikahnama|shadi|mehr|haq mehr|nafaqa|guzara|maintenance|custody|hizanat|biwi)\b/i, ['marriage', 'nikah', 'talaq', 'dower', 'maintenance', 'family', 'arbitration', '1961', '1964']],
  [/\b(wirasat|miras|inheritance|succession|heirs|deceased|death|frc|sfu|property share|hissa)\b/i, ['inheritance', 'succession', 'heirs', 'mflo', 'nadra', 'sfu', '498-a', 'letters', 'administration']],
  [/\b(zameen|plot|property|qabza|registry|inteqal|fard|bayana|sale deed|dispossess|trespass|stay)\b/i, ['property', 'immovable', 'transfer', 'registration', 'sale', 'dispossessed', 'trespass', 'injunction', 'stay', '441']],
  [/\b(tankhwa|salary|wages|naukri|job|mazdoor|worker|labour|labor|terminate|termination|dismiss|eobi)\b/i, ['labour', 'wages', 'termination', 'grievance', 'nirc', 'ira', 'minimum', 'worker', 'employer']],
  [/\b(fraud|scam|cyber|online|fia|nccia|hack|blackmail|harass|stalk|phishing|easypaisa|jazzcash|bank transfer)\b/i, ['peca', 'electronic', 'fraud', 'identity', 'cyber', 'stalking', 'dignity', 'modesty', '14', '16', '20', '21', '24']],
  [/\b(aurat|women|woman|harassment|workplace|fospah|ombudsperson|forced marriage|509)\b/i, ['women', 'harassment', 'workplace', 'ombudsperson', '509', '498-a', '498-b', 'inquiry']],
  [/\b(bacha|child|minor|juvenile|under 18|1121|zainab|child marriage)\b/i, ['juvenile', 'child', 'minor', 'bail', 'legal', 'aid', 'protection']],
  [/\b(consumer|defective|faulty|warranty|refund|kharab|dukandar|company service)\b/i, ['consumer', 'defective', 'faulty', 'services', 'notice', '15', 'claim']],
  [/\b(traffic|challan|e-challan|echallan|license|licence|driving|car|bike|vehicle)\b/i, ['motor', 'vehicles', 'driving', 'licence', 'challan', 'magistrate']],
  [/\b(tax|fbr|ntn|iris|filer|atl|return|wealth statement|show cause)\b/i, ['income', 'tax', 'fbr', '114', '122', '127', '181', 'appeal']],
  [/\b(secp|company|smc|pvt|incorporate|business|ezfile)\b/i, ['companies', 'secp', 'incorporation', '14', '16', '130']],
  [/\b(mohtasib|ombudsman|maladministration|nadra|passport|domicile|wapda|lesco|iesco|sui gas|sngpl|delay|complaint)\b/i, ['mohtasib', 'ombudsman', 'maladministration', 'article', '9', '10', 'federal', 'agency']],
  [/\b(constitution|fundamental rights|writ|high court|fair trial|due process|equality)\b/i, ['constitution', 'article', '4', '9', '10', '10-a', '14', '25', '199', 'writ']],
  [/(کرایہ|مالک مکان|مکان خالی|نوٹس)/, ['rent', 'tenant', 'landlord', 'eviction', 'premises']],
  [/(ایف آئی آر|تھانہ|پولیس|گرفتاری|ضمانت)/, ['fir', 'police', '154', '22-a', 'arrest', 'bail']],
  [/(طلاق|نکاح|خلع|حق مہر|نان نفقہ)/, ['talaq', 'nikah', 'maintenance', 'dower', 'family']],
  [/(وراثت|ترکہ|زمین|قبضہ|رجسٹری)/, ['inheritance', 'succession', 'property', 'registration', 'dispossessed']],
  [/(تنخواہ|ملازمت|لیبر|برطرف)/, ['wages', 'labour', 'termination', 'grievance']],
  [/(سائبر|آن لائن فراڈ|بلیک میل)/, ['peca', 'electronic', 'fraud', 'stalking']],
  [/(ڈومیسائل|نادرا|پاسپورٹ|محتسب|ٹیکس)/, ['domicile', 'nadra', 'passport', 'mohtasib', 'tax']],
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\-]+/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

const FOREIGN_JURISDICTION_RE =
  /\b(united states|u\.s\.a?\.|irs|delaware|california|new york|united kingdom|uk parliament|hmrc|canada|australia|european union|india|indian penal code|ipc)\b/i;

export function expandQueryTerms(query: string): {
  baseTokens: string[];
  expandedTokens: string[];
  sectionRefs: string[];
  articleRefs: string[];
  isForeignLawQuery: boolean;
} {
  const baseTokens = tokenize(query);
  const isForeignLawQuery =
    FOREIGN_JURISDICTION_RE.test(query) && !/\b(pakistan|punjab|sindh|islamabad|balochistan|khyber|fbr|nadra)\b/i.test(query);

  const extra = new Set<string>();
  if (!isForeignLawQuery) {
    for (const [pattern, words] of BILINGUAL_EXPANSIONS) {
      if (pattern.test(query)) {
        for (const w of words) extra.add(w.toLowerCase());
      }
    }
  }

  const sectionRefs: string[] = [];
  const secMatches = query.matchAll(/(?:section|sec\.?|s\.|دفعہ)\s*(\d+(?:-[a-z0-9]+)?)/gi);
  for (const m of secMatches) {
    if (m[1]) sectionRefs.push(m[1].toLowerCase());
  }

  const articleRefs: string[] = [];
  const artMatches = query.matchAll(/(?:article|art\.?|آرٹیکل)\s*(\d+(?:-[a-z0-9]+)?)/gi);
  for (const m of artMatches) {
    if (m[1]) articleRefs.push(m[1].toLowerCase());
  }

  // Standalone short section/article codes like 22-A, 10-A, 498-A, 154, 199
  const codeMatches = query.matchAll(/\b(\d{1,3}(?:-[a-z])?)\b/gi);
  for (const m of codeMatches) {
    const val = m[1].toLowerCase();
    if (val.includes('-') || Number(val) >= 4) {
      extra.add(val);
    }
  }

  const expandedTokens = Array.from(new Set([...baseTokens, ...extra]));
  return { baseTokens, expandedTokens, sectionRefs, articleRefs, isForeignLawQuery };
}

export function chunkLegalSource(source: {
  id: string;
  title: string;
  summary: string;
  key_provisions: string;
  document_content?: string;
  jurisdiction: string;
  province?: string;
  review_status: string;
  official_url: string;
  topic: string;
}) {
  const chunks: Array<{
    sectionRef: string;
    articleRef: string;
    heading: string;
    content: string;
    keywords: string;
    pageRef: string;
  }> = [];

  // Overview chunk
  chunks.push({
    sectionRef: '',
    articleRef: '',
    heading: `${source.title} — Statutory Overview & Key Provisions`,
    content: `${source.title} (${source.jurisdiction}). ${source.summary} Key provisions: ${source.key_provisions}`.trim(),
    keywords: `${source.title} ${source.topic} ${source.jurisdiction} ${source.key_provisions}`.toLowerCase(),
    pageRef: 'Overview',
  });

  const body = String(source.document_content || '').trim();
  if (body) {
    const rawBlocks = body
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line.length > 15);

    let idx = 1;
    for (const block of rawBlocks) {
      const secMatch = block.match(/\bSections?\s+([0-9]+(?:-[A-Z0-9]+)?(?:\s*(?:&|,|to|-)\s*[0-9]+(?:-[A-Z0-9]+)?)*)/i);
      const artMatch = block.match(/\bArticles?\s+([0-9]+(?:-[A-Z0-9]+)?(?:\s*(?:&|,|to|-)\s*[0-9]+(?:-[A-Z0-9]+)?)*)/i);
      const orderMatch = block.match(/\bOrders?\s+([IVXLCDM]+(?:\s*(?:&|,)\s*Orders?\s*[IVXLCDM]+)?(?:\s*Rules?\s*[0-9&\s]+)?)/i);

      const colonPos = block.indexOf(':');
      const heading =
        colonPos > 0 && colonPos < 100
          ? block.slice(0, colonPos).trim()
          : `${source.title} — Provision ${idx}`;

      const sectionRef = secMatch ? `Section ${secMatch[1]}` : orderMatch ? `Order ${orderMatch[1]}` : '';
      const articleRef = artMatch ? `Article ${artMatch[1]}` : '';

      chunks.push({
        sectionRef,
        articleRef,
        heading,
        content: block,
        keywords: `${source.title} ${sectionRef} ${articleRef} ${heading} ${source.topic}`.toLowerCase(),
        pageRef: `Clause ${idx}`,
      });
      idx++;
    }
  }

  return chunks;
}

export function rebuildSourceChunks(sourceId: string) {
  const src = db.prepare('SELECT * FROM legal_sources WHERE id = ?').get(sourceId) as Record<string, unknown> | undefined;
  if (!src) return 0;

  db.prepare('DELETE FROM legal_chunks WHERE source_id = ?').run(sourceId);
  if (!src.active) return 0;

  const pieces = chunkLegalSource({
    id: String(src.id),
    title: String(src.title),
    summary: String(src.summary || ''),
    key_provisions: String(src.key_provisions || ''),
    document_content: String(src.document_content || ''),
    jurisdiction: String(src.jurisdiction || 'Federal'),
    province: String(src.province || ''),
    review_status: String(src.review_status || 'under_review'),
    official_url: String(src.official_url || ''),
    topic: String(src.topic || ''),
  });

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO legal_chunks (
      id, source_id, chunk_index, section_ref, article_ref, heading, content,
      jurisdiction, province, source_status, page_ref, official_url, keywords, token_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  pieces.forEach((p, idx) => {
    const tokens = tokenize(`${p.heading} ${p.content}`);
    insert.run(
      newId('chk'),
      sourceId,
      idx,
      p.sectionRef,
      p.articleRef,
      p.heading,
      p.content,
      String(src.jurisdiction || 'Federal'),
      String(src.province || ''),
      String(src.review_status || 'under_review'),
      p.pageRef,
      String(src.official_url || ''),
      p.keywords,
      tokens.length,
      now
    );
  });
  return pieces.length;
}

export function rebuildAllLegalChunks() {
  const sources = db.prepare('SELECT id FROM legal_sources WHERE active = 1').all() as Array<{ id: string }>;
  let total = 0;
  for (const s of sources) {
    total += rebuildSourceChunks(s.id);
  }
  return total;
}

export function ensureLegalChunksPopulated() {
  const activeCount = (db.prepare('SELECT COUNT(*) as c FROM legal_sources WHERE active = 1').get() as { c: number }).c;
  const chunkedSourceCount = (db.prepare('SELECT COUNT(DISTINCT source_id) as c FROM legal_chunks').get() as { c: number }).c;
  if (activeCount > 0 && chunkedSourceCount < activeCount) {
    rebuildAllLegalChunks();
  }
}

function normalizeJurisdictionFilter(jur?: string): string {
  const j = (jur || '').trim().toLowerCase();
  if (!j || j === 'all' || j === 'all pakistan' || j === 'not specified') return 'all';
  if (j.includes('islamabad') || j === 'ict' || j.includes('capital')) return 'islamabad';
  if (j.includes('punjab')) return 'punjab';
  if (j.includes('sindh')) return 'sindh';
  if (j.includes('khyber') || j === 'kp' || j.includes('kpk')) return 'kp';
  if (j.includes('balochistan')) return 'balochistan';
  if (j.includes('federal')) return 'federal';
  return j;
}

function sourceAppliesToJurisdiction(sourceJur: string, targetJur: string): { allowed: boolean; bonus: number } {
  if (targetJur === 'all') return { allowed: true, bonus: 0 };
  const s = sourceJur.toLowerCase();
  if (s === 'federal') {
    return { allowed: true, bonus: targetJur === 'federal' ? 2.5 : 0.8 };
  }
  const sNorm = normalizeJurisdictionFilter(s);
  if (sNorm === targetJur) {
    return { allowed: true, bonus: 4.5 };
  }
  // If user asked specifically for Federal, allow Federal only unless searching globally
  if (targetJur === 'federal' && sNorm !== 'federal') {
    return { allowed: false, bonus: -10 };
  }
  // Provincial isolation: do NOT mix Punjab Rent Act into Sindh or ICT queries
  return { allowed: false, bonus: -10 };
}

export function searchLegalCorpus(params: SearchLegalParams): {
  chunks: LegalChunkHit[];
  sources: Array<Record<string, unknown>>;
  topScore: number;
  strongMatch: boolean;
} {
  let rows: Array<Record<string, unknown>> = [];
  try {
    ensureLegalChunksPopulated();
    rows = db
      .prepare(
        `SELECT lc.*, ls.title as source_title, ls.issuing_authority, ls.official_url as src_official_url,
                ls.jurisdiction as src_jurisdiction, ls.province as src_province, ls.category, ls.topic,
                ls.review_status, ls.amendment_status, ls.last_checked_date, ls.summary, ls.key_provisions
         FROM legal_chunks lc
         JOIN legal_sources ls ON ls.id = lc.source_id
         WHERE ls.active = 1`
      )
      .all() as Array<Record<string, unknown>>;
  } catch {
    rows = [];
  }

  if (rows.length === 0) {
    rows = PAKISTAN_LEGAL_CORPUS.flatMap((s) => {
      const pieces = chunkLegalSource({
        id: s.id,
        title: s.title,
        summary: s.summary,
        key_provisions: s.keyProvisions,
        document_content: s.documentContent,
        jurisdiction: s.jurisdiction,
        province: s.province,
        review_status: s.reviewStatus,
        official_url: s.officialUrl,
        topic: s.topic,
      });
      return pieces.map((p, idx) => ({
        id: `${s.id}_chk_${idx}`,
        source_id: s.id,
        source_title: s.title,
        issuing_authority: s.issuingAuthority,
        src_official_url: s.officialUrl,
        src_jurisdiction: s.jurisdiction,
        src_province: s.province,
        category: s.category,
        topic: s.topic,
        review_status: s.reviewStatus,
        amendment_status: s.amendmentStatus,
        last_checked_date: s.lastCheckedDate,
        summary: s.summary,
        key_provisions: s.keyProvisions,
        section_ref: p.sectionRef,
        article_ref: p.articleRef,
        heading: p.heading,
        content: p.content,
        page_ref: p.pageRef,
        keywords: p.keywords,
        token_count: tokenize(p.content).length,
      }));
    });
  }

  if (rows.length === 0) {
    return { chunks: [], sources: [], topScore: 0, strongMatch: false };
  }

  const combinedQuery = [params.query, params.sectionQuery, params.lawQuery].filter(Boolean).join(' ').trim();
  const { baseTokens, expandedTokens, sectionRefs, articleRefs, isForeignLawQuery } = expandQueryTerms(combinedQuery);
  const targetJur = normalizeJurisdictionFilter(params.jurisdiction);

  if (isForeignLawQuery) {
    return { chunks: [], sources: [], topScore: 0, strongMatch: false };
  }

  // Document frequencies for BM25
  const docCount = rows.length;
  const avgLen = rows.reduce((sum, r) => sum + Math.max(10, Number(r.token_count || 25)), 0) / docCount;
  const docFreq = new Map<string, number>();

  const chunkDocs = rows.map((r) => {
    const fullText = `${r.source_title} ${r.section_ref} ${r.article_ref} ${r.heading} ${r.content} ${r.keywords} ${r.topic}`.toLowerCase();
    const tokens = tokenize(fullText);
    const unique = new Set(tokens);
    for (const t of unique) {
      docFreq.set(t, (docFreq.get(t) || 0) + 1);
    }
    return { row: r, fullText, tokens };
  });

  const k1 = 1.5;
  const b = 0.75;

  const scored: LegalChunkHit[] = [];

  for (const item of chunkDocs) {
    const r = item.row;
    const revStatus = String(r.review_status || 'under_review');
    if (revStatus === 'superseded' || revStatus === 'unavailable' || revStatus === 'archived') {
      continue;
    }
    if (params.statusFilter && params.statusFilter !== 'all' && revStatus !== params.statusFilter) {
      continue;
    }
    if (params.topic && params.topic !== 'All' && !String(r.topic || '').toLowerCase().includes(params.topic.toLowerCase())) {
      continue;
    }
    if (params.category && params.category !== 'All' && !String(r.category || '').toLowerCase().includes(params.category.toLowerCase())) {
      continue;
    }

    const jurCheck = sourceAppliesToJurisdiction(String(r.src_jurisdiction || ''), targetJur);
    if (!jurCheck.allowed) {
      continue;
    }

    if (params.lawQuery && !String(r.source_title || '').toLowerCase().includes(params.lawQuery.trim().toLowerCase())) {
      continue;
    }

    const matchReasons: string[] = [];
    let score = 0;

    // BM25 scoring across expanded tokens (base tokens weighted higher)
    const dl = Math.max(8, item.tokens.length);
    const tfMap = new Map<string, number>();
    for (const t of item.tokens) {
      tfMap.set(t, (tfMap.get(t) || 0) + 1);
    }

    for (const term of expandedTokens) {
      const tf = tfMap.get(term) || 0;
      if (tf === 0) continue;
      const df = docFreq.get(term) || 1;
      const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
      const bm25 = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgLen))));
      const weight = baseTokens.includes(term) ? 1.65 : 0.9;
      score += bm25 * weight;
    }

    // Exact Section / Article ref boosts
    const secStr = String(r.section_ref || '').toLowerCase();
    const artStr = String(r.article_ref || '').toLowerCase();
    for (const sRef of sectionRefs) {
      if (secStr.includes(sRef) || item.fullText.includes(`section ${sRef}`)) {
        score += 11;
        matchReasons.push(`Exact Section ${sRef.toUpperCase()} match`);
      }
    }
    for (const aRef of articleRefs) {
      if (artStr.includes(aRef) || item.fullText.includes(`article ${aRef}`)) {
        score += 11;
        matchReasons.push(`Exact Article ${aRef.toUpperCase()} match`);
      }
    }
    if (params.sectionQuery) {
      const sq = params.sectionQuery.trim().toLowerCase();
      if (secStr.includes(sq) || artStr.includes(sq) || item.fullText.includes(sq)) {
        score += 9;
        matchReasons.push(`Provision filter "${params.sectionQuery}"`);
      }
    }

    // Filter-only browse (e.g. empty query with law/topic/jurisdiction)
    const isFilterBrowse = !combinedQuery && Boolean(params.lawQuery || params.topic || params.category || targetJur !== 'all');
    if (isFilterBrowse) {
      score += 2;
    }

    if (score <= 0) continue;

    const lexicalScore = score;
    if (!isFilterBrowse && lexicalScore < 2.0) continue;

    let rankScore = lexicalScore + jurCheck.bonus;
    if (revStatus === 'official') {
      rankScore += 0.7;
    }

    // Avoid overview chunk dominating exact section chunks when section query matches
    if (String(r.page_ref) !== 'Overview' && (sectionRefs.length > 0 || articleRefs.length > 0)) {
      rankScore += 1.2;
    }

    if (jurCheck.bonus > 2) {
      matchReasons.push(`${r.src_jurisdiction} jurisdiction match`);
    }

    scored.push({
      id: String(r.id),
      sourceId: String(r.source_id),
      sourceTitle: String(r.source_title),
      issuingAuthority: String(r.issuing_authority),
      officialUrl: String(r.src_official_url),
      jurisdiction: String(r.src_jurisdiction),
      province: String(r.src_province || ''),
      category: String(r.category || ''),
      topic: String(r.topic || ''),
      reviewStatus: revStatus,
      amendmentStatus: String(r.amendment_status || ''),
      lastCheckedDate: String(r.last_checked_date || ''),
      sectionRef: String(r.section_ref || ''),
      articleRef: String(r.article_ref || ''),
      heading: String(r.heading || ''),
      content: String(r.content || ''),
      pageRef: String(r.page_ref || ''),
      score: Number(lexicalScore.toFixed(2)),
      matchReasons,
      _rank: rankScore,
    } as LegalChunkHit & { _rank: number });
  }

  scored.sort(
    (a, bSort) =>
      ((bSort as LegalChunkHit & { _rank?: number })._rank ?? bSort.score) -
      ((a as LegalChunkHit & { _rank?: number })._rank ?? a.score)
  );

  // Deduplicate keeping max 2 chunks per source so results are diverse
  const limit = params.limit ?? 8;
  const perSourceCount = new Map<string, number>();
  const finalChunks: LegalChunkHit[] = [];
  for (const hit of scored) {
    const cnt = perSourceCount.get(hit.sourceId) || 0;
    if (cnt >= 2) continue;
    perSourceCount.set(hit.sourceId, cnt + 1);
    const { _rank, ...cleanHit } = hit as LegalChunkHit & { _rank?: number };
    void _rank;
    finalChunks.push(cleanHit);
    if (finalChunks.length >= limit) break;
  }

  // Unique matched sources
  const seenSrc = new Set<string>();
  const sources: Array<Record<string, unknown>> = [];
  for (const hit of finalChunks) {
    if (seenSrc.has(hit.sourceId)) continue;
    seenSrc.add(hit.sourceId);
    const fullSrc = db.prepare('SELECT * FROM legal_sources WHERE id = ?').get(hit.sourceId) as Record<string, unknown> | undefined;
    if (fullSrc) sources.push(fullSrc);
  }

  const topScore = finalChunks[0]?.score ?? 0;
  // Minimum raw lexical score threshold (>= 5.0) distinguishes real Pakistani statutory matches vs unrelated queries
  const strongMatch = finalChunks.length > 0 && topScore >= 5.0;

  return { chunks: finalChunks, sources, topScore, strongMatch };
}

export function validateCitations(params: {
  cited: Array<{
    id?: string;
    title?: string;
    officialUrl?: string;
    jurisdiction?: string;
    reviewStatus?: string;
    lastCheckedDate?: string;
    amendmentNote?: string;
  }>;
  retrievedChunks: LegalChunkHit[];
  webResults?: Array<{ title: string; link: string; domain: string }>;
}) {
  const allowedById = new Map<string, LegalChunkHit>();
  for (const ch of params.retrievedChunks) {
    if (!allowedById.has(ch.sourceId)) {
      allowedById.set(ch.sourceId, ch);
    }
  }
  const webDomains = new Set((params.webResults || []).map((w) => w.link.toLowerCase()));

  const validated: typeof params.cited = [];
  let removedCount = 0;

  for (const c of params.cited || []) {
    const byId = c.id ? allowedById.get(c.id) : undefined;
    const isWebMatch = c.officialUrl && webDomains.has(c.officialUrl.toLowerCase());

    if (byId) {
      validated.push({
        id: byId.sourceId,
        title: byId.sourceTitle,
        officialUrl: byId.officialUrl,
        jurisdiction: byId.jurisdiction,
        reviewStatus: byId.reviewStatus,
        lastCheckedDate: byId.lastCheckedDate,
        amendmentNote: c.amendmentNote || byId.amendmentStatus,
      });
    } else if (isWebMatch) {
      validated.push({
        id: c.id || 'web_official',
        title: c.title || 'Official Government Portal',
        officialUrl: c.officialUrl,
        jurisdiction: c.jurisdiction || 'Pakistan Official Portal',
        reviewStatus: 'official',
        lastCheckedDate: new Date().toISOString().slice(0, 10),
        amendmentNote: c.amendmentNote || 'Retrieved from official Pakistan government domain',
      });
    } else {
      removedCount++;
    }
  }

  return {
    validatedCitations: validated,
    removedCount,
    allGrounded: removedCount === 0,
  };
}
