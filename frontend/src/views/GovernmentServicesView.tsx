import { useEffect, useState } from 'react';
import {
  Search,
  ExternalLink,
  CheckSquare,
  Square,
  Briefcase,
  AlertCircle,
  CheckCircle2,
  FileSearch,
} from 'lucide-react';
import { apiFetch, recordImpact } from '../lib/api';
import { GovernmentService, LanguageMode, NavSection, UploadedDocument } from '../types';

interface ServiceWithChecklist extends GovernmentService {
  savedChecklist: string[];
  savedNotes: string;
}

export function GovernmentServicesView({
  language,
  onNavigate,
}: {
  language: LanguageMode;
  onNavigate: (section: NavSection, caseId?: string) => void;
}) {
  const [services, setServices] = useState<ServiceWithChecklist[]>([]);
  const [userDocs, setUserDocs] = useState<UploadedDocument[]>([]);
  const [selected, setSelected] = useState<ServiceWithChecklist | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [checkedItems, setCheckedItems] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ services: ServiceWithChecklist[] }>('/api/services'),
      apiFetch<{ documents: UploadedDocument[] }>('/api/documents'),
    ])
      .then(([srvRes, docRes]) => {
        setServices(srvRes.services);
        setUserDocs(docRes.documents);
        if (srvRes.services.length > 0) {
          const first = srvRes.services[0];
          setSelected(first);
          setCheckedItems(first.savedChecklist || []);
          setNotes(first.savedNotes || '');
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load government services.');
      });
  }, []);

  const selectService = (srv: ServiceWithChecklist) => {
    setSelected(srv);
    setCheckedItems(srv.savedChecklist || []);
    setNotes(srv.savedNotes || '');
    setStatusMsg(null);
    setError(null);
  };

  const toggleItem = async (itemName: string) => {
    if (!selected) return;
    setError(null);
    const prev = checkedItems;
    const next = checkedItems.includes(itemName)
      ? checkedItems.filter((i) => i !== itemName)
      : [...checkedItems, itemName];
    setCheckedItems(next);
    try {
      await apiFetch(`/api/services/${selected.id}/checklist`, {
        method: 'PUT',
        body: JSON.stringify({ checkedItems: next, notes }),
      });
      setServices((all) =>
        all.map((s) => (s.id === selected.id ? { ...s, savedChecklist: next } : s))
      );
    } catch (err) {
      setCheckedItems(prev);
      setError(err instanceof Error ? err.message : 'Unable to save checklist state.');
    }
  };

  const saveNotes = async () => {
    if (!selected) return;
    setError(null);
    try {
      await apiFetch(`/api/services/${selected.id}/checklist`, {
        method: 'PUT',
        body: JSON.stringify({ checkedItems, notes }),
      });
      setStatusMsg('Preparation notes and checklist saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save notes.');
    }
  };

  const saveAsCase = async () => {
    if (!selected) return;
    setError(null);
    try {
      const res = await apiFetch<{ id: string }>('/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          title: selected.title,
          category: 'Government application',
          description: `Preparing documents and steps for ${selected.title} (${selected.authority}).`,
          jurisdiction: selected.jurisdiction,
          location: selected.district,
          aiSummary: `Authority: ${selected.authority}. Official portal: ${selected.officialUrl}. Checked ${checkedItems.length} of ${selected.requirements.length} required items.`,
        }),
      });
      recordImpact('government_service_saved', 'government_services', {
        jurisdiction: selected.jurisdiction,
        category: selected.category,
      });
      onNavigate('cases', res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save case.');
    }
  };

  const categories = ['All', ...Array.from(new Set(services.map((s) => s.category)))];
  const filtered = services.filter((s) => {
    const catOk = categoryFilter === 'All' || s.category === categoryFilter;
    const qOk =
      !query.trim() ||
      (s.title + ' ' + s.titleUr + ' ' + s.district + ' ' + s.jurisdiction + ' ' + s.authority)
        .toLowerCase()
        .includes(query.toLowerCase());
    return catOk && qOk;
  });

  // Missing Document Detector heuristic match against user's uploaded documents
  const detectLibraryMatch = (reqItem: string) => {
    const keywords = reqItem
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 3);
    const match = userDocs.find((d) =>
      keywords.some((kw) => (d.originalName + ' ' + d.docType + ' ' + d.rawExtractedText).toLowerCase().includes(kw))
    );
    return match || null;
  };

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-xl border border-[#D4DDD8] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#17231F]">Government Services Navigator</h2>
            <p className="mt-1 text-xs sm:text-sm text-[#68766F]">
              Verified authority, district-specific requirements, official portals, and Missing Document Detector. AAGAHI does not submit applications on your behalf without an authorized integration.
            </p>
          </div>
          <div className="relative sm:w-72">
            <Search className="h-4 w-4 text-[#68766F] absolute left-3 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Domicile, NADRA, Passport..."
              className="w-full rounded-lg border border-[#D4DDD8] bg-[#F6F8F7] pl-9 pr-3 py-2 text-sm text-[#17231F]"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-[#075B43] text-white'
                  : 'bg-[#F6F8F7] text-[#68766F] hover:text-[#17231F] border border-[#E1E7E4]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Service List */}
        <aside className="lg:col-span-4 rounded-xl border border-[#E1E7E4] bg-white divide-y divide-[#EDF1EF] max-h-[680px] overflow-y-auto aagahi-scroll">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#68766F]">
              No government services found matching your search.
            </div>
          ) : (
            filtered.map((srv) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => selectService(srv)}
                className={`w-full text-start p-4 transition-colors ${
                  selected?.id === srv.id ? 'bg-[#EAF5EF]' : 'hover:bg-[#FAFDFB]'
                }`}
              >
                <div className="text-sm font-semibold text-[#17231F]">
                  {language === 'ur' ? srv.titleUr : srv.title}
                </div>
                <div className="mt-1 text-xs text-[#68766F]">
                  {srv.jurisdiction} · {srv.district}
                </div>
                <div className="mt-1 text-[11px] text-[#075B43] tabular-nums">
                  Checklist: {srv.savedChecklist?.length || 0} / {srv.requirements.length} ready
                </div>
              </button>
            ))
          )}
        </aside>

        {/* Service Details + Checklist + Missing Document Detector */}
        {selected && (
          <section className="lg:col-span-8 rounded-xl border border-[#E1E7E4] bg-white p-5 sm:p-6 space-y-6">
            <div className="border-b border-[#EDF1EF] pb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#68766F] tabular-nums">
                  {selected.category} · {selected.jurisdiction} · Checked {selected.lastCheckedDate}
                </div>
                <h3 className="mt-1 text-lg font-bold text-[#075B43]">
                  {language === 'ur' ? selected.titleUr : selected.title}
                </h3>
                <p className="mt-1 text-xs text-[#68766F]">
                  Responsible Authority: <strong className="text-[#17231F]">{selected.authority}</strong>
                </p>
                {selected.contactInfo && (
                  <p className="mt-0.5 text-xs text-[#075B43]">
                    Contact / Helpline: <span className="font-medium">{selected.contactInfo}</span>
                  </p>
                )}
              </div>
              <a
                href={selected.officialUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#075B43] bg-[#EAF5EF] px-3.5 py-2 text-xs font-semibold text-[#075B43] hover:bg-[#D7ECE0] whitespace-nowrap shrink-0"
              >
                <span>Official Government Portal</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            {/* Eligibility, Fees & Timeline */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3.5">
                <div className="font-semibold text-[#17231F] mb-1">Eligibility</div>
                <p className="text-[#68766F] leading-relaxed">{selected.eligibility}</p>
              </div>
              <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3.5">
                <div className="font-semibold text-[#17231F] mb-1">Official Fee Status</div>
                <p className="text-[#68766F] leading-relaxed">{selected.fees}</p>
              </div>
              <div className="rounded-lg border border-[#EDF1EF] bg-[#FAFDFB] p-3.5">
                <div className="font-semibold text-[#17231F] mb-1">Timeline &amp; Status</div>
                <p className="text-[#68766F] leading-relaxed">{selected.timeline}</p>
              </div>
            </div>

            {/* Document Checklist + Missing Document Detector */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#17231F] flex items-center gap-2">
                  <FileSearch className="h-4 w-4 text-[#075B43]" />
                  <span>Required Documents &amp; Missing Document Detector</span>
                </h4>
                <span className="text-xs text-[#68766F] tabular-nums">
                  {checkedItems.length} of {selected.requirements.length} user-confirmed
                </span>
              </div>

              <div className="divide-y divide-[#EDF1EF] border border-[#E1E7E4] rounded-lg">
                {selected.requirements.map((req) => {
                  const isChecked = checkedItems.includes(req.item);
                  const matchedDoc = detectLibraryMatch(req.item);
                  return (
                    <div key={req.item} className="p-3.5 flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleItem(req.item)}
                        className="flex items-start gap-2.5 text-start min-w-0"
                      >
                        {isChecked ? (
                          <CheckSquare className="h-4 w-4 text-[#0B7A55] mt-0.5 shrink-0" />
                        ) : (
                          <Square className="h-4 w-4 text-[#9AA8A1] mt-0.5 shrink-0" />
                        )}
                        <div>
                          <div className={`text-sm font-medium ${isChecked ? 'line-through text-[#68766F]' : 'text-[#17231F]'}`}>
                            {req.item}
                          </div>
                          <div className="text-xs text-[#68766F] mt-0.5">
                            {req.reason} · Format: {req.format} · {req.originalOrCopy}
                          </div>
                          {matchedDoc && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#075B43]">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>
                                Possible match in My Documents: "{matchedDoc.originalName}" (Final acceptance depends on {selected.authority})
                              </span>
                            </div>
                          )}
                        </div>
                      </button>

                      <span
                        className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                          isChecked ? 'text-[#075B43]' : matchedDoc ? 'text-amber-700' : 'text-[#68766F]'
                        }`}
                      >
                        {isChecked ? 'User-Confirmed' : matchedDoc ? 'Needs Verification' : 'Missing'}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#68766F] flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Document matches are preliminary only; final legal sufficiency is determined solely by {selected.authority}.
                </span>
              </p>
            </div>

            {/* Process Steps */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-[#17231F]">Numbered Application Process</h4>
              <ol className="space-y-2.5">
                {selected.steps.map((st) => (
                  <li key={st.stepNumber} className="flex items-start gap-3 rounded-lg border border-[#EDF1EF] p-3 text-xs">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EAF5EF] font-bold text-[#075B43] shrink-0 tabular-nums">
                      {st.stepNumber}
                    </span>
                    <div>
                      <div className="font-semibold text-[#17231F]">{st.phase}</div>
                      <p className="mt-0.5 text-[#68766F] leading-relaxed">{st.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Notes & Save to Case */}
            <div className="pt-3 border-t border-[#EDF1EF] space-y-3">
              <label className="block text-xs font-medium text-[#17231F]">
                Personal Preparation Notes
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add token numbers, office hours, or missing items..."
                  className="flex-1 rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={saveNotes}
                  className="rounded-lg border border-[#D4DDD8] px-4 py-2 text-xs font-semibold text-[#17231F] hover:bg-[#F6F8F7] whitespace-nowrap shrink-0"
                >
                  Save Notes
                </button>
                <button
                  type="button"
                  onClick={saveAsCase}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#075B43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B7A55] whitespace-nowrap shrink-0"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Save to My Cases</span>
                </button>
              </div>
              {statusMsg && <p className="text-xs text-[#075B43]">{statusMsg}</p>}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
