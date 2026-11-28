import React, { useEffect, useState } from 'react';
import {
  Plus,
  Briefcase,
  CheckCircle2,
  Clock,
  FileText,
  FileEdit,
  Scale,
  History,
  Trash2,
  BookmarkCheck,
  Download,
} from 'lucide-react';
import { apiFetch, recordImpact } from '../lib/api';
import { PAKISTAN_JURISDICTIONS } from '../lib/i18n';
import { CaseStatus, LegalCase, NavSection, SavedResearchItem, UploadedDocument } from '../types';

const CASE_STATUSES: CaseStatus[] = [
  'New',
  'Information Needed',
  'Under Review',
  'Action Required',
  'Waiting for External Response',
  'In Progress',
  'Resolved',
  'Closed',
];

const WORKSPACE_TABS = [
  'Overview',
  'Documents',
  'Timeline',
  'Tasks',
  'AI Insights',
  'Drafts',
  'Lawyer Collaboration',
  'Activity History',
] as const;

type WorkspaceTab = (typeof WORKSPACE_TABS)[number];

interface CaseDetailPayload {
  caseItem: LegalCase;
  events: Array<{
    id: string;
    event_type: string;
    title: string;
    details: string;
    event_date: string;
    document_id?: string | null;
    document_name?: string | null;
    evidence_ref?: string;
    created_at: string;
  }>;
  tasks: Array<{ id: string; title: string; due_date: string | null; priority: string; status: string }>;
  documents: Array<{ id: string; original_name: string; doc_type: string; ocr_confidence: string; created_at: string }>;
  drafts: Array<{ id: string; title: string; draft_type: string; status: string; updated_at: string }>;
  consultations: Array<{ id: string; lawyer_name: string; lawyer_verification_status: string; status: string; lawyer_notes: string; created_at: string }>;
  savedResearch?: SavedResearchItem[];
}

export function CasesView({
  initialSelectedCaseId,
  onNavigate,
}: {
  initialSelectedCaseId: string | null;
  onNavigate: (section: NavSection, caseId?: string, docId?: string, draftId?: string) => void;
}) {
  const [cases, setCases] = useState<LegalCase[]>([]);
  const [allDocs, setAllDocs] = useState<UploadedDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedCaseId);
  const [detail, setDetail] = useState<CaseDetailPayload | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('Overview');
  const [showNewForm, setShowNewForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // New Case Form
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Legal notice');
  const [newJurisdiction, setNewJurisdiction] = useState('Punjab');
  const [newLocation, setNewLocation] = useState('');
  const [newDesc, setNewDesc] = useState('');

  // Inline Additions
  const [noteText, setNoteText] = useState('');
  const [eventDocId, setEventDocId] = useState('');
  const [eventEvidenceRef, setEventEvidenceRef] = useState('');
  const [eventDateInput, setEventDateInput] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [summaryEdit, setSummaryEdit] = useState('');
  const [linkDocId, setLinkDocId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportingBrief, setExportingBrief] = useState(false);

  const loadCases = async () => {
    try {
      const [res, docsRes] = await Promise.all([
        apiFetch<{ cases: LegalCase[] }>('/api/cases'),
        apiFetch<{ documents: UploadedDocument[] }>('/api/documents'),
      ]);
      setCases(res.cases);
      setAllDocs(docsRes.documents);
      if (initialSelectedCaseId && res.cases.some((c) => c.id === initialSelectedCaseId)) {
        setSelectedId(initialSelectedCaseId);
      } else if (!selectedId && res.cases.length > 0) {
        setSelectedId(res.cases[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load cases.');
    }
  };

  const loadDetail = async (id: string) => {
    try {
      const res = await apiFetch<CaseDetailPayload>(`/api/cases/${id}`);
      setDetail(res);
      setSummaryEdit(res.caseItem.userConfirmedSummary || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load case details.');
    }
  };

  useEffect(() => {
    loadCases();
  }, [initialSelectedCaseId]);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    }
  }, [selectedId]);

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDesc.trim()) return;
    setError(null);
    try {
      const res = await apiFetch<{ id: string }>('/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory,
          jurisdiction: newJurisdiction,
          location: newLocation.trim(),
          description: newDesc.trim(),
        }),
      });
      setNewTitle('');
      setNewDesc('');
      setShowNewForm(false);
      setStatusMsg('Case workspace created.');
      await loadCases();
      setSelectedId(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create case.');
    }
  };

  const handleStatusChange = async (nextStatus: CaseStatus) => {
    if (!detail) return;
    setError(null);
    try {
      await apiFetch(`/api/cases/${detail.caseItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setStatusMsg(`Case status updated to ${nextStatus}.`);
      loadCases();
      loadDetail(detail.caseItem.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update case status.');
    }
  };

  const handleSaveConfirmedSummary = async () => {
    if (!detail) return;
    setError(null);
    try {
      await apiFetch(`/api/cases/${detail.caseItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ userConfirmedSummary: summaryEdit }),
      });
      setStatusMsg('User-confirmed facts summary saved.');
      loadDetail(detail.caseItem.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save confirmed facts.');
    }
  };

  const handleGenerateCaseBrief = async () => {
    if (!detail) return;
    setExportingBrief(true);
    setError(null);
    try {
      const { jsPDF } = await import('jspdf');
      const c = detail.caseItem;
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
      const pageWidth = 210;
      const left = 16;
      const right = 194;
      let y = 18;

      const writeHeading = (text: string) => {
        if (y > 260) {
          pdf.addPage();
          y = 18;
        }
        pdf.setTextColor(7, 91, 67);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(12);
        pdf.text(text, left, y);
        y += 7;
      };

      const writeText = (text: string, size = 9.5) => {
        pdf.setTextColor(23, 35, 31);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(size);
        const lines = pdf.splitTextToSize(text || 'Not provided', right - left) as string[];
        for (const line of lines) {
          if (y > 270) {
            pdf.addPage();
            y = 18;
          }
          pdf.text(line, left, y);
          y += 5;
        }
        y += 2;
      };

      pdf.setFillColor(7, 91, 67);
      pdf.rect(0, 0, pageWidth, 11, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text('AAGAHI  |  LAWYER-READY CASE BRIEF', left, 7);
      y = 20;

      pdf.setTextColor(23, 35, 31);
      pdf.setFontSize(17);
      pdf.text(c.title, left, y);
      y += 8;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(104, 118, 111);
      pdf.text(`${c.category}  |  ${c.jurisdiction}${c.location ? `  |  ${c.location}` : ''}`, left, y);
      y += 6;
      pdf.text(`Generated: ${new Date().toLocaleString()}  |  Status: ${c.status}`, left, y);
      y += 9;

      writeHeading('1. Citizen-Confirmed Facts');
      writeText(c.userConfirmedSummary || c.description);

      writeHeading('2. Problem Summary');
      writeText(c.description);

      writeHeading('3. Parties');
      writeText(
        c.parties.length
          ? c.parties.join('\n')
          : 'No parties have been confirmed.',
      );

      writeHeading('4. Timeline and Evidence');
      if (detail.events.length) {
        detail.events.forEach((event) => {
          writeText(`${event.event_date}: ${event.title}\n${event.details}${event.document_name ? `\nDocument: ${event.document_name}` : ''}${event.evidence_ref ? `\nReference: ${event.evidence_ref}` : ''}`);
        });
      } else {
        writeText('No timeline evidence has been added.');
      }

      writeHeading('5. Supporting Documents');
      if (detail.documents.length) {
        detail.documents.forEach((doc) => writeText(`${doc.original_name} - ${doc.doc_type} - OCR confidence: ${doc.ocr_confidence}`));
      } else {
        writeText('No supporting documents are linked.');
      }

      writeHeading('6. Potentially Relevant Legal Information');
      if (detail.savedResearch?.length) {
        detail.savedResearch.forEach((item) => {
          writeText(`Question: ${item.question}\nJurisdiction: ${item.jurisdiction}`);
          item.citations.forEach((citation) => {
            writeText(`${citation.title || 'Legal source'}${citation.sectionOrArticle ? ` - ${citation.sectionOrArticle}` : ''}${citation.sourceUrl ? `\n${citation.sourceUrl}` : ''}`);
          });
        });
      } else {
        writeText('No saved legal research has been linked to this matter.');
      }

      writeHeading('7. Tasks and Open Questions');
      if (detail.tasks.length) {
        detail.tasks.forEach((task) => {
          writeText(`- [${task.status}] ${task.title}${task.due_date ? ` (Due: ${task.due_date})` : ''}`);
        });
      } else {
        writeText('No tasks have been recorded.');
      }
      writeText('Unresolved or unconfirmed matters must be checked against the original documents and verified legal sources.');

      writeHeading('8. AI-Generated Preliminary Observations');
      writeText(c.aiSummary || 'No AI summary is saved for this matter.');

      writeHeading('9. Questions for the Lawyer');
      writeText('1. Which facts, deadlines, and documents should be confirmed before action?\n2. What is the safest preliminary response or procedure in this jurisdiction?\n3. Which professional filing or evidence requirements apply?\n4. Are there any imminent deadlines or urgent protection steps?');

      writeHeading('10. Important Disclaimer');
      writeText('This document was prepared for professional review by AAGAHI. It is not a court filing, formal legal opinion, government submission, or guaranteed legal advice. AI observations and extracted text may contain errors. All facts, statutory references, deadlines, and official sources should be independently verified.');

      const pageCount = pdf.getNumberOfPages();
      for (let page = 1; page <= pageCount; page += 1) {
        pdf.setPage(page);
        pdf.setDrawColor(212, 221, 216);
        pdf.line(left, 283, right, 283);
        pdf.setTextColor(104, 118, 111);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.text(`AAGAHI - Confidential citizen matter`, left, 288);
        pdf.text(`Page ${page} of ${pageCount}`, right, 288, { align: 'right' });
      }

      pdf.save(`${c.title.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 80) || 'AAGAHI_Case_Brief'}_Brief.pdf`);
      recordImpact('case_brief_generated', 'cases', { jurisdiction: c.jurisdiction, isDemo: c.isDemo });
      setStatusMsg('Lawyer-ready PDF brief downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate the case brief.');
    } finally {
      setExportingBrief(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !noteText.trim()) return;
    setError(null);
    try {
      await apiFetch(`/api/cases/${detail.caseItem.id}/events`, {
        method: 'POST',
        body: JSON.stringify({
          eventType: eventDocId || eventEvidenceRef ? 'evidence_note' : 'note',
          title: eventEvidenceRef ? `Evidence: ${eventEvidenceRef.slice(0, 50)}` : 'Citizen Case Note',
          details: noteText.trim(),
          eventDate: eventDateInput || undefined,
          documentId: eventDocId || undefined,
          evidenceRef: eventEvidenceRef.trim(),
        }),
      });
      setNoteText('');
      setEventDocId('');
      setEventEvidenceRef('');
      setEventDateInput('');
      setStatusMsg('Timeline / evidence entry added.');
      loadDetail(detail.caseItem.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add timeline event.');
    }
  };

  const handleDeleteCase = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/api/cases/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setDetail(null);
      setSelectedId(null);
      setStatusMsg('Case deleted.');
      await loadCases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete case.');
    }
  };

  const handleLinkDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !linkDocId) return;
    setError(null);
    try {
      await apiFetch(`/api/cases/${detail.caseItem.id}/link-document`, {
        method: 'POST',
        body: JSON.stringify({ documentId: linkDocId }),
      });
      setLinkDocId('');
      setStatusMsg('Document linked to case.');
      loadCases();
      loadDetail(detail.caseItem.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to link document.');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !taskTitle.trim()) return;
    setError(null);
    try {
      await apiFetch(`/api/cases/${detail.caseItem.id}/tasks`, {
        method: 'POST',
        body: JSON.stringify({ title: taskTitle.trim(), dueDate: taskDue || null, priority: 'medium' }),
      });
      setTaskTitle('');
      setTaskDue('');
      setStatusMsg('Task added to case.');
      loadDetail(detail.caseItem.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add task.');
    }
  };

  const toggleTask = async (taskId: string, current: string) => {
    if (!detail) return;
    setError(null);
    try {
      await apiFetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: current === 'completed' ? 'pending' : 'completed' }),
      });
      if (current !== 'completed') {
        recordImpact('task_completed', 'cases', { jurisdiction: detail.caseItem.jurisdiction });
      }
      loadDetail(detail.caseItem.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#17231F]">My Case Manager</h2>
          <p className="text-xs sm:text-sm text-[#68766F]">
            Personal matter workspace — organize documents, confirmed facts, timelines, tasks, and lawyer reviews.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm(!showNewForm)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55]"
        >
          <Plus className="h-4 w-4" />
          <span>Create New Case</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-[#BCE0CA] bg-[#EAF5EF] p-3 text-xs text-[#075B43]">{statusMsg}</div>
      )}

      {showNewForm && (
        <form onSubmit={handleCreateCase} className="rounded-xl border border-[#D4DDD8] bg-white p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#075B43]">Create Personal Case Workspace</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Case title (e.g. Property Sale Agreement Review)"
              className="sm:col-span-2 rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
            >
              <option>Legal notice</option>
              <option>Property matter</option>
              <option>Family matter</option>
              <option>Government application</option>
              <option>Complaint</option>
              <option>Legal dispute</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={newJurisdiction}
              onChange={(e) => setNewJurisdiction(e.target.value)}
              className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
            >
              {PAKISTAN_JURISDICTIONS.map((j) => (
                <option key={j} value={j}>{j}</option>
              ))}
            </select>
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="City / District (e.g. Rawalpindi)"
              className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
            />
          </div>
          <textarea
            required
            rows={3}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Describe what happened and what you need to prepare..."
            className="w-full rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg border border-[#D4DDD8] px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white"
            >
              Create Case
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Case List */}
        <aside className="lg:col-span-4 rounded-xl border border-[#E1E7E4] bg-white divide-y divide-[#EDF1EF] max-h-[660px] overflow-y-auto aagahi-scroll">
          {cases.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#68766F] space-y-2">
              <Briefcase className="h-6 w-6 mx-auto text-[#68766F]" />
              <p>No cases yet. Click "Create New Case" or save one from Ask AAGAHI / Document Intelligence.</p>
            </div>
          ) : (
            cases.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-start p-4 transition-colors ${
                  selectedId === c.id ? 'bg-[#EAF5EF]' : 'hover:bg-[#FAFDFB]'
                }`}
              >
                <div className="text-sm font-semibold text-[#17231F]">{c.title}</div>
                <div className="mt-1 text-xs text-[#68766F]">
                  {c.category} · {c.jurisdiction}
                </div>
                <div className="mt-1 text-[11px] font-medium text-[#075B43]">
                  Status: {c.status}
                </div>
              </button>
            ))
          )}
        </aside>

        {/* 8-Tab Case Workspace */}
        {detail && (
          <section className="lg:col-span-8 rounded-xl border border-[#E1E7E4] bg-white overflow-hidden">
            <div className="p-5 border-b border-[#EDF1EF] flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#68766F]">
                  {detail.caseItem.category} · {detail.caseItem.jurisdiction} · {detail.caseItem.location || 'Pakistan'}
                </div>
                <h3 className="mt-1 text-lg font-bold text-[#17231F]">{detail.caseItem.title}</h3>
                <p className="mt-1 text-[11px] text-[#68766F]">
                  Private citizen matter workspace (not an official court filing unless verified by you).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateCaseBrief}
                  disabled={exportingBrief}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B43] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B7A55] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{exportingBrief ? 'Generating...' : 'Download Case Brief PDF'}</span>
                </button>
                <select
                  value={detail.caseItem.status}
                  onChange={(e) => handleStatusChange(e.target.value as CaseStatus)}
                  className="rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-3 py-1.5 text-xs font-semibold text-[#075B43]"
                >
                  {CASE_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                {confirmDeleteId === detail.caseItem.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDeleteCase(detail.caseItem.id)}
                      className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs text-[#68766F]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(detail.caseItem.id)}
                    aria-label="Delete case"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs text-[#68766F] hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>

            {/* Horizontal Scrollable Tabs */}
            <div className="border-b border-[#EDF1EF] px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-[#FAFDFB]">
              {WORKSPACE_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === tab
                      ? 'bg-[#075B43] text-white'
                      : 'text-[#68766F] hover:text-[#17231F] hover:bg-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="p-5 space-y-5">
              {activeTab === 'Overview' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold text-[#68766F] mb-1">Matter Description</h4>
                    <p className="text-sm text-[#17231F] leading-relaxed">{detail.caseItem.description}</p>
                  </div>
                  {detail.caseItem.parties.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-[#68766F] mb-1">Involved Parties</h4>
                      <ul className="list-disc ps-5 text-xs text-[#17231F] space-y-0.5">
                        {detail.caseItem.parties.map((p, i) => <li key={i}>{p}</li>)}
                      </ul>
                    </div>
                  )}
                  <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4 space-y-2">
                    <h4 className="text-xs font-semibold text-[#075B43]">
                      User-Confirmed Facts Summary (Editable)
                    </h4>
                    <textarea
                      rows={3}
                      value={summaryEdit}
                      onChange={(e) => setSummaryEdit(e.target.value)}
                      placeholder="Write confirmed facts (dates paid, receipt numbers, exact timeline)..."
                      className="w-full rounded-lg border border-[#D4DDD8] bg-white p-2.5 text-xs text-[#17231F]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveConfirmedSummary}
                      className="rounded-lg bg-[#075B43] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      Save Confirmed Facts
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'Documents' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[#17231F]">Linked Documents</h4>
                    <button
                      type="button"
                      onClick={() => onNavigate('documents-intel')}
                      className="text-xs font-medium text-[#075B43] hover:underline"
                    >
                      + Upload &amp; Analyze New Document
                    </button>
                  </div>
                  {allDocs.some((d) => d.caseId !== detail.caseItem.id) && (
                    <form onSubmit={handleLinkDocument} className="flex flex-wrap gap-2">
                      <select
                        value={linkDocId}
                        onChange={(e) => setLinkDocId(e.target.value)}
                        className="flex-1 min-w-[200px] rounded-lg border border-[#D4DDD8] px-3 py-1.5 text-xs"
                      >
                        <option value="">Attach an existing document from My Documents...</option>
                        {allDocs
                          .filter((d) => d.caseId !== detail.caseItem.id)
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.originalName} ({d.docType})
                            </option>
                          ))}
                      </select>
                      <button
                        type="submit"
                        disabled={!linkDocId}
                        className="rounded-lg bg-[#075B43] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Link Document
                      </button>
                    </form>
                  )}
                  {detail.documents.length === 0 ? (
                    <p className="text-xs text-[#68766F]">No documents linked to this case yet.</p>
                  ) : (
                    detail.documents.map((d) => (
                      <div key={d.id} className="flex items-center justify-between rounded-lg border border-[#EDF1EF] p-3 text-xs">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-[#075B43]" />
                          <div>
                            <div className="font-semibold text-[#17231F]">{d.original_name}</div>
                            <div className="text-[#68766F]">{d.doc_type} · OCR: {d.ocr_confidence}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('documents-intel', undefined, d.id)}
                          className="text-[#075B43] hover:underline"
                        >
                          Open
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {(activeTab === 'Timeline' || activeTab === 'Activity History') && (
                <div className="space-y-4">
                  <form onSubmit={handleAddNote} className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="Add a factual note, incident, or evidence log entry..."
                        className="flex-1 min-w-[220px] rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="date"
                        value={eventDateInput}
                        onChange={(e) => setEventDateInput(e.target.value)}
                        className="rounded-lg border border-[#D4DDD8] bg-white px-2.5 py-2 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={eventDocId}
                        onChange={(e) => setEventDocId(e.target.value)}
                        className="flex-1 min-w-[180px] rounded-lg border border-[#D4DDD8] bg-white px-3 py-1.5 text-xs"
                      >
                        <option value="">Optional: Link document as evidence...</option>
                        {allDocs.map((d) => (
                          <option key={d.id} value={d.id}>{d.originalName}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={eventEvidenceRef}
                        onChange={(e) => setEventEvidenceRef(e.target.value)}
                        placeholder="Evidence ref (e.g. Receipt #44, Page 2)"
                        className="flex-1 min-w-[180px] rounded-lg border border-[#D4DDD8] bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#075B43] px-4 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                      >
                        Add Event
                      </button>
                    </div>
                  </form>
                  <div className="space-y-2.5">
                    {detail.events.map((ev) => (
                      <div key={ev.id} className="flex items-start gap-3 rounded-lg border border-[#EDF1EF] p-3 text-xs">
                        <History className="h-4 w-4 text-[#075B43] shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="font-semibold text-[#17231F]">
                            {ev.title} <span className="font-normal text-[#68766F] tabular-nums">· {ev.event_date}</span>
                          </div>
                          {ev.details && <p className="text-[#68766F]">{ev.details}</p>}
                          {(ev.document_name || ev.evidence_ref) && (
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#075B43]">
                              {ev.document_name && <span>Document: {ev.document_name}</span>}
                              {ev.evidence_ref && <span>Ref: {ev.evidence_ref}</span>}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'Tasks' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddTask} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="New action task..."
                      className="flex-1 min-w-[200px] rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
                    />
                    <input
                      type="date"
                      value={taskDue}
                      onChange={(e) => setTaskDue(e.target.value)}
                      className="rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Add Task
                    </button>
                  </form>
                  <div className="space-y-2">
                    {detail.tasks.length === 0 ? (
                      <p className="text-xs text-[#68766F]">No tasks yet.</p>
                    ) : (
                      detail.tasks.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleTask(t.id, t.status)}
                          className="w-full text-start flex items-center justify-between rounded-lg border border-[#EDF1EF] p-3 text-xs hover:bg-[#FAFDFB]"
                        >
                          <span className="flex items-center gap-2">
                            <CheckCircle2 className={`h-4 w-4 ${t.status === 'completed' ? 'text-[#0B7A55]' : 'text-[#9AA8A1]'}`} />
                            <span className={t.status === 'completed' ? 'line-through text-[#68766F]' : 'font-medium text-[#17231F]'}>
                              {t.title}
                            </span>
                          </span>
                          <span className="text-[#68766F] tabular-nums">{t.due_date || 'No due date'}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'AI Insights' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4 space-y-2 text-xs">
                    <div className="font-semibold text-[#075B43]">AI Preliminary Case Summary (Separated from Confirmed Facts)</div>
                    <p className="text-[#17231F] whitespace-pre-wrap leading-relaxed">
                      {detail.caseItem.aiSummary || 'No AI summary generated yet. Analyze a document or consult Ask AAGAHI to populate insights.'}
                    </p>
                  </div>

                  {detail.savedResearch && detail.savedResearch.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-semibold text-[#17231F] flex items-center gap-1.5">
                        <BookmarkCheck className="h-3.5 w-3.5 text-[#075B43]" />
                        <span>Linked Verified Legal Research ({detail.savedResearch.length})</span>
                      </h4>
                      {detail.savedResearch.map((sr) => (
                        <div key={sr.id} className="rounded-lg border border-[#E1E7E4] p-3.5 text-xs space-y-1">
                          <div className="font-semibold text-[#17231F]">{sr.question}</div>
                          <div className="text-[#68766F]">
                            {sr.jurisdiction} · {String(sr.answer?.applicableProvision || '')}
                          </div>
                          <p className="text-[#17231F]">{String(sr.answer?.shortAnswer || '')}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'Drafts' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-[#17231F]">Linked Drafts</h4>
                    <button
                      type="button"
                      onClick={() => onNavigate('drafts')}
                      className="text-xs font-medium text-[#075B43] hover:underline"
                    >
                      Open Draft Generator
                    </button>
                  </div>
                  {detail.drafts.length === 0 ? (
                    <p className="text-xs text-[#68766F]">No drafts attached to this case yet.</p>
                  ) : (
                    detail.drafts.map((dr) => (
                      <div key={dr.id} className="flex items-center justify-between rounded-lg border border-[#EDF1EF] p-3 text-xs">
                        <div className="flex items-center gap-2">
                          <FileEdit className="h-4 w-4 text-[#075B43]" />
                          <div>
                            <div className="font-semibold text-[#17231F]">{dr.title}</div>
                            <div className="text-[#68766F]">{dr.draft_type} · {dr.status}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('drafts', undefined, undefined, dr.id)}
                          className="text-[#075B43] hover:underline"
                        >
                          Edit
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'Lawyer Collaboration' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-[#17231F]">Lawyer Consultations &amp; Review</h4>
                    <button
                      type="button"
                      onClick={() => onNavigate('lawyers')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B43] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Scale className="h-3.5 w-3.5" />
                      <span>Request Lawyer Review</span>
                    </button>
                  </div>
                  {detail.consultations.length === 0 ? (
                    <p className="text-xs text-[#68766F]">
                      You have not shared this case with any lawyer yet. Information is only shared when you explicitly grant consent.
                    </p>
                  ) : (
                    detail.consultations.map((con) => (
                      <div key={con.id} className="rounded-lg border border-[#E1E7E4] p-3.5 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#17231F]">{con.lawyer_name}</span>
                          <span className="text-[#075B43] font-medium">
                            Request: {con.status} · Lawyer Verification: {con.lawyer_verification_status}
                          </span>
                        </div>
                        {con.lawyer_notes ? (
                          <div className="rounded bg-[#FAFDFB] border border-[#EDF1EF] p-2.5 text-[#17231F]">
                            <strong>Lawyer Review Notes:</strong> {con.lawyer_notes}
                          </div>
                        ) : (
                          <p className="text-[#68766F] flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            <span>Awaiting lawyer review response.</span>
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
