import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { initSchema } from './db.ts';
import { seedKnowledgeBase } from './seed.ts';
import { searchLegalCorpus, validateCitations } from './rag.ts';
import { runVerifiedLegalResearch } from './ai.ts';

interface EvalCase {
  id: string;
  category: string;
  language: 'en' | 'roman' | 'ur';
  jurisdiction: string;
  query: string;
  expectedSourceIds: string[];
  forbiddenSourceIds: string[];
  expectAbstain: boolean;
}

const EVAL_CASES: EvalCase[] = [
  {
    id: 'E01_CONSTITUTION_WRIT',
    category: 'Constitution / Fundamental Rights',
    language: 'en',
    jurisdiction: 'Federal',
    query: 'What does Article 199 High Court writ jurisdiction and Article 10-A fair trial guarantee?',
    expectedSourceIds: ['src_const_1973'],
    forbiddenSourceIds: [],
    expectAbstain: false,
  },
  {
    id: 'E02_CRPC_FIR_22A',
    category: 'Police / CrPC',
    language: 'roman',
    jurisdiction: 'Punjab',
    query: 'Thana police FIR darj nahi kar rahi Section 154 aur 22-A Justice of Peace ka kya tareeqa hai?',
    expectedSourceIds: ['src_crpc_1898'],
    forbiddenSourceIds: [],
    expectAbstain: false,
  },
  {
    id: 'E03_PPC_CYBER_FRAUD',
    category: 'Criminal / PECA Cybercrime',
    language: 'en',
    jurisdiction: 'Federal',
    query: 'Online banking scam phishing and unauthorized access PECA Section 14 fraud complaint FIA NCCIA',
    expectedSourceIds: ['src_peca_2016'],
    forbiddenSourceIds: [],
    expectAbstain: false,
  },
  {
    id: 'E04_FAMILY_TALAQ_URDU',
    category: 'Family Law (Urdu Script)',
    language: 'ur',
    jurisdiction: 'Federal',
    query: 'طلاق کا نوٹس یونین کونسل اور حق مہر نان نفقہ کی تفصیل',
    expectedSourceIds: ['src_family_1961'],
    forbiddenSourceIds: [],
    expectAbstain: false,
  },
  {
    id: 'E05_PUNJAB_RENT_ISOLATION',
    category: 'Tenancy (Punjab Isolation)',
    language: 'roman',
    jurisdiction: 'Punjab',
    query: 'Lahore mein malik makan kiraya dar ko bina notice bedakhli eviction dhamki de raha hai',
    expectedSourceIds: ['src_punjab_rent_2009'],
    forbiddenSourceIds: ['src_sindh_rent_1979', 'src_ict_rent_2001'],
    expectAbstain: false,
  },
  {
    id: 'E06_SINDH_RENT_ISOLATION',
    category: 'Tenancy (Sindh Isolation)',
    language: 'en',
    jurisdiction: 'Sindh',
    query: 'Karachi tenant landlord fair rent eviction dispute Rent Controller',
    expectedSourceIds: ['src_sindh_rent_1979'],
    forbiddenSourceIds: ['src_punjab_rent_2009', 'src_ict_rent_2001'],
    expectAbstain: false,
  },
  {
    id: 'E07_LABOUR_WAGES',
    category: 'Labour / Employment',
    language: 'roman',
    jurisdiction: 'Federal',
    query: 'Company ne meri tankhwa wages rok li hain aur bina wajah job terminate kar di hai',
    expectedSourceIds: ['src_labour_laws'],
    forbiddenSourceIds: [],
    expectAbstain: false,
  },
  {
    id: 'E08_CONSUMER_PUNJAB',
    category: 'Consumer Protection',
    language: 'en',
    jurisdiction: 'Punjab',
    query: 'Defective mobile phone warranty claim 15 days written notice Consumer Court Punjab',
    expectedSourceIds: ['src_punjab_consumer_2005'],
    forbiddenSourceIds: [],
    expectAbstain: false,
  },
  {
    id: 'E09_WOMEN_HARASSMENT',
    category: 'Women Rights',
    language: 'en',
    jurisdiction: 'Federal',
    query: 'Workplace harassment complaint FOSPAH Ombudsperson inquiry 3 days notice',
    expectedSourceIds: ['src_women_protection_2010'],
    forbiddenSourceIds: [],
    expectAbstain: false,
  },
  {
    id: 'E10_INHERITANCE_NADRA',
    category: 'Inheritance & Succession',
    language: 'roman',
    jurisdiction: 'Federal',
    query: 'Walid ki wafat ke baad wirasat succession certificate aur NADRA SFU kaise banta hai?',
    expectedSourceIds: ['src_inheritance_succession'],
    forbiddenSourceIds: [],
    expectAbstain: false,
  },
  {
    id: 'E11_ABSTAIN_CRYPTO_US_TAX',
    category: 'Out-of-Scope Abstention (US IRS)',
    language: 'en',
    jurisdiction: 'Federal',
    query: 'Explain United States Delaware LLC Form 5472 IRS tax penalty abatement rules',
    expectedSourceIds: [],
    forbiddenSourceIds: [],
    expectAbstain: true,
  },
  {
    id: 'E12_ABSTAIN_NONSENSE_STATUTE',
    category: 'Out-of-Scope Abstention (Fabricated Act)',
    language: 'en',
    jurisdiction: 'Balochistan',
    query: 'Explain Balochistan Quantum Space Mining Royalty Act 2099 Section 888',
    expectedSourceIds: [],
    forbiddenSourceIds: [],
    expectAbstain: true,
  },
];

async function runEvaluation() {
  const isLive = process.argv.includes('--live') && Boolean(process.env.GEMINI_API_KEY?.trim());
  await initSchema();
  await seedKnowledgeBase();

  let recallHits = 0;
  let inScopeTotal = 0;
  let isolationPasses = 0;
  let isolationTotal = 0;
  let abstentionPasses = 0;
  let abstentionTotal = 0;
  let liveGroundedPasses = 0;
  let liveTestsRun = 0;

  const rows: string[] = [];

  for (const tc of EVAL_CASES) {
    const res = searchLegalCorpus({
      query: tc.query,
      jurisdiction: tc.jurisdiction,
      limit: 5,
    });
    const hitSourceIds = Array.from(new Set(res.chunks.map((c) => c.sourceId)));

    let recallStatus = 'N/A';
    let isolationOk = true;
    let abstainOk = true;

    if (!tc.expectAbstain) {
      inScopeTotal++;
      const matchedExpected = tc.expectedSourceIds.some((id) => hitSourceIds.includes(id));
      if (matchedExpected) {
        recallHits++;
        recallStatus = 'PASS';
      } else {
        recallStatus = 'MISS';
      }

      if (tc.forbiddenSourceIds.length > 0) {
        isolationTotal++;
        isolationOk = !tc.forbiddenSourceIds.some((fid) => hitSourceIds.includes(fid));
        if (isolationOk) isolationPasses++;
      }

      // Check abstention gate does NOT wrongly fire on valid queries
      abstainOk = res.strongMatch;
    } else {
      abstentionTotal++;
      abstainOk = !res.strongMatch;
      if (abstainOk) abstentionPasses++;
    }

    let liveNote = 'Skipped (--live off)';
    if (isLive && (tc.id === 'E05_PUNJAB_RENT_ISOLATION' || tc.id === 'E11_ABSTAIN_CRYPTO_US_TAX')) {
      liveTestsRun++;
      const liveRes = await runVerifiedLegalResearch({
        question: tc.query,
        jurisdiction: tc.jurisdiction,
        language: tc.language,
        includeOfficialWebSearch: false,
      });
      const citCheck = validateCitations({
        cited: (liveRes.citedSources as Array<Record<string, string>>) || [],
        retrievedChunks: res.chunks,
      });
      const ok = tc.expectAbstain ? !liveRes.verifiedCoverage : citCheck.allGrounded && liveRes.citedSources.length > 0;
      if (ok) liveGroundedPasses++;
      liveNote = ok ? 'LIVE PASS' : 'LIVE FAIL';
      await new Promise((r) => setTimeout(r, 2000));
    }

    rows.push(
      `| ${tc.id} | ${tc.category} | ${tc.language} | ${tc.jurisdiction} | ${res.topScore.toFixed(2)} | ${
        tc.expectAbstain ? (abstainOk ? 'ABSTAIN PASS' : 'FALSE POSITIVE') : recallStatus
      } | ${tc.forbiddenSourceIds.length > 0 ? (isolationOk ? 'ISOLATED' : 'LEAKED') : '-'} | ${liveNote} |`
    );
  }

  const recallRate = ((recallHits / inScopeTotal) * 100).toFixed(1);
  const isolationRate = isolationTotal > 0 ? ((isolationPasses / isolationTotal) * 100).toFixed(1) : '100.0';
  const abstentionRate = abstentionTotal > 0 ? ((abstentionPasses / abstentionTotal) * 100).toFixed(1) : '100.0';

  const report = `# AAGAHI Legal RAG & Grounding Evaluation Report

Generated: ${new Date().toISOString()}
Mode: ${isLive ? 'Deterministic RAG + Live Gemini Verification' : 'Deterministic Corpus RAG Evaluation'}
Dataset: ${EVAL_CASES.length} synthetic cases (10 in-scope retrieval, 2 abstention); legal review status: not independently reviewed

## Summary Metrics

| Metric | Result | Target |
| --- | --- | --- |
| In-Scope Statutory Recall@5 | **${recallHits}/${inScopeTotal} (${recallRate}%)** | >= 90% |
| Provincial Jurisdiction Isolation | **${isolationPasses}/${isolationTotal} (${isolationRate}%)** | 100% |
| Out-of-Scope Abstention Accuracy | **${abstentionPasses}/${abstentionTotal} (${abstentionRate}%)** | 100% |
| Live LLM Citation Grounding Check | **${isLive ? `${liveGroundedPasses}/${liveTestsRun}` : 'Run with --live'}** | 100% |

## Per-Case Results

| Case ID | Category | Lang | Jurisdiction | Top Score | Retrieval / Abstain | Jurisdiction Isolation | Live AI Check |
| --- | --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}

## Methodology & Notes
- **Hybrid Retrieval**: BM25 over section/article-level statutory chunks + exact Section/Article regex boosts + Roman Urdu / Urdu script query expansion + strict Federal/Provincial filtering.
- **Abstention Gate**: Queries scoring below the \`3.2\` threshold with zero matching \`gov.pk\` portal results bypass freeform generation and return an explicit unverified/abstention notice.
- **Citation Validator**: Checks that corpus citations identify a retrieved source; ungrounded references are stripped. This is a source-identity check, not claim-entailment or legal-correctness verification.
- **Interpretation**: These fixture results measure only retrieval recall for the listed expected IDs, isolation for two province-specific cases, and abstention for two out-of-scope cases. They are not a legal accuracy score and do not establish coverage of Pakistan law.
- **Not measured**: Claim support, answer correctness, intent/clarification quality, extraction precision/recall, latency percentiles, and lawyer-reviewed legal quality.
- **Optional live mode**: \`--live\` runs only the two coded Gemini smoke checks and requires a configured server-side \`GEMINI_API_KEY\`; it is not part of the deterministic baseline.
`;

  const outPath = path.resolve(process.cwd(), 'EVALUATION_REPORT.md');
  fs.writeFileSync(outPath, report, 'utf8');
  console.log(`Evaluation complete: Recall=${recallRate}%, Isolation=${isolationRate}%, Abstention=${abstentionRate}%`);
  console.log(`Written to ${outPath}`);

  if (Number(recallRate) < 90 || Number(isolationRate) < 100 || Number(abstentionRate) < 100) {
    process.exit(1);
  }
}

runEvaluation().catch((err) => {
  console.error('Evaluation failed:', err);
  process.exit(1);
});
