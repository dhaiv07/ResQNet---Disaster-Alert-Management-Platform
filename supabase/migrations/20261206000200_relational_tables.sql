-- RESQNET: normalized relational tables for incidents, rescue teams,
-- relief inventory, transfers and alerts (synced alongside `public.workspaces`).
-- Run after 20261206000100_audit_and_timestamps.sql in Supabase Dashboard > SQL Editor
-- (or via `supabase db push`).
begin;

create table if not exists public.incidents (
  workspace text not null references public.workspaces (id) on delete cascade,
  id text not null,
  title text not null,
  district text not null,
  kind text not null,
  severity text not null,
  people integer not null default 0,
  source text not null default 'Citizen report',
  details text not null default '',
  status text not null default 'Open',
  team_id text,
  lat double precision,
  lon double precision,
  accuracy double precision,
  reported_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace, id)
);

create index if not exists incidents_workspace_district_idx
  on public.incidents (workspace, district, reported_at desc);

create table if not exists public.rescue_teams (
  workspace text not null references public.workspaces (id) on delete cascade,
  id text not null,
  name text not null,
  district text not null,
  skill text not null,
  crew_size integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (workspace, id)
);

create table if not exists public.relief_inventory (
  workspace text not null references public.workspaces (id) on delete cascade,
  district text not null,
  good text not null,
  on_hand integer not null default 0,
  demand integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (workspace, district, good)
);

create table if not exists public.relief_transfers (
  workspace text not null references public.workspaces (id) on delete cascade,
  id text not null,
  from_district text not null,
  to_district text not null,
  good text not null,
  qty integer not null,
  km double precision,
  transferred_at timestamptz not null default now(),
  primary key (workspace, id)
);

create index if not exists relief_transfers_workspace_at_idx
  on public.relief_transfers (workspace, transferred_at desc);

create table if not exists public.alerts (
  workspace text not null references public.workspaces (id) on delete cascade,
  id text not null,
  title text not null,
  body text not null default '',
  district text not null,
  level text not null,
  kind text,
  created_at timestamptz not null default now(),
  primary key (workspace, id)
);

create index if not exists alerts_workspace_created_idx
  on public.alerts (workspace, created_at desc);

alter table public.incidents enable row level security;
revoke all on table public.incidents from public, anon, authenticated;
grant select, insert, update, delete on table public.incidents to service_role;

alter table public.rescue_teams enable row level security;
revoke all on table public.rescue_teams from public, anon, authenticated;
grant select, insert, update, delete on table public.rescue_teams to service_role;

alter table public.relief_inventory enable row level security;
revoke all on table public.relief_inventory from public, anon, authenticated;
grant select, insert, update, delete on table public.relief_inventory to service_role;

alter table public.relief_transfers enable row level security;
revoke all on table public.relief_transfers from public, anon, authenticated;
grant select, insert, update, delete on table public.relief_transfers to service_role;

alter table public.alerts enable row level security;
revoke all on table public.alerts from public, anon, authenticated;
grant select, insert, update, delete on table public.alerts to service_role;

-- Backfill existing records already stored in public.workspaces.data
insert into public.incidents (
  workspace, id, title, district, kind, severity, people, source, details,
  status, team_id, lat, lon, accuracy, reported_at
)
select
  w.id,
  elem->>'id',
  elem->>'title',
  elem->>'district',
  elem->>'kind',
  elem->>'severity',
  coalesce((elem->>'people')::integer, 0),
  coalesce(elem->>'source', 'Citizen report'),
  coalesce(elem->>'details', ''),
  coalesce(elem->>'status', 'Open'),
  nullif(elem->>'team', ''),
  (elem->>'lat')::double precision,
  (elem->>'lon')::double precision,
  (elem->>'accuracy')::double precision,
  to_timestamp((elem->>'at')::double precision / 1000.0)
from public.workspaces w
cross join lateral jsonb_array_elements(coalesce(w.data->'incidents', '[]'::jsonb)) as elem
on conflict (workspace, id) do nothing;

insert into public.rescue_teams (workspace, id, name, district, skill, crew_size)
select
  w.id,
  elem->>'id',
  elem->>'name',
  elem->>'district',
  elem->>'skill',
  coalesce((elem->>'size')::integer, 1)
from public.workspaces w
cross join lateral jsonb_array_elements(coalesce(w.data->'teams', '[]'::jsonb)) as elem
on conflict (workspace, id) do nothing;

insert into public.relief_inventory (workspace, district, good, on_hand, demand)
select
  w.id,
  elem->>'district',
  elem->>'good',
  coalesce((elem->>'onHand')::integer, 0),
  coalesce((elem->>'demand')::integer, 0)
from public.workspaces w
cross join lateral jsonb_array_elements(coalesce(w.data->'stock', '[]'::jsonb)) as elem
where coalesce((elem->>'onHand')::integer, 0) > 0
   or coalesce((elem->>'demand')::integer, 0) > 0
on conflict (workspace, district, good) do nothing;

insert into public.relief_transfers (
  workspace, id, from_district, to_district, good, qty, km, transferred_at
)
select
  w.id,
  elem->>'id',
  elem->>'from',
  elem->>'to',
  elem->>'good',
  coalesce((elem->>'qty')::integer, 0),
  (elem->>'km')::double precision,
  to_timestamp((elem->>'at')::double precision / 1000.0)
from public.workspaces w
cross join lateral jsonb_array_elements(coalesce(w.data->'transfers', '[]'::jsonb)) as elem
on conflict (workspace, id) do nothing;

insert into public.alerts (workspace, id, title, body, district, level, kind, created_at)
select
  w.id,
  elem->>'id',
  elem->>'title',
  coalesce(elem->>'body', ''),
  elem->>'district',
  elem->>'level',
  nullif(elem->>'kind', ''),
  to_timestamp((elem->>'at')::double precision / 1000.0)
from public.workspaces w
cross join lateral jsonb_array_elements(coalesce(w.data->'alerts', '[]'::jsonb)) as elem
on conflict (workspace, id) do nothing;

commit;
