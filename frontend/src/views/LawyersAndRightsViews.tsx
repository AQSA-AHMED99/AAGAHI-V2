import React, { useEffect, useState } from 'react';
import {
  Scale,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  BookOpen,
  ArrowRight,
  X,
} from 'lucide-react';
import { apiFetch, recordImpact } from '../lib/api';
import { PAKISTAN_JURISDICTIONS, RIGHTS_ARTICLES } from '../lib/i18n';
import {
  ConsultationRequest,
  DraftItem,
  LanguageMode,
  LawyerProfile,
  LegalCase,
  NavSection,
  UploadedDocument,
} from '../types';

export function LawyersView() {
  const [lawyers, setLawyers] = useState<LawyerProfile[]>([]);
  const [cases, setCases] = useState<LegalCase[]>([]);
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [requests, setRequests] = useState<ConsultationRequest[]>([]);

  const [provinceFilter, setProvinceFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('');
  const [practiceAreaFilter, setPracticeAreaFilter] = useState('All');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  // Consultation Modal
  const [targetLawyer, setTargetLawyer] = useState<LawyerProfile | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);
  const [citizenNote, setCitizenNote] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAll = async () => {
    setPageError(null);
    try {
      const [lRes, cRes, dRes, drRes, rRes] = await Promise.all([
        apiFetch<{ lawyers: LawyerProfile[] }>('/api/lawyers'),
        apiFetch<{ cases: LegalCase[] }>('/api/cases'),
        apiFetch<{ documents: UploadedDocument[] }>('/api/documents'),
        apiFetch<{ drafts: DraftItem[] }>('/api/drafts'),
        apiFetch<{ requests: ConsultationRequest[] }>('/api/consultations'),
      ]);
      setLawyers(lRes.lawyers);
      setCases(cRes.cases);
      setDocs(dRes.documents);
      setDrafts(drRes.drafts);
      setRequests(rRes.requests);
      if (cRes.cases.length > 0 && !selectedCaseId) {
        setSelectedCaseId(cRes.cases[0].id);
      }
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to load lawyer directory.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openModal = (lawyer: LawyerProfile) => {
    setTargetLawyer(lawyer);
    setSelectedDocIds([]);
    setSelectedDraftIds([]);
    setCitizenNote('');
    setConsentChecked(false);
    setErrMsg(null);
    if (cases.length > 0) {
      setSelectedCaseId(cases[0].id);
    } else {
      setSelectedCaseId('new');
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetLawyer) return;
    setErrMsg(null);
    const caseToUse = selectedCaseId || (cases.length > 0 ? cases[0].id : 'new');
    if (!consentChecked) {
      setErrMsg('Explicit consent is mandatory before sharing private case records.');
      return;
    }
    try {
      await apiFetch('/api/consultations', {
        method: 'POST',
        body: JSON.stringify({
          lawyerProfileId: targetLawyer.id,
          caseId: caseToUse,
          sharedDocIds: selectedDocIds,
          sharedDraftIds: selectedDraftIds,
          consentGranted: true,
          citizenNote,
        }),
      });
      setTargetLawyer(null);
      setSuccessMsg('Consultation request sent with your explicit sharing consent.');
      recordImpact('consultation_requested', 'lawyers', {
        sharedDocumentCount: selectedDocIds.length,
        sharedDraftCount: selectedDraftIds.length,
      });
      loadAll();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to send consultation request.');
    }
  };

  const allPracticeAreas = Array.from(new Set(lawyers.flatMap((l) => l.practiceAreas))).sort();

  const filtered = lawyers.filter((l) => {
    const provOk = provinceFilter === 'All' || l.province === provinceFilter;
    const cityOk = !cityFilter.trim() || l.city.toLowerCase().includes(cityFilter.toLowerCase());
    const areaOk =
      practiceAreaFilter === 'All' ||
      l.practiceAreas.some((area) => area.toLowerCase().includes(practiceAreaFilter.toLowerCase()));
    const verOk = !verifiedOnly || l.verificationStatus === 'approved';
    return provOk && cityOk && areaOk && verOk;
  });

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#17231F]">Find a Lawyer &amp; Professional Review</h2>
          <p className="mt-1 text-xs sm:text-sm text-[#68766F]">
            Review actual verification states honestly. AAGAHI never marks a lawyer verified without approval and never shares your documents without explicit consent.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={provinceFilter}
            onChange={(e) => setProvinceFilter(e.target.value)}
            className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs"
          >
            <option value="All">All Provinces</option>
            {PAKISTAN_JURISDICTIONS.map((j) => (
              <option key={j} value={j}>{j}</option>
            ))}
          </select>
          <input
            type="text"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder="Filter by city (Lahore, Islamabad...)"
            className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs"
          />
          <select
            value={practiceAreaFilter}
            onChange={(e) => setPracticeAreaFilter(e.target.value)}
            className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs"
          >
            <option value="All">All Practice Areas</option>
            {allPracticeAreas.map((area) => (
              <option key={area} value={area}>{area}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-[#17231F] px-2">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
            />
            <span>Verification Approved Only</span>
          </label>
        </div>

        {pageError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {pageError}
          </div>
        )}
        {successMsg && (
          <div className="rounded-lg border border-[#BCE0CA] bg-[#EAF5EF] p-3 text-xs text-[#075B43]">
            {successMsg}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 rounded-xl border border-dashed border-[#D4DDD8] bg-white p-8 text-center text-xs text-[#68766F]">
            No registered lawyer profiles found matching your filters in this mode.
          </div>
        ) : (
          filtered.map((l) => (
            <div key={l.id} className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#17231F]">{l.fullName}</h3>
                  <div className="text-xs text-[#68766F]">
                    {l.city}, {l.province} · {l.consultationMode}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                    l.verificationStatus === 'approved'
                      ? 'text-[#075B43]'
                      : l.verificationStatus === 'pending'
                      ? 'text-amber-700'
                      : 'text-red-700'
                  }`}
                >
                  {l.verificationStatus === 'approved' ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                  <span>Verification: {l.verificationStatus}</span>
                </span>
              </div>

              <p className="text-xs text-[#17231F] leading-relaxed">{l.bio || 'No biography supplied yet.'}</p>

              <div className="text-xs text-[#68766F] tabular-nums">
                Practice Areas: {l.practiceAreas.join(', ')} · Languages: {l.languages.join(', ')}
                {l.experienceYears ? ` · ${l.experienceYears} yrs` : ''}
                {l.barCouncilNo ? ` · Bar Ref: ${l.barCouncilNo}` : ''}
              </div>
              {l.verificationEvidence && (
                <div className="text-[11px] text-[#075B43] bg-[#FAFDFB] border border-[#EDF1EF] rounded px-2.5 py-1">
                  Credential Note: {l.verificationEvidence}
                </div>
              )}

              <div className="pt-2 border-t border-[#EDF1EF] flex items-center justify-between">
                <span className="text-[11px] text-[#68766F]">
                  {l.isDemo ? 'Demo Sample Profile' : 'Registered Advocate'}
                </span>
                <button
                  type="button"
                  onClick={() => openModal(l)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B43] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55]"
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>Request Consultation</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Citizen's Sent Requests */}
      {requests.length > 0 && (
        <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#17231F]">Your Consultation Requests</h3>
          <div className="divide-y divide-[#EDF1EF]">
            {requests.map((r) => (
              <div key={r.id} className="py-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#17231F]">{r.lawyerName} — {r.caseTitle}</span>
                  <span className="font-medium text-[#075B43]">Status: {r.status}</span>
                </div>
                <div className="text-[#68766F] tabular-nums">
                  Consented {r.sharedDocIds.length} doc(s), {r.sharedDraftIds.length} draft(s) on {new Date(r.consentTimestamp).toLocaleDateString()}
                </div>
                {r.lawyerNotes && (
                  <div className="rounded bg-[#FAFDFB] border border-[#EDF1EF] p-2.5 text-[#17231F]">
                    <strong>Lawyer Opinion:</strong> {r.lawyerNotes}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Consent-Based Sharing Modal */}
      {targetLawyer && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitRequest}
            className="w-full max-w-lg rounded-xl bg-white border border-[#D4DDD8] p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto aagahi-scroll"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#EDF1EF] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#17231F]">
                  Request Review — {targetLawyer.fullName}
                </h3>
                <p className="text-xs text-[#68766F]">
                  Verification status: <strong>{targetLawyer.verificationStatus}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setTargetLawyer(null)} className="text-[#68766F] hover:text-[#17231F]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#17231F]">Select Case to Share</label>
              <select
                value={selectedCaseId}
                onChange={(e) => setSelectedCaseId(e.target.value)}
                className="w-full rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
              >
                <option value="new">+ Create New Consultation Case (Automatic)</option>
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>

            {docs.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#17231F]">Select Specific Documents to Share</label>
                <div className="max-h-32 overflow-y-auto space-y-1 border border-[#EDF1EF] rounded-lg p-2">
                  {docs.map((d) => (
                    <label key={d.id} className="flex items-center gap-2 text-xs text-[#17231F]">
                      <input
                        type="checkbox"
                        checked={selectedDocIds.includes(d.id)}
                        onChange={(e) =>
                          setSelectedDocIds((prev) =>
                            e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                          )
                        }
                      />
                      <span className="truncate">{d.originalName}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {drafts.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#17231F]">Select Drafts to Share (Optional)</label>
                <div className="max-h-28 overflow-y-auto space-y-1 border border-[#EDF1EF] rounded-lg p-2">
                  {drafts.map((dr) => (
                    <label key={dr.id} className="flex items-center gap-2 text-xs text-[#17231F]">
                      <input
                        type="checkbox"
                        checked={selectedDraftIds.includes(dr.id)}
                        onChange={(e) =>
                          setSelectedDraftIds((prev) =>
                            e.target.checked ? [...prev, dr.id] : prev.filter((id) => id !== dr.id)
                          )
                        }
                      />
                      <span className="truncate">{dr.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <textarea
              rows={2}
              value={citizenNote}
              onChange={(e) => setCitizenNote(e.target.value)}
              placeholder="Write a brief note explaining what you want the lawyer to review..."
              className="w-full rounded-lg border border-[#D4DDD8] p-2.5 text-xs"
            />

            <label className="flex items-start gap-2 rounded-lg border border-[#BCE0CA] bg-[#EAF5EF] p-3 text-xs text-[#075B43]">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong>Explicit Consent:</strong> I understand I am voluntarily sharing the selected case summary, documents, and drafts with {targetLawyer.fullName} for consultation review.
              </span>
            </label>

            {errMsg && (
              <div className="text-xs text-red-700 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{errMsg}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTargetLawyer(null)}
                className="rounded-lg border border-[#D4DDD8] px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Confirm Consent &amp; Send</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function RightsAwarenessView({
  language,
  onNavigate,
}: {
  language: LanguageMode;
  onNavigate: (section: NavSection) => void;
}) {
  const isUrdu = language === 'ur';
  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6">
        <h2 className="text-xl font-bold text-[#17231F]">
          {isUrdu ? 'شہری حقوق اور آگاہی مرکز' : 'Citizen Rights & Legal Awareness Centre'}
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-[#68766F]">
          Calm, verified educational guides to help Pakistani citizens understand notices, provincial tenancy differences, cyber fraud prevention, and lawyer preparation.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {RIGHTS_ARTICLES.map((art) => (
          <article key={art.id} className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="text-xs text-[#68766F] tabular-nums">
                {art.topic} · {art.jurisdiction} · Reviewed {art.lastReviewed}
              </div>
              <h3 className={`text-base font-bold text-[#075B43] ${isUrdu ? 'font-urdu' : ''}`}>
                {isUrdu ? art.titleUr : art.title}
              </h3>
              <p className={`text-sm text-[#17231F] leading-relaxed ${isUrdu ? 'font-urdu-ui' : ''}`}>
                {isUrdu ? art.summaryUr : art.summary}
              </p>
              <ul className="space-y-1.5 pt-1 text-xs text-[#68766F]">
                {art.keyTakeaways.map((k, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <BookOpen className="h-3.5 w-3.5 text-[#0B7A55] shrink-0 mt-0.5" />
                    <span>{k}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-[#EDF1EF] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#68766F] truncate">Source: {art.sourceRef}</span>
              <button
                type="button"
                onClick={() => onNavigate(art.linkedModule)}
                className="inline-flex items-center gap-1 font-semibold text-[#075B43] hover:underline shrink-0"
              >
                <span>Open Tool</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
