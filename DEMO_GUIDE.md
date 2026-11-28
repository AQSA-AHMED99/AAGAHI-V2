# AAGAHI Demo Guide (3–5 Minutes)

## Start

1. Run `npm run dev` and open `http://localhost:3000`.
2. Select **Try Citizen Demo**. Confirm the dashboard’s synthetic-data banner is visible.
3. If Gemini credentials are not configured, the core navigation, corpus search, and local-only upload/hash flow remain demonstrable.

## Suggested Walkthrough

1. **Citizen context (30 sec):** Start at the dashboard’s Rawalpindi tenant-notice sample journey. Point out that the account and case are synthetic.
2. **Document understanding (60 sec):** Open Document Intelligence and select the sample notice. Review its original/extracted text and extracted fields; explain that AI-generated fields require human confirmation.
3. **Privacy and integrity (45 sec):** Upload a small synthetic `.txt` fixture without checking the Gemini-consent box. Confirm the UI says the file was stored locally and not sent to Gemini. Select **Verify Integrity**, then download the JSON evidence manifest. Explain that hash matching detects byte changes only.
4. **Jurisdiction and sources (60 sec):** Open Legal Research, select Punjab, and search a tenant issue. Show the retrieved source and its review status. Explain that the citation check confirms source identity, not legal correctness.
5. **Safe boundaries (30 sec):** Search an out-of-scope question and show the available corpus/abstention behavior. Do not promise that every AI path can run without Gemini.
6. **Close (30 sec):** Show Cases or Government Services and explain that AAGAHI helps organize information; it does not file complaints, contact officials, or guarantee an outcome.

## Demo Safety

- Use only seeded synthetic accounts and facts. Do not upload real legal documents during a public demo.
- When uploading, leave Gemini consent unchecked unless a live AI demo is intentional and the data is synthetic.
- Never display the real `.env`, API keys, real user records, database files, or uploads.
- There is no claim here that a three-mission Judge Challenge Mode or one-click synthetic reset is implemented.
