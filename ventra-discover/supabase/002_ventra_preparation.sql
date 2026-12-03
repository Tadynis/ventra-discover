create table if not exists public.ventra_preparation (
  id uuid primary key,
  updated_at timestamptz not null,
  payload jsonb not null
);
alter table public.ventra_preparation enable row level security;
revoke all on table public.ventra_preparation from anon, authenticated;
grant select, insert, update on table public.ventra_preparation to service_role;
