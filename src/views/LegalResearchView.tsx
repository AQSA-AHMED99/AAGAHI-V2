import React, { useEffect, useState } from 'react';
import {
  Search,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Flag,
  Loader2,
  ShieldAlert,
  BookmarkPlus,
  BookmarkCheck,
  Trash2,
  Globe,
  BookOpen,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, recordImpact } from '../lib/api';
import { PAKISTAN_JURISDICTIONS } from '../lib/i18n';
import {
  CitationValidation,
  LanguageMode,
  LegalCase,
  LegalChunkHit,
  LegalSource,
  SavedResearchItem,
} from '../types';

interface OfficialWebResult {
  title: string;
  link: string;
  snippet: string;
  domain: string;
}

interface ResearchAnswer {
  verifiedCoverage: boolean;
  abstained?: boolean;
  shortAnswer: string;
  relevantJurisdiction: string;
  applicableProvision: string;
  plainLanguageExplanation: string;
  whyItMayApply: string;
  exceptionsOrLimitations: string[];
  whatRemainsUncertain: string[];
  practicalNextSteps: string[];
  citedSources: Array<{
    id: string;
    title: string;
    officialUrl: string;
    jurisdiction: string;
    reviewStatus: string;
    lastCheckedDate: string;
    amendmentNote: string;
  }>;
  retrievedChunks?: LegalChunkHit[];
  webVerificationResults?: OfficialWebResult[];
  webSearchNote?: string;
  citationValidation?: CitationValidation;
  citationAudit?: {
    validatorVersion: string;
    checkedAt: string;
    limitation: string;
    checks: Array<{
      sourceId: string;
      title: string;
      check: string;
      jurisdiction: string;
      reviewStatus: string;
      evidenceExcerpt: string;
      location: string;
    }>;
  };
}

const RESEARCH_COPY = {
  en: {
    title: 'Verified AI Legal Research & Statute Search',
    intro: 'Hybrid RAG grounded in our curated official Pakistan statutory corpus. Provincial and federal laws remain strictly separated by jurisdiction.',
    aiMode: 'AI Verified Research',
    corpusMode: 'Search Legal Corpus (Instant)',
    mandatoryJurisdiction: 'Mandatory Jurisdiction',
    legalQuestion: 'Legal Question (English, Roman Urdu, or Urdu)',
    questionPlaceholder: 'e.g. What are tenant eviction rules in Punjab? or Section 154 FIR registration rules',
    research: 'Research',
    researching: 'Researching...',
    portalLookup: 'Also check official Pakistan government portals (.gov.pk via SerpAPI if configured)',
    keywordPlaceholder: 'Keywords (e.g. kiraya eviction, talaq notice, bail, 15 days)...',
    sectionPlaceholder: 'Section / Article (e.g. 22-A)',
    lawPlaceholder: 'Law title filter',
    allTopics: 'All Topics',
    allStatuses: 'All Active Statuses',
    officialOnly: 'Official Only',
    underReviewOnly: 'Under Review Only',
    searchChunks: 'Search Statutory Chunks',
    searching: 'Searching...',
    matchedProvisions: 'Matched Statutory Provisions',
    official: 'Official',
    underReview: 'Under Review',
    portal: 'Portal',
    score: 'Score',
    notVerified: 'Unverified / Outside Curated Coverage',
    abstained: 'Abstained — Outside Curated Corpus Coverage',
    abstentionText: 'I could not verify this point from the available approved sources. Please consult the relevant official authority or a qualified lawyer.',
    jurisdiction: 'Jurisdiction',
    provision: 'Provision',
    groundedCitations: 'grounded citation(s)',
    ungroundedStripped: 'ungrounded stripped',
    saveStandalone: 'Save standalone',
    linkTo: 'Link to',
    saveReport: 'Save Report',
    saving: 'Saving...',
    explanation: 'Plain-Language Explanation',
    whyApplies: 'Why It May Apply',
    exceptions: 'Exceptions & Limitations',
    uncertain: 'What Remains Uncertain',
    nextSteps: 'Practical Next Steps',
    officialSources: 'Official Sources Referenced',
    reviewGazette: 'Under Review / Gazette Check',
    officialSource: 'Official Source',
    checked: 'Checked',
    visitSource: 'Visit Official Source',
    excerpts: 'Retrieved Statutory Excerpts Used for Grounding',
    webVerification: 'Official Pakistan Portal Web Verification (.gov.pk)',
    reportPlaceholder: 'Spot an outdated or unclear point? Report for Knowledge Steward review...',
    reportIssue: 'Report Issue',
    reportSubmitted: 'Submitted for Admin Steward review.',
    savedReports: 'Saved Research Reports',
    linkedCase: 'Linked Case',
    saved: 'Saved',
    deleteSaved: 'Delete saved research',
    catalogue: 'Curated Official Legal Knowledge Base',
    catalogueIntro: 'Browse approved Pakistan statutes, source provenance, and Gazette review notices directly.',
    statutes: 'Statutes',
    filterPlaceholder: 'Filter by title, topic, or province...',
    keyAreas: 'Key Areas',
    loadError: 'Unable to load legal knowledge sources',
    researchError: 'Legal research query failed',
    corpusError: 'Instant corpus search failed',
    saveLinked: 'Research report saved and linked to your selected case.',
    saveSuccess: 'Research report saved.',
    saveError: 'Could not save research report',
    deleteError: 'Unable to delete saved report',
    reportError: 'Unable to submit report',
    auditTitle: 'How AAGAHI checked this answer',
    auditDisclaimer: 'These automated checks confirm source identity and retrieval metadata only. They do not prove legal correctness, full claim support, or that a law is current.',
    auditNoCitations: 'No source citation passed the source-ID check, so the answer was withheld.',
    auditMatched: 'Retrieved source ID matched',
    auditWebMatched: 'Official search URL matched',
    auditLocation: 'Location',
    allJurisdictions: {
      Federal: 'Federal',
      Punjab: 'Punjab',
      Sindh: 'Sindh',
      'Khyber Pakhtunkhwa': 'Khyber Pakhtunkhwa',
      Balochistan: 'Balochistan',
      'Islamabad Capital Territory': 'Islamabad Capital Territory',
      'Gilgit-Baltistan': 'Gilgit-Baltistan',
      'Azad Jammu and Kashmir': 'Azad Jammu and Kashmir',
    } as Record<string, string>,
    topics: {} as Record<string, string>,
  },
  roman: {
    title: 'Tasdeeq-shuda AI Qanooni Tehqeeq aur Qanoon Talaash',
    intro: 'Pakistan ke muntakhib qanooni record par mabni hybrid search. Soobai aur wafaqi qawaneen ko unke ilaqay ke mutabiq alag rakha gaya hai.',
    aiMode: 'AI se Qanooni Tehqeeq',
    corpusMode: 'Qanooni Record Mein Talaash',
    mandatoryJurisdiction: 'Ilaqa Lazmi Chunein',
    legalQuestion: 'Qanooni Sawal (English, Roman Urdu, ya Urdu)',
    questionPlaceholder: 'Misal: Punjab mein kirayedar ko nikalne ke qawaneen kya hain? Ya FIR darj karne ke Section 154 ke qawaid',
    research: 'Tehqeeq Karein',
    researching: 'Tehqeeq ho rahi hai...',
    portalLookup: 'Pakistan ke sarkari portals (.gov.pk) bhi check karein (SerpAPI set ho to)',
    keywordPlaceholder: 'Alfaaz (misal: kiraya eviction, talaq notice, bail, 15 din)...',
    sectionPlaceholder: 'Dafa / Article (misal: 22-A)',
    lawPlaceholder: 'Qanoon ke naam se filter karein',
    allTopics: 'Tamam Mozuaat',
    allStatuses: 'Tamam Active Haisiyat',
    officialOnly: 'Sirf Sarkari Tasdeeq-shuda',
    underReviewOnly: 'Sirf Jaiza Jari Hai',
    searchChunks: 'Qanooni Hisson Mein Talaash',
    searching: 'Talaash jari hai...',
    matchedProvisions: 'Milte-julte Qanooni Hissay',
    official: 'Sarkari',
    underReview: 'Jaiza Jari Hai',
    portal: 'Portal',
    score: 'Milaap',
    notVerified: 'Ghair Tasdeeq-shuda / Hamare Record Mein Nahi',
    abstained: 'Jawab Rok Diya — Maloomat Hamare Record Mein Nahi',
    abstentionText: 'Maujooda manzoor-shuda hawalon se is baat ki tasdeeq nahi ho saki. Mutaliqa sarkari idaray ya mustanad wakeel se rabta karein.',
    jurisdiction: 'Ilaqa',
    provision: 'Qanooni Hissa',
    groundedCitations: 'hawalay record se tasdeeq hue',
    ungroundedStripped: 'ghair tasdeeq-shuda hawalay hata diye',
    saveStandalone: 'Alag report mehfooz karein',
    linkTo: 'Is case se jorein',
    saveReport: 'Report Mehfooz Karein',
    saving: 'Mehfooz ho rahi hai...',
    explanation: 'Aasan Alfaaz Mein Wazahat',
    whyApplies: 'Yeh Aap Par Kyun Laagu Ho Sakta Hai',
    exceptions: 'Istisna aur Hadood',
    uncertain: 'Abhi Kya Ghair Wazeh Hai',
    nextSteps: 'Amli Agle Qadam',
    officialSources: 'Hawalay Diye Gaye Sarkari Zariye',
    reviewGazette: 'Jaiza Jari Hai / Gazette Check Karein',
    officialSource: 'Sarkari Zariya',
    checked: 'Jaiza tareekh',
    visitSource: 'Sarkari Zariya Kholein',
    excerpts: 'Jawab Ki Bunyad Banne Wale Qanooni Iqtibas',
    webVerification: 'Pakistan Sarkari Portal Ki Online Tasdeeq (.gov.pk)',
    reportPlaceholder: 'Koi purani ya ghair wazeh maloomat? Knowledge Steward ko report karein...',
    reportIssue: 'Masla Report Karein',
    reportSubmitted: 'Admin Steward ke jaizay ke liye bhej diya gaya.',
    savedReports: 'Mehfooz Shuda Tehqeeq Reports',
    linkedCase: 'Case se jura',
    saved: 'Mehfooz',
    deleteSaved: 'Mehfooz tehqeeq delete karein',
    catalogue: 'Pakistan ka Muntakhib Sarkari Qanooni Record',
    catalogueIntro: 'Pakistan ke manzoor-shuda qawaneen, unke asal hawalay aur Gazette jaizay ki maloomat dekhein.',
    statutes: 'Qawaneen',
    filterPlaceholder: 'Qanoon, mozoo, ya soobay se talaash karein...',
    keyAreas: 'Aham Mauzuaat',
    loadError: 'Qanooni maloomat load nahi ho sakin',
    researchError: 'Qanooni tehqeeq ka sawal poora nahi ho saka',
    corpusError: 'Qanooni record mein talaash nahi ho saki',
    saveLinked: 'Tehqeeq report mehfooz karke chune hue case se jor di gayi.',
    saveSuccess: 'Tehqeeq report mehfooz kar di gayi.',
    saveError: 'Tehqeeq report mehfooz nahi ho saki',
    deleteError: 'Mehfooz report delete nahi ho saki',
    reportError: 'Report bheji nahi ja saki',
    auditTitle: 'AAGAHI ne jawab kaise check kiya',
    auditDisclaimer: 'Yeh automatic check sirf source ID aur retrieval maloomat ki tasdeeq karta hai. Yeh qanooni durusti, har daaway ki daleel, ya qanoon ke abhi nafiz hone ka saboot nahi.',
    auditNoCitations: 'Koi hawala source-ID check pass nahi kar saka, is liye jawab nahi diya gaya.',
    auditMatched: 'Retrieved source ID match hua',
    auditWebMatched: 'Sarkari search URL match hua',
    auditLocation: 'Maqam',
    allJurisdictions: {
      Federal: 'Wafaqi',
      Punjab: 'Punjab',
      Sindh: 'Sindh',
      'Khyber Pakhtunkhwa': 'Khyber Pakhtunkhwa',
      Balochistan: 'Balochistan',
      'Islamabad Capital Territory': 'Islamabad Capital Territory',
      'Gilgit-Baltistan': 'Gilgit-Baltistan',
      'Azad Jammu and Kashmir': 'Azad Jammu and Kashmir',
    } as Record<string, string>,
    topics: {
      'Business and company matters': 'Karobar aur company ke mamlaat',
      'Children’s rights': 'Bachon ke huqooq',
      'Civil matters': 'Deewani mamlaat',
      'Constitutional rights': 'Aaini huqooq',
      'Consumer rights': 'Sarfkar ke huqooq',
      'Criminal law': 'Fojdari qanoon',
      Cybercrime: 'Cyber jurm',
      'Family matters': 'Khandani mamlaat',
      'Government complaints': 'Sarkari idaron ke khilaf shikayat',
      'Inheritance and succession': 'Wirasat aur janashini',
      'Labour laws': 'Mehnat kashon ke qawaneen',
      'Police procedures & criminal procedure': 'Police aur fojdari karwai',
      'Property and land': 'Jaidad aur zameen',
      'Property and tenancy': 'Jaidad aur kirayedari',
      'Tax matters': 'Tax ke mamlaat',
      'Traffic legislation': 'Traffic ke qawaneen',
      'Women’s rights': 'Khawateen ke huqooq',
    } as Record<string, string>,
  },
  ur: {
    title: 'تصدیق شدہ AI قانونی تحقیق اور قانون کی تلاش',
    intro: 'پاکستان کے منتخب سرکاری قانونی ریکارڈ پر مبنی سرچ۔ صوبائی اور وفاقی قوانین کو دائرۂ اختیار کے مطابق الگ رکھا گیا ہے۔',
    aiMode: 'AI قانونی تحقیق',
    corpusMode: 'قانونی ریکارڈ میں تلاش',
    mandatoryJurisdiction: 'دائرۂ اختیار منتخب کریں',
    legalQuestion: 'قانونی سوال (انگریزی، رومن اردو، یا اردو)',
    questionPlaceholder: 'مثال: پنجاب میں کرایہ دار کو نکالنے کے قوانین کیا ہیں؟ یا دفعہ 154 میں FIR درج کرنے کے قواعد',
    research: 'تحقیق کریں',
    researching: 'تحقیق جاری ہے...',
    portalLookup: 'پاکستان کے سرکاری پورٹلز (.gov.pk) بھی چیک کریں (اگر SerpAPI سیٹ ہو)',
    keywordPlaceholder: 'الفاظ (مثال: کرایہ، طلاق نوٹس، ضمانت، 15 دن)...',
    sectionPlaceholder: 'دفعہ / آرٹیکل (مثال: 22-A)',
    lawPlaceholder: 'قانون کے نام سے فلٹر کریں',
    allTopics: 'تمام موضوعات',
    allStatuses: 'تمام فعال حیثیتیں',
    officialOnly: 'صرف سرکاری',
    underReviewOnly: 'صرف زیرِ جائزہ',
    searchChunks: 'قانونی حصوں میں تلاش',
    searching: 'تلاش جاری ہے...',
    matchedProvisions: 'ملتے جلتے قانونی حصے',
    official: 'سرکاری',
    underReview: 'زیرِ جائزہ',
    portal: 'پورٹل',
    score: 'اسکور',
    notVerified: 'غیر تصدیق شدہ / ہمارے ریکارڈ میں نہیں',
    abstained: 'جواب روک دیا — معلومات ہمارے ریکارڈ میں نہیں',
    abstentionText: 'موجودہ منظور شدہ ذرائع سے اس بات کی تصدیق نہیں ہو سکی۔ متعلقہ سرکاری ادارے یا مستند وکیل سے رابطہ کریں۔',
    jurisdiction: 'دائرۂ اختیار',
    provision: 'قانونی حصہ',
    groundedCitations: 'حوالے ریکارڈ سے تصدیق ہوئے',
    ungroundedStripped: 'غیر تصدیق شدہ حوالے ہٹا دیے',
    saveStandalone: 'الگ رپورٹ محفوظ کریں',
    linkTo: 'اس کیس سے جوڑیں',
    saveReport: 'رپورٹ محفوظ کریں',
    saving: 'محفوظ ہو رہی ہے...',
    explanation: 'آسان الفاظ میں وضاحت',
    whyApplies: 'یہ آپ پر کیوں لاگو ہو سکتا ہے',
    exceptions: 'استثنا اور حدود',
    uncertain: 'ابھی کیا غیر واضح ہے',
    nextSteps: 'عملی اگلے اقدامات',
    officialSources: 'حوالہ دیے گئے سرکاری ذرائع',
    reviewGazette: 'زیرِ جائزہ / گزٹ چیک کریں',
    officialSource: 'سرکاری ذریعہ',
    checked: 'جائزہ کی تاریخ',
    visitSource: 'سرکاری ذریعہ کھولیں',
    excerpts: 'جواب کی بنیاد بننے والے قانونی اقتباسات',
    webVerification: 'پاکستانی سرکاری پورٹل کی آن لائن تصدیق (.gov.pk)',
    reportPlaceholder: 'پرانی یا غیر واضح معلومات؟ Knowledge Steward کو رپورٹ کریں...',
    reportIssue: 'مسئلہ رپورٹ کریں',
    reportSubmitted: 'Admin Steward کے جائزے کے لیے بھیج دیا گیا۔',
    savedReports: 'محفوظ شدہ تحقیق رپورٹس',
    linkedCase: 'منسلک کیس',
    saved: 'محفوظ',
    deleteSaved: 'محفوظ تحقیق حذف کریں',
    catalogue: 'پاکستان کا منتخب سرکاری قانونی ریکارڈ',
    catalogueIntro: 'منظور شدہ پاکستانی قوانین، اصل ذرائع اور گزٹ جائزے کی معلومات دیکھیں۔',
    statutes: 'قوانین',
    filterPlaceholder: 'قانون، موضوع، یا صوبے سے تلاش کریں...',
    keyAreas: 'اہم موضوعات',
    loadError: 'قانونی معلومات لوڈ نہیں ہو سکیں',
    researchError: 'قانونی تحقیق کا سوال مکمل نہیں ہو سکا',
    corpusError: 'قانونی ریکارڈ میں تلاش نہیں ہو سکی',
    saveLinked: 'تحقیق رپورٹ محفوظ کر کے منتخب کیس سے جوڑ دی گئی۔',
    saveSuccess: 'تحقیق رپورٹ محفوظ کر دی گئی۔',
    saveError: 'تحقیق رپورٹ محفوظ نہیں ہو سکی',
    deleteError: 'محفوظ رپورٹ حذف نہیں ہو سکی',
    reportError: 'رپورٹ نہیں بھیجی جا سکی',
    auditTitle: 'آگاہی نے جواب کیسے چیک کیا',
    auditDisclaimer: 'یہ خودکار جانچ صرف ماخذ کی شناخت اور سرچ کی معلومات کی تصدیق کرتی ہے۔ یہ قانونی درستگی، ہر دعوے کی تائید، یا قانون کے موجودہ ہونے کا ثبوت نہیں ہے۔',
    auditNoCitations: 'کوئی حوالہ ماخذ کی شناخت کی جانچ میں کامیاب نہیں ہوا، اس لیے جواب روک دیا گیا۔',
    auditMatched: 'تلاش شدہ ماخذ کی شناخت مل گئی',
    auditWebMatched: 'سرکاری سرچ URL مل گیا',
    auditLocation: 'مقام',
    allJurisdictions: {
      Federal: 'وفاقی',
      Punjab: 'پنجاب',
      Sindh: 'سندھ',
      'Khyber Pakhtunkhwa': 'خیبر پختونخوا',
      Balochistan: 'بلوچستان',
      'Islamabad Capital Territory': 'اسلام آباد کیپیٹل ٹیریٹری',
      'Gilgit-Baltistan': 'گلگت بلتستان',
      'Azad Jammu and Kashmir': 'آزاد جموں و کشمیر',
    } as Record<string, string>,
    topics: {
      'Business and company matters': 'کاروبار اور کمپنی کے معاملات',
      'Children’s rights': 'بچوں کے حقوق',
      'Civil matters': 'دیوانی معاملات',
      'Constitutional rights': 'آئینی حقوق',
      'Consumer rights': 'صارفین کے حقوق',
      'Criminal law': 'فوجداری قانون',
      Cybercrime: 'سائبر جرائم',
      'Family matters': 'خاندانی معاملات',
      'Government complaints': 'سرکاری اداروں کے خلاف شکایت',
      'Inheritance and succession': 'وراثت اور جانشینی',
      'Labour laws': 'محنت کشوں کے قوانین',
      'Police procedures & criminal procedure': 'پولیس اور فوجداری کارروائی',
      'Property and land': 'جائیداد اور زمین',
      'Property and tenancy': 'جائیداد اور کرایہ داری',
      'Tax matters': 'ٹیکس کے معاملات',
      'Traffic legislation': 'ٹریفک کے قوانین',
      'Women’s rights': 'خواتین کے حقوق',
    } as Record<string, string>,
  },
};

export function LegalResearchView({ language }: { language: LanguageMode }) {
  const copy = RESEARCH_COPY[language];
  const translateTopic = (topic: string) => copy.topics[topic] || topic;
  const translateJurisdiction = (value: string) => copy.allJurisdictions[value] || value;
  const [sources, setSources] = useState<LegalSource[]>([]);
  const [cases, setCases] = useState<LegalCase[]>([]);
  const [savedReports, setSavedReports] = useState<SavedResearchItem[]>([]);
  const [mode, setMode] = useState<'ai' | 'corpus'>('ai');

  // AI Research state
  const [question, setQuestion] = useState('');
  const [jurisdiction, setJurisdiction] = useState('Punjab');
  const [includeOfficialWebSearch, setIncludeOfficialWebSearch] = useState(false);
  const [searching, setSearching] = useState(false);
  const [answer, setAnswer] = useState<ResearchAnswer | null>(null);
  const [saveCaseId, setSaveCaseId] = useState('');
  const [savingReport, setSavingReport] = useState(false);

  // Instant Corpus Search state
  const [corpusQ, setCorpusQ] = useState('');
  const [corpusLaw, setCorpusLaw] = useState('');
  const [corpusSection, setCorpusSection] = useState('');
  const [corpusTopic, setCorpusTopic] = useState('All');
  const [corpusStatus, setCorpusStatus] = useState('all');
  const [corpusHits, setCorpusHits] = useState<LegalChunkHit[]>([]);
  const [corpusLoading, setCorpusLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportSuccess, setReportSuccess] = useState(false);

  const loadSaved = async () => {
    try {
      const res = await apiFetch<{ saved: SavedResearchItem[] }>('/api/research/saved');
      setSavedReports(res.saved);
    } catch {
      // ignore initial saved load issue
    }
  };

  useEffect(() => {
    Promise.all([
      apiFetch<{ sources: LegalSource[] }>('/api/research/sources'),
      apiFetch<{ cases: LegalCase[] }>('/api/cases'),
      apiFetch<{ saved: SavedResearchItem[] }>('/api/research/saved'),
    ])
      .then(([srcRes, caseRes, savedRes]) => {
        setSources(srcRes.sources);
        setCases(caseRes.cases);
        setSavedReports(savedRes.saved);
      })
      .catch((err) => setError(`${copy.loadError}: ${err instanceof Error ? err.message : 'Unknown error'}`));
  }, [copy]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setError(null);
    setStatusMsg(null);
    setSearching(true);
    setReportSuccess(false);
    try {
      const res = await apiFetch<{ result: ResearchAnswer }>('/api/research/query', {
        method: 'POST',
        body: JSON.stringify({
          question: question.trim(),
          jurisdiction,
          language,
          includeOfficialWebSearch,
        }),
      });
      setAnswer(res.result);
      recordImpact('legal_source_retrieved', 'legal_research', {
        jurisdiction,
        verifiedCoverage: res.result.verifiedCoverage,
        abstained: Boolean(res.result.abstained),
      });
    } catch (err) {
      setError(`${copy.researchError}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSearching(false);
    }
  };

  const handleInstantCorpusSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCorpusLoading(true);
    try {
      const params = new URLSearchParams();
      if (corpusQ.trim()) params.set('q', corpusQ.trim());
      if (jurisdiction) params.set('jurisdiction', jurisdiction);
      if (corpusLaw.trim()) params.set('law', corpusLaw.trim());
      if (corpusSection.trim()) params.set('section', corpusSection.trim());
      if (corpusTopic !== 'All') params.set('topic', corpusTopic);
      if (corpusStatus !== 'all') params.set('status', corpusStatus);
      const res = await apiFetch<{ chunks: LegalChunkHit[] }>(`/api/research/search?${params.toString()}`);
      setCorpusHits(res.chunks);
    } catch (err) {
      setError(`${copy.corpusError}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setCorpusLoading(false);
    }
  };

  const handleSaveReport = async () => {
    if (!answer || !question.trim()) return;
    setSavingReport(true);
    setError(null);
    try {
      await apiFetch('/api/research/saved', {
        method: 'POST',
        body: JSON.stringify({
          question: question.trim(),
          jurisdiction: answer.relevantJurisdiction || jurisdiction,
          answer,
          citations: answer.citedSources || [],
          caseId: saveCaseId || undefined,
        }),
      });
      setStatusMsg(saveCaseId ? copy.saveLinked : copy.saveSuccess);
      await loadSaved();
    } catch (err) {
      setError(`${copy.saveError}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSavingReport(false);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/api/research/saved/${id}`, { method: 'DELETE' });
      setSavedReports((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(`${copy.deleteError}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const handleReport = async () => {
    if (!reportReason.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/research/report', {
        method: 'POST',
        body: JSON.stringify({
          module: 'legal_research',
          referenceId: question.slice(0, 60) || 'knowledge_base',
          reason: reportReason.trim(),
        }),
      });
      setReportReason('');
      setReportSuccess(true);
    } catch (err) {
      setError(`${copy.reportError}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const topics = ['All', ...Array.from(new Set(sources.map((s) => s.topic))).sort()];

  const filteredSources = sources.filter(
    (s) =>
      !sourceFilter.trim() ||
      (s.title + ' ' + s.jurisdiction + ' ' + s.topic + ' ' + (s.category || ''))
        .toLowerCase()
        .includes(sourceFilter.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Query & Search Mode Panel */}
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#17231F]">{copy.title}</h2>
            <p className="mt-1 text-xs sm:text-sm text-[#68766F]">
              {copy.intro}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#F6F8F7] p-1 border border-[#E1E7E4]">
            <button
              type="button"
              onClick={() => setMode('ai')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'ai' ? 'bg-white text-[#075B43] shadow-sm' : 'text-[#68766F]'
              }`}
            >
              {copy.aiMode}
            </button>
            <button
              type="button"
              onClick={() => setMode('corpus')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'corpus' ? 'bg-white text-[#075B43] shadow-sm' : 'text-[#68766F]'
              }`}
            >
              {copy.corpusMode}
            </button>
          </div>
        </div>

        {mode === 'ai' ? (
          <form onSubmit={handleSearch} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-3">
                <label htmlFor="res-jurisdiction" className="block text-xs font-medium text-[#68766F] mb-1">
                  {copy.mandatoryJurisdiction}
                </label>
                <select
                  id="res-jurisdiction"
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                  className="w-full rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2.5 text-sm text-[#17231F]"
                >
                  {PAKISTAN_JURISDICTIONS.map((j) => (
                    <option key={j} value={j}>
                      {translateJurisdiction(j)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-7">
                <label htmlFor="res-question" className="block text-xs font-medium text-[#68766F] mb-1">
                  {copy.legalQuestion}
                </label>
                <input
                  id="res-question"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={copy.questionPlaceholder}
                  className="w-full rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3.5 py-2.5 text-sm text-[#17231F] focus:bg-white focus:border-[#0B7A55]"
                />
              </div>
              <div className="md:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={searching || !question.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#075B43] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B7A55] disabled:opacity-50 transition-colors"
                >
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  <span>{searching ? copy.researching : copy.research}</span>
                </button>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#68766F]">
              <input
                type="checkbox"
                checked={includeOfficialWebSearch}
                onChange={(e) => setIncludeOfficialWebSearch(e.target.checked)}
              />
              <Globe className="h-3.5 w-3.5 text-[#075B43]" />
              <span>{copy.portalLookup}</span>
            </label>
          </form>
        ) : (
          <form onSubmit={handleInstantCorpusSearch} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <input
              type="text"
              value={corpusQ}
              onChange={(e) => setCorpusQ(e.target.value)}
              placeholder={copy.keywordPlaceholder}
              className="lg:col-span-4 rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs"
            />
            <select
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
              className="lg:col-span-2 rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-2.5 py-2 text-xs"
            >
              {PAKISTAN_JURISDICTIONS.map((j) => (
                <option key={j} value={j}>{translateJurisdiction(j)}</option>
              ))}
            </select>
            <input
              type="text"
              value={corpusSection}
              onChange={(e) => setCorpusSection(e.target.value)}
              placeholder={copy.sectionPlaceholder}
              className="lg:col-span-2 rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-2.5 py-2 text-xs"
            />
            <input
              type="text"
              value={corpusLaw}
              onChange={(e) => setCorpusLaw(e.target.value)}
              placeholder={copy.lawPlaceholder}
              className="lg:col-span-2 rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-2.5 py-2 text-xs"
            />
            <select
              value={corpusTopic}
              onChange={(e) => setCorpusTopic(e.target.value)}
              className="lg:col-span-2 rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-2.5 py-2 text-xs"
            >
              {topics.map((tp) => (
                <option key={tp} value={tp}>{tp === 'All' ? copy.allTopics : translateTopic(tp)}</option>
              ))}
            </select>
            <select
              value={corpusStatus}
              onChange={(e) => setCorpusStatus(e.target.value)}
              className="lg:col-span-3 rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-2.5 py-2 text-xs"
            >
              <option value="all">{copy.allStatuses}</option>
              <option value="official">{copy.officialOnly}</option>
              <option value="under_review">{copy.underReviewOnly}</option>
            </select>
            <div className="lg:col-span-9 flex justify-end">
              <button
                type="submit"
                disabled={corpusLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#075B43] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55]"
              >
                {corpusLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpen className="h-3.5 w-3.5" />}
                <span>{corpusLoading ? copy.searching : copy.searchChunks}</span>
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</div>
        )}
        {statusMsg && (
          <div className="rounded-lg border border-[#BCE0CA] bg-[#EAF5EF] p-3 text-xs text-[#075B43]">{statusMsg}</div>
        )}
      </section>

      {/* Instant Corpus Search Results */}
      {mode === 'corpus' && corpusHits.length > 0 && (
        <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 sm:p-6 space-y-3">
          <h3 className="text-base font-semibold text-[#17231F]">
            {copy.matchedProvisions} ({corpusHits.length})
          </h3>
          <div className="space-y-3">
            {corpusHits.map((hit) => (
              <div key={hit.id} className="rounded-lg border border-[#E1E7E4] bg-[#FAFDFB] p-4 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#075B43]">{hit.heading}</div>
                    <div className="text-[#68766F] tabular-nums">
                      {hit.sourceTitle} · {translateJurisdiction(hit.jurisdiction)}
                      {hit.sectionRef ? ` · ${hit.sectionRef}` : ''}
                      {hit.articleRef ? ` · ${hit.articleRef}` : ''} · {copy.score}: {hit.score}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={hit.reviewStatus === 'official' ? 'text-[#075B43] font-medium' : 'text-amber-700 font-medium'}>
                      {hit.reviewStatus === 'official' ? copy.official : copy.underReview}
                    </span>
                    {hit.officialUrl && (
                      <a
                        href={hit.officialUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#075B43] hover:underline"
                      >
                        <span>{copy.portal}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
                <p className="text-sm text-[#17231F] leading-relaxed">{hit.content}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Structured AI Research Answer */}
      {answer && mode === 'ai' && (
        <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 sm:p-6 space-y-5">
          {!answer.verifiedCoverage && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex items-start gap-2.5 text-xs text-amber-900">
              <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold">
                  {answer.abstained ? copy.abstained : copy.notVerified}
                </strong>
                <p className="mt-0.5">
                  {copy.abstentionText}
                </p>
              </div>
            </div>
          )}

          <div className="border-b border-[#EDF1EF] pb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#68766F]">
                <span>
                  {copy.jurisdiction}: <strong className="text-[#17231F]">{translateJurisdiction(answer.relevantJurisdiction)}</strong> ·
                  {copy.provision}: <strong className="text-[#17231F]">{answer.applicableProvision}</strong>
                </span>
                {answer.citationValidation && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#EAF5EF] px-2 py-0.5 text-[11px] font-medium text-[#075B43]">
                    <ShieldCheck className="h-3 w-3" />
                    {answer.citationValidation.groundedCount} {copy.groundedCitations}
                    {answer.citationValidation.removedCount ? ` (${answer.citationValidation.removedCount} ${copy.ungroundedStripped})` : ''}
                  </span>
                )}
              </div>
              <h3 className="mt-2 text-lg font-bold text-[#075B43]">{answer.shortAnswer}</h3>
            </div>

            {/* Save Report Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {cases.length > 0 && (
                <select
                  value={saveCaseId}
                  onChange={(e) => setSaveCaseId(e.target.value)}
                  className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-2.5 py-1.5 text-xs"
                >
                  <option value="">{copy.saveStandalone}</option>
                  {cases.map((c) => (
                    <option key={c.id} value={c.id}>{copy.linkTo}: {c.title.slice(0, 28)}</option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleSaveReport}
                disabled={savingReport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#075B43] bg-[#EAF5EF] px-3 py-1.5 text-xs font-semibold text-[#075B43] hover:bg-[#D7ECE0]"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>{savingReport ? copy.saving : copy.saveReport}</span>
              </button>
            </div>
          </div>

          {(answer.citationAudit || answer.abstained) && (
            <details className="rounded-lg border border-[#D4DDD8] bg-[#FAFDFB] p-3.5 text-xs text-[#47564F]">
              <summary className="cursor-pointer font-semibold text-[#17231F]">{copy.auditTitle}</summary>
              <div className="mt-3 space-y-2">
                <p>{answer.citationAudit?.limitation || copy.auditDisclaimer}</p>
                <p>
                  {answer.citationAudit?.validatorVersion || 'corpus-abstention'} ·{' '}
                  {answer.citationAudit?.checkedAt
                    ? new Date(answer.citationAudit.checkedAt).toLocaleString()
                    : 'No source citation was generated'}
                </p>
                {answer.citationAudit?.checks.length ? (
                  <ul className="space-y-2">
                    {answer.citationAudit.checks.map((check, index) => (
                      <li key={`${check.sourceId}-${index}`} className="rounded border border-[#E1E7E4] bg-white p-2.5">
                        <div className="font-medium text-[#17231F]">{check.title}</div>
                        <div className="mt-1">
                          {check.check === 'retrieved_source_id_matched' ? copy.auditMatched : copy.auditWebMatched}
                          {' · '}{check.sourceId} · {translateJurisdiction(check.jurisdiction)} · {check.reviewStatus}
                          {check.location ? ` · ${copy.auditLocation}: ${check.location}` : ''}
                        </div>
                        {check.evidenceExcerpt && (
                          <blockquote className="mt-1 border-s-2 border-[#D4DDD8] ps-2 text-[#68766F]">
                            {check.evidenceExcerpt}
                          </blockquote>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="font-medium text-amber-800">{copy.auditNoCitations}</p>
                )}
              </div>
            </details>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#075B43]">{copy.explanation}</h4>
              <p className="text-sm text-[#17231F] leading-relaxed">{answer.plainLanguageExplanation}</p>
            </div>
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#075B43]">{copy.whyApplies}</h4>
              <p className="text-sm text-[#17231F] leading-relaxed">{answer.whyItMayApply}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4">
              <h4 className="text-xs font-semibold text-[#17231F] mb-2">{copy.exceptions}</h4>
              <ul className="list-disc ps-4 text-xs text-[#68766F] space-y-1">
                {answer.exceptionsOrLimitations.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4">
              <h4 className="text-xs font-semibold text-[#17231F] mb-2">{copy.uncertain}</h4>
              <ul className="list-disc ps-4 text-xs text-[#68766F] space-y-1">
                {answer.whatRemainsUncertain.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4">
              <h4 className="text-xs font-semibold text-[#075B43] mb-2">{copy.nextSteps}</h4>
              <ol className="list-decimal ps-4 text-xs text-[#17231F] space-y-1">
                {answer.practicalNextSteps.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ol>
            </div>
          </div>

          {/* Cited Official Sources */}
          {answer.citedSources?.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#EDF1EF]">
              <h4 className="text-xs font-semibold text-[#17231F]">{copy.officialSources}</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {answer.citedSources.map((src, i) => (
                  <div key={i} className="rounded-lg border border-[#E1E7E4] p-3.5 text-xs space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[#17231F]">{src.title}</span>
                      {src.reviewStatus === 'under_review' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium shrink-0">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {copy.reviewGazette}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#075B43] font-medium shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {copy.officialSource}
                        </span>
                      )}
                    </div>
                    <div className="text-[#68766F] tabular-nums">
                      {translateJurisdiction(src.jurisdiction)} · {copy.checked} {src.lastCheckedDate}
                    </div>
                    {src.amendmentNote && <div className="text-[#68766F]">{src.amendmentNote}</div>}
                    {src.officialUrl && (
                      <a
                        href={src.officialUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#075B43] font-medium hover:underline pt-1"
                      >
                        <span>{copy.visitSource}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Retrieved Statutory Excerpts + Optional Gov.pk Web Verification */}
          {(answer.retrievedChunks && answer.retrievedChunks.length > 0) && (
            <div className="space-y-2 pt-2 border-t border-[#EDF1EF]">
              <h4 className="text-xs font-semibold text-[#17231F]">{copy.excerpts}</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {answer.retrievedChunks.slice(0, 4).map((ch) => (
                  <div key={ch.id} className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3 text-xs space-y-1">
                    <div className="font-semibold text-[#075B43]">{ch.heading}</div>
                    <p className="text-[#17231F] line-clamp-3">{ch.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(includeOfficialWebSearch || (answer.webVerificationResults && answer.webVerificationResults.length > 0)) && (
            <div className="space-y-2 pt-2 border-t border-[#EDF1EF] text-xs">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-semibold text-[#17231F] flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-[#075B43]" />
                  <span>{copy.webVerification}</span>
                </h4>
                <span className="text-[#68766F]">{answer.webSearchNote}</span>
              </div>
              {answer.webVerificationResults && answer.webVerificationResults.length > 0 && (
                <div className="space-y-1.5">
                  {answer.webVerificationResults.map((w, idx) => (
                    <a
                      key={idx}
                      href={w.link}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-lg border border-[#E1E7E4] p-2.5 hover:bg-[#FAFDFB]"
                    >
                      <div className="font-semibold text-[#075B43]">{w.title}</div>
                      <div className="text-[#68766F] text-[11px]">{w.domain} — {w.snippet}</div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Feedback / Report Inaccuracy */}
          <div className="pt-3 border-t border-[#EDF1EF] flex flex-wrap items-center gap-2">
            <Flag className="h-3.5 w-3.5 text-[#68766F]" />
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={copy.reportPlaceholder}
              className="flex-1 min-w-[220px] rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={handleReport}
              className="rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs font-medium text-[#17231F] hover:bg-[#F6F8F7]"
            >
              {copy.reportIssue}
            </button>
            {reportSuccess && <span className="text-xs text-[#075B43]">{copy.reportSubmitted}</span>}
          </div>
        </section>
      )}

      {/* Saved Research Reports */}
      {savedReports.length > 0 && (
        <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 sm:p-6 space-y-3">
          <h3 className="text-base font-semibold text-[#17231F] flex items-center gap-2">
            <BookmarkCheck className="h-4 w-4 text-[#075B43]" />
            <span>{copy.savedReports} ({savedReports.length})</span>
          </h3>
          <div className="divide-y divide-[#EDF1EF]">
            {savedReports.map((sr) => (
              <div key={sr.id} className="py-3 flex flex-wrap items-start justify-between gap-3 text-xs">
                <div className="space-y-1 flex-1 min-w-[220px]">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('ai');
                      setQuestion(sr.question);
                      setJurisdiction(sr.jurisdiction);
                      setAnswer(sr.answer as unknown as ResearchAnswer);
                    }}
                    className="font-semibold text-[#075B43] hover:underline text-start"
                  >
                    {sr.question}
                  </button>
                  <div className="text-[#68766F] tabular-nums">
                    {translateJurisdiction(sr.jurisdiction)}
                    {sr.caseTitle ? ` · ${copy.linkedCase}: ${sr.caseTitle}` : ''} · {copy.saved} {new Date(sr.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSaved(sr.id)}
                  aria-label={copy.deleteSaved}
                  className="text-[#68766F] hover:text-red-700 p-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Curated Official Pakistan Legal Sources Catalogue */}
      <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#17231F]">
              {copy.catalogue} ({sources.length} {copy.statutes})
            </h3>
            <p className="text-xs text-[#68766F]">
              {copy.catalogueIntro}
            </p>
          </div>
          <input
            type="text"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            placeholder={copy.filterPlaceholder}
            className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs text-[#17231F] sm:w-64"
          />
        </div>

        <div className="divide-y divide-[#EDF1EF]">
          {filteredSources.map((src) => (
            <div key={src.id} className="py-4 first:pt-1 last:pb-1 space-y-1.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-[#17231F]">{src.title}</h4>
                  <div className="text-xs text-[#68766F] tabular-nums">
                    {src.issuingAuthority} · {translateJurisdiction(src.jurisdiction)} · {translateTopic(src.topic)} · {copy.checked} {src.lastCheckedDate}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs shrink-0">
                  <span className={src.reviewStatus === 'under_review' ? 'text-amber-700 font-medium' : 'text-[#075B43] font-medium'}>
                    {src.reviewStatus === 'under_review' ? copy.reviewGazette : copy.officialSource}
                  </span>
                  <a
                    href={src.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#075B43] hover:underline"
                  >
                    <span>{copy.portal}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
              <p className="text-xs text-[#17231F]">{src.summary}</p>
              <p className="text-xs text-[#68766F]">
                <strong>{copy.keyAreas}:</strong> {src.keyProvisions}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
