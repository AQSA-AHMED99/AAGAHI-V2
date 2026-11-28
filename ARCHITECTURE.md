# AAGAHI Architecture

## System Overview & Separation

AAGAHI is structured as a decoupled full-stack TypeScript workspace with two primary subsystems:

```
[ Frontend: React 19 + Vite ] ──(REST /api / CORS)──> [ Backend: Express + SQLite ]
             │                                                  │
             ▼                                                  ▼
     (Browser Client)                                [ Persistent Storage ]
                                                     - data/aagahi.db (SQLite)
                                                     - uploads/ (Documents)
```

### 1. Frontend Subsystem (`frontend/`)
- **Technology**: React 19, Vite, TypeScript, Tailwind CSS, Motion, Lucide icons.
- **Port**: `5173` (development).
- **API Resolution**:
  - `src/lib/api.ts` provides `apiFetch<T>` and `resolveApiUrl`.
  - In development, relative `/api/*` calls are intercepted by Vite dev server proxy and forwarded to backend (`http://localhost:3000`).
  - In production or separated hosting, `VITE_API_URL` specifies the remote backend origin with automatic path joining and fallback.
- **Client Routing & Auth**: Session state is preserved in local memory with bearer token authorization sent on all secured requests.

### 2. Backend Subsystem (`backend/`)
- **Technology**: Node.js, Express, TypeScript (`tsx`), `node:sqlite` (native WAL mode).
- **Port**: `3000` (configurable via `PORT`).
- **CORS & Security**:
  - Configurable allowed origin via `FRONTEND_URL` / `VITE_FRONTEND_URL` and `APP_URL`.
  - All local origins (`localhost:*`, `127.0.0.1:*`) allowed for frictionless developer workflows.
  - Preflight `OPTIONS` requests responded with `204 No Content` and full credential headers.
  - Baseline defense-in-depth headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), geolocation=(self)`.
  - Cross-origin attempts from unapproved third-party domains are rejected with `403 Cross-origin API access denied.`
- **Configurable Storage**:
  - `DB_PATH`: Path to SQLite database file (defaults to `../data/aagahi.db` or `./data/aagahi.db`).
  - `UPLOAD_DIR`: Path to secure document storage (defaults to `../uploads` or `./uploads`).
  - Parent directory creation is handled automatically on startup.
- **Unified Deployment Support**:
  - If `frontend/dist` is present, the Express backend serves static production assets with SPA fallback for single-container cloud hosting.

---

## Core Workflows

1. **Authentication & Session Management**:
   - Register and login endpoints issue cryptographically random session tokens (32-byte hex).
   - Passwords hashed using Node.js `scrypt` with random salt and timing-safe comparison.
   - Self-service account deletion invalidates all sessions, cascading down to user-owned cases, tasks, and document links.

2. **Hybrid RAG & Legal Retrieval**:
   - Curated legal database indexed by topic, province, jurisdiction, and citation key.
   - Retrieval enforces provincial isolation (e.g. Punjab tenancy vs Sindh tenancy).
   - Citation identity verification confirms retrieved sources before any AI synthesis.

3. **Document Intelligence**:
   - File uploads validated against extension, canonical MIME, and magic bytes (PDF, DOCX, images, text).
   - SHA-256 integrity hash calculated at upload to provide verifiable file state.
   - Text extraction (TXT/DOCX) runs without AI; Gemini analysis requires explicit user consent.

4. **Audit Logging**:
   - Administrative and document integrity events logged immutably in SQLite `audit_logs` and `document_integrity_events`.
