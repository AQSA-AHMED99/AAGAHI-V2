# AAGAHI Legal RAG & Grounding Evaluation Report

Generated: 2026-11-28T04:35:54.714Z
Mode: Deterministic Corpus RAG Evaluation
Dataset: 12 synthetic cases (10 in-scope retrieval, 2 abstention); legal review status: not independently reviewed

## Summary Metrics

| Metric | Result | Target |
| --- | --- | --- |
| In-Scope Statutory Recall@5 | **10/10 (100.0%)** | >= 90% |
| Provincial Jurisdiction Isolation | **2/2 (100.0%)** | 100% |
| Out-of-Scope Abstention Accuracy | **2/2 (100.0%)** | 100% |
| Live LLM Citation Grounding Check | **Run with --live** | 100% |

## Per-Case Results

| Case ID | Category | Lang | Jurisdiction | Top Score | Retrieval / Abstain | Jurisdiction Isolation | Live AI Check |
| --- | --- | --- | --- | --- | --- | --- | --- |
| E01_CONSTITUTION_WRIT | Constitution / Fundamental Rights | en | Federal | 71.25 | PASS | - | Skipped (--live off) |
| E02_CRPC_FIR_22A | Police / CrPC | roman | Punjab | 61.62 | PASS | - | Skipped (--live off) |
| E03_PPC_CYBER_FRAUD | Criminal / PECA Cybercrime | en | Federal | 85.17 | PASS | - | Skipped (--live off) |
| E04_FAMILY_TALAQ_URDU | Family Law (Urdu Script) | ur | Federal | 19.42 | PASS | - | Skipped (--live off) |
| E05_PUNJAB_RENT_ISOLATION | Tenancy (Punjab Isolation) | roman | Punjab | 13.39 | PASS | ISOLATED | Skipped (--live off) |
| E06_SINDH_RENT_ISOLATION | Tenancy (Sindh Isolation) | en | Sindh | 22.52 | PASS | ISOLATED | Skipped (--live off) |
| E07_LABOUR_WAGES | Labour / Employment | roman | Federal | 31.39 | PASS | - | Skipped (--live off) |
| E08_CONSUMER_PUNJAB | Consumer Protection | en | Punjab | 46.42 | PASS | - | Skipped (--live off) |
| E09_WOMEN_HARASSMENT | Women Rights | en | Federal | 40.46 | PASS | - | Skipped (--live off) |
| E10_INHERITANCE_NADRA | Inheritance & Succession | roman | Federal | 50.01 | PASS | - | Skipped (--live off) |
| E11_ABSTAIN_CRYPTO_US_TAX | Out-of-Scope Abstention (US IRS) | en | Federal | 0.00 | ABSTAIN PASS | - | Skipped (--live off) |
| E12_ABSTAIN_NONSENSE_STATUTE | Out-of-Scope Abstention (Fabricated Act) | en | Balochistan | 2.11 | ABSTAIN PASS | - | Skipped (--live off) |

## Methodology & Notes
- **Hybrid Retrieval**: BM25 over section/article-level statutory chunks + exact Section/Article regex boosts + Roman Urdu / Urdu script query expansion + strict Federal/Provincial filtering.
- **Abstention Gate**: Queries scoring below the `3.2` threshold with zero matching `gov.pk` portal results bypass freeform generation and return an explicit unverified/abstention notice.
- **Citation Validator**: Checks that corpus citations identify a retrieved source; ungrounded references are stripped. This is a source-identity check, not claim-entailment or legal-correctness verification.
- **Interpretation**: These fixture results measure only retrieval recall for the listed expected IDs, isolation for two province-specific cases, and abstention for two out-of-scope cases. They are not a legal accuracy score and do not establish coverage of Pakistan law.
- **Not measured**: Claim support, answer correctness, intent/clarification quality, extraction precision/recall, latency percentiles, and lawyer-reviewed legal quality.
- **Optional live mode**: `--live` runs only the two coded Gemini smoke checks and requires a configured server-side `GEMINI_API_KEY`; it is not part of the deterministic baseline.
