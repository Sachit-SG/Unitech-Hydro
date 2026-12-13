# Security remediation and release gate

## Current incident

The earlier audit verified application credentials embedded in tracked generated output at `.open-next/cloudflare/next-env.mjs`, in both local HEAD and fetched origin/main. Removing output from this branch does not remove old commits, revoke credentials, invalidate sessions, or establish that no misuse occurred.

Before any production release or real shareholder collection:

1. Rotate/revoke the database credential, admin password, session signing secret and Resend API key through their providers. Update the actual Worker secrets. Changing the signing key invalidates existing sessions. Inspect provider access logs and establish the incident's scope. Do not paste credentials into chat or source.
2. Confirm company-controlled hosting, database, email and repository access; establish named staff access with MFA and tested recovery before collecting government identifiers. The current shared login is a known limitation, not individual accountability.
3. Coordinate repository history remediation and any forced update with collaborators. This branch only stages removal of generated output from future tracking. It has not rewritten history or pushed changes.
4. Privacy notice `2026-12-v1` is published at `/privacy` (effective 13 December 2026; retention and response times chosen by the site owner, no separate legal review). The admin controls its promises rely on now exist: register names can be hidden/shown in public search; submissions can be archived/restored and, once archived, deleted permanently (typed confirmation, PII-free entry in `shareholder_deletion_log`); rejected submissions are purged 90 days after review whenever the admin opens the queue; IP rate-limit rows are purged a day after their window. Requires `db/admin-controls.sql` and the current `db/app-role-grants.sql` applied to production before collection is enabled.
5. Back up the database and the independent encryption key. Test restore access. Create a new 32-byte `SHAREHOLDER_DATA_KEY`, represented as 64 hex characters, in the approved secret store; never reuse leaked secrets. Losing/changing the key without re-encrypting existing records makes private data unreadable. Key rotation needs a dedicated migration, not an environment-only replacement.
6. Apply additive migrations with a dedicated migration credential in an isolated preview first, then through the approved production process:

   ```sh
   npm run db:migrate-gallery-visibility
   npm run db:migrate-shareholders
   npm run db:migrate-shareholder-register
   ```

   These scripts read local `.env.local`; use an explicitly approved target and never copy the old leaked connection string. Do not run seed/reset scripts against company data. The main `db:migrate` script also contains older legacy updates; the new migrations have separate commands to avoid rerunning those unnecessarily.
7. Configure a least-privilege application database role. Test actual provider connection/timeout behavior, Cloudflare ingress IP headers, HTTPS cookies, real Worker caching and every private route on the intended domain. Local Next checks are not proof of deployed edge behavior.
8. After the gate passes, set `SHAREHOLDER_FORMS_ENABLED=true` through the approved deployment configuration and exercise the intended company journey with synthetic records before admitting real data. Collection and search have independent switches, both disabled by default. Authorized name-only register search can be enabled with `SHAREHOLDER_DIRECTORY_ENABLED=true` while collection stays disabled. Roll back exposure by setting the flag false; do not drop tables or encryption keys during rollback.

## Branch safeguards

- Direct session checks in protected handlers; middleware is retained for navigation. Production cookies remain HttpOnly/Secure/SameSite=Strict; non-expiring/tampered tokens are rejected.
- Cross-origin mutation checks account for Next's internal Request URL normalization while comparing the browser Origin with the incoming Host. Reverse-proxy protocol/Host behavior must be verified on the real Worker.
- Cache interception is disabled; private admin/API responses use no-store. Middleware's deprecated file convention remains supported and was deliberately not changed to the adapter's separately versioned Node Proxy path as part of this security fix.
- Shared limiter failure in production returns 503 instead of dropping to independent per-process limits. Memory fallback is development-only and bounded. Enforce trusted client IPs at the hosting boundary; forwarding headers are not identity.
- JSON shape/type/size validation, bounded email provider requests, safe public field projection and redacted error logging. Public directory exposure remains deliberate and copyable.
- Current lockfile audit reached zero known advisories. The transitive Terser override patches the minifier in the current adapter; do not run `npm audit fix --force` to downgrade the adapter. Review future upstream updates and remove the override when no longer needed.
- Generated artifacts, environment files, agent state and local memory are excluded from tracking. `check:tracked` is a path hygiene guard, not a credential-content scanner. Local secret scanning is separate; enable repository secret scanning/push protection with the company account where available.

## Verification commands

```sh
npm ci --ignore-scripts
npm run check:tracked
npm run lint
npm test
npm run test:db
npm audit --audit-level=moderate
npm run build:worker
```

PostgreSQL server/client tools are needed for `test:db`; it creates and stops its own loopback database and uses only synthetic records. Set `PG_BINDIR` if tools are outside PATH. The data directory is temporary; no existing database is opened. CI runs these commands but has not been executed remotely in this chat.

For isolated browser/API checks, run `node tests/helpers/preview-server.mjs` after building, then `npm run test:http` in another terminal. This fixture uses synthetic credentials and redirects only its dummy Neon connection to temporary local PostgreSQL. It must never be imported by application/deployment code. It sends no real email. Stop it with Ctrl+C.

## Register import release checks

- Inspect the workbook without writing: `npm run shareholders:inspect -- --file "/absolute/path/share holder details.xlsx"`. Expected source: 405 rows; six duplicate-name groups. Keep the workbook out of source control and synthetic preview fixtures.
- Before apply, confirm the exact Neon host and branch, a recoverable backup, rotated credentials, and a backed-up independent data key. The importer deliberately refuses a URL/password matching the historical exposed artifact.
- Apply is an explicit operation with `--apply`, `--database-host`, `--authorized-by` and, only for authorized name publication, `--publish-names`. Supply the target URL and data key through the approved secret store, never command-line values or chat. Avoid the legacy seed/reset scripts.
- Reconcile the independent readback: all 405 source rows match, retries create no duplicates, and equal names remain distinct source serials. Public responses must contain exactly name/address/contact; incomplete source records have null address/contact. Source quantities/amounts and submitted identifiers never appear publicly.
- Exercise a synthetic completion on the deployed preview: pending details stay private; name alone cannot claim a register row; staff explicitly verifies and links it; only approved and separately consented contact data appears; rejecting it removes contact without removing the authorized source name.
- Preserve the existing feature flag off until the privacy notice and staff-access gates pass. A release of website/security fixes and authorized name-only search is separate from enabling real shareholder collection. Keep `SHAREHOLDER_FORMS_ENABLED=false`; `SHAREHOLDER_DIRECTORY_ENABLED=true` enables the separately authorized directory.
