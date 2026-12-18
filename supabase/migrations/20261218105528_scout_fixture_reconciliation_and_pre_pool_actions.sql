create or replace function public.scout_ingest_fixtures(p_round int,p_rows jsonb) returns text language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(260017);
 if p_round is null or p_round not between 17 and 34 or not exists(select from scout_model_runs where is_current and status='ready' and gameweek in(p_round-1,p_round)) then return 'inactive';end if;
 create temp table scout_incoming on commit drop as select r.*,a.name hn,b.name an from jsonb_to_recordset(p_rows) r(mid bigint,h int,a int,ko timestamptz)
 join scout_teams a on a.id=r.h join scout_teams b on b.id=r.a where r.h<>r.a and r.mid>0 and r.ko>now() and r.ko<now()+interval '120 days';
 if (select count(distinct mid)<>9 or count(*)<>9 from pg_temp.scout_incoming) or (select count(*) from (select h from pg_temp.scout_incoming union select a from pg_temp.scout_incoming)t)<>18 then return 'incomplete';end if;
 if exists(select from scout_match_history where season='2026-27' and gameweek=p_round) then
   -- Reconcile provider seeded fixtures only. Never edit a started or locked week.
   if exists(select from scout_gameweeks where gameweek=p_round and (deadline_at<=now() or locked_at is not null)) or exists(select from pg_temp.scout_incoming where ko<=now()+interval '1 hour') then return 'locked';end if;
   if (select count(*) from scout_match_history m join pg_temp.scout_incoming i on i.mid=m.match_id and m.home_team_id=i.h and m.away_team_id=i.a where m.gameweek=p_round and m.season='2026-27' and m.fantasy_closure='AÇIK')<>9 then return 'unmatched';end if;
   update scout_match_history m set kickoff_at=i.ko,source_updated_at=now() from pg_temp.scout_incoming i
   where m.gameweek=p_round and m.season='2026-27' and m.match_id=i.mid and m.kickoff_at<>i.ko;
   update fixtures f set match_date=i.ko at time zone 'UTC' from pg_temp.scout_incoming i where f.gameweek=p_round and f.home_team_id=i.h and f.away_team_id=i.a and f.match_date is distinct from (i.ko at time zone 'UTC');
   return 'reconciled';
 end if;
 if exists(select from fixtures where gameweek=p_round) then return 'existing_fixtures'; end if;
 insert into scout_match_history(season,match_id,gameweek,home_team_id,home_team_name,away_team_id,away_team_name,kickoff_at,match_status,fantasy_closure,source_updated_at)
 select '2026-27',mid,p_round,h,hn,a,an,ko,'Planlandı','AÇIK',now() from pg_temp.scout_incoming;
 insert into fixtures(gameweek,home_team_id,away_team_id,match_date,is_finished) select p_round,h,a,ko at time zone 'UTC',false from pg_temp.scout_incoming;
 insert into scout_match_external_ids(season,gameweek,internal_match_id,source,external_match_id,source_url,verified_at)
 select '2026-27',p_round,mid,'highlightly',mid,'https://soccer.highlightly.net/matches/'||mid,now() from pg_temp.scout_incoming;
 return 'inserted';
end $$;
revoke all on function public.scout_ingest_fixtures(int,jsonb) from public,anon,authenticated;
grant execute on function public.scout_ingest_fixtures(int,jsonb) to service_role;

-- Appearances before entry in the fantasy pool are real actions, not fantasy point rows.
with extras as (
 select h.* from public.scout_highlightly_player_matches h join public.scout_players p on p.id=h.player_id and p.active
 where h.season='2026-27' and h.gameweek<=6 and h.minutes>0 and h.shots_on_target<=h.shots and not exists(select from public.scout_player_weekly_points w where w.player_id=h.player_id and w.gameweek=h.gameweek)
), ins as (
 insert into public.scout_verified_weekly_attack(season,gameweek,player_id,match_id,team_id,provider_player_id,xg,xa,shots,shots_on_target,key_passes,source,observed_at)
 select season,gameweek,player_id,match_id,team_id,provider_player_id,coalesce(xg,case when shots=0 then 0 end),xa,shots,shots_on_target,key_passes,'Highlightly FT before fantasy ledger; zero shots implies xG=0',observed_at from extras on conflict do nothing)
insert into public.scout_player_advanced_weekly(season,gameweek,player_id,shots,shots_on_target,key_passes,crosses,successful_crosses,takeons,successful_takeons,source,source_updated_at)
select season,gameweek,player_id,shots,shots_on_target,key_passes,null,null,dribbles,successful_dribbles,'Highlightly FT before fantasy ledger',observed_at from extras on conflict do nothing;
create or replace function private.scout_roll_advanced(g int) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 insert into scout_player_recent_verified_advanced_window(season,player_id,from_gameweek,to_gameweek,played_games,played_minutes,xg_observed_games,xg_observed_minutes,xa_observed_games,xa_observed_minutes,xg_total,xa_total,xg_per90,xa_per90,source_name,updated_at)
 select '2026-27',w.player_id,g-3,g,count(*),sum(w.minutes),count(a.xg),coalesce(sum(w.minutes) filter(where a.xg is not null),0),count(a.xa),coalesce(sum(w.minutes) filter(where a.xa is not null),0),
 sum(a.xg),sum(a.xa),90*sum(a.xg)/nullif(sum(w.minutes)filter(where a.xg is not null),0),90*sum(a.xa)/nullif(sum(w.minutes)filter(where a.xa is not null),0),
 'Scout_verified_match_exposure_v1',now()
 from scout_player_weekly_points w left join scout_verified_weekly_attack_reconciled a using(gameweek,player_id,match_id)
 where w.is_final and w.minutes>0 and w.gameweek between g-3 and g group by w.player_id
 on conflict do nothing;
 insert into scout_team_recent_verified_advanced_window(season,team_id,from_gameweek,to_gameweek,source_matches,attack_xg_per_match,defense_xga_per_match,shots_per_match,shots_on_target_per_match,opponent_shots_per_match,possession_avg,big_chances_avg,big_chances_missed_per_match,touches_in_box_per_match,opponent_touches_in_box_per_match,set_piece_xg_per_match,opponent_set_piece_xg_per_match,shot_accuracy,xg_per_shot,set_piece_xg_share,opponent_set_piece_xg_share,provider_matches,provider_crosses_per_match,provider_cross_success_rate,provider_takeons_per_match,provider_takeon_success_rate,provider_chances_created_per_match,source_name,updated_at)
 select t.season,t.team_id,g-3,g,count(*),avg(t.xg),avg(t.xga),avg(t.shots),avg(t.shots_on_target),avg(o.shots),
 case when count(t.possession_pct)=4 then avg(t.possession_pct) end,case when count(t.big_chances)=4 then avg(t.big_chances) end,case when count(t.big_chances_missed)=4 then avg(t.big_chances_missed) end,case when count(t.touches_in_opposition_box)=4 then avg(t.touches_in_opposition_box) end,case when count(o.touches_in_opposition_box)=4 then avg(o.touches_in_opposition_box) end,case when count(t.set_piece_xg)=4 then avg(t.set_piece_xg) end,case when count(o.set_piece_xg)=4 then avg(o.set_piece_xg) end,
 sum(t.shots_on_target)::numeric/nullif(sum(t.shots),0),sum(t.xg)/nullif(sum(t.shots),0),
 case when count(t.set_piece_xg)=4 then sum(t.set_piece_xg)/nullif(sum(t.xg),0) end,case when count(o.set_piece_xg)=4 then sum(o.set_piece_xg)/nullif(sum(t.xga),0) end,
 count(h.match_id),avg(h.crosses),sum(h.successful_crosses)::numeric/nullif(sum(h.crosses),0),avg(h.dribbles),sum(h.successful_dribbles)::numeric/nullif(sum(h.dribbles),0),avg(h.key_passes),'Scout_verified_match_exposure_v1',now()
 from scout_verified_team_match_advanced t join scout_verified_team_match_advanced o on o.season=t.season and o.match_id=t.match_id and o.team_id=t.opponent_team_id
 left join scout_highlightly_team_matches h on h.season=t.season and h.match_id=t.match_id and h.team_id=t.team_id
 where t.gameweek between g-3 and g and t.season='2026-27' group by t.season,t.team_id having count(distinct t.gameweek)=4 on conflict do nothing;
 -- Advance only metrics with complete exposure. Missing xA never becomes zero.
 with r as (
 select w.player_id,count(*) n,sum(w.minutes) mins,count(a.shots) ns,count(a.key_passes) nk,count(a.shots_on_target) nt,
 sum(a.shots) shots,sum(a.shots_on_target) sot,sum(a.key_passes) kp,
 count(v.xg) nx,count(v.xa) na,sum(v.xg) xg,sum(v.xa) xa
 from (select player_id,gameweek,match_id,minutes,is_final from scout_player_weekly_points
 union all select h.player_id,h.gameweek,h.match_id,h.minutes,true from scout_highlightly_player_matches h where h.gameweek<=6 and h.minutes>0 and h.player_id is not null and not exists(select from scout_player_weekly_points q where q.player_id=h.player_id and q.gameweek=h.gameweek)) w left join scout_player_advanced_weekly a using(gameweek,player_id)
 left join scout_verified_weekly_attack_reconciled v using(gameweek,player_id,match_id)
 where w.minutes>0 and w.is_final and w.gameweek<=g group by w.player_id)
 update scout_player_season_stats s set
 shots=case when r.ns=r.n then r.shots else s.shots end,
 shots_on_target=case when r.nt=r.n then r.sot else s.shots_on_target end,
 key_passes=case when r.nk=r.n then r.kp else s.key_passes end,
 advanced_actions_through_gameweek=g,advanced_actions_source=case when r.nk=r.n then 'Scout weekly shots + key passes' else 'Scout weekly shots; keypasses missing' end,
 advanced_actions_verified_appearances=r.n,advanced_actions_played_appearances=r.n,
 xg_total=case when r.nx=r.n and r.na=r.n then r.xg else s.xg_total end,
 xa_total=case when r.nx=r.n and r.na=r.n then r.xa else s.xa_total end,
 xa_per90=case when r.nx=r.n and r.na=r.n then 90*r.xa/r.mins else s.xa_per90 end,
 xa_source=case when r.nx=r.n and r.na=r.n then 'Scout verified weekly xA' else s.xa_source end,
 advanced_source=case when r.nx=r.n and r.na=r.n then 'Scout verified weekly xG/xA' else s.advanced_source end,
 advanced_through_gameweek=case when r.nx=r.n and r.na=r.n then g else s.advanced_through_gameweek end,
 advanced_updated_at=now()
 from r where s.player_id=r.player_id and s.season='2026-27' and s.through_gameweek=g and r.n=s.matches_played and abs(r.mins-s.minutes)<=3 and r.ns=r.n and r.nt=r.n
 and coalesce(s.advanced_actions_through_gameweek,0)<g;
end $$;
revoke all on function private.scout_roll_advanced(integer) from public,anon,authenticated;
do $$begin perform private.scout_roll_advanced(15);end $$;