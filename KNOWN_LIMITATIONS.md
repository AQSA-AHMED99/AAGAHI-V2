# Known Limitations

- The legal corpus is curated and incomplete; the project does not automatically monitor Gazettes or verify every law amendment.
- Citation validation confirms source identity/retrieval, not that legal claims are supported by the cited text or legally correct.
- The deterministic evaluation currently contains 12 synthetic retrieval/abstention cases. It is not a qualified legal benchmark and is not a measure of answer accuracy.
- A persistent multi-step Justice Journey, three-mission Judge Challenge Mode with offline deterministic fixtures, and a configurable Rights & Options Navigator are not implemented end-to-end.
- There is no reviewed legal-change radar or human approval workflow for proposed statutory updates.
- Existing document analysis does not provide complete per-field evidence quotes/page references or guarantee Urdu OCR accuracy. Extracted dates and legal interpretations require user review.
- Documents uploaded before the hash migration have no original SHA-256 reference; integrity verification is unavailable for them.
- Hash matching detects byte differences since the recorded upload. It does not prove authenticity, authorship, admissibility, or an immutable chain of custody.
- Deleting a document also deletes its per-document integrity events; the separate account audit log retains the deletion action.
- Gemini analysis requires server credentials and explicit consent. AI availability, external provider terms, and retention depend on deployment configuration.
- Government links and service summaries are navigation/preparation information; the application does not submit forms or complaints.
- Lawyer directory records require independent credential verification; a pending profile is not a verified lawyer.
- A 100-case reviewed benchmark, independent security penetration test, and independent accessibility audit have not been completed.
- PDF output and extracted content should be reviewed before formal use.
