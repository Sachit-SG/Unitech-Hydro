-- Preserve removal of built-in gallery photos across public fallback rendering.
create table if not exists gallery_hidden_images (
  project_id text not null,
  src text not null check (length(src) <= 2048),
  hidden_at timestamptz not null default now(),
  primary key (project_id, src)
);
