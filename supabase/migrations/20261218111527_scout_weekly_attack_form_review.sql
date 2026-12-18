-- Diagnostic only. Reconstructed past cohorts use corrected match evidence.
create or replace function private.scout_attack_review(p_run uuid)
returns table (gw int,pid bigint,player text,pos text,club bigint,mins numeric,fp numeric,xg numeric,xa numeric,bonus numeric,
 history_mins numeric,season_shots numeric,shots90 numeric,xg90 numeric,played5 int,mins5 numeric,fp5 numeric,goals5 numeric,assists5 numeric,xg5 numeric,xa5 numeric,shots5 numeric,kp5 numeric,shots3 numeric,kp3 numeric,xg3 numeric,xa3 numeric,low_volume boolean,hot boolean,unconverted boolean,rising boolean)
language sql stable set search_path=public,pg_temp as $$
with r as (select gameweek g from scout_model_runs where id=p_run),
hist as (
select w.player_id,w.gameweek,w.minutes,w.points,coalesce(e.goals,h.goals) goals,coalesce(e.assists,h.assists) assists,
 v.xg,v.xa,a.shots,a.key_passes,row_number()over(partition by w.player_id order by w.gameweek desc) rn
from scout_player_weekly_points w cross join r
left join scout_player_advanced_weekly a on a.player_id=w.player_id and a.gameweek=w.gameweek and a.season='2026-27'
left join scout_verified_weekly_attack_reconciled v on v.player_id=w.player_id and v.gameweek=w.gameweek and v.match_id=w.match_id
left join scout_match_player_evidence e on e.gameweek=w.gameweek and e.match_id=w.match_id and e.player_id=w.player_id
left join scout_highlightly_player_matches h on h.gameweek=w.gameweek and h.match_id=w.match_id and h.player_id=w.player_id and h.minutes>0
where w.gameweek<r.g and w.is_final and w.minutes>0),
agg as (
select player_id,sum(minutes) hm,case when count(shots)=count(*) then sum(shots) end ss,
case when count(shots)=count(*) then 90.0*sum(shots)/sum(minutes) end s90,
case when count(xg)=count(*) then 90.0*sum(xg)/sum(minutes) end g90,
count(*) filter(where rn<=5)::int n5,sum(minutes)filter(where rn<=5) m5,sum(points)filter(where rn<=5) f5,
case when count(goals)filter(where rn<=5)=5 then sum(goals)filter(where rn<=5) end g5,
case when count(assists)filter(where rn<=5)=5 then sum(assists)filter(where rn<=5) end a5,
case when count(xg)filter(where rn<=5)=5 then sum(xg)filter(where rn<=5) end x5,
case when count(xa)filter(where rn<=5)=5 then sum(xa)filter(where rn<=5) end y5,
case when count(shots)filter(where rn<=5)=5 then sum(shots)filter(where rn<=5) end s5,
case when count(key_passes)filter(where rn<=5)=5 then sum(key_passes)filter(where rn<=5) end k5,
case when count(shots)filter(where rn<=3)=3 then sum(shots)filter(where rn<=3) end s3,
case when count(key_passes)filter(where rn<=3)=3 then sum(key_passes)filter(where rn<=3) end k3,
case when count(xg)filter(where rn<=3)=3 then sum(xg)filter(where rn<=3) end x3,
case when count(xa)filter(where rn<=3)=3 then sum(xa)filter(where rn<=3) end y3,
sum(minutes) filter(where rn<=3) m3, sum(minutes)filter(where rn between 4 and 8) mprev,
case when count(shots+key_passes) filter(where rn between 4 and 8)=5 then sum(shots+key_passes)filter(where rn between 4 and 8) end prev
from hist group by player_id)
select r.g::int,p.id::bigint,p.full_name::text,p.position::text,p.team_id::bigint,z.x_minutes,z.xfp,z.expected_goals,z.expected_assists,z.x_bonus,
hm,ss,s90,g90,n5,m5,f5,g5,a5,x5,y5,s5,k5,s3,k3,x3,y3,
p.position='DEF' and hm>=450 and s90<=0.6 and z.expected_goals>=0.08 and z.x_minutes>=60,
m5>=240 and g5+a5>=4 and g5+a5-x5-y5>=1.5 and z.x_minutes>=60,
m5>=240 and x5>=2 and x5-g5>=1.5 and z.x_minutes>=60,
m3>=180 and mprev>=270 and (s3+k3)*90/m3>=greatest(3,1.5*prev*90/mprev) and (s3+k3)*90/m3-prev*90/mprev>=1.5 and z.x_minutes>=60
from r cross join scout_player_projections z join scout_players p on p.id=z.player_id left join agg a on a.player_id=z.player_id where z.run_id=p_run
$$;
revoke all on function private.scout_attack_review(uuid) from public,anon,authenticated;
create table if not exists private.scout_attack_reviews (
 run_id uuid primary key, gameweek integer not null, captured_at timestamptz not null default now(),
 forecast_at timestamptz not null, before_deadline boolean not null, player_count integer not null, observations jsonb not null);
revoke all on private.scout_attack_reviews from public,anon,authenticated;
create or replace function private.capture_attack_review() returns integer language plpgsql set search_path=public,pg_temp as $$
declare r record; n integer; data jsonb;
begin
 select m.id,m.gameweek,m.generated_at,d.deadline_at into r from scout_model_runs m join scout_gameweeks d using(gameweek)
 where m.is_current and m.status='ready' and m.gameweek between 16 and 34 and m.generated_at>='2026-12-01' and m.generated_at<'2027-08-01';
 if not found or exists(select from private.scout_attack_reviews where run_id=r.id) then return 0;end if;
 select count(*),jsonb_agg(to_jsonb(a)||jsonb_build_object('def_watch',a.pos='DEF' and a.mins>=60 and a.xg>=0.08 and a.history_mins>=450 and a.shots90 is not null) order by a.pid)
 into n,data from private.scout_attack_review(r.id) a;
 if n=0 or n<>(select count(*) from scout_player_projections where run_id=r.id) then raise exception 'Review coverage mismatch';end if;
 insert into private.scout_attack_reviews(run_id,gameweek,forecast_at,before_deadline,player_count,observations)
 values(r.id,r.gameweek,r.generated_at,coalesce(r.generated_at<r.deadline_at and now()<r.deadline_at,false),n,data) on conflict do nothing;
 return n;
end $$;
revoke all on function private.capture_attack_review() from public,anon,authenticated;
-- Latest live diagnostic. Only the final pre-deadline capture per GW counts for evaluation.
create or replace view private.scout_attack_tracking as
with runs as (
 select c.*,m.is_current, row_number()over(partition by c.gameweek order by c.before_deadline desc,c.forecast_at desc,c.captured_at desc) rn
 from private.scout_attack_reviews c join scout_model_runs m on m.id=c.run_id)
select r.gameweek,r.run_id,r.forecast_at,r.is_current,r.before_deadline and r.rn=1 as evaluation_run,
 (j->>'pid')::bigint player_id,j->>'player' player,j->>'pos' pos,j as details,
 array_remove(array[case when (j->>'low_volume')::bool then 'low_volume' end,case when (j->>'def_watch')::bool then 'high_def_xg' end,case when (j->>'hot')::bool then 'high_conversion' end,case when (j->>'unconverted')::bool then 'low_conversion' end,case when (j->>'rising')::bool then 'rising_involvement' end],null) flags,
 w.minutes actual_minutes,w.points actual_points,case when w.minutes>0 then (j->>'fp')::numeric-w.points end fp_error,
 case when w.minutes>0 then v.xg end observed_xg,case when w.minutes>0 then (j->>'xg')::numeric-v.xg end xg_error
from runs r cross join lateral jsonb_array_elements(r.observations) j
left join scout_player_weekly_points w on w.gameweek=r.gameweek and w.player_id=(j->>'pid')::bigint and w.is_final
left join scout_verified_weekly_attack v on v.gameweek=w.gameweek and v.match_id=w.match_id and v.player_id=w.player_id and v.season='2026-27'
where r.is_current or (r.before_deadline and r.rn=1);
revoke all on private.scout_attack_tracking from public,anon,authenticated;
do $$begin perform private.capture_attack_review();end $$;
-- Low-cost idempotent polling; no modification to the release path.
do $$begin
 perform cron.schedule('scout-current-attack-review','*/10 * * * *','select private.capture_attack_review()');
end $$;
