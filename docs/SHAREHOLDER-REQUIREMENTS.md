# Shareholder service — confirmed requirements and implementation

Confirmed by Sachit on 11 December 2026 in this chat. Release status: implemented on `codex/hydro-next`; real data collection stays disabled until the security release gate is met.

## Journey and access

`/form`: a visitor submits their own details, receives a reference, and company staff review the private submission in `/admin?tab=shareholders`. Anyone may search by the beginning of a shareholder's name. The existing company-authorized register can show imported names before a form is submitted. Address and contact are shown only from a staff-approved completion with separate publication consent; approved, consented submissions outside that register can also appear.

Public search exposes exactly name, address and contact number. Citizenship number, NID, DMAT, date of birth and number of shares are never part of public search responses. Rate limiting and small pages reduce casual bulk access; they cannot prevent copying or scraping of deliberately public information. The company must accept that consequence before enabling the service.

| Field | Required | Server validation | Storage / read boundary |
|---|---|---|---|
| Full name | Yes | Trimmed, 1–120 characters | Completion is public after approval + consent; an authorized imported name can already be public |
| Address | Yes | Trimmed, 1–300 characters | Same |
| Contact number | Yes | Normalized optional + and 7–15 digits | Same |
| Citizenship number | Yes | Text, 1–64 characters | Encrypted private payload; staff detail endpoint only |
| NID number | Yes | Text, 1–64 characters | Same |
| DMAT / BOID | Yes | 16 digits, preserved as text | Same; keyed fingerprint for approved-record uniqueness |
| DOB | Yes | Real AD date, 1900-01-01 through today | Same; YYYY-MM-DD, no BS conversion |
| Number of shares | **No** | Null if omitted; otherwise positive whole number <= 2,147,483,647 | Same; omitted means not provided, never zero |

Citizenship/NID formats have not been verified against a company specification; validation deliberately does not invent a numbering format. DMAT's 16-digit BOID label is the implemented format and should be confirmed by the company's registry owner. No attachments, shareholder payments, transfer of shares, or automated identity verification are included.

## End-to-end trace

- Form fields -> JSON POST -> streamed byte limit -> object/type/date/number validation -> encryption and fingerprints -> `shareholder_submissions`.
- Submission reference is a browser-generated UUID reused for identical retries. A repeated reference with changed content returns 409. A reference never grants access to private data.
- Consent to processing is required. Public contact publication is a separate, optional, unchecked checkbox. The database records consent version and processing timestamp.
- Pending submission details are not public. An authorized imported name remains searchable while its completion is pending. Staff list responses omit private details; a separately authorized detail request decrypts them.
- Review uses one SQL statement to change the expected status and insert an audit event. Competing decisions from the same status yield one successful transition and a 409 for the loser.
- Approved DMAT fingerprints are unique; unverified pending duplicates do not prevent the genuine shareholder from submitting. Staff must resolve duplicates.
- Public GET uses an explicit three-column projection and a second response projection. Minimum query length 3; name prefix matching is literal, including %, _ and backslashes. Pages contain at most 20 records, with bounded page input. No total directory count or public ID/detail endpoint.
- Staff can reject an approved record to remove it from public search. Company-assisted correction or removal uses the contact route and reference; private identifiers must not be sent through the general contact form.

## Security and operational limits

Private payloads use AES-GCM with a fresh IV and record ID authenticated as associated data. HKDF separates encryption and HMAC purposes from one independent random data key. `SHAREHOLDER_DATA_KEY` is not the session signing key. A database-only reader cannot decrypt the payload without that key, but a compromised application/account holding it can. Protect and back up the key; ciphertext version is v1 and automatic key rotation is not implemented.

The existing portal uses a shared admin credential. Review events explicitly say `shared-admin-session`; they do not falsely attribute an action to an individual. Named staff access, MFA, recovery, retention/deletion policy and the privacy notice need company approval before handling real government identifiers. Provider/account setup is not silently changed by this implementation.

No production migration, secret rotation, database write, email send, push or deployment was performed during local verification.

## Existing register import and completion

The supplied workbook has 405 records and six duplicate normalized-name groups. The final formula/total row is not a shareholder. Import preserves source serials and duplicate names as distinct records; names alone cannot establish identity. There are no addresses, phone numbers, identity numbers or dates of birth in the workbook, so the importer does not invent them.

Source share quantities and amounts are encrypted independently of the public name directory. Public imported results contain only `name`, `address: null` and `contact: null` until a verified completion is linked. Shareholders complete their record for the company; this service does not provide private self-service account access.

A reviewer must verify identity through the company's process and explicitly choose the source serial when matching an imported name. Name matching only supplies candidates; it never automatically updates a source record. Approval of an exact imported-name match without a chosen source record returns 409. Concurrent attempts to claim one register record allow only one approved link. Linking avoids an extra public duplicate and never overwrites the workbook's source financial values. Rejecting a completion hides its address/contact while leaving the authorized source name searchable.

The import defaults to a read-only inspection. Apply requires a verified exact database host, an authorization note, a separate encryption key and explicitly opting into name publication. Known exposed database credentials are refused before connecting. A transaction prevents partial imports; identical retries preserve existing records, and changed conflicting rows fail instead of silently overwriting. A separate persisted readback decrypts and reconciles the exact source serial set, source-row metadata, all quantities and the requested name-publication state. Retrying with a different publication setting is rejected; a publication change requires a separately reviewed operation. The record count, source hash and verified result are release evidence; an importer success message alone is insufficient.
