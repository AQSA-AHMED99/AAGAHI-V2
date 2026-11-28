import { useEffect, useState } from 'react';
import {
  Upload,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Briefcase,
  FileEdit,
  CalendarPlus,
  BookOpen,
  ExternalLink,
  ListChecks,
  Download,
} from 'lucide-react';
import { apiFetch, getAuthToken, recordImpact, resolveApiUrl } from '../lib/api';
import {
  ExtractedField,
  LanguageMode,
  NavSection,
  UploadedDocument,
} from '../types';
import { SpeakAloudButton } from '../components/VoiceInputButton';

const PROCESS_STEPS = [
  'Security validation',
  'Classification & OCR extraction',
  'Confidence assessment',
  'Multilingual plain-language explanation',
];
const LOCAL_UPLOAD_STEPS = ['File validation', 'Local text extraction', 'Private file storage'];

export function DocumentIntelligenceView({
  language,
  initialSelectedDocId,
  onNavigate,
}: {
  language: LanguageMode;
  initialSelectedDocId?: string | null;
  onNavigate: (section: NavSection, caseId?: string) => void;
}) {
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<UploadedDocument | null>(null);
  const [explainLang, setExplainLang] = useState<LanguageMode>(language);
  const [uploading, setUploading] = useState(false);
  const [consentToGemini, setConsentToGemini] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [fieldDraft, setFieldDraft] = useState('');
  const [leftTab, setLeftTab] = useState<'text' | 'preview'>('text');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [integrityResult, setIntegrityResult] = useState<{
    documentId: string;
    status: 'match' | 'mismatch' | 'unavailable';
    message: string;
  } | null>(null);

  const loadDocs = async (preferredId?: string | null) => {
    try {
      const res = await apiFetch<{ documents: UploadedDocument[] }>('/api/documents');
      setDocuments(res.documents);
      const targetId = preferredId || selectedDoc?.id;
      if (targetId) {
        const found = res.documents.find((d) => d.id === targetId);
        if (found) {
          setSelectedDoc(found);
          return;
        }
      }
      if (res.documents.length > 0) {
        setSelectedDoc(res.documents[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load documents.');
    }
  };

  useEffect(() => {
    loadDocs(initialSelectedDocId);
  }, [initialSelectedDocId]);

  useEffect(() => {
    setExplainLang(language);
  }, [language]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setPreviewUrl(null);
    if (!selectedDoc) return;
    const isVisual = selectedDoc.mimeType.startsWith('image/') || selectedDoc.mimeType === 'application/pdf';
    if (!isVisual || selectedDoc.isDemo) {
      setLeftTab('text');
      return;
    }
    const token = getAuthToken();
    fetch(resolveApiUrl(`/api/documents/${selectedDoc.id}/preview`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
        if (!selectedDoc.rawExtractedText) {
          setLeftTab('preview');
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedDoc?.id]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    const shouldAnalyzeWithGemini = consentToGemini;
    setError(null);
    setStatusMsg(null);
    if (file.size > 10 * 1024 * 1024) {
      setError('File exceeds the 10 MB security limit. Please upload a smaller scan or PDF.');
      return;
    }

    setUploading(true);
    setStepIdx(0);
    const activeSteps = shouldAnalyzeWithGemini ? PROCESS_STEPS : LOCAL_UPLOAD_STEPS;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev < activeSteps.length - 1 ? prev + 1 : prev));
    }, 1100);

    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'Uploaded Documents');
      fd.append('consentToGemini', String(shouldAnalyzeWithGemini));
      const res = await apiFetch<{ document: UploadedDocument; aiWarning?: string | null; aiSkipped?: boolean }>('/api/documents/upload', {
        method: 'POST',
        body: fd,
      });
      setDocuments((prev) => [res.document, ...prev]);
      setSelectedDoc(res.document);
      setIntegrityResult(null);
      recordImpact('document_uploaded', 'document_intelligence', {
        mimeType: res.document.mimeType,
        aiPending: Boolean(res.document.analysis?.aiPending),
      });
      if (res.aiSkipped) {
        setStatusMsg(language === 'ur'
          ? 'دستاویز محفوظ ہو گئی؛ آپ کی اجازت کے بغیر اسے Google Gemini کو نہیں بھیجا گیا۔'
          : language === 'roman'
          ? 'Document mehfooz hai; aapki ijazat ke baghair Google Gemini ko nahi bheja gaya.'
          : 'Document stored privately. It was not sent to Google Gemini because you did not opt in.');
      } else if (res.aiWarning) {
        setStatusMsg('Document uploaded and stored safely in your vault.');
        setError(`AI analysis is pending: ${res.aiWarning}`);
      } else {
        setStatusMsg('Document analyzed. Review any fields marked "Needs Confirmation" before taking action.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process this file.');
    } finally {
      window.clearInterval(timer);
      setConsentToGemini(false);
      setUploading(false);
    }
  };

  const handleRetryAnalysis = async () => {
    if (!selectedDoc || uploading) return;
    const confirmed = window.confirm(language === 'ur'
      ? 'یہ دستاویز AI تجزیے کے لیے Google Gemini کو بھیجی جائے گی۔ کیا آپ اجازت دیتے ہیں؟'
      : language === 'roman'
      ? 'Yeh document AI analysis ke liye Google Gemini ko bheja jayega. Kya aap ijazat dete hain?'
      : 'This sends the selected document to Google Gemini for AI analysis. Do you consent?');
    if (!confirmed) return;
    setError(null);
    setStatusMsg(null);
    setUploading(true);
    setStepIdx(1);
    try {
      const res = await apiFetch<{ document: UploadedDocument }>(`/api/documents/${selectedDoc.id}/analyze`, {
        method: 'POST',
        body: JSON.stringify({ consentToGemini: true }),
      });
      setDocuments((prev) => prev.map((d) => (d.id === res.document.id ? res.document : d)));
      setSelectedDoc(res.document);
      setStatusMsg('AI document analysis completed. Please confirm extracted fields below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI document analysis failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleVerifyIntegrity = async () => {
    if (!selectedDoc) return;
    setError(null);
    setIntegrityResult(null);
    try {
      const result = await apiFetch<{
        status: 'match' | 'mismatch' | 'unavailable';
        message: string;
      }>(`/api/documents/${selectedDoc.id}/verify-integrity`, { method: 'POST' });
      setIntegrityResult({ documentId: selectedDoc.id, ...result });
      await loadDocs(selectedDoc.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify document integrity.');
    }
  };

  const handleDownloadEvidenceManifest = () => {
    if (!selectedDoc) return;
    const manifest = {
      generatedBy: 'AAGAHI',
      generatedAt: new Date().toISOString(),
      notice: 'System-generated integrity record; not a certified chain-of-custody document and not proof of authenticity or admissibility.',
      document: {
        id: selectedDoc.id,
        originalName: selectedDoc.originalName,
        mimeType: selectedDoc.mimeType,
        sizeBytes: selectedDoc.sizeBytes,
        uploadedAt: selectedDoc.createdAt,
        sha256: selectedDoc.sha256 || null,
        caseId: selectedDoc.caseId,
      },
      integrityEvents: selectedDoc.integrityEvents || [],
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aagahi-evidence-manifest-${selectedDoc.id}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleConfirmField = async (field: ExtractedField, valueToSave: string) => {
    if (!selectedDoc) return;
    setError(null);
    try {
      await apiFetch(`/api/documents/${selectedDoc.id}/fields/${field.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ confirmedValue: valueToSave }),
      });
      setEditingFieldId(null);
      setStatusMsg(`Saved confirmation for "${field.fieldLabel}".`);
      recordImpact('document_fields_confirmed', 'document_intelligence', { fieldKey: field.fieldKey });
      await loadDocs(selectedDoc.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save field confirmation.');
    }
  };

  const handleConfirmDateReminder = async (dateStr: string, desc: string, dateType: string, page: number) => {
    if (!selectedDoc) return;
    setError(null);
    try {
      await apiFetch('/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: desc,
          dueDate: dateStr,
          dateType: dateType || 'Document date',
          documentId: selectedDoc.id,
          caseId: selectedDoc.caseId,
          sourceLabel: `Confirmed from ${selectedDoc.originalName} (Page ${page})`,
          sourcePage: page,
          confidence: 'high',
          userConfirmed: true,
        }),
      });
      setStatusMsg(`Confirmed reminder saved for ${dateStr}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save reminder.');
    }
  };

  const handleCreateCaseFromDoc = async () => {
    if (!selectedDoc) return;
    try {
      const res = await apiFetch<{ id: string }>('/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          title: `${selectedDoc.docType}: ${selectedDoc.originalName}`,
          category: selectedDoc.docType,
          description: selectedDoc.analysis?.documentOverview || 'Created from Document Intelligence',
          jurisdiction: selectedDoc.analysis?.matchedSources?.[0]?.jurisdiction || 'Federal',
          aiSummary: selectedDoc.analysis?.whyReceived || '',
        }),
      });
      await apiFetch(`/api/cases/${res.id}/link-document`, {
        method: 'POST',
        body: JSON.stringify({ documentId: selectedDoc.id }),
      }).catch(() => {});

      const taskSeeds =
        selectedDoc.analysis?.suggestedTasks && selectedDoc.analysis.suggestedTasks.length > 0
          ? selectedDoc.analysis.suggestedTasks.map((t) => ({
              title: t.title,
              priority: t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
            }))
          : (selectedDoc.analysis?.recommendedNextSteps || []).slice(0, 4).map((s) => ({
              title: s.slice(0, 140),
              priority: 'medium',
            }));

      for (const task of taskSeeds.slice(0, 5)) {
        if (!task.title.trim()) continue;
        await apiFetch(`/api/cases/${res.id}/tasks`, {
          method: 'POST',
          body: JSON.stringify(task),
        }).catch(() => {});
      }

      setStatusMsg('Case workspace created, document linked, and preliminary tasks added.');
      onNavigate('cases', res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create case.');
    }
  };

  const currentExplanation = selectedDoc?.analysis?.explanations?.[explainLang];

  return (
    <div className="space-y-6 pb-8">
      {/* Upload & Processing Header */}
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#17231F]">
              Smart Legal Document Intelligence &amp; Explain My Document
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#68766F]">
              Upload a legal notice, court paper, rent agreement, or government letter (PDF, DOCX, JPG, PNG, WEBP, TXT — max 10 MB).
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#075B43] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B7A55] transition-colors whitespace-nowrap shrink-0">
            <Upload className="h-4 w-4" />
            <span>{uploading ? 'Processing Document...' : 'Upload Document'}</span>
            <input
              type="file"
              accept=".pdf,.docx,.jpg,.jpeg,.png,.webp,.txt"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                handleFileUpload(file);
              }}
              className="hidden"
            />
          </label>
        </div>

        <label className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#E1E7E4] bg-[#FAFDFB] p-3 text-xs text-[#47564F]">
          <input
            type="checkbox"
            checked={consentToGemini}
            disabled={uploading}
            onChange={(e) => setConsentToGemini(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            {language === 'ur'
              ? 'میں اس اپ لوڈ کے لیے Google Gemini کو دستاویز بھیجنے کی اجازت دیتا/دیتی ہوں۔ اجازت نہ دینے پر فائل نجی طور پر محفوظ ہوگی اور AI تجزیہ نہیں چلے گا۔'
              : language === 'roman'
              ? 'Main is upload ke liye document Google Gemini ko bhejne ki ijazat deta/deti hoon. Ijazat na dene par file private mehfooz hogi aur AI analysis nahi chalega.'
              : 'I consent to send this upload to Google Gemini for AI analysis. If unchecked, the file is stored privately and AI analysis will not run.'}
          </span>
        </label>

        {/* Multi-step Processing Progress */}
        {uploading && (
          <div className="mt-4 rounded-lg border border-[#D4DDD8] bg-[#EAF5EF] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#075B43]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Running Document Pipeline: {(consentToGemini ? PROCESS_STEPS : LOCAL_UPLOAD_STEPS)[stepIdx]}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {(consentToGemini ? PROCESS_STEPS : LOCAL_UPLOAD_STEPS).map((st, idx) => (
                <div
                  key={st}
                  className={`rounded px-2.5 py-1.5 ${
                    idx <= stepIdx ? 'bg-white text-[#075B43] font-medium' : 'text-[#68766F]'
                  }`}
                >
                  {idx + 1}. {st}
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="mt-4 rounded-lg border border-[#BCE0CA] bg-[#EAF5EF] p-3 text-xs text-[#075B43]">
            {statusMsg}
          </div>
        )}

        {/* Document Selector Strip */}
        {documents.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#EDF1EF]">
            <div className="text-xs font-medium text-[#68766F] mb-2">
            Documents in Vault ({documents.length})
            </div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedDoc(doc)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedDoc?.id === doc.id
                      ? 'border-[#075B43] bg-[#EAF5EF] text-[#075B43]'
                      : 'border-[#E1E7E4] bg-[#F6F8F7] text-[#17231F] hover:border-[#0B7A55]'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[200px] truncate">{doc.originalName}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {selectedDoc && (
        <>
          <section className="rounded-xl border border-[#E1E7E4] bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#17231F]">
                  {language === 'ur' ? 'Evidence Integrity' : language === 'roman' ? 'Evidence Ki Integrity' : 'Evidence Integrity'}
                </h3>
                <p className="mt-1 break-all font-mono text-[11px] text-[#68766F]">
                  SHA-256: {selectedDoc.sha256 || (language === 'roman' ? 'purani file — hash record nahi hai' : 'not recorded for this file')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleVerifyIntegrity}
                  disabled={!selectedDoc.sha256}
                  className="rounded-lg border border-[#075B43] px-3 py-2 text-xs font-semibold text-[#075B43] hover:bg-[#EAF5EF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {language === 'ur' ? 'Hash کی تصدیق کریں' : language === 'roman' ? 'Hash Tasdeeq Karein' : 'Verify Integrity'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadEvidenceManifest}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs font-semibold text-[#47564F] hover:bg-[#F6F8F7]"
                >
                  <Download className="h-3.5 w-3.5" />
                  {language === 'roman' ? 'Evidence Manifest JSON' : 'Download Evidence Manifest JSON'}
                </button>
              </div>
            </div>
            {integrityResult?.documentId === selectedDoc.id && (
              <p className={`text-xs font-medium ${
                integrityResult.status === 'match' ? 'text-[#075B43]' :
                integrityResult.status === 'mismatch' ? 'text-red-700' : 'text-amber-800'
              }`}>
                {integrityResult.status === 'match'
                  ? (language === 'roman' ? 'Hash record-shuda upload se match karta hai.' : 'Hash matches recorded upload.')
                  : integrityResult.status === 'mismatch'
                  ? (language === 'roman' ? 'Hash match nahi karta. File badli ho sakti hai.' : 'Hash mismatch. The file may have changed.')
                  : integrityResult.message}
              </p>
            )}
            {selectedDoc.integrityEvents && selectedDoc.integrityEvents.length > 0 && (
              <details className="text-xs text-[#47564F]">
                <summary className="cursor-pointer font-medium">
                  {language === 'roman' ? 'Evidence events dekhein' : 'View evidence events'}
                </summary>
                <ul className="mt-2 space-y-1">
                  {selectedDoc.integrityEvents.map((event, index) => (
                    <li key={`${event.event_type}-${event.created_at}-${index}`}>
                      {event.event_type.replaceAll('_', ' ')} · {event.result || 'recorded'} · {new Date(event.created_at).toLocaleString()}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <p className="text-[11px] leading-5 text-[#68766F]">
              {language === 'ur'
                ? 'Hash صرف فائل کے محفوظ ہونے کے بعد تبدیلی چیک کرتا ہے؛ یہ اصلیت، عدالت میں قابلِ قبول ہونے، یا فائل بنانے والے کی شناخت ثابت نہیں کرتا۔'
                : language === 'roman'
                ? 'Hash sirf record-shuda upload ke baad file mein tabdeeli check karta hai; yeh authenticity, court admissibility, ya creator ki pehchan sabit nahi karta.'
                : 'A hash only checks whether bytes match the recorded upload. It does not prove authenticity, admissibility, or who created the file.'}
            </p>
            <p className="text-[11px] leading-5 text-[#68766F]">
              {language === 'roman'
                ? 'Document delete karne par uske per-document integrity events bhi delete ho jate hain; account audit log mein deletion action alag record hota hai.'
                : 'Deleting a document also removes its per-document integrity events; the account audit log separately records the deletion action.'}
            </p>
          </section>

          {selectedDoc.analysis?.aiPending && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold">Document Uploaded — AI Analysis Pending</strong>
                  <p className="mt-0.5 text-amber-900">
                    {selectedDoc.analysis.aiError || 'AI extraction has not finished yet. Your original file is stored safely.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={handleRetryAnalysis}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#075B43] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>Run AI Analysis</span>
              </button>
            </div>
          )}

          {/* OCR Confidence Warning Banner if medium/low */}
          {!selectedDoc.analysis?.aiPending && selectedDoc.ocrConfidence !== 'high' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold">
                  OCR / Extraction Confidence: {selectedDoc.ocrConfidence.toUpperCase()}
                </strong>
                <p className="mt-0.5">
                  Urdu Nastaliq text, handwritten notes, or scan quality may cause uncertain characters. Compare extracted text below against your original document and confirm highlighted fields before relying on them.
                </p>
              </div>
            </div>
          )}

          {/* Side-by-Side Comparison: Extracted Text vs Fields Verification */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Pane: Original / Extracted Text */}
            <div className="lg:col-span-6 rounded-xl border border-[#E1E7E4] bg-white flex flex-col max-h-[520px]">
              <div className="px-5 py-3.5 border-b border-[#EDF1EF] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#17231F]">Document Comparison</h3>
                  <p className="text-xs text-[#68766F]">
                    {selectedDoc.docType} · Language: {selectedDoc.languageDetected} · OCR: {selectedDoc.ocrConfidence}
                  </p>
                </div>
                {previewUrl && (
                  <div className="inline-flex rounded-lg bg-[#F6F8F7] p-0.5 border border-[#E1E7E4] text-xs">
                    <button
                      type="button"
                      onClick={() => setLeftTab('preview')}
                      className={`px-2.5 py-1 rounded-md font-medium ${
                        leftTab === 'preview' ? 'bg-white text-[#075B43] shadow-sm' : 'text-[#68766F]'
                      }`}
                    >
                      Original File
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeftTab('text')}
                      className={`px-2.5 py-1 rounded-md font-medium ${
                        leftTab === 'text' ? 'bg-white text-[#075B43] shadow-sm' : 'text-[#68766F]'
                      }`}
                    >
                      Extracted Text
                    </button>
                  </div>
                )}
              </div>
              {leftTab === 'preview' && previewUrl ? (
                <div className="flex-1 overflow-auto aagahi-scroll bg-[#FAFDFB] p-3 flex items-center justify-center">
                  {selectedDoc.mimeType === 'application/pdf' ? (
                    <iframe
                      title={selectedDoc.originalName}
                      src={previewUrl}
                      className="w-full h-[430px] rounded border border-[#E1E7E4]"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt={selectedDoc.originalName}
                      className="max-w-full max-h-[430px] object-contain rounded border border-[#E1E7E4]"
                    />
                  )}
                </div>
              ) : (
                <div className="p-5 overflow-y-auto aagahi-scroll text-xs sm:text-sm text-[#17231F] whitespace-pre-wrap leading-relaxed font-mono-tabular bg-[#FAFDFB] flex-1">
                  {selectedDoc.rawExtractedText || 'No machine-readable text extracted. Check original image/PDF carefully.'}
                </div>
              )}
            </div>

            {/* Right Pane: Extracted Fields & User Confirmation */}
            <div className="lg:col-span-6 rounded-xl border border-[#E1E7E4] bg-white flex flex-col max-h-[520px]">
              <div className="px-5 py-3.5 border-b border-[#EDF1EF]">
                <h3 className="text-sm font-semibold text-[#17231F]">Extracted Key Fields &amp; Verification</h3>
                <p className="text-xs text-[#68766F]">
                  Confirm or correct extracted names, dates, and amounts. User corrections are saved separately from raw OCR.
                </p>
              </div>
              <div className="p-5 overflow-y-auto aagahi-scroll space-y-3 flex-1">
                {(selectedDoc.fields || []).map((f) => {
                  const isEditing = editingFieldId === f.id;
                  return (
                    <div key={f.id} className="rounded-lg border border-[#E1E7E4] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#17231F]">
                          {f.fieldLabel} (Page {f.pageNumber})
                        </span>
                        <span
                          className={`font-medium ${
                            f.isUserConfirmed || f.confidence === 'high'
                              ? 'text-[#075B43]'
                              : f.confidence === 'needs_confirmation'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {f.isUserConfirmed
                            ? 'User Confirmed'
                            : f.confidence.replace('_', ' ')}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={fieldDraft}
                            onChange={(e) => setFieldDraft(e.target.value)}
                            className="flex-1 rounded border border-[#0B7A55] px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmField(f, fieldDraft)}
                            className="rounded bg-[#075B43] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFieldId(null)}
                            className="rounded border border-[#D4DDD8] px-2.5 py-1.5 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-sm text-[#17231F] tabular-nums">
                            {f.confirmedValue || f.rawValue || 'Not detected'}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {!f.isUserConfirmed && f.rawValue && (
                              <button
                                type="button"
                                onClick={() => handleConfirmField(f, f.rawValue)}
                                className="inline-flex items-center gap-1 rounded border border-[#0B7A55] px-2.5 py-1 text-xs font-medium text-[#075B43] hover:bg-[#EAF5EF]"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Confirm</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFieldId(f.id);
                                setFieldDraft(f.confirmedValue || f.rawValue);
                              }}
                              className="text-xs font-medium text-[#68766F] hover:text-[#17231F]"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Explain My Document (6 Standard Sections in 3 Languages) */}
          {currentExplanation && (
            <section className="rounded-xl border border-[#E1E7E4] bg-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EDF1EF] pb-4">
                <div>
                  <h3 className="text-lg font-bold text-[#075B43]">Explain My Document</h3>
                  <p className="text-xs text-[#68766F]">
                    Plain-language breakdown separating document text from AI explanation.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-1 rounded-lg bg-[#F6F8F7] p-1 border border-[#E1E7E4]">
                    {([
                      { id: 'ur', label: 'اردو' },
                      { id: 'roman', label: 'Roman Urdu' },
                      { id: 'en', label: 'English' },
                    ] as const).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setExplainLang(m.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          explainLang === m.id
                            ? 'bg-white text-[#075B43] shadow-sm'
                            : 'text-[#68766F] hover:text-[#17231F]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <SpeakAloudButton
                    text={`${currentExplanation.whatIsThis}. ${currentExplanation.whyReceived}. ${currentExplanation.whatItMeans}`}
                    language={explainLang}
                    label="Listen"
                  />
                </div>
              </div>

              <div
                dir={explainLang === 'ur' ? 'rtl' : 'ltr'}
                className={`grid grid-cols-1 md:grid-cols-2 gap-5 ${explainLang === 'ur' ? 'font-urdu-ui' : ''}`}
              >
                <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4 space-y-1.5">
                  <h4 className="text-xs font-semibold text-[#075B43]">1. What is this document?</h4>
                  <p className="text-sm text-[#17231F] leading-relaxed">{currentExplanation.whatIsThis}</p>
                </div>
                <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4 space-y-1.5">
                  <h4 className="text-xs font-semibold text-[#075B43]">2. Why might you have received it?</h4>
                  <p className="text-sm text-[#17231F] leading-relaxed">{currentExplanation.whyReceived}</p>
                </div>
                <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4 space-y-1.5">
                  <h4 className="text-xs font-semibold text-[#075B43]">3. What does it mean for you?</h4>
                  <p className="text-sm text-[#17231F] leading-relaxed">{currentExplanation.whatItMeans}</p>
                </div>
                <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4 space-y-1.5">
                  <h4 className="text-xs font-semibold text-[#075B43]">4. Responsibilities &amp; Requests</h4>
                  <ul className="list-disc ps-5 text-sm text-[#17231F] space-y-1">
                    {currentExplanation.responsibilities.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4 space-y-1.5">
                  <h4 className="text-xs font-semibold text-[#075B43]">5. Dates &amp; Deadlines</h4>
                  <p className="text-sm text-[#17231F] leading-relaxed">{currentExplanation.importantDatesNote}</p>
                </div>
                <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-4 space-y-1.5">
                  <h4 className="text-xs font-semibold text-[#075B43]">6. Recommended Next Steps</h4>
                  <ol className="list-decimal ps-5 text-sm text-[#17231F] space-y-1">
                    {currentExplanation.nextSteps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* Simple Legal Terms Glossary */}
              {currentExplanation.legalTerms?.length > 0 && (
                <div className="pt-2 border-t border-[#EDF1EF]">
                  <h4 className="text-xs font-semibold text-[#17231F] mb-2.5 flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-[#075B43]" />
                    <span>Legal Terms Explained Simply</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {currentExplanation.legalTerms.map((t, i) => (
                      <div key={i} className="rounded-lg border border-[#EDF1EF] p-3 text-xs">
                        <div className="font-semibold text-[#075B43]">{t.term}</div>
                        <div className="mt-1 text-[#68766F]">{t.simpleMeaning}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Detected Dates -> Explicit User Confirmation into Reminders */}
              {selectedDoc.analysis?.detectedDates && selectedDoc.analysis.detectedDates.length > 0 && (
                <div className="pt-3 border-t border-[#EDF1EF] space-y-2.5">
                  <h4 className="text-xs font-semibold text-[#17231F]">
                    Detected Dates (Confirm before scheduling a reminder)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {selectedDoc.analysis.detectedDates.map((d, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#E1E7E4] p-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[#17231F] tabular-nums">
                            {d.date} · {d.dateType}
                          </div>
                          <div className="text-[#68766F]">{d.description} (Page {d.sourcePage})</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleConfirmDateReminder(d.date, d.description, d.dateType, d.sourcePage)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B7A55] bg-[#EAF5EF] px-3 py-1.5 text-xs font-semibold text-[#075B43] hover:bg-[#D7ECE0] whitespace-nowrap shrink-0"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          <span>Confirm &amp; Remind</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Identifiers, Key Clauses & Suggested Tasks */}
              {((selectedDoc.analysis?.identifiers && selectedDoc.analysis.identifiers.length > 0) ||
                (selectedDoc.analysis?.clauses && selectedDoc.analysis.clauses.length > 0) ||
                (selectedDoc.analysis?.suggestedTasks && selectedDoc.analysis.suggestedTasks.length > 0)) && (
                <div className="pt-3 border-t border-[#EDF1EF] grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {selectedDoc.analysis?.identifiers && selectedDoc.analysis.identifiers.length > 0 && (
                    <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3.5 space-y-2">
                      <h4 className="text-xs font-semibold text-[#075B43]">Detected Document Identifiers</h4>
                      <div className="space-y-1.5 text-xs">
                        {selectedDoc.analysis.identifiers.map((idItem, i) => (
                          <div key={i} className="flex items-center justify-between gap-2 border-b last:border-b-0 border-[#EDF1EF] pb-1 last:pb-0">
                            <span className="text-[#68766F]">{idItem.label}</span>
                            <span className="font-medium text-[#17231F] tabular-nums">{idItem.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedDoc.analysis?.clauses && selectedDoc.analysis.clauses.length > 0 && (
                    <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3.5 space-y-2">
                      <h4 className="text-xs font-semibold text-[#075B43]">Key Clauses Summary</h4>
                      <ul className="space-y-1.5 text-xs">
                        {selectedDoc.analysis.clauses.slice(0, 4).map((cl, i) => (
                          <li key={i}>
                            <div className="font-semibold text-[#17231F]">{cl.title}</div>
                            <div className="text-[#68766F]">{cl.summary}</div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedDoc.analysis?.suggestedTasks && selectedDoc.analysis.suggestedTasks.length > 0 && (
                    <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3.5 space-y-2">
                      <h4 className="text-xs font-semibold text-[#075B43] flex items-center gap-1.5">
                        <ListChecks className="h-3.5 w-3.5" />
                        <span>Preliminary Preparation Tasks</span>
                      </h4>
                      <ul className="space-y-1.5 text-xs text-[#17231F]">
                        {selectedDoc.analysis.suggestedTasks.map((tk, i) => (
                          <li key={i} className="flex items-start justify-between gap-2">
                            <span>• {tk.title}</span>
                            <span className="text-[11px] text-[#68766F] shrink-0">{tk.priority}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* RAG-Matched Official Legal Sources */}
              {selectedDoc.analysis?.matchedSources && selectedDoc.analysis.matchedSources.length > 0 && (
                <div className="pt-3 border-t border-[#EDF1EF] space-y-2">
                  <h4 className="text-xs font-semibold text-[#17231F]">
                    Related Official Pakistan Legal Sources (Verify applicability with a lawyer)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {selectedDoc.analysis.matchedSources.map((src) => (
                      <div key={src.sourceId} className="rounded-lg border border-[#E1E7E4] bg-[#FAFDFB] p-3 text-xs flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#17231F]">{src.title}</div>
                          <div className="text-[#68766F]">
                            {src.sectionOrArticle} · {src.jurisdiction} · {src.reviewStatus}
                          </div>
                        </div>
                        {src.officialUrl && (
                          <a
                            href={src.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#075B43] font-medium hover:underline shrink-0"
                          >
                            <span>Source</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-lg bg-[#F6F8F7] border border-[#E1E7E4] p-3 text-xs text-[#68766F]">
                <strong className="text-[#17231F]">Source Text vs AI Explanation: </strong>
                {currentExplanation.sourceTextVsAiNote}
              </div>

              {/* Next Journey Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleCreateCaseFromDoc}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55]"
                >
                  <Briefcase className="h-4 w-4" />
                  <span>Create a Case from Document</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('drafts')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D4DDD8] bg-white px-4 py-2 text-xs font-medium text-[#17231F] hover:bg-[#EAF5EF]"
                >
                  <FileEdit className="h-4 w-4 text-[#075B43]" />
                  <span>Prepare Preliminary Reply Draft</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('lawyers')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D4DDD8] bg-white px-4 py-2 text-xs font-medium text-[#17231F] hover:bg-[#EAF5EF]"
                >
                  <span>Request Lawyer Review</span>
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
