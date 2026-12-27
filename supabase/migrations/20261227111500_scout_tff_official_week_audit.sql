create or replace function public.scout_tff_week_audit(g integer) returns jsonb language sql stable security definer set search_path='' as $$
with ledger as (
select t.player_id,t.minutes,t.points,p.match_id,
(p.is_final and p.source_kind='tff_official_2026_27' and p.minutes=t.minutes and p.points=t.points and p.base_points+p.bonus_points=t.points and p.bonus_points=coalesce(t.bonus,0) and (t.minutes=0 and t.points=0 or t.minutes>0 and t.breakdown is not null)) is true as valid,
exists(select from public.scout_verified_weekly_attack a where a.season='2026-27' and a.gameweek=g and a.match_id=p.match_id and a.player_id=t.player_id and a.shots>=0 and a.shots_on_target between 0 and a.shots and a.key_passes>=0) as has_events
from tff_official.weekly t left join public.scout_player_weekly_points p using(player_id,gameweek) where t.gameweek=g)
select jsonb_build_object('official',count(*)=c.records and count(distinct player_id)=c.records and sum(l.points)=c.points and bool_and(valid) and count(distinct match_id) filter(where minutes>0)=9 and (select count(*) from public.scout_match_history where season='2026-27' and gameweek=g and match_status='Bitti' and fantasy_closure='KAPANDI')=9,'records',count(*),'played',count(*) filter(where minutes>0),'covered',count(*) filter(where minutes>0 and has_events),'uncovered_minutes',coalesce(sum(minutes) filter(where not has_events),0),'minutes',sum(minutes),'missing_ids',jsonb_agg(player_id order by player_id) filter(where minutes>0 and not has_events)) from ledger l join tff_official.confirmed_weeks c on c.gameweek=g group by c.records,c.points;
$$;
revoke all on function public.scout_tff_week_audit(integer) from public,anon,authenticated;
grant execute on function public.scout_tff_week_audit(integer) to service_role;