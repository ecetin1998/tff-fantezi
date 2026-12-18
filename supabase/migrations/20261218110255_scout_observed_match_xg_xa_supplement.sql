-- Keep provider shot counts intact. xG and xA are independently sourced per match.
with supplement(pid,mid,mins,xg,xa,url) as (values
(520,317911,62,0.38,0.07,'https://www.xglabfootball.com/en/history/players/bars-alper-ylmaz/'),
(1405,317911,90,0.14,0.14,'https://www.xglabfootball.com/en/history/players/deniz-gul/'),
(457,317912,90,0.04,0.05,'https://www.xglabfootball.com/en/history/players/logi-tomasson/'),
(613,317912,8,0.00,0.00,'https://www.xglabfootball.com/en/history/players/gabriele-guarino/'),
(431,317912,5,0.00,0.00,'https://www.xglabfootball.com/en/history/players/omar-ben-ali/'),
(148,317915,84,1.36,0.02,'https://xglabfootball.com/en/history/players/gift-orban/'),
(586,317915,66,0.39,0.95,'https://xglabfootball.com/en/history/players/collins-sor/'),
(600,317915,90,0.55,0.02,'https://www.xglabfootball.com/en/history/players/samuel-ballet/'),
(151,317915,90,0.01,0.01,'https://www.xglabfootball.com/en/history/players/david-bates/'),
(162,317915,90,0.00,0.02,'https://www.xglabfootball.com/en/history/players/lumbardh-dellova/'),
(155,317915,90,0.02,0.06,'https://www.xglabfootball.com/en/history/players/cem-ustundag/'),
(617,317915,90,0.00,0.36,'https://www.xglabfootball.com/en/history/players/rayan-lutin/'),
(149,317915,78,0.00,0.01,'https://www.xglabfootball.com/en/history/players/rayan-raveloson/'),
(608,317915,90,0.13,0.25,'https://www.xglabfootball.com/en/history/players/alexandros-kyziridis/'),
(1406,317915,65,0.05,0.06,'https://xglabfootball.com/en/history/players/youssoufa-moukoko/'),
(248,317915,90,0.29,0.01,'https://www.xglabfootball.com/en/history/players/ylber-ramadani/'),
(611,317915,54,0.08,0.04,'https://www.xglabfootball.com/en/history/players/mohamed-diomande/'),
(229,317915,45,0.00,0.05,'https://www.xglabfootball.com/en/history/players/fredy/'),
(595,317915,24,0.00,0.02,'https://www.xglabfootball.com/en/history/players/mohamed-khalil/'),
(624,317915,12,0.00,0.02,'https://www.xglabfootball.com/en/history/players/gokhan-gul/'),
(187,317915,90,0.00,0.01,'https://www.xglabfootball.com/en/history/players/caglar-soyuncu/'),
(226,317915,36,0.12,0.04,'https://www.xglabfootball.com/en/history/players/ahmed-ildz/'),
(239,317915,36,0.00,0.00,'https://xglabfootball.com/en/history/players/hrvoje-smolcic/'),
(237,317915,45,0.10,0.00,'https://www.xglabfootball.com/en/history/players/jesus-ramirez/'),
(85,317918,1,0.00,0.00,'https://www.xglabfootball.com/en/history/players/emirhan-boz/'),
(249,317915,90,0.16,null,'https://www.xglabfootball.com/en/explore/matches/corum-fk-amed-sportif-2026-12-11/'),
(139,317915,84,0.021,null,'https://footstats.pro/en/match/tr.1/2026-12-11-39qcz8/'),
(154,317915,90,0.087,null,'https://footstats.pro/en/match/tr.1/2026-12-11-39qcz8/'),
(16,317915,45,0.097,null,'https://footstats.pro/en/match/tr.1/2026-12-11-39qcz8/'))
update public.scout_verified_weekly_attack v set xg=coalesce(v.xg,s.xg),xa=coalesce(v.xa,s.xa),
 source='Highlightly actions; missing xG/xA via '||s.url,observed_at=now()
from supplement s join public.scout_player_weekly_points w on w.gameweek=15 and w.player_id=s.pid and w.match_id=s.mid and w.is_final and w.minutes=s.mins
where v.season='2026-27' and v.gameweek=15 and v.match_id=s.mid and v.player_id=s.pid and (v.xg is null or (v.xa is null and s.xa is not null));
update public.scout_verified_weekly_attack v set xg=0,source=v.source||' | xG=0 explicit zero shots',observed_at=now()
where v.season='2026-27' and v.gameweek=13 and v.xg is null and v.shots=0 and v.shots_on_target=0;
with shots(pid,mid,xg,url) as (values
(520,317899,0.463,'https://footstats.pro/en/match/tr.1/2026-11-30-mfvghf/'),
(285,317899,0.027,'https://footstats.pro/en/match/tr.1/2026-11-30-mfvghf/'),
(1603,317900,0.199,'https://footstats.pro/en/match/tr.1/2026-11-28-1wvdais/'),
(82,317893,0.166,'https://footstats.pro/en/match/tr.1/2026-11-29-1pzaa3x/'),
(364,317895,0.177,'https://footstats.pro/en/match/tr.1/2026-11-27-mf9kb8/'),
(400,317877,0.003,'https://footstats.pro/en/match/tr.1/2026-11-07-oqzqpi/'),
(295,317839,0.937,'https://footstats.pro/en/match/tr.1/2026-10-12-d8gg5w/'),
(429,317840,0.203,'https://footstats.pro/en/match/tr.1/2026-10-10-k4rqx2/'),
(295,317833,0.11,'https://footstats.pro/en/match/tr.1/2026-09-20-13wmuzh/'),
(429,317822,0.033,'https://footstats.pro/en/match/tr.1/2026-09-12-5ztkg6/'),
(295,317822,0.85,'https://footstats.pro/en/match/tr.1/2026-09-12-5ztkg6/'),
(300,317808,0.274,'https://footstats.pro/en/match/tr.1/2026-08-29-drihey/'),
(520,317808,0.054,'https://footstats.pro/en/match/tr.1/2026-08-29-drihey/'))
update public.scout_verified_weekly_attack v set xg=s.xg,source=left(v.source,90)||' | xG '||s.url,observed_at=now()
from shots s where v.season='2026-27' and v.player_id=s.pid and v.match_id=s.mid and v.xg is null;

update public.scout_verified_weekly_attack v set xg=0,source=v.source||' | Highlightly verified 0 shots',observed_at=now()
from public.scout_highlightly_player_matches h
where v.season='2026-27' and v.gameweek=11 and v.xg is null and h.match_id=v.match_id and h.player_id=v.player_id and h.shots=0 and h.minutes>0 and v.player_id in (193,234,249,250);
-- Recompute only the current exposure window and fully supported totals, not frozen forecasts.
create or replace function private.scout_roll_advanced(g int) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 insert into scout_player_recent_verified_advanced_window(season,player_id,from_gameweek,to_gameweek,played_games,played_minutes,xg_observed_games,xg_observed_minutes,xa_observed_games,xa_observed_minutes,xg_total,xa_total,xg_per90,xa_per90,source_name,updated_at)
 select '2026-27',w.player_id,g-3,g,count(*),sum(w.minutes),count(a.xg),coalesce(sum(w.minutes) filter(where a.xg is not null),0),count(a.xa),coalesce(sum(w.minutes) filter(where a.xa is not null),0),
 sum(a.xg),sum(a.xa),90*sum(a.xg)/nullif(sum(w.minutes)filter(where a.xg is not null),0),90*sum(a.xa)/nullif(sum(w.minutes)filter(where a.xa is not null),0),
 'Scout_verified_match_exposure_v1',now()
 from scout_player_weekly_points w left join scout_verified_weekly_attack_reconciled a using(gameweek,player_id,match_id)
 where w.is_final and w.minutes>0 and w.gameweek between g-3 and g group by w.player_id
 on conflict(season,player_id,to_gameweek) do update set
 xg_observed_games=excluded.xg_observed_games,xa_observed_games=excluded.xa_observed_games,
 xg_observed_minutes=excluded.xg_observed_minutes,xa_observed_minutes=excluded.xa_observed_minutes,
 xg_total=excluded.xg_total,xa_total=excluded.xa_total,xg_per90=excluded.xg_per90,xa_per90=excluded.xa_per90,updated_at=now()
 where scout_player_recent_verified_advanced_window.source_name=excluded.source_name and
 (scout_player_recent_verified_advanced_window.xg_observed_games<excluded.xg_observed_games or scout_player_recent_verified_advanced_window.xa_observed_games<excluded.xa_observed_games);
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
 and (coalesce(s.advanced_actions_through_gameweek,0)<g or (r.nx=r.n and r.na=r.n and coalesce(s.advanced_through_gameweek,0)<g));
end $$;
revoke all on function private.scout_roll_advanced(integer) from public,anon,authenticated;
do $$begin perform private.scout_roll_advanced(15);end $$;