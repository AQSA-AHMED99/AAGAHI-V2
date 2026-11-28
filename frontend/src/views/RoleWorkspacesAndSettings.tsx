import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Shield,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { PAKISTAN_JURISDICTIONS } from '../lib/i18n';
import { LanguageMode, LawyerProfile, ReportedContent, UserAccount, AuditLogEntry } from '../types';

export function LawyerWorkspaceView() {
  const [profile, setProfile] = useState<LawyerProfile | null>(null);
  const [requests, setRequests] = useState<Array<Record<string, unknown>>>([]);
  const [barCouncilNo, setBarCouncilNo] = useState('');
  const [province, setProvince] = useState('Punjab');
  const [city, setCity] = useState('');
  const [consultationMode, setConsultationMode] = useState('Online & In-Person');
  const [experienceYears, setExperienceYears] = useState('');
  const [verificationEvidence, setVerificationEvidence] = useState('');
  const [bio, setBio] = useState('');
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setError(null);
    try {
      const [pRes, cRes] = await Promise.all([
        apiFetch<{ profile: LawyerProfile | null }>('/api/lawyers/my-profile'),
        apiFetch<{ requests: Array<Record<string, unknown>> }>('/api/consultations'),
      ]);
      setProfile(pRes.profile);
      if (pRes.profile) {
        setBarCouncilNo(pRes.profile.barCouncilNo);
        setProvince(pRes.profile.province || 'Punjab');
        setCity(pRes.profile.city);
        setConsultationMode(pRes.profile.consultationMode || 'Online & In-Person');
        setExperienceYears(pRes.profile.experienceYears ? String(pRes.profile.experienceYears) : '');
        setVerificationEvidence(pRes.profile.verificationEvidence || '');
        setBio(pRes.profile.bio);
      }
      setRequests(cRes.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load lawyer workspace.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      const res = await apiFetch<{ verificationStatus: string }>('/api/lawyers/my-profile', {
        method: 'PUT',
        body: JSON.stringify({
          barCouncilNo,
          province,
          city,
          consultationMode,
          experienceYears: experienceYears ? Number(experienceYears) : null,
          practiceAreas: profile?.practiceAreas || ['Civil Matters'],
          languages: profile?.languages || ['Urdu', 'English'],
          verificationEvidence,
          bio,
        }),
      });
      setMsg(`Profile updated. Verification status: ${res.verificationStatus}`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save lawyer profile.');
    }
  };

  const respondRequest = async (id: string, status: 'accepted' | 'declined' | 'completed') => {
    setError(null);
    try {
      await apiFetch(`/api/consultations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, lawyerNotes: noteInputs[id] || '' }),
      });
      setMsg(`Consultation marked ${status}.`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update consultation request.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF1EF] pb-3">
          <div>
            <h2 className="text-xl font-bold text-[#17231F]">Lawyer Professional Workspace</h2>
            <p className="text-xs text-[#68766F]">
              Review citizen-consented case summaries, documents, and drafts. AI summaries remain distinct from your professional opinion.
            </p>
          </div>
          {profile && (
            <span
              className={`text-xs font-semibold ${
                profile.verificationStatus === 'approved' ? 'text-[#075B43]' : 'text-amber-700'
              }`}
            >
              Verification Status: {profile.verificationStatus.toUpperCase()}
            </span>
          )}
        </div>

        {profile && (
          <form onSubmit={saveProfile} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={barCouncilNo}
              onChange={(e) => setBarCouncilNo(e.target.value)}
              placeholder="Bar Council License / Roll No."
              className="md:col-span-3 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            />
            <select
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className="md:col-span-2 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            >
              {PAKISTAN_JURISDICTIONS.map((j) => (
                <option key={j} value={j}>{j}</option>
              ))}
            </select>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="md:col-span-2 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={consultationMode}
              onChange={(e) => setConsultationMode(e.target.value)}
              placeholder="Consultation Mode"
              className="md:col-span-3 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            />
            <input
              type="number"
              min="0"
              max="70"
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              placeholder="Years Exp."
              className="md:col-span-2 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Practice bio"
              className="md:col-span-5 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={verificationEvidence}
              onChange={(e) => setVerificationEvidence(e.target.value)}
              placeholder="Verification evidence (Bar card ref, chamber address, High Court year)"
              className="md:col-span-5 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="md:col-span-2 rounded-lg bg-[#075B43] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55]"
            >
              Update Profile
            </button>
          </form>
        )}
        {msg && <div className="text-xs text-[#075B43]">{msg}</div>}
        {error && <div className="text-xs text-red-700">{error}</div>}
      </section>

      <section className="space-y-4">
        <h3 className="text-base font-semibold text-[#17231F]">
          Client Consultation Requests ({requests.length})
        </h3>
        {requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D4DDD8] bg-white p-6 text-center text-xs text-[#68766F]">
            No citizen consultation requests assigned yet.
          </div>
        ) : (
          requests.map((r) => {
            const id = String(r.id);
            const sharedDocs = (r.sharedDocs as Array<Record<string, unknown>>) || [];
            const sharedDrafts = (r.sharedDrafts as Array<Record<string, unknown>>) || [];
            return (
              <div key={id} className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EDF1EF] pb-3">
                  <div>
                    <div className="text-base font-bold text-[#17231F]">{String(r.caseTitle)}</div>
                    <div className="text-xs text-[#68766F]">
                      Client: {String(r.citizenName)} · Jurisdiction: {String(r.jurisdiction)} · Request Status: <strong>{String(r.status)}</strong>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3.5">
                    <div className="font-semibold text-[#075B43] mb-1">Citizen-Confirmed Facts &amp; Note</div>
                    <p className="text-[#17231F]">{String(r.userConfirmedSummary || r.caseDescription)}</p>
                    {Boolean(r.citizenNote) && <p className="mt-2 text-[#68766F]">Note: {String(r.citizenNote)}</p>}
                  </div>
                  <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3.5">
                    <div className="font-semibold text-[#68766F] mb-1">AI Preliminary Summary (For Reference Only)</div>
                    <p className="text-[#17231F] whitespace-pre-wrap">{String(r.aiSummary || 'None')}</p>
                  </div>
                </div>

                {(sharedDocs.length > 0 || sharedDrafts.length > 0) && (
                  <div className="text-xs space-y-1 text-[#17231F]">
                    <div><strong>Shared Documents ({sharedDocs.length}):</strong> {sharedDocs.map((d) => String(d.original_name)).join(', ') || 'None'}</div>
                    <div><strong>Shared Drafts ({sharedDrafts.length}):</strong> {sharedDrafts.map((d) => String(d.title)).join(', ') || 'None'}</div>
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-[#EDF1EF]">
                  <textarea
                    rows={2}
                    value={noteInputs[id] ?? String(r.lawyerNotes || '')}
                    onChange={(e) => setNoteInputs((prev) => ({ ...prev, [id]: e.target.value }))}
                    placeholder="Add your professional legal review comments, missing facts requested, or draft edits..."
                    className="w-full rounded-lg border border-[#D4DDD8] p-2.5 text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => respondRequest(id, 'accepted')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#075B43] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Accept &amp; Save Review Note</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => respondRequest(id, 'completed')}
                      className="rounded-lg border border-[#D4DDD8] px-3.5 py-1.5 text-xs font-medium"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={() => respondRequest(id, 'declined')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-3.5 py-1.5 text-xs text-red-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

interface AdminSourceRow {
  id: string;
  title: string;
  issuingAuthority: string;
  officialUrl: string;
  jurisdiction: string;
  topic: string;
  reviewStatus: string;
  lastCheckedDate: string;
  active: boolean;
}

interface AdminServiceRow {
  id: string;
  title: string;
  category: string;
  jurisdiction: string;
  district: string;
  authority: string;
  officialUrl: string;
  lastCheckedDate: string;
  sourceStatus: string;
  active: boolean;
}

export function AdminWorkspaceView() {
  const [overview, setOverview] = useState<{
    lawyers: Array<{
      id: string;
      fullName: string;
      barCouncilNo: string;
      city: string;
      province: string;
      verificationStatus: string;
      verificationEvidence?: string;
      isDemo: boolean;
    }>;
    sources: AdminSourceRow[];
    services: AdminServiceRow[];
    reports: ReportedContent[];
    logs: AuditLogEntry[];
    users: Array<{ id: string; email: string; name: string; role: string }>;
    impact?: {
      real: Array<{ eventName: string; count: number }>;
      demo: Array<{ eventName: string; count: number }>;
    };
  } | null>(null);
  const [newSrcTitle, setNewSrcTitle] = useState('');
  const [newSrcUrl, setNewSrcUrl] = useState('');
  const [newSrcJurisdiction, setNewSrcJurisdiction] = useState('Federal');
  const [newSrcTopic, setNewSrcTopic] = useState('Legislation');
  const [newSrcSummary, setNewSrcSummary] = useState('');
  const [newSrcContent, setNewSrcContent] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAdmin = async () => {
    setError(null);
    try {
      const res = await apiFetch<typeof overview>('/api/admin/overview');
      setOverview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Admin Console.');
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const verifyLawyer = async (id: string, status: string) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/lawyers/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setStatusMsg(`Lawyer verification status updated to ${status}.`);
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update lawyer status.');
    }
  };

  const addSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSrcTitle || !newSrcUrl) return;
    setError(null);
    try {
      const res = await apiFetch<{ chunksIndexed?: number }>('/api/admin/sources', {
        method: 'POST',
        body: JSON.stringify({
          title: newSrcTitle,
          officialUrl: newSrcUrl,
          jurisdiction: newSrcJurisdiction,
          topic: newSrcTopic,
          summary: newSrcSummary,
          documentContent: newSrcContent,
          reviewStatus: 'under_review',
        }),
      });
      setNewSrcTitle('');
      setNewSrcUrl('');
      setNewSrcSummary('');
      setNewSrcContent('');
      setStatusMsg(`Legal source added and indexed (${res.chunksIndexed || 1} RAG chunk(s)) for steward review.`);
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add legal source.');
    }
  };

  const updateSourceStatus = async (id: string, reviewStatus: string) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/sources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewStatus }),
      });
      setStatusMsg(`Source review status set to ${reviewStatus}.`);
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update source.');
    }
  };

  const updateServiceStatus = async (id: string, patch: { sourceStatus?: string; active?: boolean }) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/services/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setStatusMsg('Government service record updated.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update government service.');
    }
  };

  const resolveReport = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'resolved', adminNotes: 'Reviewed by Knowledge Steward' }),
      });
      setStatusMsg('Content report marked resolved.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve report.');
    }
  };

  if (error && !overview) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-xs text-red-800">
        {error}
      </div>
    );
  }
  if (!overview) return <div className="text-xs text-[#68766F] p-6">Loading Admin Console...</div>;

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6">
        <h2 className="text-xl font-bold text-[#17231F] flex items-center gap-2">
          <Shield className="h-5 w-5 text-[#075B43]" />
          <span>Admin &amp; Legal Knowledge Steward Console</span>
        </h2>
        <p className="mt-1 text-xs text-[#68766F]">
          Manage lawyer bar-credential verification, legal source approvals, government service verification, reported inaccuracies, and security audit logs.
        </p>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3">
            <div className="text-xl font-bold tabular-nums text-[#075B43]">{overview.users.length}</div>
            <div className="text-[#68766F]">Registered Accounts</div>
          </div>
          <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3">
            <div className="text-xl font-bold tabular-nums text-[#075B43]">{overview.lawyers.length}</div>
            <div className="text-[#68766F]">Lawyer Profiles</div>
          </div>
          <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3">
            <div className="text-xl font-bold tabular-nums text-[#075B43]">{overview.sources.length}</div>
            <div className="text-[#68766F]">Legal Sources</div>
          </div>
          <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3">
            <div className="text-xl font-bold tabular-nums text-[#075B43]">{overview.services.length}</div>
            <div className="text-[#68766F]">Gov Services</div>
          </div>
          <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3">
            <div className="text-xl font-bold tabular-nums text-amber-700">{overview.reports.filter((r) => r.status === 'open').length}</div>
            <div className="text-[#68766F]">Open Content Reports</div>
          </div>
        </div>
        {overview.impact && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-[#D4DDD8] bg-[#FAFDFB] p-3">
              <div className="text-xs font-semibold text-[#075B43]">Real Usage Impact</div>
              {overview.impact.real.length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {overview.impact.real.map((item) => (
                    <span key={item.eventName} className="rounded-md border border-[#E1E7E4] bg-white px-2 py-1 text-[11px] text-[#68766F]">
                      {item.eventName.replaceAll('_', ' ')}: <strong className="text-[#17231F]">{item.count}</strong>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-[#68766F]">No real usage events recorded yet.</p>
              )}
            </div>
            <div className="rounded-lg border border-[#D8C38B] bg-[#FFFDF7] p-3">
              <div className="text-xs font-semibold text-[#98782F]">Synthetic Demo Activity</div>
              {overview.impact.demo.length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {overview.impact.demo.map((item) => (
                    <span key={item.eventName} className="rounded-md border border-[#E7DDBF] bg-white px-2 py-1 text-[11px] text-[#68766F]">
                      {item.eventName.replaceAll('_', ' ')}: <strong className="text-[#17231F]">{item.count}</strong>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-[#68766F]">No demo activity recorded yet.</p>
              )}
            </div>
          </div>
        )}
        {statusMsg && <div className="mt-3 text-xs text-[#075B43]">{statusMsg}</div>}
        {error && <div className="mt-3 text-xs text-red-700">{error}</div>}
      </section>

      {/* Lawyer Verification Queue */}
      <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#17231F]">Lawyer Verification Queue</h3>
        <div className="divide-y divide-[#EDF1EF]">
          {overview.lawyers.map((l) => (
            <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-[#17231F]">{l.fullName}</div>
                <div className="text-[#68766F]">
                  {l.city}, {l.province} · Bar Ref: {l.barCouncilNo || 'Missing'} · Current: <strong>{l.verificationStatus}</strong>
                </div>
                {l.verificationEvidence && (
                  <div className="text-[11px] text-[#075B43]">Evidence: {l.verificationEvidence}</div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => verifyLawyer(l.id, 'approved')}
                  className="rounded border border-[#075B43] bg-[#EAF5EF] px-2.5 py-1 font-semibold text-[#075B43]"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => verifyLawyer(l.id, 'rejected')}
                  className="rounded border border-red-200 px-2.5 py-1 text-red-700"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Legal Source Ingestion & Approval */}
      <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#17231F]">Legal Knowledge Source Catalogue</h3>
        <form onSubmit={addSource} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={newSrcTitle}
            onChange={(e) => setNewSrcTitle(e.target.value)}
            placeholder="Official Statute / Notification Title"
            className="md:col-span-4 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          />
          <input
            type="url"
            required
            value={newSrcUrl}
            onChange={(e) => setNewSrcUrl(e.target.value)}
            placeholder="https://pakistancode.gov.pk/..."
            className="md:col-span-3 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          />
          <select
            value={newSrcJurisdiction}
            onChange={(e) => setNewSrcJurisdiction(e.target.value)}
            className="md:col-span-2 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          >
            {PAKISTAN_JURISDICTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
          <input
            type="text"
            value={newSrcTopic}
            onChange={(e) => setNewSrcTopic(e.target.value)}
            placeholder="Topic (e.g. Tenancy)"
            className="md:col-span-3 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={newSrcSummary}
            onChange={(e) => setNewSrcSummary(e.target.value)}
            placeholder="Short statutory summary"
            className="md:col-span-10 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          />
          <button type="submit" className="md:col-span-2 rounded-lg bg-[#075B43] px-3 py-2 text-xs font-semibold text-white">
            Add &amp; Index
          </button>
          <textarea
            rows={2}
            value={newSrcContent}
            onChange={(e) => setNewSrcContent(e.target.value)}
            placeholder="Optional statutory sections / text (one provision per line for RAG section chunking, e.g. 'Section 15: ...')"
            className="md:col-span-12 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          />
        </form>

        <div className="divide-y divide-[#EDF1EF] max-h-64 overflow-y-auto aagahi-scroll">
          {overview.sources.map((s) => (
            <div key={s.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-[#17231F]">{s.title}</div>
                <div className="text-[#68766F] tabular-nums">
                  {s.jurisdiction} · Status: {s.reviewStatus} · Checked: {s.lastCheckedDate}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateSourceStatus(s.id, 'official')}
                  className="rounded border border-[#D4DDD8] px-2 py-1 text-[11px] hover:bg-[#EAF5EF]"
                >
                  Official
                </button>
                <button
                  type="button"
                  onClick={() => updateSourceStatus(s.id, 'under_review')}
                  className="rounded border border-[#D4DDD8] px-2 py-1 text-[11px] hover:bg-amber-50"
                >
                  Under Review
                </button>
                <button
                  type="button"
                  onClick={() => updateSourceStatus(s.id, 'not_verified')}
                  className="rounded border border-[#D4DDD8] px-2 py-1 text-[11px] hover:bg-gray-50"
                >
                  Unverified
                </button>
                <button
                  type="button"
                  onClick={() => updateSourceStatus(s.id, 'superseded')}
                  className="rounded border border-red-200 px-2 py-1 text-[11px] text-red-700 hover:bg-red-50"
                >
                  Superseded
                </button>
                <a href={s.officialUrl} target="_blank" rel="noreferrer" className="text-[#075B43]">
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Government Services Verification Management */}
      <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#17231F]">Government Services Verification Catalogue</h3>
        <div className="divide-y divide-[#EDF1EF] max-h-60 overflow-y-auto aagahi-scroll">
          {overview.services.map((sv) => (
            <div key={sv.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-[#17231F]">{sv.title}</div>
                <div className="text-[#68766F] tabular-nums">
                  {sv.authority} · {sv.district} · Status: {sv.sourceStatus} · Checked: {sv.lastCheckedDate}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateServiceStatus(sv.id, { sourceStatus: 'Official Portal Verified', active: true })}
                  className="rounded border border-[#D4DDD8] px-2 py-1 text-[11px] hover:bg-[#EAF5EF]"
                >
                  Verify Today
                </button>
                <button
                  type="button"
                  onClick={() => updateServiceStatus(sv.id, { active: !sv.active })}
                  className="rounded border border-[#D4DDD8] px-2 py-1 text-[11px] hover:bg-[#F6F8F7]"
                >
                  {sv.active ? 'Disable' : 'Enable'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Reported Issues & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#17231F]">Reported Content &amp; Quality Checks</h3>
          {overview.reports.length === 0 ? (
            <p className="text-xs text-[#68766F]">No citizen reports submitted.</p>
          ) : (
            overview.reports.map((rep) => (
              <div key={rep.id} className="rounded-lg border border-[#EDF1EF] p-3 text-xs flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#17231F]">{rep.reason}</div>
                  <div className="text-[#68766F]">{rep.module} · Status: {rep.status}</div>
                </div>
                {rep.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => resolveReport(rep.id)}
                    className="rounded bg-[#075B43] px-2.5 py-1 text-white font-semibold"
                  >
                    Resolve
                  </button>
                )}
              </div>
            ))
          )}
        </section>

        <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-3 max-h-72 overflow-y-auto aagahi-scroll">
          <h3 className="text-sm font-semibold text-[#17231F]">Security &amp; Consent Audit Log</h3>
          {overview.logs.map((log) => (
            <div key={log.id} className="text-xs border-b border-[#EDF1EF] pb-2 last:border-b-0">
              <div className="font-medium text-[#17231F]">{log.action} ({log.actorRole})</div>
              <div className="text-[#68766F] tabular-nums">
                {log.targetType}: {log.targetId} · {log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

export function SettingsAndAuthView({
  user,
  language,
  largeText,
  onToggleLargeText,
  onLanguageChange,
  onProfileUpdated,
  onAuthSuccess,
  onLogout,
}: {
  user: UserAccount;
  language: LanguageMode;
  largeText: boolean;
  onToggleLargeText: () => void;
  onLanguageChange: (lang: LanguageMode) => void;
  onProfileUpdated: (user: UserAccount) => void;
  onAuthSuccess: (token: string, user: UserAccount) => void;
  onLogout: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [province, setProvince] = useState(user.province);
  const [city, setCity] = useState(user.city);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // Switch to Functional Account / Register / Admin Claim
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'admin'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regRole, setRegRole] = useState<'citizen' | 'lawyer'>('citizen');
  const [barNo, setBarNo] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminStatus, setAdminStatus] = useState<{ adminClaimed: boolean; envPasscodeConfigured: boolean } | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [regOtpStep, setRegOtpStep] = useState(false);
  const [regOtpCode, setRegOtpCode] = useState('');
  const [regDevOtpNotice, setRegDevOtpNotice] = useState<string | null>(null);
  const [regOtpLoading, setRegOtpLoading] = useState(false);

  useEffect(() => {
    setName(user.name);
    setProvince(user.province);
    setCity(user.city);
  }, [user.id, user.name, user.province, user.city]);

  useEffect(() => {
    apiFetch<{ adminClaimed: boolean; envPasscodeConfigured: boolean }>('/api/auth/admin-status')
      .then(setAdminStatus)
      .catch(() => {});
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    setSavedMsg(null);
    try {
      const res = await apiFetch<{ user: UserAccount }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, province, city, preferredLanguage: language }),
      });
      onProfileUpdated(res.user);
      setSavedMsg('Profile preferences updated.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to save profile preferences.');
    }
  };

  const switchDemoRole = async (role: 'citizen' | 'lawyer' | 'admin') => {
    setProfileErr(null);
    try {
      const res = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to switch demo role.');
    }
  };

  const resetDemo = async () => {
    setProfileErr(null);
    setSavedMsg(null);
    try {
      const res = await apiFetch<{ token: string; user: UserAccount }>('/api/demo/reset', {
        method: 'POST',
      });
      onAuthSuccess(res.token, res.user);
      setSavedMsg('Demo dataset reset to clean initial scenarios.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to reset demo data.');
    }
  };

  const handleFunctionalAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr(null);
    setRegDevOtpNotice(null);
    try {
      if (authTab === 'login') {
        const res = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthSuccess(res.token, res.user);
      } else if (authTab === 'register') {
        if (!regOtpStep) {
          setRegOtpLoading(true);
          const res = await apiFetch<{ ok: boolean; message: string; devOtp?: string }>('/api/auth/request-otp', {
            method: 'POST',
            body: JSON.stringify({
              email,
              name: regName,
              password,
              role: regRole,
              province,
              city,
              preferredLanguage: language,
              barCouncilNo: barNo,
            }),
          });
          setRegOtpStep(true);
          if (res.devOtp) {
            setRegDevOtpNotice(`Dev Mode: Verification OTP is ${res.devOtp}`);
          }
        } else {
          setRegOtpLoading(true);
          const res = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/verify-otp', {
            method: 'POST',
            body: JSON.stringify({ email, otpCode: regOtpCode.trim() }),
          });
          onAuthSuccess(res.token, res.user);
        }
      } else {
        const res = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/claim-admin', {
          method: 'POST',
          body: JSON.stringify({
            email,
            name: regName || 'Platform Administrator',
            password,
            passcode: adminPasscode,
          }),
        });
        onAuthSuccess(res.token, res.user);
      }
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setRegOtpLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Language & Accessibility */}
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6 space-y-5">
        <h2 className="text-xl font-bold text-[#17231F]">Profile, Language &amp; Accessibility</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form onSubmit={saveProfile} className="space-y-3">
            <h3 className="text-sm font-semibold text-[#075B43]">Account Details ({user.role})</h3>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
              >
                {PAKISTAN_JURISDICTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
              />
            </div>
            <button type="submit" className="rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white">
              Save Profile
            </button>
            {savedMsg && <p className="text-xs text-[#075B43]">{savedMsg}</p>}
            {profileErr && <p className="text-xs text-red-700">{profileErr}</p>}
          </form>

          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#075B43] mb-2">Interface &amp; Response Language</h3>
              <div className="inline-flex items-center gap-1 rounded-lg bg-[#F6F8F7] p-1 border border-[#E1E7E4]">
                {([
                  { id: 'en', label: 'English' },
                  { id: 'ur', label: 'اردو (RTL)' },
                  { id: 'roman', label: 'Roman Urdu' },
                ] as const).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onLanguageChange(l.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                      language === l.id ? 'bg-white text-[#075B43] shadow-sm' : 'text-[#68766F]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#075B43] mb-2">Accessibility Options</h3>
              <label className="flex items-center gap-2.5 text-xs text-[#17231F]">
                <input type="checkbox" checked={largeText} onChange={onToggleLargeText} />
                <span>Large readable font size across all screens</span>
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Demo Mode Controls */}
      <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#17231F]">Demo Mode Role Explorer</h3>
            <p className="text-xs text-[#68766F]">
              Explore synthetic Citizen, Lawyer, and Admin demo workspaces cleanly isolated from real accounts.
            </p>
          </div>
          {user.isDemo && (
            <button
              type="button"
              onClick={resetDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs font-medium text-[#17231F] hover:bg-[#F6F8F7]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reset Demo Data</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => switchDemoRole('citizen')}
            className="rounded-lg border border-[#075B43] bg-[#EAF5EF] px-4 py-2 text-xs font-semibold text-[#075B43]"
          >
            Enter Demo Citizen
          </button>
          <button
            type="button"
            onClick={() => switchDemoRole('lawyer')}
            className="rounded-lg border border-[#D4DDD8] bg-white px-4 py-2 text-xs font-semibold text-[#17231F] hover:bg-[#F6F8F7]"
          >
            Enter Demo Lawyer
          </button>
          <button
            type="button"
            onClick={() => switchDemoRole('admin')}
            className="rounded-lg border border-[#D4DDD8] bg-white px-4 py-2 text-xs font-semibold text-[#17231F] hover:bg-[#F6F8F7]"
          >
            Enter Demo Admin
          </button>
        </div>
      </section>

      {/* Functional Mode: Real Account Sign-In / Registration / First-Run Admin Claim */}
      <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1EF] pb-3">
          <div>
            <h3 className="text-base font-semibold text-[#17231F] flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#075B43]" />
              <span>Functional Mode — Real Account Authentication</span>
            </h3>
            <p className="text-xs text-[#68766F]">
              Register or sign in with your own real private workspace stored in SQLite.
            </p>
          </div>
          {!user.isDemo && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onLogout}
                className="rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs font-medium text-[#17231F] hover:bg-[#F6F8F7]"
              >
                Sign Out
              </button>
              {confirmDeleteAccount ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch('/api/auth/account', { method: 'DELETE' });
                        onLogout();
                      } catch (err) {
                        setAuthErr(err instanceof Error ? err.message : 'Unable to delete account.');
                      }
                    }}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Confirm Permanent Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAccount(false)}
                    className="rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs text-[#68766F]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAccount(true)}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  Delete My Account
                </button>
              )}
            </div>
          )}
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#F6F8F7] p-1 border border-[#E1E7E4]">
          {(['register', 'login', 'admin'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setAuthTab(t);
                setAuthErr(null);
                setRegOtpStep(false);
                setRegOtpCode('');
                setRegDevOtpNotice(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                authTab === t ? 'bg-white text-[#075B43] shadow-sm' : 'text-[#68766F]'
              }`}
            >
              {t === 'register' ? 'Register Account' : t === 'login' ? 'Sign In' : 'Claim Real Admin'}
            </button>
          ))}
        </div>

        {authTab === 'register' && regOtpStep ? (
          <form onSubmit={handleFunctionalAuth} className="space-y-3 max-w-md">
            <div className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] p-3 text-xs text-[#52645C]">
              We sent a 6-digit verification code to <strong>{email}</strong>. Enter it below to complete registration.
            </div>
            <input
              type="text"
              required
              autoFocus
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              value={regOtpCode}
              onChange={(e) => setRegOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full text-center text-xl tracking-[0.3em] font-mono rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm focus:border-[#075B43] outline-none"
            />
            {regDevOtpNotice && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                {regDevOtpNotice}
              </div>
            )}
            {authErr && <div className="text-xs text-red-700">{authErr}</div>}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={regOtpLoading || regOtpCode.length < 6}
                className="rounded-lg bg-[#075B43] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55] disabled:opacity-50"
              >
                {regOtpLoading ? 'Verifying...' : 'Verify & Complete'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegOtpStep(false);
                  setRegOtpCode('');
                  setAuthErr(null);
                }}
                className="text-xs text-[#52645C] hover:underline px-2 py-1"
              >
                Edit Details
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleFunctionalAuth} className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
          {(authTab === 'register' || authTab === 'admin') && (
            <input
              type="text"
              required
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder={authTab === 'admin' ? 'Administrator Name' : 'Full Name'}
              className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            />
          )}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6-8 chars)"
            className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          />
          {authTab === 'register' && (
            <>
              <select
                value={regRole}
                onChange={(e) => setRegRole(e.target.value as 'citizen' | 'lawyer')}
                className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
              >
                <option value="citizen">Citizen Account</option>
                <option value="lawyer">Lawyer Account (Verification Pending)</option>
              </select>
              {regRole === 'lawyer' && (
                <input
                  type="text"
                  value={barNo}
                  onChange={(e) => setBarNo(e.target.value)}
                  placeholder="Bar Council License No. (for Admin verification)"
                  className="sm:col-span-2 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
                />
              )}
            </>
          )}
          {authTab === 'admin' && adminStatus?.envPasscodeConfigured && (
            <input
              type="password"
              required
              value={adminPasscode}
              onChange={(e) => setAdminPasscode(e.target.value)}
              placeholder="Server ADMIN_BOOTSTRAP_PASSCODE"
              className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
            />
          )}
          {authTab === 'admin' && !adminStatus?.envPasscodeConfigured && !adminStatus?.adminClaimed && (
            <div className="sm:col-span-2 text-xs text-[#075B43] bg-[#EAF5EF] border border-[#BCE0CA] rounded-lg p-3">
              No extra secret is set yet — you can claim the first real Administrator account right here (one-time lock), or optionally add <strong>ADMIN_BOOTSTRAP_PASSCODE</strong> in Settings &gt; Secrets.
            </div>
          )}
          {authTab === 'admin' && adminStatus?.adminClaimed && !adminStatus.envPasscodeConfigured && (
            <div className="sm:col-span-2 text-xs text-amber-700 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>A real Admin account is already claimed. Use Sign In tab or configure ADMIN_BOOTSTRAP_PASSCODE in Settings &gt; Secrets.</span>
            </div>
          )}
          {authErr && <div className="sm:col-span-2 text-xs text-red-700">{authErr}</div>}
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-[#075B43] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55]"
            >
              {authTab === 'register' ? 'Create Real Account' : authTab === 'login' ? 'Sign In' : 'Claim Administrator'}
            </button>
          </div>
        </form>
        )}
      </section>
    </div>
  );
}
