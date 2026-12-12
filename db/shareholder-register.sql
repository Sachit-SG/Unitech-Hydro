-- Imported company register records are distinct from visitor submissions.
create table if not exists shareholder_import_batches (
  id uuid primary key default gen_random_uuid(),
  register_key text not null,
  source_sha256 text not null check (length(source_sha256) = 64),
  source_rows int not null check (source_rows > 0),
  authorization_note text not null,
  imported_at timestamptz not null default now(),
  unique (register_key, source_sha256)
);
create table if not exists shareholder_register_entries (
  id uuid primary key,
  register_key text not null,
  source_serial int not null check (source_serial > 0),
  source_row int not null check (source_row > 1),
  source_batch_id uuid not null references shareholder_import_batches(id),
  name text not null check (length(name) between 1 and 120),
  private_details text not null,
  import_fingerprint text not null,
  public_name boolean not null default false,
  publication_basis text not null default 'company_authorized_name_only',
  linked_submission_id uuid unique references shareholder_submissions(id),
  created_at timestamptz not null default now(),
  unique (register_key, source_serial)
);
create index if not exists shareholder_register_name_idx on shareholder_register_entries (lower(name) text_pattern_ops) where public_name = true;
alter table shareholder_review_events add column if not exists register_entry_id uuid references shareholder_register_entries(id);
