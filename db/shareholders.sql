-- Additive migration. Run only after credential rotation and privacy approval.
create table if not exists shareholder_submissions (
  id uuid primary key,
  name text not null check (length(name) between 1 and 120),
  address text not null check (length(address) between 1 and 300),
  contact text not null check (length(contact) between 7 and 16),
  private_details text not null,
  identity_fingerprint text not null,
  submission_fingerprint text not null,
  processing_consent_at timestamptz not null default now(),
  consent_version text not null default '2026-12-v1',
  public_consent boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index if not exists shareholder_approved_identity_idx
  on shareholder_submissions (identity_fingerprint) where status = 'approved';
create index if not exists shareholder_review_idx on shareholder_submissions (status, created_at, id);
create index if not exists shareholder_name_idx on shareholder_submissions (lower(name) text_pattern_ops)
  where status = 'approved' and public_consent = true;
create table if not exists shareholder_review_events (
  id bigint generated always as identity primary key,
  submission_id uuid not null references shareholder_submissions(id),
  from_status text not null,
  to_status text not null,
  actor text not null,
  created_at timestamptz not null default now()
);
