import React, { useEffect, useState } from 'react';
import {
  FileText,
  MessageSquare,
  Landmark,
  FileEdit,
  Briefcase,
  Scale,
  Upload,
  Send,
  Calendar,
  CheckCircle2,
  ArrowRight,
  Clock,
  Play,
  MapPin,
  Loader2,
} from 'lucide-react';
import { apiFetch, recordImpact } from '../lib/api';
import { UI_COPY } from '../lib/i18n';
import { LanguageMode, NavSection, UserAccount } from '../types';
import { StaggerReveal } from '../components/MotionScrollShell';
import { VoiceInputButton } from '../components/VoiceInputButton';

interface DashboardPayload {
  stats: {
    activeCasesCount: number;
    savedDocumentsCount: number;
    pendingTasksCount: number;
    confirmedRemindersCount: number;
    draftsAwaitingCount: number;
  };
  activeCases: Array<{
    id: string;
    title: string;
    category: string;
    jurisdiction: string;
    status: string;
    updated_at: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    case_id: string | null;
    case_title: string | null;
    due_date: string | null;
    priority: string;
    status: string;
  }>;
  reminders: Array<{
    id: string;
    title: string;
    due_date: string;
    date_type: string;
    user_confirmed: number;
    case_title: string | null;
  }>;
  recentEvents: Array<{
    id: string;
    title: string;
    case_title: string;
    event_date: string;
  }>;
}

const EXAMPLE_PROMPTS = [
  'Mujhe legal notice mila hai.',
  'Mujhe domicile banwana hai.',
  'Meri property ke documents samjha dein.',
  'Mujhe complaint application likhni hai.',
  'Mujhe apne legal rights samajhne hain.',
];

export function CitizenDashboardView({
  user,
  language,
  onNavigate,
  onStartAsk,
}: {
  user: UserAccount;
  language: LanguageMode;
  onNavigate: (section: NavSection, caseId?: string, docId?: string) => void;
  onStartAsk: (initialPrompt: string) => void;
}) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [problemText, setProblemText] = useState('');
  const [locationProviderConfigured, setLocationProviderConfigured] = useState<boolean | null>(null);
  const [locationProviderCheckFailed, setLocationProviderCheckFailed] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{
    city: string;
    province: string;
    country: string;
  } | null>(null);
  const copy = UI_COPY[language];
  const isUrdu = language === 'ur';
  const locationCopy = {
    en: {
      current: 'Current location (approx.)',
      profile: 'Profile location',
      notSet: 'Location not set',
      use: 'Use current location',
      checking: 'Checking location...',
      checkingService: 'Checking location service...',
      checkFailed: 'Could not check the location service. Reload the page or set your city in Profile & Settings.',
      disclosure: "After you request and allow it, your device coordinates go to AAGAHI's server, are rounded to approximate city-level precision, then sent to Google Maps. They are not saved.",
      privacy: 'Google Privacy Policy',
      providerMissing: 'Google Maps Geocoding API is not configured. You can set your city in Profile & Settings.',
      browserUnsupported: 'This browser does not support location access. Your saved profile city remains unchanged.',
      permissionDenied: 'Location permission was denied. Your saved profile city remains unchanged.',
      timedOut: 'Location lookup timed out. Please try again or set your city in Profile & Settings.',
      unavailable: 'Current location is unavailable. You can set your city in Profile & Settings.',
      lookupFailed: 'Unable to look up your city. Please try again or set it in Profile & Settings.',
    },
    roman: {
      current: 'Maujooda location (taqriban)',
      profile: 'Profile location',
      notSet: 'Location set nahi hai',
      use: 'Maujooda location use karein',
      checking: 'Location check ho rahi hai...',
      checkingService: 'Location service check ho rahi hai...',
      checkFailed: 'Location service check nahi ho saki. Page reload karein ya Profile & Settings mein city set karein.',
      disclosure: 'Aap ke kehne aur ijazat ke baad device ke coordinates AAGAHI server ko milenge, city-level takribi location mein round honge, phir Google Maps ko bheje jayenge. Yeh save nahi honge.',
      privacy: 'Google Privacy Policy',
      providerMissing: 'Google Maps Geocoding API set nahi hai. Apni city Profile & Settings mein add karein.',
      browserUnsupported: 'Yeh browser location access support nahi karta. Aap ki saved profile city nahi badlegi.',
      permissionDenied: 'Location permission nahi mili. Aap ki saved profile city nahi badlegi.',
      timedOut: 'Location lookup mein dair ho gayi. Dobara try karein ya Profile & Settings mein city set karein.',
      unavailable: 'Maujooda location nahi mil saki. Profile & Settings mein apni city set karein.',
      lookupFailed: 'City lookup nahi ho saki. Dobara try karein ya Profile & Settings mein city set karein.',
    },
    ur: {
      current: 'موجودہ مقام (تقریباً)',
      profile: 'پروفائل کا مقام',
      notSet: 'مقام درج نہیں',
      use: 'موجودہ مقام استعمال کریں',
      checking: 'مقام معلوم کیا جا رہا ہے...',
      checkingService: 'مقام کی سروس دیکھی جا رہی ہے...',
      checkFailed: 'مقام کی سروس نہیں دیکھی جا سکی۔ صفحہ دوبارہ کھولیں یا Profile & Settings میں شہر درج کریں۔',
      disclosure: 'آپ کی درخواست اور اجازت کے بعد، ڈیوائس کے نقاط AAGAHI سرور کو بھیجے جائیں گے، شہر کی سطح تک محدود کرکے Google Maps کو بھیجے جائیں گے، اور محفوظ نہیں ہوں گے۔',
      privacy: 'Google کی رازداری کی پالیسی',
      providerMissing: 'Google Maps Geocoding API ترتیب نہیں دی گئی۔ Profile & Settings میں اپنا شہر درج کریں۔',
      browserUnsupported: 'یہ براؤزر مقام تک رسائی نہیں دیتا۔ آپ کے محفوظ پروفائل کا شہر تبدیل نہیں ہوگا۔',
      permissionDenied: 'مقام کی اجازت نہیں ملی۔ آپ کے محفوظ پروفائل کا شہر تبدیل نہیں ہوگا۔',
      timedOut: 'مقام معلوم کرنے میں وقت ختم ہوگیا۔ دوبارہ کوشش کریں یا Profile & Settings میں شہر درج کریں۔',
      unavailable: 'موجودہ مقام دستیاب نہیں۔ Profile & Settings میں اپنا شہر درج کریں۔',
      lookupFailed: 'شہر معلوم نہیں ہوسکا۔ دوبارہ کوشش کریں یا Profile & Settings میں درج کریں۔',
    },
  }[language];

  useEffect(() => {
    apiFetch<{ locationGeocodingConfigured: boolean }>('/api/health')
      .then((health) => setLocationProviderConfigured(health.locationGeocodingConfigured))
      .catch(() => setLocationProviderCheckFailed(true));
  }, []);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DashboardPayload>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [user.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemText.trim()) return;
    onStartAsk(problemText.trim());
  };

  const toggleTask = async (taskId: string, currentStatus: string) => {
    const next = currentStatus === 'completed' ? 'pending' : 'completed';
    try {
      await apiFetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task status.');
    }
  };

  const requestCurrentLocation = () => {
    setLocationError(null);
    if (!locationProviderConfigured) {
      setLocationError(locationCopy.providerMissing);
      return;
    }
    if (!navigator.geolocation) {
      setLocationError(locationCopy.browserUnsupported);
      return;
    }

    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const result = await apiFetch<{
            city: string;
            province: string;
            country: string;
          }>('/api/location/reverse-geocode', {
            method: 'POST',
            body: JSON.stringify({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            }),
          });
          setCurrentLocation(result);
        } catch {
          setLocationError(locationCopy.lookupFailed);
        } finally {
          setLocationLoading(false);
        }
      },
      (geoError) => {
        setLocationLoading(false);
        setLocationError(
          geoError.code === geoError.PERMISSION_DENIED
            ? locationCopy.permissionDenied
            : geoError.code === geoError.TIMEOUT
            ? locationCopy.timedOut
            : locationCopy.unavailable
        );
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 }
    );
  };

  const todayFormatted = new Date().toLocaleDateString('en-PK', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const profileLocation = [user.city, user.province].filter(Boolean).join(', ');
  const detectedLocation = [currentLocation?.city, currentLocation?.province, currentLocation?.country]
    .filter(Boolean)
    .join(', ');

  const quickActions: Array<{
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    target: NavSection;
  }> = [
    {
      title: isUrdu ? 'دستاویز سمجھیں' : 'Understand a Document',
      desc: isUrdu ? 'نوٹس یا معاہدہ اپ لوڈ کریں' : 'Upload notice, order, or deed for OCR & simple explanation',
      icon: FileText,
      target: 'documents-intel',
    },
    {
      title: isUrdu ? 'قانونی سوال پوچھیں' : 'Ask a Legal Question',
      desc: isUrdu ? 'مستند ذرائع سے رہنمائی' : 'Guided intake in Urdu, Roman Urdu, or English',
      icon: MessageSquare,
      target: 'ask',
    },
    {
      title: isUrdu ? 'سرکاری خدمت تلاش کریں' : 'Find a Government Service',
      desc: isUrdu ? 'ڈومیسائل، نادرا، پاسپورٹ' : 'Verified checklists for NADRA, Domicile, FBR & SECP',
      icon: Landmark,
      target: 'services',
    },
    {
      title: isUrdu ? 'شکایت کا مسودہ بنائیں' : 'Create a Complaint Draft',
      desc: isUrdu ? 'قابلِ ترمیم ابتدائی درخواست' : 'Prepare an editable preliminary letter or response',
      icon: FileEdit,
      target: 'drafts',
    },
    {
      title: isUrdu ? 'اپنا کیس منظم کریں' : 'Manage My Case',
      desc: isUrdu ? 'ٹائم لائن، کام اور کاغذات' : 'Track events, tasks, summaries, and documents',
      icon: Briefcase,
      target: 'cases',
    },
    {
      title: isUrdu ? 'وکیل تلاش کریں' : 'Find a Lawyer',
      desc: isUrdu ? 'رضامندی سے کیس شیئر کریں' : 'Request review with explicit document sharing consent',
      icon: Scale,
      target: 'lawyers',
    },
  ];

  return (
    <div className="space-y-8 pb-8">
      {/* Welcome Header */}
      <StaggerReveal>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-[#E1E7E4] pb-5">
          <div>
            <p className="text-xs font-medium text-[#68766F] tabular-nums">
              {todayFormatted} · {detectedLocation
                ? `${locationCopy.current}: ${detectedLocation}${profileLocation ? ` · ${locationCopy.profile}: ${profileLocation}` : ''}`
                : profileLocation
                ? `${locationCopy.profile}: ${profileLocation}`
                : locationCopy.notSet}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={requestCurrentLocation}
                disabled={locationProviderConfigured !== true || locationLoading}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-[#075B43] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#075B43] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {locationLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
                {locationLoading ? locationCopy.checking : locationCopy.use}
              </button>
              <span className="text-xs text-[#68766F]" id="location-disclosure">
                {locationProviderConfigured === false
                  ? locationCopy.providerMissing
                  : locationProviderConfigured === null
                  ? locationProviderCheckFailed ? locationCopy.checkFailed : locationCopy.checkingService
                  : locationCopy.disclosure}{' '}
                {locationProviderConfigured === true && (
                  <a
                    className="underline hover:text-[#075B43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#075B43]"
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {locationCopy.privacy}
                  </a>
                )}
              </span>
              {currentLocation && (
                <span className="text-[11px] font-medium text-[#68766F]">Google Maps</span>
              )}
            </div>
            {locationError && <p className="mt-1 text-xs text-amber-800" role="status">{locationError}</p>}
            <h1 className={`mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#17231F] ${isUrdu ? 'font-urdu' : ''}`}>
              {copy.greeting}, {user.name.split(' ')[0]}
            </h1>
            <p className={`mt-1 text-sm text-[#68766F] max-w-2xl ${isUrdu ? 'font-urdu-ui' : ''}`}>
              {copy.welcomeSub}
            </p>
          </div>
          <div className="text-xs text-[#68766F] shrink-0">
            <span>{user.isDemo ? 'Demo Workspace' : 'Citizen Account'}</span>
          </div>
        </div>
      </StaggerReveal>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Main Assistance Hero Card */}
      <StaggerReveal delay={0.04}>
        <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-7">
          <h2 className={`text-xl sm:text-2xl font-bold text-[#075B43] ${isUrdu ? 'font-urdu' : ''}`}>
            {copy.heroHeading}
          </h2>
          <p className={`mt-1.5 text-sm text-[#68766F] max-w-3xl ${isUrdu ? 'font-urdu-ui' : ''}`}>
            {copy.heroSub}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <textarea
              rows={3}
              value={problemText}
              onChange={(e) => setProblemText(e.target.value)}
              placeholder={copy.inputPlaceholder}
              className="w-full rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-4 py-3 text-sm sm:text-base text-[#17231F] placeholder:text-[#68766F] focus:border-[#0B7A55] focus:bg-white transition-colors resize-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <VoiceInputButton
                  language={language}
                  compact
                  onTranscript={(txt) => setProblemText((prev) => (prev ? `${prev} ${txt}` : txt))}
                />
                <button
                  type="button"
                  onClick={() => onNavigate('documents-intel')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D4DDD8] bg-white px-3.5 py-2 text-xs font-medium text-[#17231F] hover:bg-[#EAF5EF] hover:border-[#0B7A55] transition-colors min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4 text-[#0B7A55]" />
                  <span>{copy.uploadShortcut}</span>
                </button>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#075B43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B7A55] transition-colors min-h-[42px] whitespace-nowrap shrink-0"
              >
                <span>{copy.send}</span>
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>

          {/* Example Prompts */}
          <div className="mt-5 pt-4 border-t border-[#EDF1EF]">
            <p className="text-xs font-medium text-[#68766F] mb-2.5">
              {isUrdu ? 'مثال کے طور پر پوچھیں:' : 'Try an example situation:'}
            </p>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onStartAsk(prompt)}
                  className="rounded-lg border border-[#E1E7E4] bg-[#F6F8F7] px-3 py-2 text-xs font-medium text-[#17231F] hover:border-[#0B7A55] hover:bg-[#EAF5EF] transition-colors whitespace-nowrap shrink-0"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </section>
      </StaggerReveal>

      {user.isDemo && (
        <StaggerReveal delay={0.055}>
          <section className="overflow-hidden rounded-xl border border-[#D8C38B] bg-[#FFFDF7]">
            <div className="grid md:grid-cols-[1fr_auto] items-center gap-5 p-5 sm:p-6">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#075B43] text-white shadow-sm">
                  <Play className="h-5 w-5" fill="currentColor" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#98782F]">3-minute judge journey</p>
                  <h2 className="mt-1 text-lg font-bold text-[#17231F]">Try the Rawalpindi Tenant Notice Case</h2>
                  <p className="mt-1 max-w-2xl text-xs leading-5 text-[#68766F]">
                    Follow one synthetic notice from document extraction to Punjab source review, saved tasks, consultation consent, and a downloadable lawyer-ready brief.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  recordImpact('demo_journey_started', 'demo', { scenario: 'rawalpindi_tenant_notice' });
                  onNavigate('documents-intel', 'case_demo_notice_1', 'doc_demo_notice_1');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#075B43] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0B7A55]"
              >
                Start Sample Case
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        </StaggerReveal>
      )}

      {/* 5-Step Platform Flow Guide (EN / Urdu / Roman Urdu) */}
      <StaggerReveal delay={0.06}>
        <section className="rounded-xl border border-[#D4DDD8] bg-[#FAFDFB] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className={`text-base font-semibold text-[#075B43] ${isUrdu ? 'font-urdu' : ''}`}>
                {language === 'ur'
                  ? 'آگاہی کیسے کام کرتی ہے؟ (5 آسان مراحل)'
                  : language === 'roman'
                  ? 'AAGAHI Kaise Kaam Karti Hai? (5 Aasan Marahil)'
                  : 'How AAGAHI Works — 5-Step Citizen Flow'}
              </h3>
              <p className={`text-xs text-[#68766F] mt-0.5 ${isUrdu ? 'font-urdu-ui' : ''}`}>
                {language === 'ur'
                  ? 'کسی بھی مرحلے پر کلک کر کے براہِ راست وہ سہولت کھولیں۔ ڈیمو اور حقیقی موڈ تبدیل کرنے کے لیے سیٹنگز دیکھیں۔'
                  : language === 'roman'
                  ? 'Kisi bhi step par click kar ke seedha woh tool kholein. Demo ya Asli account ke liye Settings dekhein.'
                  : 'Click any step to jump straight in. Switch roles or create a real private account anytime in Profile & Settings.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-semibold text-[#075B43] border border-[#D4DDD8] bg-white rounded-lg px-3 py-1.5 hover:bg-[#EAF5EF] transition-colors shrink-0"
            >
              {language === 'ur'
                ? 'ڈیمو / فنکشنل موڈ'
                : language === 'roman'
                ? 'Mode / Account Badlein'
                : 'Switch Role / Mode'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              {
                step: '1',
                target: 'documents-intel' as NavSection,
                title:
                  language === 'ur'
                    ? 'مسئلہ یا دستاویز دیں'
                    : language === 'roman'
                    ? 'Sawal Ya Document Dein'
                    : 'Ask or Upload File',
                desc:
                  language === 'ur'
                    ? 'آواز/تحریر میں پوچھیں یا نوٹس اپ لوڈ کر کے سادہ مطلب سمجھیں۔'
                    : language === 'roman'
                    ? 'Apna masla bolein/likhein ya legal notice upload karein.'
                    : 'Describe your issue or upload a PDF/image notice for OCR & summary.',
              },
              {
                step: '2',
                target: 'research' as NavSection,
                title:
                  language === 'ur'
                    ? 'قانون و دفتر چیک کریں'
                    : language === 'roman'
                    ? 'Qanoon & Service Dekhein'
                    : 'Verify Law & Service',
                desc:
                  language === 'ur'
                    ? 'صوبائی قانون، ڈومیسائل، نادرا اور ایف بی آر کے مراحل دیکھیں۔'
                    : language === 'roman'
                    ? 'Subayi qanoon aur sarkari daftar ke official steps check karein.'
                    : 'Check official federal/provincial laws and NADRA/Domicile checklists.',
              },
              {
                step: '3',
                target: 'cases' as NavSection,
                title:
                  language === 'ur'
                    ? 'کیس اور تاریخ محفوظ کریں'
                    : language === 'roman'
                    ? 'Case & Dates Save Karein'
                    : 'Organize Case & Dates',
                desc:
                  language === 'ur'
                    ? 'تمام کاغذات، کام اور تصدیق شدہ تاریخیں ایک کیس میں جمع رکھیں۔'
                    : language === 'roman'
                    ? 'Saare kaghzat, tasks aur confirmed dates aik case mein rakhein.'
                    : 'Save facts, verify extracted dates, and track tasks & reminders.',
              },
              {
                step: '4',
                target: 'drafts' as NavSection,
                title:
                  language === 'ur'
                    ? 'ابتدائی مسودہ بنائیں'
                    : language === 'roman'
                    ? 'Reply Draft Banayein'
                    : 'Create Editable Draft',
                desc:
                  language === 'ur'
                    ? 'نوٹس کا جواب یا شکایت کی درخواست تیار کر کے خود ترمیم کریں۔'
                    : language === 'roman'
                    ? 'Notice ka jawab ya complaint letter generate kar ke edit karein.'
                    : 'Generate a preliminary letter with placeholders and version history.',
              },
              {
                step: '5',
                target: 'lawyers' as NavSection,
                title:
                  language === 'ur'
                    ? 'وکیل سے مشورہ (اختیاری)'
                    : language === 'roman'
                    ? 'Wakeel Review (Optional)'
                    : 'Optional Lawyer Review',
                desc:
                  language === 'ur'
                    ? 'اپنی واضح اجازت سے منتخب دستاویزات وکیل کے ساتھ شیئر کریں۔'
                    : language === 'roman'
                    ? 'Apni marzi aur consent se sirf muntakhib docs lawyer ko bhejein.'
                    : 'Share only selected files with a Bar Council lawyer via explicit consent.',
              },
            ].map((item) => (
              <button
                key={item.step}
                type="button"
                onClick={() => onNavigate(item.target)}
                className="text-start rounded-lg border border-[#E1E7E4] bg-white p-3.5 hover:border-[#0B7A55] hover:bg-[#EAF5EF]/40 transition-colors flex flex-col gap-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#075B43] text-[11px] font-bold text-white tabular-nums shrink-0">
                    {item.step}
                  </span>
                  <span className={`text-xs font-semibold text-[#17231F] ${isUrdu ? 'font-urdu-ui' : ''}`}>
                    {item.title}
                  </span>
                </div>
                <p className={`text-[11px] text-[#68766F] leading-relaxed ${isUrdu ? 'font-urdu-ui' : ''}`}>
                  {item.desc}
                </p>
              </button>
            ))}
          </div>
        </section>
      </StaggerReveal>

      {/* Quick Action Cards */}
      <StaggerReveal delay={0.08}>
        <section>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-semibold text-[#17231F]">
              {isUrdu ? 'فوری سہولیات' : 'Start a Guided Workflow'}
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.target}
                  type="button"
                  onClick={() => onNavigate(act.target)}
                  className="group text-start rounded-xl border border-[#E1E7E4] bg-white p-5 hover:border-[#0B7A55] hover:bg-[#FAFDFB] transition-all flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EAF5EF] text-[#075B43] shrink-0">
                      <Icon className="h-5 w-5" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#68766F] group-hover:text-[#075B43] group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-[#17231F]">{act.title}</h4>
                    <p className="mt-1 text-xs text-[#68766F] leading-relaxed">{act.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </StaggerReveal>

      {/* Real Personal Activity + Upcoming Tasks & Reminders */}
      <StaggerReveal delay={0.12}>
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Personal Activity Summary */}
          <div className="lg:col-span-5 rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-[#EDF1EF] pb-3">
              <h3 className="text-base font-semibold text-[#17231F]">
                {isUrdu ? 'آپ کی ذاتی سرگرمی' : 'Your Activity Summary'}
              </h3>
              <span className="text-xs text-[#68766F]">
                {user.isDemo ? 'Demo Sample Data' : 'Live Account Data'}
              </span>
            </div>

            {loading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-10 rounded bg-[#EDF1EF]" />
                <div className="h-10 rounded bg-[#EDF1EF]" />
                <div className="h-10 rounded bg-[#EDF1EF]" />
              </div>
            ) : data ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('cases')}
                    className="text-start rounded-lg border border-[#EDF1EF] bg-[#F6F8F7] p-3.5 hover:border-[#0B7A55] transition-colors"
                  >
                    <div className="text-2xl font-bold text-[#075B43] tabular-nums">
                      {data.stats.activeCasesCount}
                    </div>
                    <div className="mt-0.5 text-xs text-[#68766F]">Active Cases</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('documents-library')}
                    className="text-start rounded-lg border border-[#EDF1EF] bg-[#F6F8F7] p-3.5 hover:border-[#0B7A55] transition-colors"
                  >
                    <div className="text-2xl font-bold text-[#075B43] tabular-nums">
                      {data.stats.savedDocumentsCount}
                    </div>
                    <div className="mt-0.5 text-xs text-[#68766F]">Saved Documents</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('reminders')}
                    className="text-start rounded-lg border border-[#EDF1EF] bg-[#F6F8F7] p-3.5 hover:border-[#0B7A55] transition-colors"
                  >
                    <div className="text-2xl font-bold text-[#17231F] tabular-nums">
                      {data.stats.confirmedRemindersCount}
                    </div>
                    <div className="mt-0.5 text-xs text-[#68766F]">Confirmed Reminders</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('drafts')}
                    className="text-start rounded-lg border border-[#EDF1EF] bg-[#F6F8F7] p-3.5 hover:border-[#0B7A55] transition-colors"
                  >
                    <div className="text-2xl font-bold text-[#17231F] tabular-nums">
                      {data.stats.draftsAwaitingCount}
                    </div>
                    <div className="mt-0.5 text-xs text-[#68766F]">Drafts Awaiting Review</div>
                  </button>
                </div>

                {data.activeCases.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#D4DDD8] p-4 text-xs text-[#68766F]">
                    You have no saved cases yet. Start by asking AAGAHI a question or uploading a document to create your first organized matter.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#68766F]">Recent Matters</div>
                    {data.activeCases.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onNavigate('cases', c.id)}
                        className="w-full text-start flex items-center justify-between gap-3 rounded-lg border border-[#EDF1EF] px-3 py-2.5 hover:border-[#0B7A55] hover:bg-[#FAFDFB] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#17231F] truncate">{c.title}</div>
                          <div className="text-xs text-[#68766F] truncate">
                            {c.jurisdiction} · {c.status}
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-[#68766F] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </div>

          {/* Upcoming Tasks & Confirmed Reminders */}
          <div className="lg:col-span-7 rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-[#EDF1EF] pb-3">
              <h3 className="text-base font-semibold text-[#17231F]">
                {isUrdu ? 'آنے والے کام اور یاد دہانیاں' : 'Upcoming Tasks & Confirmed Reminders'}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('reminders')}
                className="text-xs font-medium text-[#075B43] hover:underline"
              >
                Manage All
              </button>
            </div>

            {loading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-12 rounded bg-[#EDF1EF]" />
                <div className="h-12 rounded bg-[#EDF1EF]" />
              </div>
            ) : data && (data.tasks.length > 0 || data.reminders.length > 0) ? (
              <div className="space-y-4">
                {data.tasks.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#68766F]">Action Checklist</div>
                    {data.tasks.slice(0, 4).map((t) => (
                      <div
                        key={t.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[#EDF1EF] px-3.5 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => toggleTask(t.id, t.status)}
                          className="flex items-start gap-2.5 text-start min-w-0"
                        >
                          <CheckCircle2
                            className={`h-4 w-4 mt-0.5 shrink-0 ${
                              t.status === 'completed' ? 'text-[#0B7A55]' : 'text-[#9AA8A1]'
                            }`}
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium ${
                                t.status === 'completed' ? 'line-through text-[#68766F]' : 'text-[#17231F]'
                              }`}
                            >
                              {t.title}
                            </div>
                            <div className="text-xs text-[#68766F] tabular-nums">
                              {t.case_title || 'General task'} · Priority: {t.priority}
                              {t.due_date ? ` · Due ${t.due_date}` : ''}
                            </div>
                          </div>
                        </button>
                        {t.case_id && (
                          <button
                            type="button"
                            onClick={() => onNavigate('cases', t.case_id!)}
                            className="text-xs font-medium text-[#075B43] hover:underline shrink-0"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {data.reminders.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#68766F]">Dates & Deadlines</div>
                    {data.reminders.slice(0, 4).map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] px-3.5 py-2.5"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Calendar className="h-4 w-4 mt-0.5 text-[#075B43] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#17231F] truncate">{r.title}</div>
                            <div className="text-xs text-[#68766F] tabular-nums">
                              {r.due_date} · {r.date_type} ·{' '}
                              <span className={r.user_confirmed ? 'text-[#075B43] font-medium' : 'text-amber-700 font-medium'}>
                                {r.user_confirmed ? 'User Confirmed' : 'Needs Date Confirmation'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('reminders')}
                          className="text-xs font-medium text-[#075B43] hover:underline shrink-0"
                        >
                          Review
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#D4DDD8] p-6 text-center space-y-2">
                <Clock className="h-6 w-6 text-[#68766F] mx-auto" />
                <div className="text-sm font-medium text-[#17231F]">No upcoming tasks or reminders yet</div>
                <p className="text-xs text-[#68766F] max-w-md mx-auto">
                  When you analyze a notice, save a government service checklist, or create a case, your next steps and confirmed dates will appear here.
                </p>
              </div>
            )}
          </div>
        </section>
      </StaggerReveal>
    </div>
  );
}
