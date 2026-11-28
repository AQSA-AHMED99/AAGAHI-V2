import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  MessageSquare,
  FileSearch,
  BookOpenCheck,
  Landmark,
  Briefcase,
  FolderLock,
  FileEdit,
  Bell,
  Scale,
  ShieldCheck,
  Settings,
  Menu,
  X,
  Loader2,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './lib/api';
import { PAKISTAN_JURISDICTIONS, UI_COPY } from './lib/i18n';
import { LanguageMode, NavSection, UserAccount } from './types';
import { EASE_OUT, PageTransition, ScrollProgressAndTop } from './components/MotionScrollShell';
import { AagahiLogo } from './components/AagahiLogo';
import { CitizenDashboardView } from './views/CitizenDashboardView';
import { AskAagahiView } from './views/AskAagahiView';
import { DocumentIntelligenceView } from './views/DocumentIntelligenceView';
import { LegalResearchView } from './views/LegalResearchView';
import { GovernmentServicesView } from './views/GovernmentServicesView';
import { CasesView } from './views/CasesView';
import { DraftsView } from './views/DraftsView';
import { DocumentLibraryView, RemindersView } from './views/RemindersAndLibraryViews';
import { LawyersView, RightsAwarenessView } from './views/LawyersAndRightsViews';
import {
  AdminWorkspaceView,
  LawyerWorkspaceView,
  SettingsAndAuthView,
} from './views/RoleWorkspacesAndSettings';

interface NavItem {
  id: NavSection;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Array<'citizen' | 'lawyer' | 'admin'>;
}

const CITIZEN_NAV: NavItem[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'ask', icon: MessageSquare },
  { id: 'documents-intel', icon: FileSearch },
  { id: 'research', icon: BookOpenCheck },
  { id: 'services', icon: Landmark },
  { id: 'cases', icon: Briefcase },
  { id: 'documents-library', icon: FolderLock },
  { id: 'drafts', icon: FileEdit },
  { id: 'reminders', icon: Bell },
  { id: 'lawyers', icon: Scale },
  { id: 'rights', icon: ShieldCheck },
  { id: 'settings', icon: Settings },
];

export default function App() {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [language, setLanguage] = useState<LanguageMode>('en');
  const [largeText, setLargeText] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [initialAskPrompt, setInitialAskPrompt] = useState<string | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authRole, setAuthRole] = useState<'citizen' | 'lawyer'>('citizen');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authProvince, setAuthProvince] = useState('');
  const [authCity, setAuthCity] = useState('');
  const [authBarNo, setAuthBarNo] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authOtpStep, setAuthOtpStep] = useState(false);
  const [authOtpCode, setAuthOtpCode] = useState('');
  const [devOtpNotice, setDevOtpNotice] = useState<string | null>(null);

  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  const initSession = async () => {
    setBooting(true);
    const savedToken = window.localStorage.getItem('aagahi_auth_token');
    if (!savedToken) {
      setUser(null);
      setAuthToken(null);
      setBooting(false);
      return;
    }
    setAuthToken(savedToken);
    try {
      const res = await apiFetch<{ user: UserAccount }>('/api/auth/me');
      setUser(res.user);
      setLanguage(res.user.preferredLanguage || 'en');
    } catch {
      window.localStorage.removeItem('aagahi_auth_token');
      setAuthToken(null);
      setUser(null);
    } finally {
      setBooting(false);
    }
  };

  useEffect(() => {
    initSession();
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('aagahi-large-text', largeText);
  }, [largeText]);

  const navigate = (section: NavSection, caseId?: string, docId?: string, draftId?: string) => {
    if (caseId) setSelectedCaseId(caseId);
    if (docId) setSelectedDocId(docId);
    if (draftId) setSelectedDraftId(draftId);
    setActiveSection(section);
    setMobileMenuOpen(false);
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartAsk = (prompt: string) => {
    setInitialAskPrompt(prompt);
    navigate('ask');
  };

  const handleLanguageChange = (nextLang: LanguageMode) => {
    setLanguage(nextLang);
    if (user) {
      setUser((prev) => (prev ? { ...prev, preferredLanguage: nextLang } : prev));
      apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLanguage: nextLang }),
      }).catch(() => {});
    }
  };

  const handleProfileUpdated = (nextUser: UserAccount) => {
    setUser(nextUser);
    setLanguage(nextUser.preferredLanguage || 'en');
  };

  const handleAuthSuccess = (token: string, nextUser: UserAccount) => {
    if (token) setAuthToken(token);
    if (token) window.localStorage.setItem('aagahi_auth_token', token);
    setUser(nextUser);
    setLanguage(nextUser.preferredLanguage || 'en');
    setSelectedCaseId(null);
    setSelectedDocId(null);
    setSelectedDraftId(null);
    if (nextUser.role === 'lawyer') {
      navigate('lawyer-workspace');
    } else if (nextUser.role === 'admin') {
      navigate('admin-workspace');
    } else {
      navigate('dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    window.localStorage.removeItem('aagahi_auth_token');
    setUser(null);
    setAuthEmail('');
    setAuthPassword('');
    setAuthName('');
    setAuthError(null);
    setAuthOtpStep(false);
    setAuthOtpCode('');
    setDevOtpNotice(null);
    setAuthMode('login');
    navigate('dashboard');
  };

  const handleAuthSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    setDevOtpNotice(null);
    try {
      if (authMode === 'login') {
        const res = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: authEmail, password: authPassword }),
        });
        handleAuthSuccess(res.token, res.user);
      } else if (!authOtpStep) {
        const res = await apiFetch<{ ok: boolean; message: string; devOtp?: string }>('/api/auth/request-otp', {
          method: 'POST',
          body: JSON.stringify({
            email: authEmail,
            name: authName,
            password: authPassword,
            role: authRole,
            province: authProvince,
            city: authCity,
            preferredLanguage: language,
            barCouncilNo: authBarNo,
          }),
        });
        setAuthOtpStep(true);
        if (res.devOtp) {
          setDevOtpNotice(`Dev Mode: Verification OTP is ${res.devOtp}`);
        }
      } else {
        const res = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({
            email: authEmail,
            otpCode: authOtpCode.trim(),
          }),
        });
        handleAuthSuccess(res.token, res.user);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to continue.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; devOtp?: string }>('/api/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({
          email: authEmail,
          name: authName,
          password: authPassword,
          role: authRole,
          province: authProvince,
          city: authCity,
          preferredLanguage: language,
          barCouncilNo: authBarNo,
        }),
      });
      if (res.devOtp) {
        setDevOtpNotice(`Dev Mode: New verification OTP is ${res.devOtp}`);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to resend OTP.');
    } finally {
      setAuthLoading(false);
    }
  };

  const enterDemo = async (role: 'citizen' | 'lawyer') => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      handleAuthSuccess(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to open demo workspace.');
    } finally {
      setAuthLoading(false);
    }
  };

  const copy = UI_COPY[language];
  const isRtl = language === 'ur';

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] text-[#17231F]">
        <div className="flex items-center gap-3 text-sm font-medium text-[#075B43]">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Loading AAGAHI Citizen Platform...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#EEF3F0] p-4 sm:p-6 flex items-center justify-center">
        <div className="w-full max-w-5xl overflow-hidden rounded-[28px] border border-[#D4DDD8] bg-white shadow-[0_24px_70px_rgba(23,35,31,0.12)] grid lg:grid-cols-[1.05fr_0.95fr]">
          <section className="hidden lg:flex min-h-[650px] flex-col justify-between bg-[#075B43] p-10 text-white">
            <AagahiLogo light />
            <div className="space-y-5">
              <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[#F1D99A]">Pakistan Citizen Guidance</p>
              <h1 className="max-w-md text-4xl font-bold leading-tight">
                Your rights. Your guidance. Your next step.
              </h1>
              <p className="max-w-md text-sm leading-7 text-[#DDEAE4]">
                Understand legal documents, organize cases, and navigate public services with source-grounded guidance.
              </p>
            </div>
            <p className="max-w-md text-xs leading-5 text-[#BBD2C7]">
              AAGAHI provides preliminary legal information, not formal legal representation or guaranteed outcomes.
            </p>
          </section>

          <section className="p-6 sm:p-9 lg:p-10">
            <div className="mb-8 lg:hidden">
              <AagahiLogo />
            </div>

            <div className="mb-6 flex rounded-xl bg-[#F1F5F3] p-1">
              {(['login', 'register'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setAuthMode(mode);
                    setAuthError(null);
                    setAuthOtpStep(false);
                    setAuthOtpCode('');
                    setDevOtpNotice(null);
                  }}
                  className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                    authMode === mode ? 'bg-white text-[#075B43] shadow-sm' : 'text-[#52645C]'
                  }`}
                >
                  {mode === 'login' ? 'Sign in' : 'Create account'}
                </button>
              ))}
            </div>

            <div className="mb-6">
              <h2 className="text-2xl font-bold text-[#17231F]">
                {authMode === 'login' ? 'Welcome back' : 'Continue with AAGAHI'}
              </h2>
              <p className="mt-1 text-sm text-[#68766F]">
                {authMode === 'login'
                  ? 'Sign in to your private citizen or lawyer workspace.'
                  : 'Choose the workspace that matches how you will use AAGAHI.'}
              </p>
            </div>

            {authMode === 'register' && !authOtpStep && (
              <div className="mb-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAuthRole('citizen')}
                  className={`rounded-xl border p-4 text-start transition-colors ${
                    authRole === 'citizen'
                      ? 'border-[#075B43] bg-[#EAF5EF] shadow-sm'
                      : 'border-[#D4DDD8] bg-white hover:bg-[#F6F8F7]'
                  }`}
                >
                  <Briefcase className={`mb-3 h-5 w-5 ${authRole === 'citizen' ? 'text-[#075B43]' : 'text-[#68766F]'}`} />
                  <span className="block text-sm font-semibold text-[#17231F]">Continue as Citizen</span>
                  <span className="mt-1 block text-xs leading-5 text-[#52645C]">Ask, prepare, and organize</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAuthRole('lawyer')}
                  className={`rounded-xl border p-4 text-start transition-colors ${
                    authRole === 'lawyer'
                      ? 'border-[#075B43] bg-[#EAF5EF] shadow-sm'
                      : 'border-[#D4DDD8] bg-white hover:bg-[#F6F8F7]'
                  }`}
                >
                  <Scale className={`mb-3 h-5 w-5 ${authRole === 'lawyer' ? 'text-[#075B43]' : 'text-[#68766F]'}`} />
                  <span className="block text-sm font-semibold text-[#17231F]">Continue as Lawyer</span>
                  <span className="mt-1 block text-xs leading-5 text-[#52645C]">Review and respond</span>
                </button>
              </div>
            )}

            {authMode === 'register' && authOtpStep ? (
              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div className="rounded-xl border border-[#D4DDD8] bg-[#F6F8F7] p-4 text-center">
                  <p className="text-xs text-[#68766F]">
                    We sent a 6-digit verification code to:
                  </p>
                  <p className="font-semibold text-sm text-[#075B43] mt-0.5">
                    {authEmail}
                  </p>
                </div>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-[#17231F] text-center">
                    Enter Verification Code
                  </span>
                  <input
                    required
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={authOtpCode}
                    onChange={(event) => setAuthOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full text-center text-2xl tracking-[0.4em] font-mono rounded-lg border border-[#CBD7D1] py-3.5 focus:border-[#075B43] focus:ring-2 focus:ring-[#075B43]/10 outline-none"
                    placeholder="••••••"
                  />
                  <span className="mt-1.5 block text-center text-[11px] text-[#68766F]">
                    Check your email inbox or spam folder. Code expires in 10 minutes.
                  </span>
                </label>

                {devOtpNotice && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 text-center">
                    {devOtpNotice}
                  </div>
                )}

                {authError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700" role="alert">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading || authOtpCode.length < 6}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#075B43] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B7A55] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Verify &amp; Complete Registration
                </button>

                <div className="flex items-center justify-between text-xs text-[#52645C] pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthOtpStep(false);
                      setAuthOtpCode('');
                      setAuthError(null);
                    }}
                    className="hover:text-[#075B43] underline"
                  >
                    ← Edit Details
                  </button>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={authLoading}
                    className="font-semibold text-[#075B43] hover:underline disabled:opacity-50"
                  >
                    Resend Code
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'register' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#17231F]">Full name</span>
                  <input
                    required
                    value={authName}
                    onChange={(event) => setAuthName(event.target.value)}
                    className="w-full rounded-lg border border-[#CBD7D1] px-3.5 py-3 text-sm outline-none focus:border-[#075B43] focus:ring-2 focus:ring-[#075B43]/10"
                    placeholder="Enter your full name"
                  />
                </label>
              )}
              {authMode === 'register' && (
                <>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#17231F]">Province / Territory (optional)</span>
                    <select
                      value={authProvince}
                      onChange={(event) => setAuthProvince(event.target.value)}
                      className="w-full rounded-lg border border-[#CBD7D1] px-3.5 py-3 text-sm outline-none focus:border-[#075B43] focus:ring-2 focus:ring-[#075B43]/10"
                    >
                      <option value="">Choose if you want to set it</option>
                      {PAKISTAN_JURISDICTIONS.map((jurisdiction) => (
                        <option key={jurisdiction} value={jurisdiction}>{jurisdiction}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#17231F]">City / District (optional)</span>
                    <input
                      type="text"
                      autoComplete="address-level2"
                      value={authCity}
                      onChange={(event) => setAuthCity(event.target.value)}
                      className="w-full rounded-lg border border-[#CBD7D1] px-3.5 py-3 text-sm outline-none focus:border-[#075B43] focus:ring-2 focus:ring-[#075B43]/10"
                      placeholder="Enter your city or district"
                    />
                    <span className="mt-1.5 block text-[11px] text-[#68766F]">
                      Location is optional and is not detected automatically.
                    </span>
                  </label>
                </>
              )}
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#17231F]">Email address</span>
                <input
                  required
                  type="email"
                  value={authEmail}
                  onChange={(event) => setAuthEmail(event.target.value)}
                  className="w-full rounded-lg border border-[#CBD7D1] px-3.5 py-3 text-sm outline-none focus:border-[#075B43] focus:ring-2 focus:ring-[#075B43]/10"
                  placeholder="you@example.com"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#17231F]">Password</span>
                <input
                  required
                  type="password"
                  value={authPassword}
                  onChange={(event) => setAuthPassword(event.target.value)}
                  className="w-full rounded-lg border border-[#CBD7D1] px-3.5 py-3 text-sm outline-none focus:border-[#075B43] focus:ring-2 focus:ring-[#075B43]/10"
                  placeholder={authMode === 'register' ? 'At least 6 characters' : 'Enter password'}
                />
              </label>
              {authMode === 'register' && authRole === 'lawyer' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#17231F]">Bar Council / License number</span>
                  <input
                    value={authBarNo}
                    onChange={(event) => setAuthBarNo(event.target.value)}
                    className="w-full rounded-lg border border-[#CBD7D1] px-3.5 py-3 text-sm outline-none focus:border-[#075B43] focus:ring-2 focus:ring-[#075B43]/10"
                    placeholder="Enter license number"
                  />
                  <span className="mt-1.5 block text-[11px] text-[#68766F]">
                    Registration status remains pending until administrator review.
                  </span>
                </label>
              )}

              {authError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700" role="alert">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#075B43] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B7A55] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                {authMode === 'login' ? 'Sign in securely' : `Register as ${authRole}`}
              </button>
            </form>
            )}

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-[#E1E7E4]" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#68766F]">or explore demo</span>
              <span className="h-px flex-1 bg-[#E1E7E4]" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => enterDemo('citizen')}
                className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2.5 text-xs font-semibold text-[#17231F] hover:border-[#075B43] hover:bg-[#EAF5EF]"
              >
                Try Citizen Demo
              </button>
              <button
                type="button"
                disabled={authLoading}
                onClick={() => enterDemo('lawyer')}
                className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2.5 text-xs font-semibold text-[#17231F] hover:border-[#075B43] hover:bg-[#EAF5EF]"
              >
                Try Lawyer Demo
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const navItems: NavItem[] = [
    ...(user.role === 'lawyer'
      ? [{ id: 'lawyer-workspace' as NavSection, icon: Scale }]
      : []),
    ...(user.role === 'admin'
      ? [{ id: 'admin-workspace' as NavSection, icon: ShieldCheck }]
      : []),
    ...CITIZEN_NAV,
  ];

  const renderSidebarLinks = () => (
    <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto aagahi-scroll px-3 py-4 space-y-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigate(item.id)}
            className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              active
                ? 'bg-[#EAF5EF] text-[#075B43] font-semibold'
                : 'text-[#68766F] hover:bg-[#F6F8F7] hover:text-[#17231F]'
            }`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#075B43]' : 'text-[#68766F]'}`} />
            <span className="truncate">{copy.nav[item.id] || item.id}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="h-screen w-full flex flex-col bg-[#F6F8F7] text-[#17231F] overflow-hidden"
      >
        {/* Top Bar Contract: 3 Clean Zones */}
        <header className="h-16 shrink-0 border-b border-[#E1E7E4] bg-white px-4 sm:px-6 flex items-center justify-between gap-8 z-30">
          {/* Zone 1: Brand wordmark + mobile drawer toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 text-[#17231F] hover:bg-[#F6F8F7]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex items-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#075B43] focus-visible:ring-offset-2"
            >
              <AagahiLogo />
            </button>
          </div>

          {/* Zone 2: Concise single-line navigation links */}
          <div className="hidden md:flex items-center gap-6 text-sm font-medium text-[#68766F]">
            <button
              type="button"
              onClick={() => navigate('ask')}
              className={`hover:text-[#075B43] transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'ask' ? 'text-[#075B43] font-semibold' : ''
              }`}
            >
              {copy.nav.ask}
            </button>
            <button
              type="button"
              onClick={() => navigate('documents-intel')}
              className={`hover:text-[#075B43] transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'documents-intel' ? 'text-[#075B43] font-semibold' : ''
              }`}
            >
              {copy.nav['documents-library']}
            </button>
            <button
              type="button"
              onClick={() => navigate('services')}
              className={`hover:text-[#075B43] transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'services' ? 'text-[#075B43] font-semibold' : ''
              }`}
            >
              {copy.nav.services}
            </button>
            <button
              type="button"
              onClick={() => navigate('cases')}
              className={`hover:text-[#075B43] transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'cases' ? 'text-[#075B43] font-semibold' : ''
              }`}
            >
              {copy.nav.cases}
            </button>
          </div>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('documents-intel')}
              className="rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.uploadShortcut}
            </button>
          </div>
        </header>

        {/* Workspace Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Desktop Sidebar (260px) */}
          <aside className="hidden lg:flex w-[260px] shrink-0 border-e border-[#E1E7E4] bg-white flex-col">
            {renderSidebarLinks()}
            <div className="border-t border-[#EDF1EF] p-3.5 space-y-2.5 bg-[#FAFDFB]">
              <div className="flex items-center justify-between gap-1 rounded-lg bg-[#F6F8F7] p-1 border border-[#E1E7E4]">
                {([
                  { id: 'en', label: 'EN' },
                  { id: 'ur', label: 'اردو' },
                  { id: 'roman', label: 'Roman' },
                ] as const).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => handleLanguageChange(l.id)}
                    className={`flex-1 rounded-md py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      language === l.id ? 'bg-white text-[#075B43] shadow-sm' : 'text-[#68766F]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="w-full text-start text-xs text-[#68766F] hover:text-[#17231F] truncate px-1"
              >
                {user.name} · {user.role}
              </button>
            </div>
          </aside>

          {/* Mobile Drawer */}
          <AnimatePresence>
            {mobileMenuOpen && (
              <div className="fixed inset-0 z-50 lg:hidden flex">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => setMobileMenuOpen(false)}
                  className="fixed inset-0 bg-black/40"
                />
                <motion.aside
                  initial={{ x: isRtl ? 280 : -280 }}
                  animate={{ x: 0 }}
                  exit={{ x: isRtl ? 280 : -280 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  className="relative z-10 w-72 max-w-[85vw] bg-white h-full flex flex-col border-e border-[#E1E7E4]"
                >
                  <div className="h-16 px-4 border-b border-[#EDF1EF] flex items-center justify-between">
                    <AagahiLogo />
                    <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation menu">
                      <X className="h-5 w-5 text-[#68766F]" />
                    </button>
                  </div>
                  {renderSidebarLinks()}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>

          {/* Main Scrollable Viewport */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            <ScrollProgressAndTop
              scrollContainerRef={mainScrollRef}
              viewKey={`${activeSection}-${user.id}`}
            />

            {/* Demo Mode Notice Banner */}
            {user.isDemo && (
              <div className="shrink-0 bg-[#EAF5EF] border-b border-[#D4DDD8] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#075B43]">
                <span>{copy.demoBanner}</span>
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="font-semibold underline hover:text-[#0B7A55] whitespace-nowrap shrink-0"
                >
                  Switch Role / Functional Mode
                </button>
              </div>
            )}

            <main
              ref={mainScrollRef}
              className="flex-1 overflow-y-auto aagahi-scroll px-4 sm:px-6 lg:px-8 py-6"
            >
              <div className="max-w-[1200px] mx-auto">
                <PageTransition viewKey={`${activeSection}-${user.id}`}>
                  {activeSection === 'dashboard' && (
                    <CitizenDashboardView
                      user={user}
                      language={language}
                      onNavigate={navigate}
                      onStartAsk={handleStartAsk}
                    />
                  )}
                  {activeSection === 'ask' && (
                    <AskAagahiView
                      language={language}
                      initialPrompt={initialAskPrompt}
                      onClearInitialPrompt={() => setInitialAskPrompt(null)}
                      onNavigate={navigate}
                    />
                  )}
                  {activeSection === 'documents-intel' && (
                    <DocumentIntelligenceView
                      language={language}
                      initialSelectedDocId={selectedDocId}
                      onNavigate={navigate}
                    />
                  )}
                  {activeSection === 'research' && <LegalResearchView language={language} />}
                  {activeSection === 'services' && (
                    <GovernmentServicesView language={language} onNavigate={navigate} />
                  )}
                  {activeSection === 'cases' && (
                    <CasesView initialSelectedCaseId={selectedCaseId} onNavigate={navigate} />
                  )}
                  {activeSection === 'documents-library' && (
                    <DocumentLibraryView onNavigate={navigate} />
                  )}
                  {activeSection === 'drafts' && (
                    <DraftsView
                      language={language}
                      initialSelectedDraftId={selectedDraftId}
                      onNavigate={navigate}
                    />
                  )}
                  {activeSection === 'reminders' && <RemindersView />}
                  {activeSection === 'lawyers' && <LawyersView />}
                  {activeSection === 'rights' && (
                    <RightsAwarenessView language={language} onNavigate={navigate} />
                  )}
                  {activeSection === 'settings' && (
                    <SettingsAndAuthView
                      user={user}
                      language={language}
                      largeText={largeText}
                      onToggleLargeText={() => setLargeText((v) => !v)}
                      onLanguageChange={handleLanguageChange}
                      onProfileUpdated={handleProfileUpdated}
                      onAuthSuccess={handleAuthSuccess}
                      onLogout={handleLogout}
                    />
                  )}
                  {activeSection === 'lawyer-workspace' && user.role === 'lawyer' && (
                    <LawyerWorkspaceView />
                  )}
                  {activeSection === 'admin-workspace' && user.role === 'admin' && (
                    <AdminWorkspaceView />
                  )}
                </PageTransition>
              </div>
            </main>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
