-- RESQNET: audit trail of coordination decisions and workspace timestamps.
-- Run after 20261206000000_workspaces.sql (Supabase Dashboard > SQL Editor,
-- or `supabase db push` with the Supabase CLI).
begin;

alter table public.workspaces
  add column if not exists updated_at timestamptz not null default now();

-- Every report, dispatch, transfer and alert is recorded with the signed-in
-- coordinator who made it. Only the server (secret key) can read or write.
create table if not exists public.workspace_events (
  id bigint generated always as identity primary key,
  workspace text not null references public.workspaces (id) on delete cascade,
  type text not null,
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists workspace_events_workspace_created_idx
  on public.workspace_events (workspace, created_at desc);

alter table public.workspace_events enable row level security;
revoke all on table public.workspace_events from public, anon, authenticated;
grant select, insert on table public.workspace_events to service_role;

commit;
