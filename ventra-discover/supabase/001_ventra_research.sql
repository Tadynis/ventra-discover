create table if not exists public.ventra_research (
  id uuid primary key,
  created_at timestamptz not null default now(),
  payload jsonb not null
);
create index if not exists ventra_research_created_idx
  on public.ventra_research (created_at desc);
alter table public.ventra_research enable row level security;
revoke all on table public.ventra_research from anon, authenticated;
grant select, insert on table public.ventra_research to service_role;
