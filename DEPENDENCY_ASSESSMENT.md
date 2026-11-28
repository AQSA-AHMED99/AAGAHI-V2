# External Repository and Dependency Assessment

This document records repository integration decisions. No repository is copied wholesale into AAGAHI.

| Repository | License found | Decision | Reason |
|---|---|---|---|
| `PaddlePaddle/PaddleOCR` | Apache-2.0 | Integration optional / deferred | Strong OCR, but a separate Python runtime and models would add deployment and privacy complexity to the existing Express application. Gemini OCR remains the primary path; `needs_confirmation` fields preserve uncertainty. |
| `docling-project/docling` | MIT | Integration optional / deferred | Excellent structured document conversion, but the current Node architecture would require a separate service and benchmarked Urdu/image results before it could replace the working Gemini workflow. |
| `vibrantlabsai/ragas` | Apache-2.0 | Evaluation adapter / deferred | Useful for benchmark infrastructure, but it is a Python evaluation stack and should only be used after a qualified 100-scenario answer-key set exists. |
| `microsoft/playwright` | Apache-2.0 | Integrated for E2E testing | Lightweight TypeScript test tooling for desktop/mobile journeys, installed as a development dependency. |
| `dequelabs/axe-core` | MPL-2.0 | Integrated for accessibility testing | Automated accessibility checks complement manual keyboard, RTL, and screen-reader review. |

## Existing Official Integrations

- Google Gemini remains server-side through `@google/genai`.
- Optional SerpAPI official-domain lookup remains allowlisted to official Pakistan domains.
- The SQLite hybrid RAG and BM25 engine remains the primary legal retrieval source.
- The application does not claim that external OCR or RAG evaluations have passed unless a test explicitly verifies them.

## Deferred Heavy Services

PaddleOCR and Docling may become optional document-processing sidecars in future deployments if all of these conditions pass:

1. Urdu/Arabic-script benchmark accuracy is measured.
2. Hardware and cold-start latency remain acceptable.
3. Document privacy and retention controls are disclosed.
4. The Node application can function without the sidecar.
5. Deployment ownership and maintenance remain practical.
