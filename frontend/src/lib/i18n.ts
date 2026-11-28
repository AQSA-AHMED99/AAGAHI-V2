import { LanguageMode } from '../types';

export const PAKISTAN_JURISDICTIONS = [
  'Federal',
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad Capital Territory',
  'Gilgit-Baltistan',
  'Azad Jammu and Kashmir',
];

export const UI_COPY: Record<
  LanguageMode,
  {
    brand: string;
    tagline: string;
    greeting: string;
    welcomeSub: string;
    heroHeading: string;
    heroSub: string;
    inputPlaceholder: string;
    send: string;
    uploadShortcut: string;
    demoBanner: string;
    nav: Record<string, string>;
  }
> = {
  en: {
    brand: 'AAGAHI',
    tagline: 'From Legal Confusion to Clear Action',
    greeting: 'Assalam-o-Alaikum',
    welcomeSub: 'Your citizen workspace for verified legal information, document clarity, and public services across Pakistan.',
    heroHeading: 'How can AAGAHI help you today?',
    heroSub: 'Tell us your problem in your own words. You can type in Urdu, Roman Urdu, or English, speak directly, or upload a document.',
    inputPlaceholder: 'Describe your notice, dispute, or government service question...',
    send: 'Ask AAGAHI',
    uploadShortcut: 'Upload Document',
    demoBanner: 'Demo Data — Not a Real Citizen Record. Switch to Functional Mode in Settings to register a real account.',
    nav: {
      dashboard: 'Dashboard',
      ask: 'Ask AAGAHI',
      'documents-intel': 'Document Intelligence',
      research: 'Legal Research',
      services: 'Government Services',
      cases: 'My Cases',
      'documents-library': 'My Documents',
      drafts: 'Draft Generator',
      reminders: 'Reminders & Tasks',
      lawyers: 'Find a Lawyer',
      rights: 'Rights & Awareness',
      settings: 'Profile & Settings',
      'lawyer-workspace': 'Lawyer Workspace',
      'admin-workspace': 'Admin Console',
    },
  },
  ur: {
    brand: 'آگاہی',
    tagline: 'قانونی پیچیدگی سے آسان رہنمائی تک',
    greeting: 'السلام علیکم',
    welcomeSub: 'پاکستان کے شہریوں کے لیے قانونی معلومات، دستاویزات کی سادہ وضاحت اور سرکاری خدمات کی رہنمائی۔',
    heroHeading: 'آج آگاہی آپ کی کیا مدد کر سکتی ہے؟',
    heroSub: 'اپنا مسئلہ اپنے الفاظ میں لکھیں یا بولیں۔ آپ اردو، رومن اردو یا انگریزی میں پوچھ سکتے ہیں یا دستاویز اپ لوڈ کر سکتے ہیں۔',
    inputPlaceholder: 'اپنا قانونی نوٹس، مسئلہ یا سرکاری کاغذات سے متعلق سوال لکھیں...',
    send: 'آگاہی سے پوچھیں',
    uploadShortcut: 'دستاویز اپ لوڈ کریں',
    demoBanner: 'ڈیمو ڈیٹا — یہ حقیقی شہری ریکارڈ نہیں ہے۔ حقیقی اکاؤنٹ کے لیے سیٹنگز میں فنکشنل موڈ منتخب کریں۔',
    nav: {
      dashboard: 'ڈیش بورڈ',
      ask: 'آگاہی ہیلپ ڈیسک',
      'documents-intel': 'دستاویز فہمی',
      research: 'قانونی تحقیق',
      services: 'سرکاری خدمات',
      cases: 'میرے کیسز',
      'documents-library': 'میری دستاویزات',
      drafts: 'مسودہ ساز',
      reminders: 'یاد دہانیاں اور کام',
      lawyers: 'وکیل تلاش کریں',
      rights: 'حقوق اور آگاہی',
      settings: 'پروفائل اور سیٹنگز',
      'lawyer-workspace': 'وکیل ورک اسپیس',
      'admin-workspace': 'ایڈمن کنسول',
    },
  },
  roman: {
    brand: 'AAGAHI',
    tagline: 'Qanooni uljhan se wazeh qadam tak',
    greeting: 'Assalam-o-Alaikum',
    welcomeSub: 'Pakistani shehriyon ke liye tasdeeq-shuda qanooni maloomat, documents ki aasan samajh, aur sarkari khidmat ki rahnumai.',
    heroHeading: 'Aaj AAGAHI aap ki kya madad kar sakti hai?',
    heroSub: 'Apna masla apne alfaaz mein likhein ya bolein. Aap Urdu, Roman Urdu, ya English mein pooch sakte hain ya document upload karein.',
    inputPlaceholder: 'Apna legal notice, masla, ya sarkari service ka sawal likhein...',
    send: 'AAGAHI se Poochein',
    uploadShortcut: 'Document Upload Karein',
    demoBanner: 'Demo Data — Yeh Asli Citizen Record Nahi Hai. Asli account ke liye Settings mein Functional Mode chunein.',
    nav: {
      dashboard: 'Dashboard',
      ask: 'Ask AAGAHI',
      'documents-intel': 'Document Samjhein',
      research: 'Legal Research',
      services: 'Sarkari Services',
      cases: 'Mere Cases',
      'documents-library': 'Mere Documents',
      drafts: 'Draft Banayein',
      reminders: 'Reminders & Tasks',
      lawyers: 'Lawyer Talash Karein',
      rights: 'Huqooq & Aagahi',
      settings: 'Profile & Settings',
      'lawyer-workspace': 'Lawyer Workspace',
      'admin-workspace': 'Admin Console',
    },
  },
};

export interface RightsArticle {
  id: string;
  title: string;
  titleUr: string;
  topic: string;
  jurisdiction: string;
  lastReviewed: string;
  status: string;
  sourceRef: string;
  summary: string;
  summaryUr: string;
  keyTakeaways: string[];
  linkedModule: 'documents-intel' | 'services' | 'research' | 'drafts' | 'lawyers';
}

export const RIGHTS_ARTICLES: RightsArticle[] = [
  {
    id: 'art_notice_basics',
    title: 'What a Legal Notice Means (and What It Does Not Mean)',
    titleUr: 'قانونی نوٹس کا اصل مطلب کیا ہوتا ہے؟',
    topic: 'Legal Terminology & Notices',
    jurisdiction: 'Federal & Provincial',
    lastReviewed: '2026-11-15',
    status: 'Reviewed Educational Guide',
    sourceRef: 'Code of Civil Procedure, 1908 (Pakistan Code)',
    summary:
      'Receiving a legal notice from an advocate or private party is NOT a court judgment or arrest warrant. It is a formal written claim or warning before a potential legal filing. Ignoring it can weaken your factual record, so verifying dates and preserving payment/contract proof is essential.',
    summaryUr:
      'کسی وکیل یا فریق کی طرف سے آنے والا قانونی نوٹس عدالت کا فیصلہ یا گرفتاری کا وارنٹ نہیں ہوتا۔ یہ مقدمہ دائر کرنے سے پہلے ایک تحریری انتباہ ہوتا ہے۔ اسے نظر انداز نہ کریں، تاریخیں کنفرم کریں اور اپنے ثبوت محفوظ رکھیں۔',
    keyTakeaways: [
      'A private legal notice is not signed by a Judge — check who actually issued it.',
      'Always keep the courier envelope to prove the exact date you received it.',
      'Never sign blank papers or pay cash without a written receipt.',
    ],
    linkedModule: 'documents-intel',
  },
  {
    id: 'art_tenancy_provinces',
    title: 'Tenancy & Rent Disputes Vary by Province',
    titleUr: 'کرایہ داری کے قوانین ہر صوبے میں مختلف ہیں',
    topic: 'Property & Tenancy Awareness',
    jurisdiction: 'Punjab / Sindh / ICT / KP',
    lastReviewed: '2026-11-15',
    status: 'Reviewed Educational Guide',
    sourceRef: 'Punjab Rented Premises Act 2009 / Sindh Rented Premises Ordinance 1979 / ICT Rent Ordinance',
    summary:
      'Pakistan does not have one single tenancy law for all cities. Lahore/Rawalpindi follow Punjab Rented Premises Act, 2009 (which encourages Rent Registrar registration), Karachi follows Sindh Rented Premises Ordinance, 1979, and Islamabad has its own Ordinance.',
    summaryUr:
      'پاکستان کے تمام شہروں میں کرایہ داری کا ایک ہی قانون لاگو نہیں ہوتا۔ پنجاب، سندھ اور اسلام آباد کے اپنے الگ الگ قوانین اور رینٹ ٹریبونلز ہیں۔',
    keyTakeaways: [
      'Always pay rent via bank transfer or signed receipt so payment can be proven.',
      'Verify whether your provincial law requires registering the rent agreement.',
      'Only a Rent Controller or Rent Tribunal can order legal eviction — never self-help lockouts.',
    ],
    linkedModule: 'research',
  },
  {
    id: 'art_cyber_fraud',
    title: 'Immediate Steps After Online Fraud or Blackmail',
    titleUr: 'آن لائن فراڈ یا سائبر کرائم کی صورت میں فوری اقدامات',
    topic: 'Cybercrime & Fraud Prevention',
    jurisdiction: 'Federal (PECA 2016)',
    lastReviewed: '2026-11-15',
    status: 'Reviewed Educational Guide',
    sourceRef: 'Prevention of Electronic Crimes Act, 2016 & FIA / NCCIA Portal',
    summary:
      'If you face online financial fraud, impersonation, or harassment, preserve unedited screenshots, URLs, and transaction IDs immediately. Contact your bank helpline for financial fraud and submit a report on complaint.fia.gov.pk or helpline 1991.',
    summaryUr:
      'آن لائن فراڈ یا ہراسانی کی صورت میں چیٹس، لنکس اور بینک ٹرانزیکشن کے اسکرین شاٹس فوراً محفوظ کریں، بینک ہیلپ لائن پر اطلاع دیں اور FIA/NCCIA پورٹل پر شکایت درج کریں۔',
    keyTakeaways: [
      'Do not delete chat threads or block before saving URLs and timestamps.',
      'Never share OTPs or PINs with anyone claiming to be from NADRA, BISP, or a bank.',
      'Verify suspicious government/court notices directly with the issuing authority before paying.',
    ],
    linkedModule: 'services',
  },
  {
    id: 'art_lawyer_prep',
    title: 'How to Prepare Before Consulting a Lawyer',
    titleUr: 'وکیل سے مشورے سے پہلے تیاری کیسے کریں',
    topic: 'Citizen Preparation',
    jurisdiction: 'All Pakistan',
    lastReviewed: '2026-11-15',
    status: 'Reviewed Educational Guide',
    sourceRef: 'AAGAHI Citizen Preparation Standard',
    summary:
      'Organizing a clear chronology of dates, copies of CNIC, contracts, receipts, and notices saves consultation time and helps a lawyer give accurate advice faster. Keep originals safe and share only verified copies.',
    summaryUr:
      'وکیل سے ملنے سے پہلے واقعات کی تاریخ وار ترتیب، شناختی کارڈ، معاہدوں، رسیدوں اور نوٹس کی نقول تیار رکھیں۔ اصل کاغذات محفوظ رکھیں۔',
    keyTakeaways: [
      'Write a 1-page timeline of key dates in order.',
      'Separate confirmed facts from assumptions.',
      'Confirm a lawyer’s Bar Council registration and verification status before sharing sensitive records.',
    ],
    linkedModule: 'lawyers',
  },
];
