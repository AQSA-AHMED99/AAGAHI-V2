# AAGAHI

**From Legal Confusion to Informed Action**

AAGAHI is a Pakistan-focused legal-information and government-service assistance platform. It helps citizens explore a curated legal corpus, understand uploaded notices and documents, organize cases and tasks, and prepare preliminary drafts in English, Urdu, and Roman Urdu. It is not a lawyer, does not guarantee legal outcomes, and does not submit filings or contact authorities.

---

## Architecture Overview

The codebase is cleanly separated into two distinct packages within an npm workspace:

- **`frontend/`**: Vite + React 19 + TypeScript + Tailwind CSS client application.
  - Development server runs on `http://localhost:5173`.
  - Configured with Vite proxy for `/api` requests to the backend during local development.
  - Supports `VITE_API_URL` to point directly to separate backend deployments with automatic `/api` fallback.
- **`backend/`**: Node.js + Express + TypeScript API server using Node's built-in SQLite (`node:sqlite`).
  - Runs on `http://localhost:3000` (configurable via `PORT`).
  - Handles legal RAG search, document uploads, OCR/text extraction, authentication, and optional Gemini/SerpAPI services.
  - Implements CORS supporting `FRONTEND_URL` / `VITE_FRONTEND_URL`, localhost origins, and preflight `OPTIONS` requests.
  - Supports configurable storage paths via `DB_PATH`, `UPLOAD_DIR`, and `DATA_DIR`.
  - Can optionally serve production static builds from `frontend/dist` when hosted as a unified container.

---

## Directory Structure

```text
aagahi/
├── backend/                  # Server-side API and database services
│   ├── src/
│   │   ├── server.ts         # Express server & API routes
│   │   ├── db.ts             # SQLite schema, migrations, connection
│   │   ├── ai.ts             # Gemini integration & consent gates
│   │   ├── rag.ts            # BM25 + keyword search & citation validator
│   │   ├── seed.ts           # Initial legal corpus & demo data
│   │   ├── corpus.ts         # Curated legal acts & provincial laws
│   │   ├── search.ts         # Official domain search provider
│   │   └── eval.ts           # RAG retrieval & abstention evaluation
│   ├── package.json          # Backend-only dependencies and scripts
│   ├── tsconfig.json         # Backend TypeScript configuration
│   └── .env.example          # Backend environment variable template
├── frontend/                 # Client-side single-page application
│   ├── src/
│   │   ├── components/       # UI components & interactive widgets
│   │   ├── views/            # Dashboard, Research, Cases, Documents views
│   │   ├── lib/              # API fetch client & telemetry helpers
│   │   ├── App.tsx           # Application navigation & auth shell
│   │   ├── main.tsx          # React 19 entry point
│   │   └── types.ts          # Shared TypeScript models
│   ├── public/               # Static assets & icons
│   ├── index.html            # Vite HTML template
│   ├── vite.config.ts        # Vite configuration with /api proxy & Tailwind
│   ├── package.json          # Frontend-only dependencies and scripts
│   ├── tsconfig.json         # Frontend TypeScript configuration
│   └── .env.example          # Frontend environment variable template
├── data/                     # Local SQLite database (aagahi.db)
├── uploads/                  # Local uploaded document storage
├── tests/                    # Integration & end-to-end test suites
│   ├── run_all.ts            # API, CORS, RAG & security test suite
│   └── e2e/                  # Playwright end-to-end tests
├── scripts/
│   └── dev.mjs               # Cross-platform orchestrator for local development
├── package.json              # Root workspace orchestrator & script hub
├── .env.example              # Unified environment variable template
└── .gitignore                # Git ignore rules for node_modules, build & data
```

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js v22+ (with native `node:sqlite` support)
- npm v10+

### 2. Install Dependencies
Run from the root directory to install all dependencies for both frontend and backend via npm workspaces:
```powershell
npm install
```

### 3. Start Both Backend and Frontend
```powershell
npm run dev
```
This launches:
- **Backend API**: `http://localhost:3000`
- **Frontend Client**: `http://localhost:5173`

You can open `http://localhost:5173` in your browser. All API requests made by the frontend to `/api` are automatically proxied to the backend on port 3000.

---

## Running Packages Individually

You can also run or develop the frontend and backend in separate terminals:

### Run Backend Only
```powershell
# From project root:
npm run dev:backend

# Or from inside backend/:
cd backend
npm run dev
```

### Run Frontend Only
```powershell
# From project root:
npm run dev:frontend

# Or from inside frontend/:
cd frontend
npm run dev
```

---

## Environment Variables & Configuration

Create a `.env` file in the root directory (or in `backend/` and `frontend/` respectively):

| Variable | Target | Default | Description |
|---|---|---|---|
| `PORT` | Backend | `3000` | HTTP port for the Express backend. |
| `FRONTEND_URL` / `VITE_FRONTEND_URL` | Backend | `http://localhost:5173` | Allowed frontend origin for CORS. |
| `APP_URL` | Backend | `http://localhost:3000` | Self-referential backend URL. |
| `DB_PATH` | Backend | `../data/aagahi.db` | Exact path to the SQLite database file. |
| `UPLOAD_DIR` | Backend | `../uploads` | Path to document upload storage. |
| `DATA_DIR` | Backend | `../data` | Directory containing database and corpus data. |
| `VITE_API_URL` | Frontend | `""` (relative `/api`) | Backend URL for the client. Set when deploying separately. |
| `GEMINI_API_KEY` | Backend | `""` (optional) | Gemini API key for AI document analysis and drafting. |
| `SERPAPI_API_KEY` | Backend | `""` (optional) | SerpAPI key for official-domain search. |
| `GOOGLE_MAPS_GEOCODING_API_KEY` | Backend | `""` (optional) | Key for user-initiated city lookup. |
| `AAGAHI_DEMO_MODE` | Backend | `"false"` | Enables synthetic demo roles. |
| `ADMIN_BOOTSTRAP_PASSCODE` | Backend | `""` | Optional server-side admin claim passcode. |

> [!NOTE]
> Keep secrets such as `GEMINI_API_KEY` and passcodes out of source control. `.gitignore` is pre-configured to ignore all `.env*` files except `.env.example`.

---

## Build & Quality Checks

Run all verification checks from root:

```powershell
# Typecheck both frontend and backend
npm run lint

# Build backend and frontend production bundles
npm run build

# Run deterministic RAG retrieval & abstention evaluation
npm run eval

# Run API integration suite (requires running backend)
npm test

# Run end-to-end tests (requires Playwright)
npm run test:e2e
```

Individual checks:
- `npm run lint:backend` / `npm run lint:frontend`
- `npm run build:backend` / `npm run build:frontend`
- `npm run test:backend`

---

## Deployment Guide

### Option A: Independent Deployment (Recommended for Cloud)
1. **Frontend (e.g., Cloudflare Pages, Vercel, Netlify, S3 + CloudFront)**:
   - Build directory: `frontend`
   - Build command: `npm run build`
   - Output directory: `frontend/dist`
   - Set environment variable: `VITE_API_URL=https://api.yourdomain.com`
2. **Backend (e.g., Google Cloud Run, Railway, Render, VPS)**:
   - Root directory: `backend`
   - Start command: `node --import tsx src/server.ts`
   - Set environment variables:
     - `PORT=8080` (or host port)
     - `FRONTEND_URL=https://app.yourdomain.com`
     - `DB_PATH=/var/data/aagahi.db` (on persistent volume)
     - `UPLOAD_DIR=/var/uploads` (on persistent volume)
     - `GEMINI_API_KEY=...`

### Option B: Unified Container / Single Host
1. Build both frontend and backend: `npm run build`
2. The backend server automatically detects `frontend/dist` and serves the static Single Page App with SPA fallback while handling all `/api/*` endpoints.
3. Start with `npm start` (or `node --import tsx backend/src/server.ts`).

---

## Privacy & Security

- **Consent Gates**: Documents are processed locally by default (OCR / plain text); content is never sent to Gemini without explicit user toggle.
- **Integrity Tracking**: Files uploaded receive a SHA-256 hash at ingress to detect any subsequent data modification.
- **CORS Protection**: Cross-origin requests from unauthorized external sites are strictly denied with `403 Cross-origin API access denied.`
- **Provincial Isolation**: Legal retrieval filters ensure provincial laws (e.g., Punjab tenancy vs. Sindh tenancy) remain isolated unless federal or cross-jurisdictional queries apply.

---

## Documentation Links

- [Architecture](./ARCHITECTURE.md)
- [Security Audit](./SECURITY_AUDIT.md)
- [Known Limitations](./KNOWN_LIMITATIONS.md)
- [Evaluation Report](./EVALUATION_REPORT.md)
- [Demo Guide](./DEMO_GUIDE.md)
- [Upgrade Report](./UPGRADE_REPORT.md)
- [Third-Party Notices](./THIRD_PARTY_NOTICES.md)
