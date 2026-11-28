# Open-Source Repository Research

Reviewed repository state is pinned to the commit SHAs below. No code, data corpus, legal documents, or substantial implementation text from these repositories was copied into AAGAHI.

| Repository | Inspected commit | License observed at that commit | Findings and decision |
| --- | --- | --- | --- |
| [lablnet/pakjuris](https://github.com/lablnet/pakjuris) | Not available | Not verified | GitHub returned 404 for repository/commit lookup during this review. The README/license claims in the supplied prompt could not be independently verified. No substitute repository was assumed and nothing was reused. |
| [fozankhana/paklaw-assistant](https://github.com/fozankhana/paklaw-assistant) | [`5e267c18ad32ffa1f7fe3c864dcfe7edd8ace315`](https://github.com/fozankhana/paklaw-assistant/commit/5e267c18ad32ffa1f7fe3c864dcfe7edd8ace315) | AGPL-3.0; LICENSE file and README inspected | README describes a Pakistan statute library, BM25/exact-reference retrieval, and local-model fallback. AAGAHI did not reuse code; no AGPL code was introduced. |
| [Shahzadhussain2005/aain-legal-bot](https://github.com/Shahzadhussain2005/aain-legal-bot) | [`c8a2c82023ec4fcf164b75c8b174e245b16caeed`](https://github.com/Shahzadhussain2005/aain-legal-bot/commit/c8a2c82023ec4fcf164b75c8b174e245b16caeed) | No root `LICENSE` file observed | README and root structure describe a Python/Streamlit legal RAG application with PDF parsing and chunking. Without a verified license, no source code or dataset was reused. |
| [ayeshajadoon/BarristerBot](https://github.com/ayeshajadoon/BarristerBot) | [`0d4f39e76a2f85171b85d4f7826eed75928cc7e0`](https://github.com/ayeshajadoon/BarristerBot/commit/0d4f39e76a2f85171b85d4f7826eed75928cc7e0) | MIT; LICENSE file and README inspected | README describes RAG, voice, PII masking, and a different Next.js/Hasura stack. No code, dataset, or assets were reused. |
| [hasnaatmalik/askqanoon](https://github.com/hasnaatmalik/askqanoon) | [`81bb5c5d1eb475c70ed0934ca6bb3df2550af034`](https://github.com/hasnaatmalik/askqanoon/commit/81bb5c5d1eb475c70ed0934ca6bb3df2550af034) | No root `LICENSE` file observed | README describes HyDE, multi-probe retrieval/RRF, code-level citation identity checks, abstention, and a 44-case evaluation set. No source code or evaluation data was reused. |

## Patterns and Integration Decisions

- Keep AAGAHI on its existing React/TypeScript, Express, SQLite, Gemini architecture. Do not add a Python service or vector database solely to match another project.
- AAGAHI's exact retrieved-source-ID validation and abstention remain local implementations; these are source-identity controls and do not prove claim entailment.
- AAGAHI's evidence hash is computed server-side with Node's built-in crypto module. No chain-of-custody implementation was copied.
- Existing Playwright and axe-core dependencies are used for browser journeys and automated accessibility checks.
- PaddleOCR (Apache-2.0), Docling (MIT), and Ragas (Apache-2.0) were considered as optional OCR/conversion/evaluation projects in the dependency assessment; they were not integrated because separate services and unreviewed language/quality benchmarks would add deployment and privacy complexity.
- Public legal texts, third-party curated datasets, and external sample documents were not imported during this work.

This review records the observed repository state, not a guarantee that licenses or upstream repositories will remain unchanged. Recheck upstream licenses and acquire legal review before any future code or dataset reuse.
