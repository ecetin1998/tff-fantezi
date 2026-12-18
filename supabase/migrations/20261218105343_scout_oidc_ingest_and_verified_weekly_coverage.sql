-- MH15 complementary observations. Keep existing provider values and provenance.
with fm(mid,ht,atouch,url) as (values (317910,19,38,'https://www.fotmob.com/matches/gaziantep-fk-vs-besiktas/1om7pw'),
(317911,3,41,'https://www.fotmob.com/matches/eyupspor-vs-galatasaray/1gt58y'),
(317912,35,13,'https://www.fotmob.com/matches/alanyaspor-vs-samsunspor/1pz8i4'),
(317913,17,17,'https://www.fotmob.com/matches/basaksehir-vs-rizespor/505fg'),
(317914,34,21,'https://www.fotmob.com/matches/goztepe-vs-konyaspor/x4f30'),
(317915,31,20,'https://www.fotmob.com/matches/amed-sportif-vs-corum-fk/1baongxs'),
(317916,23,14,'https://www.fotmob.com/matches/fenerbahce-vs-trabzonspor/2tb828'),
(317917,19,16,'https://www.fotmob.com/matches/kocaelispor-vs-genclerbirligi/q4ynx'),
(317918,38,16,'https://www.fotmob.com/matches/kasmpasa-vs-erzurumspor-fk/it3l8wh'))
insert into public.scout_verified_match_metric_provenance(season,gameweek,match_id,team_id,metric,value,source_name,source_url,note)
select m.season,m.gameweek,m.match_id,t.id,k.metric,k.val,'FotMob',fm.url,'Full time, MH15'
from fm join public.scout_match_history m on m.match_id=fm.mid and m.gameweek=15 and m.season='2026-27'
cross join lateral(values(m.home_team_id,ht,1.03),(m.away_team_id,atouch,2.37)) t(id,touches,xg)
cross join lateral(values('touches_in_opposition_box',t.touches),('xg',case when fm.mid=317915 then t.xg end)) k(metric,val)
where k.val is not null on conflict do nothing;
update public.scout_team_season_stats s set advanced_matches=15,
 xg_total=xg_total+v.xg,xga_total=xga_total+v.xga,xg_diff=xg_total+v.xg-xga_total-v.xga,
 xg_per_match=(xg_total+v.xg)/15,xga_per_match=(xga_total+v.xga)/15,
 coverage_note=coverage_note||' | MH15 FotMob 317915 xG/xGA supplement',updated_at=now()
from (values(8,1.03,2.37),(5,2.37,1.03)) v(id,xg,xga)
where s.team_id=v.id and through_gameweek=15 and advanced_matches=14;
-- Preserve unknown measurements for participants.
alter table public.scout_player_advanced_weekly alter column crosses drop not null,alter column successful_crosses drop not null,
 alter column takeons drop not null,alter column successful_takeons drop not null,alter column key_passes drop not null,alter column shots_on_target drop not null;

-- Original team prior to transfer. Same provider ID, name and minutes as the historical ledger.
update public.scout_highlightly_player_matches h set player_id=428
from public.scout_player_weekly_points w where h.gameweek between 1 and 3 and h.team_id=14 and h.provider_player_id=59189711
and h.player_id is null and w.player_id=428 and w.match_id=h.match_id and w.player_name=h.player_name and w.minutes=h.minutes and w.is_final;
create or replace function private.scout_fill_advanced(g integer) returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare nz int; na int; nv int; nt int; nw int;
begin
 if not (scout_week_closure_status(g)->>'pass')::boolean and not (g between 1 and 5 and (select count(*)=9 and bool_and(match_status='Bitti' and home_goals is not null and away_goals is not null) from scout_match_history where gameweek=g and season='2026-27') and (select bool_and(is_final) and count(distinct match_id)=9 from scout_player_weekly_points where gameweek=g)) then return jsonb_build_object('open',g); end if;
 -- A missing minute alone is insufficient outside a final ledger.
 update scout_player_weekly_points w set minutes=0
 where w.gameweek=g and w.is_final and w.minutes is null and w.points=0
 and coalesce(w.base_points,0)=0 and coalesce(w.bonus_points,0)=0
 and not exists(select from scout_highlightly_player_matches h where h.gameweek=g and h.player_id=w.player_id and h.minutes>0)
 and not exists(select from scout_match_player_evidence e where e.gameweek=g and e.player_id=w.player_id and e.minutes>0)
 and not exists(select from scout_verified_weekly_attack v where v.gameweek=g and v.player_id=w.player_id);
 get diagnostics nw=row_count;
 insert into scout_player_advanced_weekly(season,gameweek,player_id,shots,shots_on_target,key_passes,crosses,successful_crosses,takeons,successful_takeons,source,source_updated_at)
 select '2026-27',g,w.player_id,0,0,0,0,0,0,0,'final_nonappearance_zero',now()
 from scout_player_weekly_points w where w.gameweek=g and w.is_final and w.minutes=0 and w.points=0
 and not exists(select from scout_highlightly_player_matches h where h.gameweek=g and h.player_id=w.player_id and h.minutes>0)
 and not exists(select from scout_match_player_evidence e where e.gameweek=g and e.player_id=w.player_id and e.minutes>0)
 and not exists(select from scout_verified_weekly_attack v where v.gameweek=g and v.player_id=w.player_id)
 on conflict do nothing;
 get diagnostics nz=row_count;
 insert into scout_verified_weekly_attack(season,gameweek,player_id,match_id,team_id,provider_player_id,xg,xa,shots,shots_on_target,key_passes,source,observed_at)
 select h.season,g,h.player_id,h.match_id,h.team_id,h.provider_player_id,
 coalesce(h.xg,case when h.shots=0 then 0 end),h.xa,h.shots,h.shots_on_target,h.key_passes,
 'Highlightly FT box; xG=0 inferred only on explicit zero shots',h.observed_at
 from scout_highlightly_player_matches h join scout_player_weekly_points w using(gameweek,match_id,player_id)
 where h.gameweek=g and h.season='2026-27' and h.minutes>0 and w.minutes>0 and w.is_final and h.shots_on_target<=h.shots
 on conflict do nothing;
 get diagnostics nv=row_count;
 insert into scout_player_advanced_weekly(season,gameweek,player_id,shots,shots_on_target,key_passes,crosses,successful_crosses,takeons,successful_takeons,source,source_updated_at)
 select v.season,g,v.player_id,v.shots,v.shots_on_target,v.key_passes,null,null,h.dribbles,h.successful_dribbles,
 left(v.source,125)||' | unobserved fields null',now()
 from scout_verified_weekly_attack_reconciled v join scout_player_weekly_points w using(gameweek,player_id,match_id)
 left join scout_highlightly_player_matches h on h.match_id=v.match_id and h.player_id=v.player_id and h.minutes>0 and h.team_id=v.team_id
 where v.gameweek=g and v.shots is not null and w.is_final and w.minutes>0
 on conflict(season,gameweek,player_id) do update set shots=excluded.shots,shots_on_target=excluded.shots_on_target,key_passes=excluded.key_passes,
 crosses=null,successful_crosses=null,takeons=excluded.takeons,successful_takeons=excluded.successful_takeons,source=excluded.source,source_updated_at=now()
 where scout_player_advanced_weekly.source='final_nonappearance_zero';
 get diagnostics na=row_count;
 with sides as (
 select t.*,coalesce(t.xg,x.value) gx,touch.value touches
 from scout_highlightly_team_matches t
 left join scout_verified_match_metric_provenance x on x.season=t.season and x.match_id=t.match_id and x.team_id=t.team_id and x.metric='xg'
 left join scout_verified_match_metric_provenance touch on touch.season=t.season and touch.match_id=t.match_id and touch.team_id=t.team_id and touch.metric='touches_in_opposition_box'
 where t.gameweek=g and t.season='2026-27')
 insert into scout_verified_team_match_advanced(season,gameweek,match_id,team_id,opponent_team_id,xg,xga,shots,shots_on_target,opponent_shots_on_target,touches_in_opposition_box,possession_pct,keeper_saves,source_kind,source_observed_at)
 select t.season,g,t.match_id,t.team_id,o.team_id,t.gx,o.gx,t.shots,t.shots_on_target,o.shots_on_target,t.touches,
 case when t.possession<=1 then t.possession*100 else t.possession end,(t.statistics->>'Goalkeeper saves')::integer,
 case when t.touches is null then 'Highlightly FT' else 'Highlightly FT + FotMob per metric' end,t.observed_at
 from sides t join sides o on o.match_id=t.match_id and o.team_id<>t.team_id
 where t.gx is not null and o.gx is not null and t.shots_on_target<=t.shots and o.shots_on_target<=o.shots
 on conflict do nothing;
 get diagnostics nt=row_count;
 return jsonb_build_object('week',g,'minutes',nw,'dnp',nz,'actions',na,'attack',nv,'teams',nt);
end $$;
revoke all on function private.scout_fill_advanced(integer) from public,anon,authenticated;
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
 from scout_player_weekly_points w left join scout_player_advanced_weekly a using(gameweek,player_id)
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
 from r where s.player_id=r.player_id and s.season='2026-27' and s.through_gameweek=g and r.n=s.matches_played and r.mins=s.minutes and r.ns=r.n and r.nt=r.n
 and coalesce(s.advanced_actions_through_gameweek,0)<g;
end $$;
revoke all on function private.scout_roll_advanced(integer) from public,anon,authenticated;
-- Only a complete provider round is eligible. No partial writes to the final ledger.
create or replace function private.scout_close_provider_week(g integer) returns text language plpgsql set search_path=public,pg_temp as $$
declare n integer; pool integer;
begin
 if g not between 16 and 34 or not exists(select from scout_model_runs where is_current and status='ready' and gameweek=g) then return 'inactive'; end if;
 if (scout_week_closure_status(g)->>'pass')::boolean then return 'closed'; end if;
 if not (select count(*)=9 and bool_and(match_status='Bitti' and fantasy_closure is distinct from 'KAPANDI' and home_goals is not null and away_goals is not null and kickoff_at<now()) from scout_match_history where season='2026-27' and gameweek=g) then return 'awaiting_results';end if;
 if exists(select from scout_player_weekly_points where gameweek=g) then return 'existing_ledger_review';end if;
 if not (select count(*)=9 and bool_and(box_done and stats_done) from scout_highlightly_matches where season='2026-27' and gameweek=g) then return 'awaiting_boxes';end if;
 select count(*) into pool from scout_players where active;
 if pool=0 or (select count(*) from scout_player_season_stats s join scout_players p on p.id=s.player_id where p.active and s.season='2026-27' and through_gameweek=g-1)<>pool
 or (select count(*) from scout_team_season_stats where through_gameweek=g-1)<>18 then return 'season_baseline_review';end if;
 create temp table scout_sides on commit drop as
 select m.match_id,t.id tid,t.gf,t.ga,z.xg,z.shots,o.xg xga,o.shots_on_target osot
 from scout_match_history m cross join lateral(values(m.home_team_id,m.away_team_id,m.home_goals,m.away_goals),(m.away_team_id,m.home_team_id,m.away_goals,m.home_goals))t(id,opp,gf,ga)
 join scout_highlightly_team_matches z on z.match_id=m.match_id and z.team_id=t.id and z.gameweek=g and z.season=m.season
 join scout_highlightly_team_matches o on o.match_id=m.match_id and o.team_id=t.opp and o.gameweek=g and o.season=m.season
 where m.gameweek=g and m.season='2026-27';
 if (select count(distinct tid) from pg_temp.scout_sides)<>18 or exists(select from pg_temp.scout_sides where shots is null or osot is null or xg is null or xga is null) then return 'team_data_review'; end if;
 if exists(select from pg_temp.scout_sides t left join scout_highlightly_player_matches h on h.match_id=t.match_id and h.team_id=t.tid and h.gameweek=g and h.season='2026-27'
 group by t.tid,t.gf having count(*)filter(where not h.is_substitute)<>11 or sum(h.minutes) not between 800 and 1000 or sum(h.goals) is distinct from t.gf
 or bool_or(h.minutes is null or h.minutes not between 0 and 90 or h.is_substitute is null or (not h.is_substitute and h.minutes=0)
 or (h.minutes>0 and (h.goals is null or h.assists is null or h.yellow_cards is null or h.red_cards is null or h.shots is null or h.key_passes is null or h.shots_on_target is null or h.shots_on_target>h.shots or coalesce((h.metrics->>'penaltiesMissed')::int,0)<>0))
 or (h.minutes=0 and coalesce(h.goals,0)+coalesce(h.assists,0)+coalesce(h.red_cards,0)+coalesce(h.yellow_cards,0)>0))) then return 'events_review'; end if;
 if exists(select from scout_highlightly_player_matches h left join scout_players p on p.id=h.player_id where h.gameweek=g and h.minutes>0 and
 (h.player_id is null or p.team_id<>h.team_id or (p.position='GK' and h.saves is null))) then return 'identity_or_keeper_review'; end if;
 if exists(select from scout_highlightly_player_matches where gameweek=g and player_id is not null group by player_id having count(*)>1) then return 'duplicate_player';end if;
 if exists(select from scout_match_player_evidence e left join scout_highlightly_player_matches h using(gameweek,match_id,player_id) where e.gameweek=g and e.minutes>0 and coalesce(h.minutes,0)=0) then return 'conflicting_appearance';end if;
 create temp table scout_scored on commit drop as
 with src as (
 select p.id pid,p.full_name,p.position,t.match_id,tm.name club,t.ga,coalesce(h.minutes,0) mins,coalesce(h.goals,0) goals,coalesce(h.assists,0) assists,coalesce(h.yellow_cards,0) yc,
 coalesce(h.red_cards,0) rc,coalesce(h.saves,0) saves,(h.is_substitute=false) started
 from scout_players p join scout_teams tm on tm.id=p.team_id join pg_temp.scout_sides t on p.team_id=t.tid
 left join scout_highlightly_player_matches h on h.player_id=p.id and h.match_id=t.match_id and h.team_id=t.tid and h.gameweek=g and h.season='2026-27'
 where p.active), base as (
 select *,case when mins=0 then 0 else 1+(mins>=60)::int+goals*(case position when 'GK' then 10 when 'DEF' then 6 when 'MID' then 5 else 4 end)+3*assists-yc-3*rc
 +case when mins>=60 and ga=0 then case position when 'GK' then 4 when 'DEF' then 4 when 'MID' then 1 else 0 end else 0 end
 -case when position in('GK','DEF') then floor(ga/2.0)::int else 0 end+case when position='GK' then floor(saves/3.0)::int else 0 end end bp from src),
 ranked as (select *,row_number() over(partition by match_id order by (mins>0) desc,bp desc,goals desc,assists desc,saves desc,mins desc,pid) rk from base)
 select *,case when mins>0 and rk<=3 then (4-rk)::int else 0 end bonus from ranked;
 if (select count(*) from pg_temp.scout_scored)<>pool or (select sum(bonus) from pg_temp.scout_scored)<>54 or exists(select from pg_temp.scout_scored group by match_id having count(*)filter(where mins>0)<22) then return 'pool_review';end if;
 insert into scout_player_weekly_points(id,player_id,player_name,team_name,position,gameweek,points,base_points,bonus_points,minutes,match_id,source_kind,is_final,source_updated_at)
 select '2026-27:auto:'||g||':'||pid,pid,full_name,club,position,g,bp+bonus,bp,bonus,mins,match_id,'scout_highlightly_calculated_v1',true,now() from pg_temp.scout_scored;
 update scout_player_season_stats s set through_gameweek=g,matches_played=s.matches_played+(c.mins>0)::int,starts=s.starts+coalesce(c.started,false)::int,minutes=s.minutes+c.mins,
 goals=s.goals+c.goals,assists=s.assists+c.assists,clean_sheets=s.clean_sheets+(c.mins>=60 and c.ga=0)::int,saves=s.saves+c.saves,
 yellow_cards=s.yellow_cards+c.yc,red_cards=s.red_cards+c.rc,actual_points=tot.pts,six_plus_count=tot.six,updated_at=now()
 from pg_temp.scout_scored c join (select player_id,sum(points) pts,count(*)filter(where minutes>0 and points>=6) six from scout_player_weekly_points where is_final and gameweek<=g group by 1) tot on tot.player_id=c.pid
 where s.season='2026-27' and s.player_id=c.pid and through_gameweek=g-1;
 get diagnostics n=row_count;if n<>pool then raise exception 'player season mismatch';end if;
 update scout_team_season_stats s set through_gameweek=g,matches_played=s.matches_played+1,goals_for=s.goals_for+t.gf,goals_against=s.goals_against+t.ga,
 shots=s.shots+t.shots,opponent_sot=s.opponent_sot+t.osot,advanced_matches=s.advanced_matches+(t.xg is not null and t.xga is not null)::int,
 xg_total=s.xg_total+coalesce(t.xg,0),xga_total=s.xga_total+coalesce(t.xga,0),xg_diff=s.xg_diff+coalesce(t.xg-t.xga,0),
 xg_per_match=(s.xg_total+coalesce(t.xg,0))/(s.advanced_matches+1),xga_per_match=(s.xga_total+coalesce(t.xga,0))/(s.advanced_matches+1),
 coverage_note=concat(s.coverage_note,' | MH',g,' Highlightly FT'),source_updated_at=now(),updated_at=now()
 from pg_temp.scout_sides t where s.team_id=t.tid and through_gameweek=g-1;
 get diagnostics n=row_count;if n<>18 then raise exception 'team season mismatch';end if;
 update scout_match_history set fantasy_closure='KAPANDI',source_updated_at=now() where season='2026-27' and gameweek=g;
 if not (scout_week_closure_status(g)->>'pass')::boolean then raise exception 'closure mismatch';end if;
 return 'finalized';
end $$;
revoke all on function private.scout_close_provider_week(integer) from public,anon,authenticated;
create or replace function public.scout_ingest_fixtures(p_round int,p_rows jsonb) returns text language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(260017);
 if p_round is null or p_round not between 17 and 34 or not exists(select from scout_model_runs where is_current and status='ready' and gameweek=p_round-1) then return 'inactive';end if;
 if exists(select from scout_match_history where season='2026-27' and gameweek=p_round) or exists(select from fixtures where gameweek=p_round) then return 'already_present';end if;
 create temp table scout_incoming on commit drop as select r.*,a.name hn,b.name an from jsonb_to_recordset(p_rows) r(mid bigint,h int,a int,ko timestamptz)
 join scout_teams a on a.id=r.h join scout_teams b on b.id=r.a where r.h<>r.a and r.mid>0 and r.ko>now() and r.ko<now()+interval '120 days';
 if (select count(distinct mid)<>9 or count(*)<>9 from pg_temp.scout_incoming) or (select count(*) from (select h from pg_temp.scout_incoming union select a from pg_temp.scout_incoming)t)<>18 then return 'incomplete';end if;
 insert into scout_match_history(season,match_id,gameweek,home_team_id,home_team_name,away_team_id,away_team_name,kickoff_at,match_status,fantasy_closure,source_updated_at)
 select '2026-27',mid,p_round,h,hn,a,an,ko,'Planlandı','AÇIK',now() from pg_temp.scout_incoming;
 insert into fixtures(gameweek,home_team_id,away_team_id,match_date,is_finished) select p_round,h,a,ko at time zone 'UTC',false from pg_temp.scout_incoming;
 insert into scout_match_external_ids(season,gameweek,internal_match_id,source,external_match_id,source_url,verified_at)
 select '2026-27',p_round,mid,'highlightly',mid,'https://soccer.highlightly.net/matches/'||mid,now() from pg_temp.scout_incoming;
 return 'inserted';
end $$;
revoke all on function public.scout_ingest_fixtures(int,jsonb) from public,anon,authenticated;
grant execute on function public.scout_ingest_fixtures(int,jsonb) to service_role;
create or replace function public.scout_ingest(p_fetch boolean default true) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare g int; c text; r jsonb; queue_id bigint; ctl scout_highlightly_sync_control%rowtype; due boolean; auth_value text;
begin
 perform pg_advisory_xact_lock(260018);
 select gameweek into strict g from scout_model_runs where is_current and status='ready';
 select * into strict ctl from scout_highlightly_sync_control where id=1;
 due:=(g<34 and not exists(select from scout_match_history where gameweek=g+1 and season='2026-27')) or
 exists(select from scout_match_history m left join scout_highlightly_matches h using(season,match_id,gameweek)
 where m.gameweek=g and m.season='2026-27' and m.fantasy_closure is distinct from 'KAPANDI' and m.kickoff_at<=now()-interval '100 minutes'
 and (m.match_status<>'Bitti' or not coalesce(h.box_done and h.stats_done,false)));
 if p_fetch and due and (ctl.lease_until is null or ctl.lease_until<now()) and
 (ctl.last_attempt_at is null or ctl.last_attempt_at<now()-interval '45 minutes')
 and (ctl.quota_day is distinct from (now() at time zone 'UTC')::date or (ctl.requests_used+6<=ctl.daily_budget and coalesce(ctl.provider_remaining,100)>16)) then
 select decrypted_secret into strict auth_value from vault.decrypted_secrets where name='scout_highlightly_cron_auth';
 select net.http_post(url:='https://nnoagjayvrwyjtizhnfz.supabase.co/functions/v1/highlightly-sync',headers:=jsonb_build_object('Content-Type','application/json','x-sync-auth',auth_value),body:='{}'::jsonb,timeout_milliseconds:=140000) into queue_id;
 end if;
 c:=private.scout_close_provider_week(g);
 if c in ('closed','finalized') then r:=private.scout_fill_advanced(g);perform private.scout_roll_advanced(g);end if;
 return jsonb_build_object('gameweek',g,'closure',c,'advanced',r,'source_due',due,'queued',queue_id is not null,'request_id',queue_id,'provider_last_success',ctl.last_success_at,'requests_used',ctl.requests_used,'budget',ctl.daily_budget);
end $$;
revoke all on function public.scout_ingest(boolean) from public,anon,authenticated;
grant execute on function public.scout_ingest(boolean) to service_role;
do $$begin for g in 1..15 loop perform private.scout_fill_advanced(g); end loop; perform private.scout_roll_advanced(15);end $$;