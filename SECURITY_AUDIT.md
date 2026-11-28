# AAGAHI Security and Privacy Notes

## Scope

This is an implementation summary, not an independent penetration test or legal/privacy compliance certification. The `.env` file was not opened or modified.

## Implemented Controls

- Password hashes use salted scrypt; authenticated API routes use bearer sessions.
- Case/document and other user-owned API operations apply ownership checks. Integration tests exercise cross-user case access and document-integrity verification.
- Upload handling applies size/type/magic-byte checks and stores files outside public static assets using server-generated storage paths.
- Uploaded documents are not submitted for Gemini analysis unless the user opts in at upload or explicitly confirms re-analysis.
- Server-computed SHA-256 values support later byte-integrity comparison. Verification is owner-only and reports a match/mismatch, not authenticity or admissibility.
- Source citations in legal research must match a retrieved source ID or an exact allowed official URL; unsupported citations are removed.
- Documents removed by the user have their file deleted and per-document integrity events cascade-deleted. A separate account audit event records the deletion action.
- `.env.example` contains blank secret placeholders. `.gitignore` excludes environment files, SQLite files/sidecars, local data, and uploads.
- Security headers, API-origin checks, request limits, and role gates are present in the existing server.
- Current-location lookup is authenticated, rate-limited, user-triggered, and optional. Coordinates are rounded server-side before forwarding to Google Maps; the app does not persist the coordinates or returned location. The dashboard discloses this provider sharing and links its privacy policy.

## Important Limitations and Response

1. **Potential prior credential exposure:** credential-like values were removed from the example template. Rotate any credentials that were previously present if they were real or reused. This project’s local `.env` was not inspected; keep it private and rotate suspected exposures through the provider.
2. **Gemini data processing:** Gemini receives document data only after explicit user consent, but deployment owners must still disclose provider processing, retention, and applicable privacy terms.
3. **Integrity records:** the per-document event list is not immutable against a database administrator and is deleted with the document. The separate audit event is not a certified chain of custody.
4. **Citation checks:** source identity checks are not claim-entailment or legal-correctness verification.
5. **Account/token security:** bearer-token storage, XSS resilience, production TLS/reverse-proxy configuration, backup access, and operational monitoring require deployment-specific review.

## Deployment Checklist

- Provide secrets through a protected environment/secret manager; never commit them.
- Use HTTPS, restrict network exposure, and set production mode.
- Keep demo mode restricted to synthetic-data demonstrations.
- Back up the SQLite database and uploads together; test restore access controls.
- Review Gemini and SerpAPI terms, data retention, and user disclosures before enabling them.
- If enabling current-location lookup, configure `GOOGLE_MAPS_GEOCODING_API_KEY` server-side, enable the Google Maps Geocoding API and billing, use HTTPS outside localhost, and review Google's privacy terms.
- Rotate provider/admin credentials if any prior copy may have exposed them.

## Verification Performed

The current integration suite checks response security headers, authentication, cross-user case access, spoofed upload rejection, consent-gated upload behavior, hash mismatch/restoration, owner-only integrity verification, and self-service account deletion. Automated tests are not a substitute for penetration testing, privacy review, or qualified legal review.
