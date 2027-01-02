-- Based on pg_get_functiondef on 2027-01-02. Keep the live release gates.
CREATE OR REPLACE FUNCTION public.scout_promote_run(p_run_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  qa jsonb; data_qa jsonb; bugfix_qa jsonb;
  gate public.scout_run_release_gates%rowtype; run_notes text;
  availability_fresh boolean; v_gameweek integer; v_deadline timestamptz;
  qa_pass boolean;
begin
  select notes,gameweek into run_notes,v_gameweek
  from public.scout_model_runs where id=p_run_id and status='ready' for update;
  if not found then raise exception 'Run is missing or not ready' using errcode='check_violation'; end if;
  if coalesce(run_notes,'') ilike '%do not publish%' then
    raise exception 'Run is explicitly marked do not publish' using errcode='check_violation';
  end if;

  select * into gate from public.scout_run_release_gates where run_id=p_run_id;
  availability_fresh:=private.scout_availability_is_fresh(p_run_id);
  if not found or gate.qa_pass is not true or gate.data_integrity_pass is not true
    or gate.backtest_pass is not true or gate.availability_freshness is not true
    or availability_fresh is not true then
    raise exception 'Run is missing a passing release gate' using errcode='check_violation';
  end if;

  qa:=public.scout_run_qa(p_run_id);
  data_qa:=public.scout_data_integrity_qa(p_run_id);
  bugfix_qa:=public.scout_model_bugfix_qa(p_run_id);
  qa_pass:=coalesce((qa->>'pass')::boolean,false)
    and coalesce((bugfix_qa->>'pass')::boolean,false);
  qa:=qa||jsonb_build_object(
    'pass',qa_pass,
    'gk_captain',coalesce((bugfix_qa->>'gk_captain')::int,0),
    'xi_over_1',coalesce((bugfix_qa->>'xi_over_1')::int,0),
    'unexplained_same_team_def_xfp_diff',coalesce((bugfix_qa->>'unexplained_same_team_def_xfp_diff')::int,0)
  );

  insert into public.scout_run_qa_results(run_id,model_qa,data_integrity_qa,pass)
  values(p_run_id,qa,data_qa,qa_pass and coalesce((data_qa->>'pass')::boolean,false))
  on conflict(run_id) do update
  set model_qa=excluded.model_qa,data_integrity_qa=excluded.data_integrity_qa,
      pass=excluded.pass,recorded_at=now();

  if qa_pass is not true or coalesce((data_qa->>'pass')::boolean,false) is not true then
    raise exception 'Run failed production QA' using errcode='check_violation';
  end if;

  select min(kickoff_at) into v_deadline from public.scout_match_predictions where run_id=p_run_id;
  if v_deadline is null then raise exception 'Run has no gameweek deadline' using errcode='check_violation'; end if;
  if not exists (select 1 from public.scout_match_history
    where season=(select max(season) from public.scout_game_rules)
      and gameweek=v_gameweek and kickoff_at is not null) then
    raise exception 'Missing fixture for deadline' using errcode='check_violation';
  end if;
  perform private.sync_scout_gameweek_deadline((select max(season) from public.scout_game_rules),v_gameweek);

  insert into public.scout_player_prices(player_id,gameweek,price)
  select id,v_gameweek,price from public.scout_players where active=true
  on conflict(player_id,gameweek) do update set price=excluded.price,recorded_at=now();

  lock table public.scout_model_runs in share row exclusive mode;
  update public.scout_model_runs set is_current=false where is_current=true and id<>p_run_id;
  update public.scout_model_runs set is_current=true where id=p_run_id and status='ready';

  return qa||jsonb_build_object(
    'data_integrity',data_qa,'release_gate',to_jsonb(gate),
    'availability_freshness',availability_fresh,'promoted',true
  );
end;
$function$
;

-- Use the same fixture source as the existing trigger. It also guards locked_at.
select private.sync_scout_gameweek_deadline(s.season,g.gameweek)
from public.scout_gameweeks g cross join (select max(season) season from public.scout_game_rules) s
where g.locked_at is null;
