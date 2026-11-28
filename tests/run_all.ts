import assert from 'node:assert/strict';
import fs from 'node:fs';
import { db } from '../backend/src/db.ts';
import { searchLegalCorpus, validateCitations } from '../backend/src/rag.ts';

const BASE = process.env.AAGAHI_TEST_URL || 'http://localhost:3000';

async function api(path: string, opts: RequestInit & { token?: string } = {}) {
  const headers = new Headers(opts.headers || {});
  if (opts.token) {
    headers.set('Authorization', `Bearer ${opts.token}`);
  }
  if (!(opts.body instanceof FormData) && !headers.has('Content-Type') && opts.body) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, json };
}

async function runTests() {
  const runLiveAi = process.argv.includes('--live-ai');
  console.log(`Running AAGAHI integration suite against ${BASE} (live AI = ${runLiveAi})...`);

  // 1. Health & Security Headers
  const health = await api('/api/health');
  assert.equal(health.status, 200, 'Health endpoint should return 200');
  assert.equal(health.json.status, 'ok');
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(health.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(health.headers.get('permissions-policy') || '', /geolocation=\(self\)/);

  // CORS verification for frontend origin
  const corsPreflight = await fetch(`${BASE}/api/health`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:5173',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
  assert.equal(corsPreflight.status, 204, 'OPTIONS preflight should return 204');
  assert.equal(corsPreflight.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.match(corsPreflight.headers.get('access-control-allow-methods') || '', /GET/);

  const corsGet = await fetch(`${BASE}/api/health`, {
    headers: {
      Origin: 'http://localhost:5173',
    },
  });
  assert.equal(corsGet.status, 200);
  assert.equal(corsGet.headers.get('access-control-allow-origin'), 'http://localhost:5173');

  console.log(`[PASS] 1. Health, CORS & security headers verified (gemini=${Boolean(health.json.geminiConfigured)}, serpapi=${Boolean(health.json.serpApiConfigured)})`);

  // 2. Auth: Register User A & User B, Duplicate rejection, Bad login
  const suffix = Date.now();
  const emailA = `citizen_a_${suffix}@example.com`;
  const emailB = `citizen_b_${suffix}@example.com`;
  const emailLawyer = `lawyer_${suffix}@example.com`;

  const regA = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: emailA,
      name: 'Citizen Alpha',
      password: 'Password123!',
      role: 'citizen',
      province: 'Punjab',
      city: 'Lahore',
    }),
  });
  assert.equal(regA.status, 201, 'User A registration should succeed');
  const tokenA = String(regA.json.token);

  const unauthLocation = await api('/api/location/reverse-geocode', {
    method: 'POST',
    body: JSON.stringify({ latitude: 33.6, longitude: 73.0 }),
  });
  assert.equal(unauthLocation.status, 401, 'Location lookup should require authentication');
  const invalidLocation = await api('/api/location/reverse-geocode', {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({ latitude: 91, longitude: 73.0 }),
  });
  assert.equal(invalidLocation.status, 400, 'Out-of-range coordinates should be rejected');
  if (!health.json.locationGeocodingConfigured) {
    const unconfiguredLocation = await api('/api/location/reverse-geocode', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ latitude: 33.6, longitude: 73.0 }),
    });
    assert.equal(unconfiguredLocation.status, 503, 'Location lookup should report missing provider configuration');
  }

  const dupA = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: emailA,
      name: 'Citizen Alpha Dup',
      password: 'Password123!',
      role: 'citizen',
    }),
  });
  assert.equal(dupA.status, 409, 'Duplicate email should return 409');

  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: emailA, password: 'WrongPassword!' }),
  });
  assert.equal(badLogin.status, 401, 'Bad password should return 401');

  const regB = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: emailB,
      name: 'Citizen Beta',
      password: 'Password123!',
      role: 'citizen',
      province: 'Sindh',
      city: 'Karachi',
    }),
  });
  assert.equal(regB.status, 201, 'User B registration should succeed');
  const tokenB = String(regB.json.token);

  const regWithoutLocation = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: `citizen_no_location_${suffix}@example.com`,
      name: 'Citizen Location Optional',
      password: 'Password123!',
      role: 'citizen',
    }),
  });
  assert.equal(regWithoutLocation.status, 201, 'Registration should not require or guess a location');
  const userWithoutLocation = regWithoutLocation.json.user as { city: string; province: string };
  assert.equal(userWithoutLocation.city, '', 'Missing city should remain unset, not default to Lahore');
  assert.equal(userWithoutLocation.province, '', 'Missing province should remain unset');
  const tokenWithoutLocation = String(regWithoutLocation.json.token);

  const regLawyer = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: emailLawyer,
      name: 'Advocate Tariq Test',
      password: 'Password123!',
      role: 'lawyer',
      province: 'Punjab',
      city: 'Rawalpindi',
      barCouncilNo: 'PBC-TEST-991',
    }),
  });
  assert.equal(regLawyer.status, 201, 'Lawyer registration should succeed');
  const tokenLawyer = String(regLawyer.json.token);
  console.log('[PASS] 2. Authentication, duplicate rejection & role registration verified');

  const impactEvent = await api('/api/impact/event', {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({
      eventName: 'document_uploaded',
      module: 'document_intelligence',
      metadata: { format: 'pdf', noPersonalData: true },
    }),
  });
  assert.equal(impactEvent.status, 201, 'Consent-safe impact event should be accepted');

  // 3. RAG Corpus Search & Provincial Isolation
  const punjabSearch = await api('/api/research/search?q=kiraya+eviction&jurisdiction=Punjab', { token: tokenA });
  assert.equal(punjabSearch.status, 200);
  const punjabChunks = (punjabSearch.json.chunks as Array<{ sourceId: string }>) || [];
  assert.ok(punjabChunks.some((c) => c.sourceId === 'src_punjab_rent_2009'), 'Punjab rent search must match Punjab Rented Premises Act');
  assert.ok(!punjabChunks.some((c) => c.sourceId === 'src_sindh_rent_1979'), 'Punjab search must strictly exclude Sindh rent law');

  const sindhSearch = await api('/api/research/search?q=tenant+eviction&jurisdiction=Sindh', { token: tokenB });
  assert.equal(sindhSearch.status, 200);
  const sindhChunks = (sindhSearch.json.chunks as Array<{ sourceId: string }>) || [];
  assert.ok(sindhChunks.some((c) => c.sourceId === 'src_sindh_rent_1979'), 'Sindh rent search must match Sindh Rented Premises Ordinance');
  assert.ok(!sindhChunks.some((c) => c.sourceId === 'src_punjab_rent_2009'), 'Sindh search must strictly exclude Punjab rent law');
  const retrievedForAudit = searchLegalCorpus({ query: 'kiraya eviction', jurisdiction: 'Punjab', limit: 1 }).chunks;
  assert.ok(retrievedForAudit.length > 0, 'Citation audit fixture should retrieve a legal source');
  const validSourceId = retrievedForAudit[0].sourceId;
  const validCitation = validateCitations({
    cited: [{ id: validSourceId, title: retrievedForAudit[0].sourceTitle }],
    retrievedChunks: retrievedForAudit,
  });
  assert.equal(validCitation.validatedCitations.length, 1, 'Exact retrieved source ID should validate');
  const titleOnlyCitation = validateCitations({
    cited: [{ title: retrievedForAudit[0].sourceTitle }],
    retrievedChunks: retrievedForAudit,
  });
  assert.equal(titleOnlyCitation.removedCount, 1, 'Title-only citations must not be treated as grounded');
  const forgedIdCitation = validateCitations({
    cited: [{ id: 'forged_source_id', title: retrievedForAudit[0].sourceTitle }],
    retrievedChunks: retrievedForAudit,
  });
  assert.equal(forgedIdCitation.removedCount, 1, 'A forged source ID must not be rescued by a matching title');
  console.log('[PASS] 3. Hybrid RAG search & Punjab vs Sindh provincial isolation verified');

  // 4. Case CRUD + Timeline Evidence + Saved Research + BOLA/IDOR Checks
  const createCaseA = await api('/api/cases', {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({
      title: 'Test Rent Notice Dispute',
      category: 'Legal notice',
      description: 'Landlord threatening eviction without Rent Tribunal order.',
      jurisdiction: 'Punjab',
      location: 'Lahore',
    }),
  });
  assert.equal(createCaseA.status, 201);
  const caseAId = String(createCaseA.json.id);

  // User B must NOT access User A's case
  const bolaGetCase = await api(`/api/cases/${caseAId}`, { token: tokenB });
  assert.equal(bolaGetCase.status, 404, 'Cross-user case read must be blocked');
  const bolaDeleteCase = await api(`/api/cases/${caseAId}`, { method: 'DELETE', token: tokenB });
  assert.equal(bolaDeleteCase.status, 404, 'Cross-user case delete must be blocked');

  // Add timeline evidence note
  const addEvent = await api(`/api/cases/${caseAId}/events`, {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({
      eventType: 'evidence_note',
      title: 'Rent Receipt Logged',
      details: 'Paid monthly rent via bank transfer',
      evidenceRef: 'Bank Ref #TXN-7788',
    }),
  });
  assert.equal(addEvent.status, 201);

  // Save research linked to Case A & check User B cannot delete it
  const saveRes = await api('/api/research/saved', {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({
      question: 'Punjab eviction notice rules',
      jurisdiction: 'Punjab',
      caseId: caseAId,
      answer: { shortAnswer: 'Tenancy eviction requires Rent Tribunal grounds.', applicableProvision: 'Section 15' },
      citations: [],
    }),
  });
  assert.equal(saveRes.status, 201);
  const savedResId = String(saveRes.json.id);

  const bolaDelSaved = await api(`/api/research/saved/${savedResId}`, { method: 'DELETE', token: tokenB });
  assert.equal(bolaDelSaved.status, 404, 'Cross-user saved research delete must be blocked');

  // User B trying to link research to User A's case must return 403
  const bolaSaveToForeignCase = await api('/api/research/saved', {
    method: 'POST',
    token: tokenB,
    body: JSON.stringify({
      question: 'Unauthorized case link test',
      jurisdiction: 'Punjab',
      caseId: caseAId,
      answer: { shortAnswer: 'x' },
    }),
  });
  assert.equal(bolaSaveToForeignCase.status, 403, 'Linking saved research to another user case must return 403');

  const caseADetail = await api(`/api/cases/${caseAId}`, { token: tokenA });
  assert.equal(caseADetail.status, 200);
  assert.ok(((caseADetail.json.savedResearch as unknown[]) || []).length === 1, 'Saved research should appear inside case detail');
  console.log('[PASS] 4. Case CRUD, timeline evidence, saved research & cross-user BOLA protection verified');

  // Upload without AI consent must remain local, record a server-side hash, and support integrity verification.
  const evidenceFd = new FormData();
  evidenceFd.append('file', new Blob(['Synthetic evidence integrity fixture.'], { type: 'text/plain' }), `integrity-${suffix}.txt`);
  evidenceFd.append('caseId', caseAId);
  evidenceFd.append('consentToGemini', 'false');
  const evidenceUpload = await api('/api/documents/upload', { method: 'POST', token: tokenA, body: evidenceFd });
  assert.equal(evidenceUpload.status, 201, 'Local-only synthetic evidence upload should succeed');
  assert.equal(evidenceUpload.json.aiSkipped, true, 'AI should be skipped when explicit consent is absent');
  const evidenceDoc = evidenceUpload.json.document as {
    id: string;
    sha256: string;
    integrityEvents: Array<{ event_type: string; result: string }>;
  };
  assert.match(evidenceDoc.sha256, /^[a-f0-9]{64}$/, 'Server should return a SHA-256 digest for stored bytes');
  assert.equal(evidenceDoc.integrityEvents[0]?.event_type, 'uploaded', 'Upload response should include its initial integrity event');

  const noConsentAnalysis = await api(`/api/documents/${evidenceDoc.id}/analyze`, {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({ consentToGemini: false }),
  });
  assert.equal(noConsentAnalysis.status, 400, 'Document analysis must reject requests without explicit consent');

  const integrityEvents = await api('/api/documents', { token: tokenA });
  const storedEvidence = ((integrityEvents.json.documents as Array<{ id: string; integrityEvents: Array<{ event_type: string }> }>) || [])
    .find((doc) => doc.id === evidenceDoc.id);
  assert.ok(storedEvidence?.integrityEvents.some((event) => event.event_type === 'uploaded'), 'Upload event should be recorded');

  const foreignVerify = await api(`/api/documents/${evidenceDoc.id}/verify-integrity`, { method: 'POST', token: tokenB });
  assert.equal(foreignVerify.status, 404, 'Other users must not verify or infer document integrity');
  const foreignDownload = await api(`/api/documents/${evidenceDoc.id}/download`, { token: tokenB });
  assert.equal(foreignDownload.status, 404, 'Other users must not download private evidence');

  const evidencePath = db.prepare('SELECT stored_path FROM documents WHERE id = ?').get(evidenceDoc.id) as { stored_path: string };
  const originalEvidenceBytes = fs.readFileSync(evidencePath.stored_path);
  try {
    fs.appendFileSync(evidencePath.stored_path, Buffer.from('tampered'));
    const mismatch = await api(`/api/documents/${evidenceDoc.id}/verify-integrity`, { method: 'POST', token: tokenA });
    assert.equal(mismatch.status, 200);
    assert.equal(mismatch.json.status, 'mismatch', 'Modified stored bytes must report a hash mismatch');
  } finally {
    fs.writeFileSync(evidencePath.stored_path, originalEvidenceBytes);
  }
  const restoredMatch = await api(`/api/documents/${evidenceDoc.id}/verify-integrity`, { method: 'POST', token: tokenA });
  assert.equal(restoredMatch.json.status, 'match', 'Restored bytes must match the recorded upload hash');
  const deleteEvidence = await api(`/api/documents/${evidenceDoc.id}`, { method: 'DELETE', token: tokenA });
  assert.equal(deleteEvidence.status, 200, 'Owner should be able to delete evidence');
  const deletionAudit = db.prepare(
    "SELECT action FROM audit_logs WHERE target_id = ? AND action = 'document_deleted'"
  ).get(evidenceDoc.id) as { action: string } | undefined;
  assert.equal(deletionAudit?.action, 'document_deleted', 'Document deletion should remain in the account audit log');
  const remainingIntegrityEvents = db.prepare(
    'SELECT COUNT(*) AS count FROM document_integrity_events WHERE document_id = ?'
  ).get(evidenceDoc.id) as { count: number };
  assert.equal(remainingIntegrityEvents.count, 0, 'Per-document integrity events should be removed with the document');
  console.log('[PASS] 5. Explicit Gemini consent, evidence SHA-256, tamper detection & ownership verified');

  // 5. Upload Security Validation (Magic Bytes Spoofing Reject)
  const spoofFd = new FormData();
  const exeHeader = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]); // MZ PE header disguised as .pdf
  spoofFd.append('file', new Blob([exeHeader], { type: 'application/pdf' }), 'malicious.pdf');
  const spoofUpload = await api('/api/documents/upload', {
    method: 'POST',
    token: tokenA,
    body: spoofFd,
  });
  assert.equal(spoofUpload.status, 400, 'Spoofed EXE disguised as PDF must be rejected by magic bytes validator');
  console.log('[PASS] 5. File upload magic-bytes spoofing defense verified');

  // 6. Lawyer Verification Evidence & Consent-Based Consultation
  const updateLawyer = await api('/api/lawyers/my-profile', {
    method: 'PUT',
    token: tokenLawyer,
    body: JSON.stringify({
      barCouncilNo: 'PBC-TEST-991',
      province: 'Punjab',
      city: 'Rawalpindi',
      verificationEvidence: 'Punjab Bar Council Roll #991, District Courts Rawalpindi',
      bio: 'Tenancy and civil practice.',
    }),
  });
  assert.equal(updateLawyer.status, 200);
  assert.equal(updateLawyer.json.verificationStatus, 'pending');

  const lawyersList = await api('/api/lawyers', { token: tokenA });
  const myTestLawyer = ((lawyersList.json.lawyers as Array<{ id: string; userId: string }>) || []).find(
    (l) => l.userId === String((regLawyer.json.user as { id: string }).id)
  );
  assert.ok(myTestLawyer, 'Registered lawyer profile should appear in functional directory');

  const noConsentConsult = await api('/api/consultations', {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({
      lawyerProfileId: myTestLawyer!.id,
      caseId: caseAId,
      consentGranted: false,
      citizenNote: 'Should fail without consent',
    }),
  });
  assert.equal(noConsentConsult.status, 400, 'Consultation without explicit consent must be rejected');

  const validConsult = await api('/api/consultations', {
    method: 'POST',
    token: tokenA,
    body: JSON.stringify({
      lawyerProfileId: myTestLawyer!.id,
      caseId: caseAId,
      consentGranted: true,
      citizenNote: 'Please review my tenancy dispute.',
    }),
  });
  assert.equal(validConsult.status, 201);
  console.log('[PASS] 6. Lawyer profile evidence & consent-gated consultation verified');

  // 7. Demo Admin Knowledge Base Stewardship (Source Ingestion & Statuses)
  const demoAdminLogin = await api('/api/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ role: 'admin' }),
  });
  assert.equal(demoAdminLogin.status, 200);
  const demoAdminToken = String(demoAdminLogin.json.token);

  const addSource = await api('/api/admin/sources', {
    method: 'POST',
    token: demoAdminToken,
    body: JSON.stringify({
      title: 'Test Right to Information Ordinance Check',
      officialUrl: 'https://pakistancode.gov.pk/english/index.php',
      jurisdiction: 'Federal',
      topic: 'RTI',
      summary: 'Citizens may request public records from federal bodies.',
      documentContent: 'Section 12: Public bodies must respond to information requests within statutory working days.',
      reviewStatus: 'under_review',
    }),
  });
  assert.equal(addSource.status, 403, 'Demo admin must not mutate real legal sources');
  console.log('[PASS] 7. Demo admin source mutation blocked; real-admin authorization required');

  // 8. Optional Live AI End-to-End Checks (spaced to avoid rate-limit bursts)
  try {
    if (runLiveAi && health.json.geminiConfigured) {
      const askRes = await api('/api/ask', {
        method: 'POST',
        token: tokenA,
        body: JSON.stringify({
          message: 'Lahore mein landlord bina notice ghar khali karne ki dhamki de raha hai',
          language: 'roman',
          jurisdiction: 'Punjab',
        }),
      });
      assert.equal(askRes.status, 200, `Ask AAGAHI failed: ${JSON.stringify(askRes.json)}`);
      const assistantMsg = askRes.json.assistantMessage as { structured: { citationValidation?: { groundedCount: number } } };
      assert.ok(assistantMsg.structured.citationValidation, 'Ask response must include citationValidation');

      const abstainRes = await api('/api/research/query', {
        method: 'POST',
        token: tokenA,
        body: JSON.stringify({
          question: 'Explain Delaware US LLC Form 5472 IRS tax penalty abatement',
          jurisdiction: 'Federal',
          language: 'en',
          includeOfficialWebSearch: false,
        }),
      });
      assert.equal(abstainRes.status, 200);
      const abstainBody = abstainRes.json.result as { abstained?: boolean; verifiedCoverage?: boolean };
      assert.equal(abstainBody.abstained, true, 'Out-of-scope query must trigger Abstention Gate');
      assert.equal(abstainBody.verifiedCoverage, false);

      await new Promise((r) => setTimeout(r, 6000));

      const draftRes = await api('/api/drafts/generate', {
        method: 'POST',
        token: tokenA,
        body: JSON.stringify({
          draftType: 'Consumer 15-day prior notice',
          language: 'en',
          jurisdiction: 'Punjab',
          facts: 'Bought defective refrigerator on 10 Nov 2026 in Lahore for Rs. 95,000, seller refused repair.',
        }),
      });
      assert.equal(draftRes.status, 201, `Draft generation failed: ${JSON.stringify(draftRes.json)}`);
      console.log('[PASS] 8. Live AI checks (Ask AAGAHI, Abstention Gate, Preliminary Draft) verified');
    } else {
      console.log('[SKIP] 8. Live AI checks skipped (pass --live-ai to run live Gemini verification)');
    }
  } finally {
    // 9. Cleanup: Delete Case A + Delete Test Accounts (verify self-service DELETE /api/auth/account)
    await api(`/api/cases/${caseAId}`, { method: 'DELETE', token: tokenA });
    for (const tk of [tokenA, tokenB, tokenWithoutLocation, tokenLawyer]) {
      const delAcc = await api('/api/auth/account', { method: 'DELETE', token: tk });
      assert.equal(delAcc.status, 200, 'Self-service account deletion should succeed');
    }
    const verifyDeleted = await api('/api/auth/me', { token: tokenA });
    assert.equal(verifyDeleted.status, 401, 'Session must be invalidated after account deletion');
    console.log('[PASS] 9. Case deletion & self-service account removal verified');
  }

  console.log('\nALL INTEGRATION TESTS PASSED.');
}

runTests().catch((err) => {
  console.error('\nTEST FAILURE:', err);
  process.exit(1);
});
