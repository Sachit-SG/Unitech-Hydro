-- Additive migration: admin archive/delete controls (2026-12-13).
-- Submissions can be archived (hidden, reversible) and, once archived, deleted.
-- Deletions leave a log row with no personal data.
alter table shareholder_submissions add column if not exists archived_at timestamptz;
create table if not exists shareholder_deletion_log (
  id bigint generated always as identity primary key,
  deleted_at timestamptz not null default now(),
  from_status text not null,
  reason text not null check (reason in ('admin_request', 'rejected_retention'))
);
