import "server-only";
import { getSql, isDbConfigured } from "@/lib/db";
import type { ShareholderInput } from "@/lib/shareholder-input";
import { sealShareholderDetails, openShareholderDetails, shareholderFingerprint } from "@/lib/shareholder-private";
import { ValidationError } from "@/lib/validation-error";

export function shareholderFeatureEnabled(): boolean {
  return process.env.SHAREHOLDER_FORMS_ENABLED === "true";
}
export function shareholderDirectoryEnabled(): boolean {
  return process.env.SHAREHOLDER_DIRECTORY_ENABLED === "true";
}
export function requireShareholderDirectory(): void {
  if (!shareholderDirectoryEnabled() || !isDbConfigured()) throw new ValidationError("Shareholder search is temporarily unavailable. Please contact the company.", 503);
}
export function requireShareholderService(): void {
  if (!shareholderFeatureEnabled() || !isDbConfigured()) throw new ValidationError("Shareholder service is temporarily unavailable. Please contact the company.", 503);
}

export async function submitShareholder(input: ShareholderInput): Promise<string> {
  const { id, name, address, contact, publicConsent, ...privateDetails } = input;
  const sealed = await sealShareholderDetails(id, privateDetails);
  const fingerprint = await shareholderFingerprint(`submission:${JSON.stringify(input)}`);
  const identity = await shareholderFingerprint(`dmat:${input.dmatNumber}`);
  const sql = getSql();
  const rows = await sql`
    insert into shareholder_submissions
      (id, name, address, contact, public_consent, private_details, identity_fingerprint, submission_fingerprint)
    values (${id}, ${name}, ${address}, ${contact}, ${publicConsent}, ${sealed}, ${identity}, ${fingerprint})
    on conflict (id) do update set id = excluded.id
      where shareholder_submissions.submission_fingerprint = excluded.submission_fingerprint
    returning id
  `;
  if (!rows[0]) throw new ValidationError("This reference was used for a different submission. Please start again.", 409);
  return rows[0].id as string;
}

export async function searchShareholders(query: string, page: number) {
  const escaped = query.replace(/[\\%_]/g, (c) => `\\${c}`);
  // Explicit projection is the privacy boundary. Never select private_details here.
  const rows = await getSql()`with directory as (
    select r.id as sort_id,r.name,
      case when s.status='approved' and s.public_consent=true and s.archived_at is null then s.address else null end as address,
      case when s.status='approved' and s.public_consent=true and s.archived_at is null then s.contact else null end as contact
    from shareholder_register_entries r left join shareholder_submissions s on s.id=r.linked_submission_id
    where r.public_name=true
    union all
    select s.id,s.name,s.address,s.contact from shareholder_submissions s
    where s.status = 'approved' and s.public_consent = true and s.archived_at is null
      -- A submission linked to any register row follows that row: hiding the register name hides it too.
      and not exists(select 1 from shareholder_register_entries r where r.linked_submission_id=s.id)
  ) select name,address,contact from directory where lower(name) like ${escaped.toLowerCase() + "%"}
    order by lower(name),sort_id limit 21 offset ${page * 20}`;
  return { results: rows.slice(0, 20).map((r) => ({ name: r.name, address: r.address, contact: r.contact })), hasMore: rows.length > 20 };
}

export const SUBMISSION_VIEWS = ["pending", "approved", "rejected", "archived"] as const;

/** Status views exclude archived records; the "archived" view shows only them. */
export async function listShareholderSubmissions(view: string, page: number) {
  if (view === "archived") {
    return getSql()`select id, name, address, contact, public_consent, status, created_at, reviewed_at, archived_at
      from shareholder_submissions where archived_at is not null order by archived_at desc, id limit 20 offset ${page * 20}`;
  }
  return getSql()`select id, name, address, contact, public_consent, status, created_at, reviewed_at, archived_at
    from shareholder_submissions where status = ${view} and archived_at is null order by created_at, id limit 20 offset ${page * 20}`;
}

/** Archive hides a submission from review lists and public search; restore undoes it. */
export async function setShareholderSubmissionArchived(id: string, archived: boolean) {
  const rows = await getSql()`update shareholder_submissions
    set archived_at = case when ${archived} then now() else null end
    where id = ${id}::uuid and (archived_at is null) = ${archived}
    returning id, archived_at`;
  if (!rows[0]) throw new ValidationError("Record changed or was not found. Refresh and try again.", 409);
  return rows[0];
}

/**
 * Permanent delete, only for archived records. Unlinks the register row, removes the
 * review history and logs the deletion without any personal data, in one statement.
 */
export async function deleteArchivedShareholderSubmission(id: string): Promise<void> {
  const rows = await getSql()`with target as (
      select id, status from shareholder_submissions where id = ${id}::uuid and archived_at is not null for update
    ), unlinked as (
      update shareholder_register_entries set linked_submission_id = null
      where linked_submission_id in (select id from target) returning id
    ), history as (
      delete from shareholder_review_events where submission_id in (select id from target)
    ), gone as (
      delete from shareholder_submissions s using target where s.id = target.id returning target.status
    ), logged as (
      insert into shareholder_deletion_log (from_status, reason) select status, 'admin_request' from gone
    ) select count(*)::int as deleted from gone`;
  if (Number(rows[0]?.deleted) !== 1) throw new ValidationError("Only archived records can be deleted. Archive it first, then refresh.", 409);
}

/** Privacy notice: rejected submissions are deleted 90 days after review. Best effort. */
export async function purgeExpiredRejectedSubmissions(): Promise<number> {
  try {
    const rows = await getSql()`with target as (
        select id, status from shareholder_submissions
        where status = 'rejected' and reviewed_at < now() - interval '90 days' for update skip locked
      ), unlinked as (
        update shareholder_register_entries set linked_submission_id = null
        where linked_submission_id in (select id from target) returning id
      ), history as (
        delete from shareholder_review_events where submission_id in (select id from target)
      ), gone as (
        delete from shareholder_submissions s using target where s.id = target.id returning target.status
      ), logged as (
        insert into shareholder_deletion_log (from_status, reason) select status, 'rejected_retention' from gone
      ) select count(*)::int as deleted from gone`;
    return Number(rows[0]?.deleted ?? 0);
  } catch {
    console.error("[shareholders] rejected-submission purge failed");
    return 0;
  }
}

/** Admin lookup of company register names, including hidden ones. Never selects private_details. */
export async function searchRegisterEntries(query: string) {
  const escaped = query.replace(/[\\%_]/g, (c) => `\\${c}`);
  return getSql()`select id, source_serial, name, public_name from shareholder_register_entries
    where lower(name) like ${escaped.toLowerCase() + "%"} order by lower(name), source_serial limit 50`;
}

/** Hide or show one register name in public search. Reversible. */
export async function setRegisterNameVisibility(id: string, visible: boolean) {
  const rows = await getSql()`update shareholder_register_entries set public_name = ${visible}
    where id = ${id}::uuid returning id, source_serial, name, public_name`;
  if (!rows[0]) throw new ValidationError("Register entry not found.", 404);
  return rows[0];
}

export async function getShareholderSubmission(id: string) {
  const rows = await getSql()`select id, name, address, contact, public_consent, status, created_at, reviewed_at, archived_at, private_details
    from shareholder_submissions where id = ${id} limit 1`;
  if (!rows[0]) return null;
  const { private_details, ...summary } = rows[0];
  const candidates = await getSql()`select id,source_serial,name,linked_submission_id from shareholder_register_entries
    where lower(name)=lower(${summary.name as string}) order by source_serial limit 20`;
  return { ...summary, details: await openShareholderDetails(id, private_details as string), registerCandidates: candidates };
}

/** Atomic state transition and audit event; one review wins concurrent requests. */
export async function reviewShareholderSubmission(id: string, from: string, to: string, registerId: string | null = null) {
  if (from === to || to === "pending") throw new ValidationError("Invalid review transition.");
  try {
    const rows = await getSql()`with candidate as (
      select r.id from shareholder_register_entries r left join shareholder_submissions old on old.id=r.linked_submission_id
      where r.id=${registerId}::uuid and (r.linked_submission_id is null or r.linked_submission_id=${id}::uuid or old.status='rejected')
      for update of r
    ), changed as (
      update shareholder_submissions set status = ${to}, reviewed_at = now()
      where id = ${id}::uuid and status = ${from} and archived_at is null
        and (${to} <> 'approved' or (
          (${registerId}::uuid is not null and exists(select 1 from candidate)) or
          (${registerId}::uuid is null and not exists(select 1 from shareholder_register_entries r where lower(r.name)=lower(shareholder_submissions.name)))
        )) returning id
    ), linked as (
      update shareholder_register_entries set linked_submission_id=changed.id from changed
      where shareholder_register_entries.id=${registerId}::uuid and ${to}='approved' returning shareholder_register_entries.id
    ), event as (
      insert into shareholder_review_events (submission_id,from_status,to_status,actor,register_entry_id)
      select id,${from},${to},'shared-admin-session',${registerId}::uuid from changed returning submission_id
    ) select submission_id as id from event`;
    if (!rows[0]) throw new ValidationError("Record changed, register link is missing, or the register row belongs to another approved record. Refresh and verify the match.", 409);
    return rows[0];
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "23505") {
      throw new ValidationError("An approved record already exists for this DMAT number. Review the existing record first.", 409);
    }
    throw err;
  }
}
