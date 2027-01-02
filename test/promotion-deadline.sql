-- Run with psql in an EMPTY disposable database only.
\set ON_ERROR_STOP on
begin;

create schema private;
create table scout_game_rules(season text);
insert into scout_game_rules values ('2026-27');
create table scout_match_history(gameweek int,season text,kickoff_at timestamptz);
insert into scout_match_history values (17,'2026-27','2027-01-15 20:00+03'),(16,'2026-27','2026-12-18 20:00+03');
create table scout_gameweeks(gameweek int primary key,deadline_at timestamptz,locked_at timestamptz,updated_at timestamptz);
insert into scout_gameweeks select gameweek,kickoff_at,case when gameweek=16 then now() end,now() from scout_match_history;
create table scout_model_runs(id uuid,notes text,gameweek int,status text,is_current bool);
insert into scout_model_runs values ('00000000-0000-0000-0000-000000000017','test',17,'ready',false);
create view scout_run_release_gates as select id run_id,true qa_pass,true data_integrity_pass,true backtest_pass,true availability_freshness from scout_model_runs;
create view scout_match_predictions as select id run_id,kickoff_at from scout_model_runs join scout_match_history using(gameweek);
create table scout_run_qa_results(run_id uuid primary key,model_qa jsonb,data_integrity_qa jsonb,pass bool,recorded_at timestamptz);
create table scout_player_prices(player_id int,gameweek int,price numeric,recorded_at timestamptz,unique(player_id,gameweek));
create table scout_players(id int,price numeric,active bool);
create function private.scout_availability_is_fresh(uuid) returns bool language sql as $$select true$$;
create function scout_run_qa(uuid) returns jsonb language sql as $$select jsonb_build_object('pass',true)$$;
create function scout_data_integrity_qa(uuid) returns jsonb language sql as $$select jsonb_build_object('pass',true)$$;
create function scout_model_bugfix_qa(uuid) returns jsonb language sql as $$select jsonb_build_object('pass',true)$$;
CREATE OR REPLACE FUNCTION private.sync_scout_gameweek_deadline(p_season text, p_gameweek integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_current_season text;
  v_deadline timestamptz;
begin
  select season into v_current_season
  from public.scout_game_rules
  order by season desc
  limit 1;

  if p_season is distinct from v_current_season or p_gameweek is null then
    return;
  end if;

  select min(kickoff_at)-interval '1 hour'
    into v_deadline
  from public.scout_match_history
  where season=p_season and gameweek=p_gameweek;

  if v_deadline is null then
    return;
  end if;

  insert into public.scout_gameweeks(gameweek,deadline_at,updated_at)
  values(p_gameweek,v_deadline,now())
  on conflict(gameweek) do update
  set deadline_at=excluded.deadline_at,
      updated_at=now()
  where public.scout_gameweeks.locked_at is null;
end;
$function$
;
\ir ../supabase/migrations/20270102000200_promotion_deadline.sql
do $$
begin
  for iteration in 1..3 loop
    if (select deadline_at from scout_gameweeks where gameweek=17) is distinct from timestamptz '2027-01-15 19:00+03'
      or (select deadline_at from scout_gameweeks where gameweek=16) is distinct from timestamptz '2026-12-18 20:00+03' then
      raise exception 'deadline regression';
    end if;
    perform scout_promote_run(id) from scout_model_runs;
  end loop;
end $$;
rollback;
