<div align="center">

<img src="frontend/public/aagahi-mark.svg" alt="AAGAHI logo" width="84" />

# AAGAHI

### From Legal Confusion to Informed Action.

**A Pakistan-focused, AI-assisted legal-information and government-service navigation platform** — understand a notice, find the right law for your province, organize your matter, and prepare a first step, in **English, Urdu and Roman Urdu**.

<br/>

[![Live Demo](https://img.shields.io/badge/%E2%96%B6%20LIVE%20DEMO-Try%20AAGAHI-0B1530?style=for-the-badge&labelColor=C9A24B)](https://aagahi-v2-xccc.vercel.app/)
[![Judge Tour](https://img.shields.io/badge/60--SECOND-JUDGE%20TOUR-2F8F8A?style=for-the-badge)](#-60-second-judge-tour)
[![Architecture](https://img.shields.io/badge/READ-ARCHITECTURE-0B1530?style=for-the-badge)](./ARCHITECTURE.md)
[![Evaluation](https://img.shields.io/badge/SEE-EVALUATION-0B1530?style=for-the-badge)](./EVALUATION_REPORT.md)
[![Security](https://img.shields.io/badge/SEE-SECURITY%20NOTES-0B1530?style=for-the-badge)](./SECURITY_AUDIT.md)

![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-frontend-646CFF?logo=vite&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-API-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![Retrieval](https://img.shields.io/badge/Retrieval%20recall%405-10%2F10%20(synthetic)-2F8F8A)
![Track](https://img.shields.io/badge/CYE%202026-Open%20Innovation-C9A24B)

<sub>AAGAHI is **not a lawyer**, does not guarantee legal outcomes, and does not submit filings or contact authorities.</sub>

<br/>

<img src="docs/screenshots/dashboard.jpg" alt="AAGAHI citizen dashboard" width="880" />

</div>

---

## Contents

- [The problem](#-the-problem)
- [What AAGAHI does](#-what-aagahi-does)
- [60-second judge tour](#-60-second-judge-tour)
- [Product tour](#-product-tour)
- [How it works](#-how-it-works)
- [Why it is more than an AI chat](#-why-it-is-more-than-an-ai-chat)
- [Trust and responsible AI](#-trust-and-responsible-ai)
- [Evaluation, honestly reported](#-evaluation-honestly-reported)
- [Implementation status](#-implementation-status)
- [Quick start](#-quick-start)
- [Configuration](#-configuration)
- [Project structure](#-project-structure)
- [Testing and quality checks](#-testing-and-quality-checks)
- [Deployment](#-deployment)
- [Limitations and roadmap](#-limitations-and-roadmap)
- [Documentation](#-documentation)

---

## 🧭 The problem

> **For many citizens, the challenge is not simply having a legal problem. It is understanding the information surrounding that problem and knowing where to begin.**

A legal problem does not always begin in a courtroom. Sometimes it begins with a notice someone cannot understand, a clause, a dispute, or an unfamiliar process. The person may not know:

| Barrier | The question a citizen is left with |
|---|---|
| Legal language | *What does this document actually mean?* |
| Fragmented information | *Where can I find reliable information?* |
| Jurisdiction | *Which law and which province apply to me?* |
| Language | *Why is the source in formal English when I think in Urdu?* |
| Organization | *What should I gather, and how do I keep track?* |
| The action gap | *What should I do next?* |

Pakistan has laws, courts, official portals and legal-aid channels. AAGAHI does not replace any of them. It targets the **navigation gap** between a confusing document and a confident, informed first step.

---

## ✨ What AAGAHI does

| | Capability | In one line |
|---|---|---|
| 💬 | **Ask in your own words** | Urdu, Roman Urdu or English — typed, spoken (voice input) or uploaded. |
| 📚 | **Legal Research** | Hybrid retrieval over a curated corpus of official federal and provincial statutes, with section-level results, review status and official portal links. |
| 📄 | **Document Intelligence** | Upload a notice or letter; get a plain-language explanation, extracted fields (names, dates, amounts) that **you confirm**, and suggested next steps. |
| 🗂️ | **Case Manager** | Documents, confirmed facts, timeline, tasks, drafts and a downloadable case-brief PDF in one workspace. |
| ⏰ | **Reminders & Tasks** | Dates become reminders **only after the user confirms them**. |
| ✍️ | **Draft Generator** | Editable preliminary drafts with `[INSERT …]` placeholders, an uncertainty list and a pre-use checklist. Nothing is sent automatically. |
| 🏛️ | **Government Services Navigator** | Checklists and official portals for NADRA, domicile, passport, SECP, FBR and more, with a missing-document detector. |
| ⚖️ | **Lawyer and Rights views** | Lawyer directory with an explicit-consent sharing flow, and a Rights & Awareness section. Directory profiles still require independent credential verification. |
| 🔐 | **Evidence integrity** | SHA-256 recorded at upload, owner-only verification, downloadable evidence manifest. |

---

## 🎯 60-second judge tour

No account and no API key are needed for the core flow.

1. Open the **[live demo](https://aagahi-v2-xccc.vercel.app/)** and press **Try Citizen Demo** (synthetic data banner is shown).
2. **Legal Research → Search Legal Corpus (Instant)** → choose **Punjab** → type
   `kirayedar ne makan khali karne ka notice diya` → see Punjab Rented Premises Act provisions, scores and official links (Roman Urdu understood).
3. **Document Intelligence** → open the sample notice → review extracted fields → **Verify Integrity** and download the evidence manifest.
4. **My Cases** → see the same matter organized with confirmed facts, timeline and tasks.
5. **Draft Generator** → note the *"AI-generated preliminary draft — review before use"* banner and placeholder checklist.
6. Back in **Legal Research**, ask something outside the corpus (for example a US tax question) to see **abstention** instead of a guess.

> AI-assisted analysis and drafting need a server-side `GEMINI_API_KEY` **and** explicit user consent per upload. Corpus search, case management, reminders, service checklists and integrity checks work without any AI.
> Use only synthetic data in public demos. See [`DEMO_GUIDE.md`](./DEMO_GUIDE.md).

---

## 🖼️ Product tour

<table>
  <tr>
    <td width="50%"><b>Legal Research</b> — jurisdiction-aware, section-level results<br/><img src="docs/screenshots/legal-research.jpg" alt="Legal research results" /></td>
    <td width="50%"><b>Document Intelligence</b> — explain, extract, confirm, verify integrity<br/><img src="docs/screenshots/document-intelligence.jpg" alt="Document intelligence" /></td>
  </tr>
  <tr>
    <td width="50%"><b>Case Manager</b> — facts, timeline, tasks, drafts, brief PDF<br/><img src="docs/screenshots/case-manager.jpg" alt="Case manager" /></td>
    <td width="50%"><b>Draft Generator</b> — placeholders, uncertainty list, review checklist<br/><img src="docs/screenshots/draft-generator.jpg" alt="Draft generator" /></td>
  </tr>
  <tr>
    <td colspan="2"><b>Government Services Navigator</b> — official portals and missing-document detector<br/><img src="docs/screenshots/government-services.jpg" alt="Government services navigator" /></td>
  </tr>
</table>

<sub>Screenshots are taken from the application running with its synthetic demo account.</sub>

---

## 🧩 How it works

```mermaid
flowchart TD
    Q["User query<br/>English · Roman Urdu · Urdu"] --> P["Query and context processing<br/>tokenize · stop-words · Section/Article detection"]
    P --> J["Language and jurisdiction context<br/>Federal / provincial filter"]
    J --> R

    subgraph R["Hybrid retrieval  (backend/src/rag.ts)"]
        direction LR
        B["BM25 over<br/>section-level chunks"]
        S["Exact Section /<br/>Article boosts"]
        E["Urdu + Roman Urdu<br/>query expansion"]
        F["Strict jurisdiction<br/>filtering"]
    end

    R --> C["Retrieved context<br/>ranked provisions + review status"]
    C --> G{"Score above<br/>abstention threshold?"}
    G -- "no, and no gov.pk match" --> A["Abstain: explicit<br/>unverified notice"]
    G -- yes --> V["Citation / source check<br/>must match a retrieved source or allowed official URL"]
    V --> L["AI-assisted response (optional)<br/>Gemini — only with consent + server key"]
    L --> O["Organized output<br/>case · tasks · reminders · draft · service checklist"]
    V --> O
```

**System shape**

```text
 React 19 + Vite (frontend/)  ── REST /api + CORS ──►  Express + TypeScript (backend/)
                                                          ├─ SQLite via node:sqlite (WAL)
                                                          ├─ uploads/ (outside public assets)
                                                          └─ optional: Gemini · SerpAPI · Google Maps geocoding
```

---

## 🔬 Why it is more than an AI chat

| Layer | What is implemented |
|---|---|
| **Legal context** | Curated corpus of official federal and provincial statutes with provenance, issuing authority, review status and last-checked date; federal and provincial law kept separate (for example Punjab vs Sindh tenancy). |
| **Retrieval intelligence** | BM25 (k1 = 1.5) over section-level chunks; exact `Section` / `Article` regex boosts; Urdu-script and Roman Urdu query expansion; foreign-law detection; an abstention gate (score threshold 3.2 with no matching `gov.pk` result). |
| **Trust and organization** | Citation source-identity check; SHA-256 integrity; consent-gated external AI; user-confirmed extracted fields and dates; case workspace, tasks and reminders. |

---

## 🛡️ Trust and responsible AI

Implemented controls (details in [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md)):

- Salted **scrypt** password hashing; bearer sessions; self-service account deletion.
- **Ownership checks** on cases, documents and other user-owned resources (cross-user access is covered by the integration suite).
- **Upload validation**: extension, canonical MIME and magic bytes; size cap; server-generated storage paths outside public static assets.
- **Consent gate**: documents are **not** sent to Gemini unless the user opts in at upload or confirms re-analysis.
- **SHA-256 integrity**: computed server-side at upload; owner-only verification; reports match/mismatch.
- **Citation check**: citations must match a retrieved source ID or an exact allowed official URL; unsupported references are stripped.
- Security headers, API-origin (CORS) checks, request limits and role gates.
- Optional location lookup is authenticated, rate-limited, user-triggered, and rounds coordinates server-side.

**What these controls do not mean** — stated plainly:

- A citation check confirms *source identity*, **not** that a claim is legally correct.
- A SHA-256 match detects byte changes since upload. It does **not** prove authenticity, authorship, admissibility or chain of custody.
- This is an implementation summary, **not** an independent penetration test or compliance certification.

> **AAGAHI supports legal-information navigation and preliminary preparation. It does not replace professional legal advice.**

---

## 📊 Evaluation, honestly reported

Deterministic corpus evaluation — reproducible with `npm run eval` (no API key required). Full per-case table: [`EVALUATION_REPORT.md`](./EVALUATION_REPORT.md).

| Metric | Result |
|---|---|
| In-scope statutory retrieval, **recall@5** | **10 / 10** |
| Provincial **jurisdiction isolation** | **2 / 2** |
| Out-of-scope **abstention** | **2 / 2** |

Cases cover English, Roman Urdu and Urdu script across Federal, Punjab, Sindh and Balochistan (constitutional writs, FIR/CrPC, cybercrime, family law, tenancy, labour, consumer, women's rights, inheritance).

**How to read this:** the dataset is **12 synthetic cases** and has **not been independently reviewed by lawyers**. Retrieval recall is **not** legal accuracy. Not measured: claim support, answer correctness, extraction precision/recall, latency percentiles. These results show the retrieval engine behaves as designed on defined scenarios — not real-world legal reliability. A 100-case lawyer-reviewed benchmark is on the roadmap.

---

## ✅ Implementation status

| Area | Status |
|---|---|
| Hybrid legal retrieval, jurisdiction isolation, abstention | ✅ Implemented and evaluated (synthetic) |
| Citizen / lawyer / admin roles, authentication, ownership checks | ✅ Implemented |
| Case manager, tasks, reminders (user-confirmed dates), case-brief PDF | ✅ Implemented |
| Government services navigator and missing-document detector | ✅ Implemented (navigation only — no form submission) |
| SHA-256 evidence integrity and manifest | ✅ Implemented |
| English / Urdu / Roman Urdu interface toggle, voice input | ✅ Implemented |
| AI document analysis, AI-verified research answers, AI drafting | 🔑 Implemented — requires `GEMINI_API_KEY` and user consent |
| Official-domain search (`gov.pk`) | 🔑 Implemented — requires `SERPAPI_API_KEY` |
| Persistent multi-step Justice Journey, Judge Challenge Mode, Rights & Options Navigator | 🕒 Not implemented end-to-end |
| Legal-change radar with human approval workflow | 🕒 Not implemented |
| Lawyer-reviewed benchmark, independent pen-test, independent accessibility audit | 🕒 Not completed |

---

## 🚀 Quick start

**Prerequisites:** Node.js **22+** (native `node:sqlite`) and npm 10+.

```bash
git clone https://github.com/AQSA-AHMED99/AAGAHI-V2.git
cd AAGAHI-V2
npm install        # installs frontend + backend via npm workspaces
npm run dev        # starts both servers
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:3000 |

Open the frontend and choose **Try Citizen Demo**. All `/api` calls are proxied to the backend in development.

Run packages individually: `npm run dev:backend` · `npm run dev:frontend`.

---

## ⚙️ Configuration

Create a `.env` in the repository root (or in `backend/` and `frontend/`). Copy from [`.env.example`](./.env.example). **Never commit secrets** — `.gitignore` excludes all `.env*` files except the example.

| Variable | Target | Default | Description |
|---|---|---|---|
| `PORT` | Backend | `3000` | HTTP port. |
| `FRONTEND_URL` / `VITE_FRONTEND_URL` | Backend | `http://localhost:5173` | Allowed frontend origin (CORS). |
| `APP_URL` | Backend | `http://localhost:3000` | Self-referential backend URL. |
| `DB_PATH` | Backend | `../data/aagahi.db` | SQLite database file. |
| `UPLOAD_DIR` | Backend | `../uploads` | Document upload storage. |
| `DATA_DIR` | Backend | `../data` | Database and corpus data directory. |
| `VITE_API_URL` | Frontend | `""` (relative `/api`) | Backend URL when deployed separately. |
| `GEMINI_API_KEY` | Backend | `""` (optional) | AI document analysis and drafting. |
| `SERPAPI_API_KEY` | Backend | `""` (optional) | Official-domain (`gov.pk`) search. |
| `GOOGLE_MAPS_GEOCODING_API_KEY` | Backend | `""` (optional) | User-initiated city lookup. |
| `AAGAHI_DEMO_MODE` | Backend | `"false"` | Enables synthetic demo roles. |
| `ADMIN_BOOTSTRAP_PASSCODE` | Backend | `""` | Optional server-side admin claim passcode. |

---

## 🗺️ Project structure

```text
aagahi/
├── backend/                  # Express + TypeScript API
│   └── src/
│       ├── server.ts         # API routes
│       ├── db.ts             # SQLite schema and migrations
│       ├── rag.ts            # BM25 retrieval, query expansion, citation validator
│       ├── ai.ts             # Gemini integration and consent gates
│       ├── corpus.ts         # Curated federal and provincial legal sources
│       ├── seed.ts           # Corpus and synthetic demo data
│       ├── search.ts         # Official-domain search provider
│       └── eval.ts           # Retrieval and abstention evaluation
├── frontend/                 # React 19 + Vite + Tailwind SPA
│   └── src/
│       ├── views/            # Dashboard, Ask, Research, Documents, Cases, Drafts, Services…
│       ├── components/       # Shared UI (logo, voice input, motion shell)
│       └── lib/              # API client and i18n (EN / اردو / Roman)
├── tests/                    # API/security suite and Playwright E2E
├── scripts/dev.mjs           # Local dev orchestrator
└── docs/                     # Baseline and open-source research notes, screenshots
```

---

## 🧪 Testing and quality checks

```bash
npm run lint        # typecheck frontend and backend
npm run build       # production builds
npm run eval        # deterministic retrieval / isolation / abstention evaluation
npm test            # API integration suite (requires running backend)
npm run test:e2e    # Playwright end-to-end tests
```

The integration suite exercises security headers, authentication, cross-user case access, spoofed-upload rejection, consent-gated uploads, hash mismatch/restoration, owner-only integrity verification and account deletion. Automated tests are not a substitute for penetration testing, privacy review or qualified legal review.

---

## ☁️ Deployment

**Option A — independent deployment (recommended)**

| Part | Settings |
|---|---|
| Frontend (Vercel, Netlify, Cloudflare Pages…) | Build directory `frontend` · build `npm run build` · output `frontend/dist` · set `VITE_API_URL` to the backend URL |
| Backend (Cloud Run, Railway, Render, VPS…) | Root `backend` · start `node --import tsx src/server.ts` · set `PORT`, `FRONTEND_URL`, `DB_PATH` / `UPLOAD_DIR` on a persistent volume, and optional API keys |

**Option B — single container:** run `npm run build`, then `npm start`. The backend detects `frontend/dist` and serves the SPA with fallback alongside `/api/*`.

Production checklist: HTTPS; secrets from a secret manager; back up the SQLite database and `uploads/` together; keep demo mode for synthetic demonstrations only; review Gemini and SerpAPI terms, retention and user disclosures; rotate any credential that may previously have been exposed. See [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md).

---

## 🧱 Limitations and roadmap

Known limitations are listed in full in [`KNOWN_LIMITATIONS.md`](./KNOWN_LIMITATIONS.md). Highlights:

- The legal corpus is **curated and incomplete**; amendments and Gazette changes are not monitored automatically.
- Document analysis does not yet give per-field page/quote evidence and does not guarantee Urdu OCR accuracy; extracted dates and interpretations require user review.
- Government links are navigation and preparation aids — the application does not submit forms or complaints.

**Roadmap:** lawyer-reviewed 100-case benchmark · reviewed legal-change radar with human approval · evidence quotes per extracted field · independent security and accessibility audits · persistent guided Justice Journey.

---

## 📚 Documentation

| Document | Purpose |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System design, workflows, security headers |
| [EVALUATION_REPORT.md](./EVALUATION_REPORT.md) | Per-case retrieval, isolation and abstention results |
| [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) | Implemented controls and honest limitations |
| [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) | What is not done yet |
| [DEMO_GUIDE.md](./DEMO_GUIDE.md) | 3–5 minute walkthrough with demo-safety rules |
| [UPGRADE_REPORT.md](./UPGRADE_REPORT.md) · [DEPENDENCY_ASSESSMENT.md](./DEPENDENCY_ASSESSMENT.md) · [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) | Maintenance and licensing |

---

<div align="center">

**AAGAHI — From Legal Confusion to Informed Action.**

[Live demo](https://aagahi-v2-xccc.vercel.app/) · [GitHub](https://github.com/AQSA-AHMED99/AAGAHI-V2) · Capital Youth Expo 2026 — Open Innovation

<sub>AAGAHI supports legal-information navigation and preliminary preparation. It does not replace professional legal advice.</sub>

</div>
