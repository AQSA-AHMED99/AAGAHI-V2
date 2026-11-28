# AAGAHI 2.0 Baseline

## Repository and Data Safety

- Project directory: `C:\Users\SaM-Pc\Downloads\aagahi`.
- Git resolves to the parent user-home directory (`C:\Users\SaM-Pc`) on branch `master`; the project files are not tracked there, and the worktree includes unrelated user-home entries. No branch or commit was created, and no unrelated files were changed.
- `.gitignore` excludes `.env` files except `.env.example`, SQLite files/sidecars, `data/`, `uploads/`, build output, and test artifacts.
- The private `.env` and SQLite contents were not opened. Local data and uploads were not deleted or copied.
- `package-lock.json` is the npm lockfile; the installed dependencies were already available. No dependencies were added for this implementation.

## Architecture Observed

React 19 + TypeScript + Vite + Tailwind CSS frontend; Express/TypeScript server; Node built-in SQLite; server-side Gemini integration; optional SerpAPI; BM25/exact-reference legal retrieval; Playwright and axe-core tests.

## Baseline Checks

Before the current implementation changes, the recorded baseline checks were:

| Command | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run build` | Pass; large JavaScript chunk warning present |
| `npm run eval` | Pass on the existing small deterministic retrieval fixture |
| `npm test` | Not run at that baseline point |
| `npm run test:e2e` | Not run at that baseline point |

The app initially bound to port 3000 only. That prevented a safe parallel test server while an existing process was using that port; the server now accepts a validated `PORT` environment variable.

## Confirmed Constraints

- Do not infer correctness or completeness from the curated legal corpus.
- Gemini live checks require owner-supplied credentials and are intentionally excluded from deterministic tests.
- Existing documents have no upload-time hash until they are newly uploaded after the additive migration.
- Legal citation checks validate source identity/retrieval, not semantic claim support.
- Git history/branch cleanup was not attempted because the configured Git root is the user home and the project is not safely tracked there.

## Evaluation Data Safety Note

During this work, one initial `npm run eval` was run before its database side effect was identified. `server/eval.ts` calls `seedKnowledgeBase()`, which upserts seeded legal-source and government-service records and removes the obsolete `src_ict_rent_1991` row in the configured database. That run may therefore have refreshed seed records in the default local database. The database contents were not inspected and no rollback was attempted. The final evaluation run used the isolated temporary data directory. If this installation contains administrator-curated records sharing seeded IDs, compare them with a pre-run backup before relying on them.
