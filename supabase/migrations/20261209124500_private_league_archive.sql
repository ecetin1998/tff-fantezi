-- Owner-only private league archive. Import actual rows separately, never in source control.
create table public.scout_private_league_archive (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 800000),
  revision int not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.scout_private_league_archive enable row level security;
revoke all on public.scout_private_league_archive from public, anon, authenticated;
grant select on public.scout_private_league_archive to authenticated;
grant update (payload,revision,updated_at) on public.scout_private_league_archive to authenticated;
grant select, insert, update, delete on public.scout_private_league_archive to service_role;
create policy scout_private_league_read_own on public.scout_private_league_archive
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy scout_private_league_update_own on public.scout_private_league_archive
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
