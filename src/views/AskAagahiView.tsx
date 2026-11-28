import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Plus,
  AlertTriangle,
  CheckSquare,
  Briefcase,
  ExternalLink,
  Loader2,
  ArrowRight,
  HelpCircle,
  Paperclip,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, recordImpact } from '../lib/api';
import { PAKISTAN_JURISDICTIONS } from '../lib/i18n';
import { ChatMessage, Conversation, LanguageMode, NavSection, UploadedDocument } from '../types';
import { VoiceInputButton, SpeakAloudButton } from '../components/VoiceInputButton';

export function AskAagahiView({
  language,
  initialPrompt,
  onClearInitialPrompt,
  onNavigate,
  onCaseCreated,
}: {
  language: LanguageMode;
  initialPrompt: string | null;
  onClearInitialPrompt: () => void;
  onNavigate: (section: NavSection, caseId?: string) => void;
  onCaseCreated?: (caseId: string) => void;
}) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [jurisdiction, setJurisdiction] = useState('Federal');
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingCase, setSavingCase] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const skipAutoSelectRef = useRef(Boolean(initialPrompt));

  const selectConversation = async (id: string) => {
    setActiveConvId(id);
    setError(null);
    try {
      const res = await apiFetch<{ messages: ChatMessage[] }>(`/api/conversations/${id}/messages`);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversation messages.');
    }
  };

  const loadConversations = async (shouldAutoSelect = false) => {
    try {
      const res = await apiFetch<{ conversations: Array<Record<string, unknown>> }>('/api/conversations');
      const formatted: Conversation[] = res.conversations.map((c) => ({
        id: String(c.id),
        userId: String(c.user_id),
        caseId: c.case_id ? String(c.case_id) : null,
        title: String(c.title),
        language: (c.language as LanguageMode) || 'en',
        category: String(c.category),
        jurisdiction: String(c.jurisdiction),
        isDemo: Boolean(c.is_demo),
        createdAt: String(c.created_at),
        updatedAt: String(c.updated_at),
      }));
      setConversations(formatted);
      if (shouldAutoSelect && !skipAutoSelectRef.current && formatted.length > 0) {
        await selectConversation(formatted[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversations.');
    }
  };

  useEffect(() => {
    loadConversations(!initialPrompt);
    apiFetch<{ documents: UploadedDocument[] }>('/api/documents')
      .then((res) => setDocuments(res.documents))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialPrompt) {
      skipAutoSelectRef.current = true;
      setActiveConvId(null);
      setMessages([]);
      const prompt = initialPrompt;
      onClearInitialPrompt();
      sendMessageText(prompt, null);
    }
  }, [initialPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const sendMessageText = async (textToSend: string, targetConvId: string | null) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    setError(null);
    setSending(true);
    const optimisticUserMsg: ChatMessage = {
      id: `temp_${Date.now()}`,
      conversationId: targetConvId || 'pending',
      role: 'user',
      content: clean,
      structured: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInput('');

    try {
      const res = await apiFetch<{
        conversationId: string;
        userMessage: ChatMessage;
        assistantMessage: ChatMessage;
      }>('/api/ask', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: targetConvId,
          message: clean,
          language,
          jurisdiction,
          documentId: selectedDocId || undefined,
        }),
      });
      setActiveConvId(res.conversationId);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUserMsg.id),
        res.userMessage,
        res.assistantMessage,
      ]);
      loadConversations(false);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      setInput(clean);
      setError(err instanceof Error ? err.message : 'Unable to get guidance right now.');
    } finally {
      setSending(false);
    }
  };

  const handleSaveAsCase = async (msg: ChatMessage) => {
    if (!msg.structured || savingCase) return;
    setSavingCase(true);
    try {
      const res = await apiFetch<{ id: string }>('/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          title: `${msg.structured.category}: ${msg.structured.whatIUnderstood.slice(0, 48)}`,
          category: msg.structured.category,
          description: msg.structured.whatIUnderstood,
          jurisdiction,
          aiSummary: `${msg.structured.whatItMayMean}\n\nNext steps: ${msg.structured.recommendedNextSteps.join('; ')}`,
        }),
      });
      if (selectedDocId) {
        await apiFetch(`/api/cases/${res.id}/link-document`, {
          method: 'POST',
          body: JSON.stringify({ documentId: selectedDocId }),
        }).catch(() => {});
      }
      for (const step of (msg.structured.recommendedNextSteps || []).slice(0, 4)) {
        if (!step.trim()) continue;
        await apiFetch(`/api/cases/${res.id}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            title: step.slice(0, 140),
            priority: msg.structured.urgencyLevel === 'urgent' ? 'high' : 'medium',
          }),
        }).catch(() => {});
      }
      if (onCaseCreated) onCaseCreated(res.id);
      recordImpact('action_plan_saved', 'ask', { jurisdiction });
      onNavigate('cases', res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save case.');
    } finally {
      setSavingCase(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-148px)] min-h-[540px]">
      {/* Conversations Sidebar */}
      <aside className="lg:col-span-3 rounded-xl border border-[#E1E7E4] bg-white flex flex-col overflow-hidden">
        <div className="p-4 border-b border-[#EDF1EF] flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#17231F]">Conversations</h2>
          <button
            type="button"
            onClick={() => {
              setActiveConvId(null);
              setMessages([]);
              setError(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#EAF5EF] px-2.5 py-1.5 text-xs font-semibold text-[#075B43] hover:bg-[#D7ECE0] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto aagahi-scroll p-2.5 space-y-1.5">
          {conversations.length === 0 ? (
            <p className="p-3 text-xs text-[#68766F]">
              Your conversations will appear here so you can return and continue anytime.
            </p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => selectConversation(c.id)}
                className={`w-full text-start rounded-lg px-3 py-2.5 transition-colors ${
                  activeConvId === c.id
                    ? 'bg-[#EAF5EF] text-[#075B43]'
                    : 'hover:bg-[#F6F8F7] text-[#17231F]'
                }`}
              >
                <div className="text-xs font-semibold truncate">{c.title}</div>
                <div className="mt-0.5 text-[11px] text-[#68766F] truncate">
                  {c.category} · {c.jurisdiction}
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Main Help Desk Chat Panel */}
      <section className="lg:col-span-9 rounded-xl border border-[#E1E7E4] bg-white flex flex-col overflow-hidden">
        {/* Top Context Bar */}
        <div className="px-5 py-3.5 border-b border-[#EDF1EF] flex flex-wrap items-center justify-between gap-3 bg-[#FAFDFB]">
          <div>
            <h2 className="text-base font-semibold text-[#17231F]">Ask AAGAHI — AI Citizen Help Desk</h2>
            <p className="text-xs text-[#68766F]">
              Explain in Urdu, Roman Urdu, or English. Always check jurisdiction and verified sources.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {documents.length > 0 && (
              <div className="flex items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5 text-[#075B43]" />
                <select
                  aria-label="Attach Document Context"
                  value={selectedDocId}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="max-w-[190px] rounded-lg border border-[#D4DDD8] bg-white px-2.5 py-1.5 text-xs text-[#17231F]"
                >
                  <option value="">No document attached</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.originalName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <label htmlFor="ask-jurisdiction" className="text-xs font-medium text-[#68766F] whitespace-nowrap">
              Jurisdiction:
            </label>
            <select
              id="ask-jurisdiction"
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
              className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-1.5 text-xs font-medium text-[#17231F]"
            >
              {PAKISTAN_JURISDICTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scrollable Messages */}
        <div className="flex-1 overflow-y-auto aagahi-scroll p-5 space-y-5">
          {messages.length === 0 && (
            <div className="rounded-xl border border-dashed border-[#D4DDD8] bg-[#F6F8F7] p-6 text-center max-w-2xl mx-auto my-8 space-y-3">
              <h3 className="text-base font-semibold text-[#075B43]">
                Tell AAGAHI what happened
              </h3>
              <p className="text-xs text-[#68766F] leading-relaxed">
                For example: "Mujhe Rawalpindi mein landlord ne 14 din ka legal notice bheja hai" or "How do I apply for an Islamabad Domicile?"
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {[
                  'Mujhe legal notice aya hai, samajh nahi aa raha kya karun',
                  'Islamabad mein domicile banwana hai',
                  'Online bank fraud ho gaya hai, FIA ko report kaise karun?',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => sendMessageText(sample, activeConvId)}
                    className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs text-[#17231F] hover:border-[#0B7A55] hover:bg-[#EAF5EF] transition-colors"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              {m.role === 'user' ? (
                <div className="max-w-2xl rounded-xl bg-[#075B43] px-4 py-3 text-sm text-white">
                  {m.content}
                </div>
              ) : m.structured ? (
                <div className="w-full max-w-4xl rounded-xl border border-[#E1E7E4] bg-[#FAFDFB] p-5 space-y-4">
                  {/* Category & Urgency Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1EF] pb-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#68766F]">
                      <span>
                        Topic: <strong className="text-[#17231F]">{m.structured.category}</strong> ·{' '}
                        Jurisdiction: <strong className="text-[#17231F]">{jurisdiction}</strong>
                      </span>
                      {m.structured.citationValidation && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#EAF5EF] px-2 py-0.5 text-[11px] font-medium text-[#075B43]">
                          <ShieldCheck className="h-3 w-3" />
                          {m.structured.citationValidation.groundedCount} grounded ref(s)
                          {m.structured.citationValidation.attachedDocumentUsed
                            ? ` · Doc: ${m.structured.citationValidation.attachedDocumentUsed}`
                            : ''}
                        </span>
                      )}
                    </div>
                    <SpeakAloudButton
                      text={`${m.structured.whatIUnderstood}. ${m.structured.whatItMayMean}`}
                      language={language}
                      label="Listen to Guidance"
                    />
                  </div>

                  {m.structured.urgencyLevel !== 'normal' && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                      <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <strong className="font-semibold">
                          {m.structured.urgencyLevel === 'urgent' ? 'Urgent Attention Recommended' : 'Time-Sensitive Matter'}
                        </strong>
                        <p className="mt-0.5">{m.structured.urgencyReason}</p>
                      </div>
                    </div>
                  )}

                  {/* 1 & 2: Understood & Meaning */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-lg border border-[#E1E7E4] bg-white p-4">
                      <h4 className="text-xs font-semibold text-[#075B43] mb-1">1. What I understood</h4>
                      <p className="text-sm text-[#17231F] leading-relaxed">{m.structured.whatIUnderstood}</p>
                    </div>
                    <div className="rounded-lg border border-[#E1E7E4] bg-white p-4">
                      <h4 className="text-xs font-semibold text-[#075B43] mb-1">2. What it may mean</h4>
                      <p className="text-sm text-[#17231F] leading-relaxed">{m.structured.whatItMayMean}</p>
                    </div>
                  </div>

                  {/* 3: What is still unclear + Clarifying Question */}
                  {(m.structured.whatIsStillUnclear?.length > 0 || m.structured.clarifyingQuestion) && (
                    <div className="rounded-lg border border-[#E1E7E4] bg-white p-4 space-y-2">
                      <h4 className="text-xs font-semibold text-[#17231F]">3. What is still unclear</h4>
                      <ul className="list-disc ps-5 text-xs text-[#68766F] space-y-1">
                        {m.structured.whatIsStillUnclear.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                      {m.structured.clarifyingQuestion && (
                        <div className="mt-2 pt-2 border-t border-[#EDF1EF] flex items-start gap-2 text-xs text-[#075B43]">
                          <HelpCircle className="h-4 w-4 shrink-0 mt-0.5" />
                          <span>
                            <strong>Quick question to help you better:</strong> {m.structured.clarifyingQuestion}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4: Relevant Verified Information */}
                  {m.structured.relevantInformation?.length > 0 && (
                    <div className="rounded-lg border border-[#E1E7E4] bg-white p-4 space-y-2.5">
                      <h4 className="text-xs font-semibold text-[#075B43]">4. Relevant Verified Information</h4>
                      {m.structured.relevantInformation.map((info, idx) => (
                        <div key={idx} className="text-xs border-b last:border-b-0 border-[#EDF1EF] pb-2 last:pb-0">
                          <p className="text-sm text-[#17231F]">{info.point}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[#68766F]">
                            <span>Source: {info.sourceTitle}</span>
                            <span>·</span>
                            <span>{info.jurisdiction}</span>
                            <span>·</span>
                            <span>{info.verificationStatus}</span>
                            {info.sourceUrl && (
                              <a
                                href={info.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#075B43] hover:underline"
                              >
                                <span>Official Portal</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 5 & 6: Next Steps & Documents */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-lg border border-[#E1E7E4] bg-white p-4">
                      <h4 className="text-xs font-semibold text-[#075B43] mb-2">5. Recommended Next Steps</h4>
                      <ol className="list-decimal ps-5 text-xs text-[#17231F] space-y-1.5">
                        {m.structured.recommendedNextSteps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ol>
                    </div>
                    <div className="rounded-lg border border-[#E1E7E4] bg-white p-4">
                      <h4 className="text-xs font-semibold text-[#075B43] mb-2">6. Documents to Prepare</h4>
                      <ul className="space-y-1.5 text-xs text-[#17231F]">
                        {m.structured.documentsToPrepare.map((d, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckSquare className="h-3.5 w-3.5 text-[#0B7A55] shrink-0 mt-0.5" />
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* 7 & 8: Escalation & Actions */}
                  <div className="rounded-lg border border-[#E1E7E4] bg-white p-3.5 text-xs text-[#68766F]">
                    <strong className="text-[#17231F]">7. When to seek professional help: </strong>
                    {m.structured.whenToSeekProfessionalHelp}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSaveAsCase(m)}
                      disabled={savingCase}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B43] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55] transition-colors"
                    >
                      <Briefcase className="h-3.5 w-3.5" />
                      <span>{savingCase ? 'Creating plan...' : '8. Save as Smart Legal Action Plan'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('documents-intel')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DDD8] bg-white px-3.5 py-2 text-xs font-medium text-[#17231F] hover:bg-[#EAF5EF] transition-colors"
                    >
                      <span>Upload Document</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('drafts')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DDD8] bg-white px-3.5 py-2 text-xs font-medium text-[#17231F] hover:bg-[#EAF5EF] transition-colors"
                    >
                      <span>Prepare Draft</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-w-2xl rounded-xl border border-[#E1E7E4] bg-[#FAFDFB] px-4 py-3 text-sm text-[#17231F]">
                  {m.content}
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2.5 text-xs text-[#075B43] bg-[#EAF5EF] rounded-lg px-4 py-3 w-fit">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Understanding situation, checking jurisdiction & verified sources...</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {error}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessageText(input, activeConvId);
          }}
          className="p-4 border-t border-[#EDF1EF] bg-white flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <VoiceInputButton
            language={language}
            compact
            onTranscript={(t) => setInput((prev) => (prev ? `${prev} ${t}` : t))}
          />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a follow-up question in Urdu, Roman Urdu, or English..."
            className="flex-1 rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] px-4 py-2.5 text-sm text-[#17231F] focus:border-[#0B7A55] focus:bg-white"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#075B43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B7A55] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Send</span>
            <Send className="h-4 w-4" />
          </button>
        </form>
      </section>
    </div>
  );
}
