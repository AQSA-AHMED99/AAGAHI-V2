import React, { useEffect, useState } from 'react';
import {
  FileEdit,
  Save,
  Copy,
  Download,
  Printer,
  History,
  AlertTriangle,
  CheckSquare,
  Loader2,
  Scale,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { PAKISTAN_JURISDICTIONS } from '../lib/i18n';
import { DraftItem, DraftVersion, LanguageMode, LegalCase, NavSection } from '../types';

const DRAFT_TYPES = [
  'Preliminary legal notice response',
  'Consumer 15-day prior notice',
  'Police 22-A petition draft',
  'Labour grievance notice',
  'RTI / Ombudsman complaint application',
  'FBR show-cause notice reply',
  'Complaint application',
  'Government application',
  'Formal letter',
  'Clarification request',
  'Information request',
  'Lawyer consultation brief',
  'Chronology of events',
  'Follow-up letter',
];

export function DraftsView({
  language,
  initialSelectedDraftId,
  onNavigate,
}: {
  language: LanguageMode;
  initialSelectedDraftId?: string | null;
  onNavigate: (section: NavSection) => void;
}) {
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [cases, setCases] = useState<LegalCase[]>([]);
  const [selected, setSelected] = useState<DraftItem | null>(null);
  const [versions, setVersions] = useState<DraftVersion[]>([]);

  // Generator fields
  const [draftType, setDraftType] = useState(DRAFT_TYPES[0]);
  const [draftLang, setDraftLang] = useState<LanguageMode>(language);
  const [caseId, setCaseId] = useState('');
  const [jurisdiction, setJurisdiction] = useState('Punjab');
  const [facts, setFacts] = useState('');
  const [generating, setGenerating] = useState(false);

  // Editor state
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editStatus, setEditStatus] = useState<DraftItem['status']>('draft');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectDraft = async (dr: DraftItem) => {
    setSelected(dr);
    setEditTitle(dr.title);
    setEditContent(dr.content);
    setEditStatus(dr.status);
    setStatusMsg(null);
    try {
      const vRes = await apiFetch<{ versions: DraftVersion[] }>(`/api/drafts/${dr.id}/versions`);
      setVersions(vRes.versions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load draft revisions.');
    }
  };

  const loadAll = async (preferredId?: string | null) => {
    try {
      const [dRes, cRes] = await Promise.all([
        apiFetch<{ drafts: DraftItem[] }>('/api/drafts'),
        apiFetch<{ cases: LegalCase[] }>('/api/cases'),
      ]);
      setDrafts(dRes.drafts);
      setCases(cRes.cases);
      const targetId = preferredId || selected?.id;
      if (targetId) {
        const found = dRes.drafts.find((d) => d.id === targetId);
        if (found) {
          await selectDraft(found);
          return;
        }
      }
      if (dRes.drafts.length > 0) {
        await selectDraft(dRes.drafts[0]);
      } else {
        setSelected(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load drafts.');
    }
  };

  useEffect(() => {
    loadAll(initialSelectedDraftId);
  }, [initialSelectedDraftId]);

  useEffect(() => {
    setDraftLang(language);
  }, [language]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facts.trim()) return;
    setError(null);
    setGenerating(true);
    try {
      const res = await apiFetch<{ draft: DraftItem }>('/api/drafts/generate', {
        method: 'POST',
        body: JSON.stringify({
          draftType,
          language: draftLang,
          facts: facts.trim(),
          caseId: caseId || undefined,
          jurisdiction,
        }),
      });
      setDrafts((prev) => [res.draft, ...prev]);
      await selectDraft(res.draft);
      setFacts('');
      setStatusMsg('Preliminary draft generated. Replace any placeholders before sending.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate draft.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/drafts/${selected.id}`, {
        method: 'PUT',
        body: JSON.stringify({ title: editTitle, content: editContent, status: editStatus }),
      });
      setStatusMsg('Saved new draft revision.');
      await loadAll(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save draft revision.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDraft = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/api/drafts/${id}`, { method: 'DELETE' });
      setStatusMsg('Draft deleted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete draft.');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(editContent);
      setStatusMsg('Copied draft text to clipboard.');
    } catch {
      setError('Clipboard permission unavailable in this browser frame. Use Download instead.');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([`${editTitle}\n\n${editContent}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${editTitle.replace(/[^a-zA-Z0-9_-]/g, '_') || 'aagahi_draft'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Preliminary Disclaimer */}
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-900">
        <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <strong className="font-semibold">AI-generated preliminary draft — review before use.</strong>
          <p className="mt-0.5">
            AAGAHI never automatically sends notices, files court pleadings, or submits government complaints. Replace all bracketed placeholders and verify facts or consult a lawyer before sending.
          </p>
        </div>
      </div>

      {/* Generator Form */}
      <form onSubmit={handleGenerate} className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#17231F]">AI Legal Draft Generator</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={draftType}
            onChange={(e) => setDraftType(e.target.value)}
            className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs font-medium"
          >
            {DRAFT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select
            value={draftLang}
            onChange={(e) => setDraftLang(e.target.value as LanguageMode)}
            className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs font-medium"
          >
            <option value="en">English</option>
            <option value="ur">Urdu (اردو)</option>
            <option value="roman">Roman Urdu</option>
          </select>
          <select
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value)}
            className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs font-medium"
          >
            {PAKISTAN_JURISDICTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
          <select
            value={caseId}
            onChange={(e) => setCaseId(e.target.value)}
            className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-2 text-xs font-medium"
          >
            <option value="">Standalone Draft (Optional Case)</option>
            {cases.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>

        <textarea
          rows={3}
          required
          value={facts}
          onChange={(e) => setFacts(e.target.value)}
          placeholder="Enter only verified facts (who sent what, dates, amounts paid, receipt details, and what you want to request or clarify)..."
          className="w-full rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] p-3 text-sm focus:bg-white focus:border-[#0B7A55]"
        />

        {error && <div className="text-xs text-red-700">{error}</div>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={generating || !facts.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#075B43] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B7A55] disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileEdit className="h-4 w-4" />}
            <span>{generating ? 'Preparing Preliminary Draft...' : 'Generate Preliminary Draft'}</span>
          </button>
        </div>
      </form>

      {/* Drafts List + Side-by-Side Editor & Review Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-3 rounded-xl border border-[#E1E7E4] bg-white divide-y divide-[#EDF1EF] max-h-[600px] overflow-y-auto aagahi-scroll">
          {drafts.length === 0 ? (
            <div className="p-5 text-xs text-[#68766F]">No drafts created yet.</div>
          ) : (
            drafts.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => selectDraft(d)}
                className={`w-full text-start p-3.5 transition-colors ${
                  selected?.id === d.id ? 'bg-[#EAF5EF]' : 'hover:bg-[#FAFDFB]'
                }`}
              >
                <div className="text-xs font-semibold text-[#17231F] truncate">{d.title}</div>
                <div className="mt-0.5 text-[11px] text-[#68766F] truncate">{d.draftType}</div>
              </button>
            ))
          )}
        </aside>

        {selected && (
          <section className="lg:col-span-9 grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-8 rounded-xl border border-[#E1E7E4] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1EF] pb-3">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="text-base font-bold text-[#17231F] flex-1 min-w-[200px] border-b border-transparent focus:border-[#0B7A55] outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as DraftItem['status'])}
                    className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-2.5 py-1.5 text-xs font-medium text-[#17231F]"
                  >
                    <option value="draft">Draft</option>
                    <option value="ready_for_review">Ready for Review</option>
                    <option value="lawyer_reviewed">Lawyer Reviewed</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B43] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Revision'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs hover:bg-[#F6F8F7]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs hover:bg-[#F6F8F7]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs hover:bg-[#F6F8F7]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDraft(selected.id)}
                    aria-label="Delete draft"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs text-[#68766F] hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {statusMsg && <div className="text-xs text-[#075B43]">{statusMsg}</div>}

              <textarea
                rows={18}
                dir={selected.language === 'ur' ? 'rtl' : 'ltr'}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className={`w-full rounded-lg border border-[#D4DDD8] bg-[#FAFDFB] p-4 text-sm text-[#17231F] leading-relaxed aagahi-scroll focus:bg-white ${
                  selected.language === 'ur' ? 'font-urdu-ui' : ''
                }`}
              />
            </div>

            <div className="xl:col-span-4 space-y-4">
              {/* Highlighted Placeholders */}
              <div className="rounded-xl border border-[#E1E7E4] bg-white p-4 space-y-2.5">
                <h4 className="text-xs font-semibold text-amber-800">Uncertain / Placeholder Items</h4>
                {selected.uncertainHighlights.length === 0 ? (
                  <p className="text-xs text-[#68766F]">No uncertain placeholders flagged.</p>
                ) : (
                  <ul className="list-disc ps-4 text-xs text-[#17231F] space-y-1">
                    {selected.uncertainHighlights.map((h, i) => <li key={i}>{h}</li>)}
                  </ul>
                )}
              </div>

              {/* Review Checklist */}
              <div className="rounded-xl border border-[#E1E7E4] bg-white p-4 space-y-2.5">
                <h4 className="text-xs font-semibold text-[#075B43]">Pre-Use Review Checklist</h4>
                <ul className="space-y-1.5 text-xs text-[#17231F]">
                  {selected.reviewChecklist.map((c, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckSquare className="h-3.5 w-3.5 text-[#0B7A55] shrink-0 mt-0.5" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => onNavigate('lawyers')}
                  className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#075B43] bg-[#EAF5EF] px-3 py-2 text-xs font-semibold text-[#075B43] hover:bg-[#D7ECE0]"
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>Request Lawyer Review</span>
                </button>
              </div>

              {/* Version History */}
              <div className="rounded-xl border border-[#E1E7E4] bg-white p-4 space-y-2 max-h-56 overflow-y-auto aagahi-scroll">
                <h4 className="text-xs font-semibold text-[#17231F] flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-[#075B43]" />
                  <span>Revision History ({versions.length})</span>
                </h4>
                {versions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setEditContent(v.content)}
                    className="w-full text-start rounded border border-[#EDF1EF] px-2.5 py-1.5 text-[11px] hover:bg-[#F6F8F7]"
                  >
                    Version {v.versionNum} · {new Date(v.createdAt).toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
