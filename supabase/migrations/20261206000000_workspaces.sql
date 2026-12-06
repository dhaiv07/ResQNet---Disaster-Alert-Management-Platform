begin;

create table public.workspaces (
  id text primary key check (id in ('demo', 'live')),
  revision integer not null default 0 check (revision >= 0),
  data jsonb not null check (jsonb_typeof(data) = 'object')
);

alter table public.workspaces enable row level security;
revoke all on table public.workspaces from public, anon, authenticated;
grant select, insert, update on table public.workspaces to service_role;

commit;
