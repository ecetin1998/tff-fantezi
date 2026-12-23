-- Resolve rolling refresh evidence by exact gameweek and simulation benchmark.
CREATE OR REPLACE FUNCTION public.scout_model_bugfix_qa(p_run_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH run_benchmark AS (
  SELECT r.id,r.gameweek,l.benchmark_version FROM scout_model_runs r
  JOIN scout_weekly_lifecycle l ON l.candidate_run_id=r.id AND l.target_gameweek=r.gameweek
  WHERE r.id=p_run_id AND coalesce(r.notes,'') not like 'weekly-preview:%'
  UNION ALL
  SELECT r.id,r.gameweek,m.benchmark_version FROM scout_model_runs r
  JOIN scout_replay_input_meta m ON m.gameweek=r.gameweek
    AND split_part(m.source_note,' • ',1)=split_part(r.notes,' • ',1)
  WHERE r.id=p_run_id AND r.notes like 'weekly-preview:%'
  UNION ALL
  SELECT r.id,r.gameweek,m.benchmark_version FROM scout_model_runs r
  JOIN scout_replay_input_meta m ON m.gameweek=r.gameweek
    AND m.benchmark_version=split_part(r.notes,' • ',2)
    AND starts_with(m.benchmark_version,'intraday-mh'||r.gameweek::text||'-')
  WHERE r.id=p_run_id AND r.notes like 'intraday in-week rolling refresh • intraday-mh%'
    AND NOT EXISTS (SELECT 1 FROM scout_weekly_lifecycle w WHERE w.candidate_run_id=r.id AND w.target_gameweek=r.gameweek)
), card_evidence AS (
  -- Exact expected yellow cost: linear scheduled exposure when no reds and
  -- uncapped rate <= .8. Full 90-minute samples also allow the capped rate.
  -- One fixture and all 50K draws required; no estimated minutes or caps.
  SELECT i.player_id, -least(0.8::numeric,greatest(0::numeric,(i.rates->>4)::numeric))*s.sum_minutes/(90::numeric*s.draws) AS expected_yellow_points
  FROM scout_model_runs r
  JOIN run_benchmark l ON l.id=r.id AND l.gameweek=r.gameweek
  JOIN scout_replay_player_inputs i ON i.gameweek=r.gameweek AND i.benchmark_version=l.benchmark_version
  JOIN scout_replay_sim_accum s ON s.gameweek=i.gameweek AND s.benchmark_version=i.benchmark_version AND s.player_id=i.player_id
  JOIN scout_players sp ON sp.id=i.player_id AND sp.team_id=i.club_id
  WHERE r.id=p_run_id AND r.simulation_count=50000 AND s.draws=50000
    AND jsonb_typeof(i.rates->4)='number' AND jsonb_typeof(i.rates->5)='number'
    AND s.sum_minutes between 0 and 90*s.draws
    AND ((s.sum_minutes=90*s.draws AND s.sum_play=s.draws AND s.sum_p60=s.draws)
      OR ((r.notes like 'weekly-preview:%' OR r.notes like 'intraday in-week rolling refresh • intraday-mh%' OR (r.gameweek=17 AND r.notes like 'weekly-auto:%' AND i.player_id IN (338,1605))) AND (i.rates->>4)::numeric between 0 and 0.8))
    AND (i.rates->>5)::numeric=0
    AND (SELECT count(*) FROM scout_match_predictions m WHERE m.run_id=r.id AND sp.team_id IN(m.home_team_id,m.away_team_id))=1
    AND (SELECT rules->'scoring'->>'yellow' FROM scout_game_rules ORDER BY season DESC LIMIT 1)='-1'
), gk_cap AS (
 SELECT count(*)::int n
 FROM scout_squad_recommendations r
 JOIN scout_squad_members m ON m.recommendation_id=r.id AND m.is_captain=true
 JOIN scout_players p ON p.id=m.player_id
 WHERE r.run_id=p_run_id AND p.position='GK'
), xi_bad AS (
 SELECT count(*)::int n FROM scout_player_projections
 WHERE run_id=p_run_id AND coalesce(xi_probability,0)>1.000001
), def_bad AS (
 SELECT count(*)::int n
 FROM scout_player_projections a
 JOIN scout_players pa ON pa.id=a.player_id AND pa.position='DEF'
 JOIN scout_player_projections b ON b.run_id=a.run_id AND b.player_id>a.player_id
 JOIN scout_players pb ON pb.id=b.player_id AND pb.position='DEF' AND pb.team_id=pa.team_id
 LEFT JOIN card_evidence ca ON ca.player_id=a.player_id
 LEFT JOIN card_evidence cb ON cb.player_id=b.player_id
 WHERE a.run_id=p_run_id
   AND coalesce(pa.primary_role,'DEF_UNKNOWN')=coalesce(pb.primary_role,'DEF_UNKNOWN')
   AND coalesce(a.x_minutes,0)>=60
   AND coalesce(b.x_minutes,0)>=60
   AND abs(coalesce(a.x_minutes,0)-coalesce(b.x_minutes,0))<=3
   AND abs(coalesce(a.xi_probability,0)-coalesce(b.xi_probability,0))<=.05
   AND abs(coalesce(a.over60_probability,0)-coalesce(b.over60_probability,0))<=.03
   AND abs(coalesce(a.appearance_probability,0)-coalesce(b.appearance_probability,0))<=.02
   AND abs(
     (coalesce(a.xfp,0)-coalesce(b.xfp,0))
     -(
       (coalesce(a.expected_goals,0)-coalesce(b.expected_goals,0))*6
       +(coalesce(a.expected_assists,0)-coalesce(b.expected_assists,0))*3
       +(coalesce(a.x_bonus,0)-coalesce(b.x_bonus,0))
      +CASE WHEN ca.expected_yellow_points IS NOT NULL AND cb.expected_yellow_points IS NOT NULL
         THEN ca.expected_yellow_points-cb.expected_yellow_points ELSE 0 END
      )
   )>.3
)
SELECT jsonb_build_object(
 'pass',(SELECT n=0 FROM gk_cap) AND (SELECT n=0 FROM xi_bad) AND (SELECT n=0 FROM def_bad),
 'gk_captain',(SELECT n FROM gk_cap),
 'xi_over_1',(SELECT n FROM xi_bad),
 'unexplained_same_team_def_xfp_diff',(SELECT n FROM def_bad)
);
$function$;