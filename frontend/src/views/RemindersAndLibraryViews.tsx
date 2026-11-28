import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Plus,
  FileText,
  Download,
  Trash2,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch, getAuthToken, resolveApiUrl } from '../lib/api';
import { NavSection, ReminderItem, UploadedDocument } from '../types';

export function RemindersView() {
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dateType, setDateType] = useState<ReminderItem['dateType']>('User-created reminder');
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReminders = async () => {
    try {
      const res = await apiFetch<{ reminders: ReminderItem[] }>('/api/reminders');
      setReminders(res.reminders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reminders.');
    }
  };

  useEffect(() => {
    loadReminders();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!confirmedCheck) {
      setError('Please confirm that you verified this date before scheduling a reminder.');
      return;
    }
    try {
      await apiFetch('/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          dueDate,
          dateType,
          sourceLabel: 'User-entered & confirmed date',
          userConfirmed: true,
        }),
      });
      setTitle('');
      setDueDate('');
      setConfirmedCheck(false);
      loadReminders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create reminder.');
    }
  };

  const updateReminder = async (id: string, patch: Record<string, unknown>) => {
    setError(null);
    try {
      await apiFetch(`/api/reminders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      loadReminders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update reminder.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#17231F]">Smart Deadlines, Tasks &amp; Confirmed Reminders</h2>
          <p className="mt-1 text-xs sm:text-sm text-[#68766F]">
            AAGAHI never schedules an AI-inferred legal deadline without your explicit confirmation. In-app reminders are tracked here; external SMS/email alerts are not claimed unless configured.
          </p>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Reminder description (e.g. Confirm receipt date or submit Domicile file)"
            className="md:col-span-5 rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
          />
          <input
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="md:col-span-3 rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
          />
          <select
            value={dateType}
            onChange={(e) => setDateType(e.target.value as ReminderItem['dateType'])}
            className="md:col-span-2 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
          >
            <option>User-created reminder</option>
            <option>Document date</option>
            <option>Hearing date</option>
            <option>Application deadline</option>
            <option>Response period</option>
            <option>Appointment</option>
            <option>Payment date</option>
          </select>
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55]"
          >
            <Plus className="h-4 w-4" />
            <span>Schedule</span>
          </button>
          <label className="md:col-span-12 flex items-center gap-2 text-xs text-[#17231F]">
            <input
              type="checkbox"
              checked={confirmedCheck}
              onChange={(e) => setConfirmedCheck(e.target.checked)}
              className="rounded border-[#D4DDD8]"
            />
            <span>I have checked and confirmed this date personally.</span>
          </label>
        </form>
        {error && <div className="text-xs text-red-700">{error}</div>}
      </section>

      <section className="rounded-xl border border-[#E1E7E4] bg-white divide-y divide-[#EDF1EF]">
        {reminders.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#68766F]">No reminders scheduled yet.</div>
        ) : (
          reminders.map((r) => (
            <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <Calendar className="h-4 w-4 text-[#075B43] mt-1 shrink-0" />
                <div>
                  <div className={`text-sm font-semibold ${r.status === 'completed' ? 'line-through text-[#68766F]' : 'text-[#17231F]'}`}>
                    {r.title}
                  </div>
                  <div className="mt-0.5 text-xs text-[#68766F] tabular-nums">
                    Date: <strong className="text-[#17231F]">{r.dueDate}</strong> · {r.dateType} · Source: {r.sourceLabel}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    {r.userConfirmed ? (
                      <span className="text-[#075B43] font-medium">User Confirmed</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                        <AlertTriangle className="h-3 w-3" />
                        AI-Detected — Needs Your Confirmation
                      </span>
                    )}
                    <span>·</span>
                    <span>Status: {r.status}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!r.userConfirmed && (
                  <button
                    type="button"
                    onClick={() => updateReminder(r.id, { userConfirmed: true, status: 'upcoming' })}
                    className="rounded-lg border border-[#0B7A55] bg-[#EAF5EF] px-3 py-1.5 text-xs font-semibold text-[#075B43]"
                  >
                    Confirm Date
                  </button>
                )}
                {r.status !== 'completed' && r.status !== 'cancelled' && (
                  <>
                    <button
                      type="button"
                      onClick={() => updateReminder(r.id, { status: 'completed' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs hover:bg-[#F6F8F7]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#0B7A55]" />
                      <span>Complete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateReminder(r.id, { status: 'cancelled' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs text-[#68766F] hover:text-red-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Cancel</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export function DocumentLibraryView({
  onNavigate,
}: {
  onNavigate: (section: NavSection, caseId?: string, docId?: string) => void;
}) {
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [search, setSearch] = useState('');
  const [folder, setFolder] = useState('All');
  const [error, setError] = useState<string | null>(null);

  const loadDocs = async () => {
    try {
      const res = await apiFetch<{ documents: UploadedDocument[] }>('/api/documents');
      setDocs(res.documents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load document library.');
    }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleDownload = async (doc: UploadedDocument) => {
    setError(null);
    try {
      const token = getAuthToken();
      const res = await fetch(resolveApiUrl(`/api/documents/${doc.id}/download`), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        setError('Unable to download this document.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalName;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Unable to download this document.');
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/api/documents/${id}`, { method: 'DELETE' });
      loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete document.');
    }
  };

  const folders = ['All', ...Array.from(new Set(docs.map((d) => d.folder)))];
  const filtered = docs.filter((d) => {
    const fOk = folder === 'All' || d.folder === folder;
    const qOk = !search.trim() || (d.originalName + ' ' + d.docType).toLowerCase().includes(search.toLowerCase());
    return fOk && qOk;
  });

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#17231F]">My Private Document Library</h2>
            <p className="text-xs sm:text-sm text-[#68766F]">
              Documents are private by default and only shared with a lawyer when you grant explicit consent.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('documents-intel')}
            className="rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55]"
          >
            + Upload &amp; Analyze
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {folders.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFolder(f)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  folder === f ? 'bg-[#075B43] text-white' : 'bg-[#F6F8F7] text-[#68766F] border border-[#E1E7E4]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="relative sm:w-64">
            <Search className="h-4 w-4 text-[#68766F] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or type..."
              className="w-full rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] pl-9 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>
        {error && <div className="text-xs text-red-700">{error}</div>}
      </section>

      <section className="rounded-xl border border-[#E1E7E4] bg-white divide-y divide-[#EDF1EF]">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#68766F]">No documents match your filter.</div>
        ) : (
          filtered.map((doc) => (
            <div key={doc.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <FileText className="h-4 w-4 text-[#075B43] mt-1 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#17231F]">{doc.originalName}</div>
                  <div className="text-xs text-[#68766F] tabular-nums">
                    {doc.docType} · Folder: {doc.folder} · OCR: {doc.ocrConfidence} · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB · {new Date(doc.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('documents-intel', undefined, doc.id)}
                  className="rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs font-medium text-[#075B43] hover:bg-[#EAF5EF]"
                >
                  View Explanation
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(doc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs hover:bg-[#F6F8F7]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(doc.id)}
                  aria-label="Delete document"
                  className="rounded-lg border border-[#D4DDD8] p-1.5 text-[#68766F] hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
