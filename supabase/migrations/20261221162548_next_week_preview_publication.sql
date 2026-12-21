-- Separate public prediction week from official scoring/closure week.
create table public.scout_forecast_publications(
 source_gameweek integer primary key check(source_gameweek between 1 and 37),
 forecast_gameweek integer not null check(forecast_gameweek=source_gameweek+1),
 run_id uuid not null references public.scout_model_runs(id),
 visible_from timestamptz not null,
 published_at timestamptz not null default now()
);
alter table public.scout_forecast_publications enable row level security;
revoke all on public.scout_forecast_publications from public, anon, authenticated;
grant select on public.scout_forecast_publications to anon,authenticated;
grant select,insert,update,delete on public.scout_forecast_publications to service_role;
create policy forecast_publications_read on public.scout_forecast_publications for select to anon,authenticated using (visible_from<=now());

create view public.v_forecast_model_run with(security_invoker=true) as
with official as (
 select id,gameweek,model_version,generated_at,source_updated_at,simulation_count,status,is_current
 from public.scout_model_runs where is_current=true and status='ready'
 order by gameweek desc limit 1
)
select r.id,r.gameweek,r.model_version,r.generated_at,r.source_updated_at,r.simulation_count,r.status,r.is_current,
 (r.id<>o.id) as is_preview,o.gameweek as results_gameweek,p.visible_from
from official o
left join public.scout_forecast_publications p on p.source_gameweek=o.gameweek and p.visible_from<=now()
join public.scout_model_runs r on r.id=coalesce(
 (select pr.id from public.scout_model_runs pr where pr.id=p.run_id and pr.gameweek=o.gameweek+1 and pr.status='ready' and pr.simulation_count>=50000 and not pr.is_current),
 o.id
);
revoke all on public.v_forecast_model_run from public,anon,authenticated;
grant select on public.v_forecast_model_run to anon,authenticated,service_role;

-- This internal view has Pro columns and is never granted to client roles.
create view public.v_forecast_player_cards_internal as
 SELECT r.id AS run_id,
    r.gameweek,
    r.generated_at,
    r.source_updated_at,
    r.simulation_count,
    r.status AS run_status,
    r.is_current,
    p.id AS player_id,
    p.full_name,
    p.display_name,
    p.short_label,
    p.shirt_number,
    p.team_id,
    t.name AS team_name,
    t.slug AS team_slug,
    p."position",
    p.price,
    p.active,
    ss.actual_points AS total_points,
    pr.opponent_name,
    pr.venue,
    ((pr.xi_probability * live_availability.factor))::numeric(6,3) AS xi_probability,
    ((pr.appearance_probability * live_availability.factor))::numeric(6,3) AS appearance_probability,
    ((pr.over60_probability * live_availability.factor))::numeric(6,3) AS over60_probability,
    ((pr.x_minutes * live_availability.factor))::numeric(6,2) AS x_minutes,
    ((pr.core_xfp * live_availability.factor))::numeric(7,3) AS core_xfp,
    ((pr.x_bonus * live_availability.factor))::numeric(7,3) AS x_bonus,
    ((pr.xfp * live_availability.factor))::numeric(7,3) AS xfp,
    (
        CASE
            WHEN (live_availability.factor = (1)::numeric) THEN pr.p25
            WHEN (live_availability.factor = (0)::numeric) THEN (0)::numeric
            ELSE NULL::numeric
        END)::numeric(7,3) AS p25,
    (
        CASE
            WHEN (live_availability.factor = (1)::numeric) THEN pr.p75
            WHEN (live_availability.factor = (0)::numeric) THEN (0)::numeric
            ELSE NULL::numeric
        END)::numeric(7,3) AS p75,
    (
        CASE
            WHEN (live_availability.factor = (1)::numeric) THEN pr.p90
            WHEN (live_availability.factor = (0)::numeric) THEN (0)::numeric
            ELSE NULL::numeric
        END)::numeric(7,3) AS p90,
    ((pr.six_plus_probability * live_availability.factor))::numeric(6,3) AS six_plus_probability,
    ((pr.value_score * live_availability.factor))::numeric(7,3) AS value_score,
    ((pr.expected_goals * live_availability.factor))::numeric(7,3) AS expected_goals,
    ((pr.expected_assists * live_availability.factor))::numeric(7,3) AS expected_assists,
    pr.availability_probability AS projection_availability_probability,
        CASE
            WHEN (live_availability.factor = (1)::numeric) THEN pr.top25_score
            ELSE NULL::numeric
        END AS top25_score,
        CASE
            WHEN (live_availability.factor = (1)::numeric) THEN pr.top25_rank
            ELSE NULL::integer
        END AS top25_rank,
    pr.confidence,
    a.availability_type,
    a.availability_probability,
    a.canonical_reason,
    a.checked_at,
    a.suspension_end,
    a.injury_date,
    a.expected_return_date,
    a.suspension_fixture,
    rs.last2_xi_probability,
    rs.previous2_xi_probability,
    rs.last2_minutes,
    rs.previous2_minutes,
    rs.signal,
    rs.predicted_xi_probability,
    ((rs.x_minutes * live_availability.factor))::numeric(6,2) AS role_x_minutes,
    rs.team_goal_share,
    rs.team_assist_share,
    rs.availability_probability AS role_availability_probability,
    p.primary_role,
    p.role_side,
    p.role_source,
    p.role_confidence,
    ss.xa_total,
    ss.xa_per90,
    ss.xa_model_per90,
    ss.xa_source,
    ss.xa_confidence,
    ss.shots,
    ss.shots_on_target,
    ss.key_passes,
    ss.big_chances_created,
    ss.touches_in_box,
    ss.attack_contribution_share
   FROM ((((((((scout_model_runs r
     JOIN scout_players p ON ((p.active = true)))
     LEFT JOIN scout_teams t ON ((t.id = p.team_id)))
     LEFT JOIN scout_game_rules gr ON (true))
     LEFT JOIN scout_player_season_stats ss ON (((ss.player_id = p.id) AND (ss.season = gr.season))))
     LEFT JOIN scout_player_projections pr ON (((pr.run_id = r.id) AND (pr.player_id = p.id))))
     LEFT JOIN scout_availability a ON (((a.run_id = r.id) AND (a.player_id = p.id))))
     LEFT JOIN scout_role_signals rs ON (((rs.run_id = r.id) AND (rs.player_id = p.id))))
     LEFT JOIN LATERAL ( SELECT
                CASE
                    WHEN ((a.availability_probability IS NOT NULL) AND (pr.availability_probability > (0)::numeric) AND (a.availability_probability < pr.availability_probability) AND (EXISTS ( SELECT 1
                       FROM scout_match_predictions future
                      WHERE ((future.run_id = r.id) AND ((future.home_team_id = p.team_id) OR (future.away_team_id = p.team_id)) AND (future.kickoff_at > now())))) AND (NOT (EXISTS ( SELECT 1
                       FROM scout_match_predictions started
                      WHERE ((started.run_id = r.id) AND ((started.home_team_id = p.team_id) OR (started.away_team_id = p.team_id)) AND (started.kickoff_at <= now())))))) THEN GREATEST((0)::numeric, LEAST((1)::numeric, (a.availability_probability / pr.availability_probability)))
                    ELSE (1)::numeric
                END AS factor) live_availability ON (true))
  WHERE (((r.is_current = true) OR (r.id = (SELECT id FROM public.v_forecast_model_run))) AND (gr.season = ( SELECT max(scout_game_rules.season) AS max
           FROM scout_game_rules)));
revoke all on public.v_forecast_player_cards_internal from public,anon,authenticated;
-- Explicit public projection with the identical existing safe column allowlist.
create view public.v_forecast_player_cards_public with(security_invoker=false) as
 SELECT c.run_id,
    c.gameweek,
    c.generated_at,
    c.source_updated_at,
    c.simulation_count,
    c.run_status,
    c.is_current,
    c.player_id,
    c.full_name,
    c.display_name,
    c.short_label,
    c.shirt_number,
    c.team_id,
    c.team_name,
    c.team_slug,
    c."position",
    c.price,
    c.active,
    c.total_points,
    c.opponent_name,
    c.venue,
    c.xi_probability,
    c.appearance_probability,
    c.over60_probability,
    c.x_minutes,
    c.core_xfp,
    c.x_bonus,
    c.xfp,
    c.value_score,
    c.projection_availability_probability,
    c.confidence,
    c.availability_type,
    c.availability_probability,
    c.canonical_reason,
    c.checked_at,
    c.suspension_end,
    c.injury_date,
    c.expected_return_date,
    c.suspension_fixture,
    c.primary_role,
    c.role_side,
    c.role_source,
    c.role_confidence,
        CASE
            WHEN ((c.xfp IS NOT NULL) AND (abs(((c.xfp)::numeric - summary.source_xfp)) < 0.005)) THEN summary.mode_points
            ELSE NULL::integer
        END AS mode_points,
        CASE
            WHEN ((c.xfp IS NOT NULL) AND (abs(((c.xfp)::numeric - summary.source_xfp)) < 0.005)) THEN summary.mode_probability
            ELSE NULL::numeric
        END AS mode_probability,
        CASE
            WHEN ((c.xfp IS NOT NULL) AND (abs(((c.xfp)::numeric - summary.source_xfp)) < 0.005)) THEN summary.median_points
            ELSE NULL::integer
        END AS median_points,
        CASE
            WHEN ((c.xfp IS NOT NULL) AND (abs(((c.xfp)::numeric - summary.source_xfp)) < 0.005)) THEN summary.top3_weighted_avg
            ELSE NULL::numeric
        END AS top3_weighted_avg,
        CASE
            WHEN ((c.xfp IS NOT NULL) AND (abs(((c.xfp)::numeric - summary.source_xfp)) < 0.005)) THEN summary.top3_coverage
            ELSE NULL::numeric
        END AS top3_coverage,
        CASE
            WHEN ((c.xfp IS NOT NULL) AND (abs(((c.xfp)::numeric - summary.source_xfp)) < 0.005)) THEN summary.top3_outcomes
            ELSE NULL::jsonb
        END AS top3_outcomes
   FROM (( SELECT v_forecast_player_cards_internal.run_id,
            v_forecast_player_cards_internal.gameweek,
            v_forecast_player_cards_internal.generated_at,
            v_forecast_player_cards_internal.source_updated_at,
            v_forecast_player_cards_internal.simulation_count,
            v_forecast_player_cards_internal.run_status,
            v_forecast_player_cards_internal.is_current,
            v_forecast_player_cards_internal.player_id,
            v_forecast_player_cards_internal.full_name,
            v_forecast_player_cards_internal.display_name,
            v_forecast_player_cards_internal.short_label,
            v_forecast_player_cards_internal.shirt_number,
            v_forecast_player_cards_internal.team_id,
            v_forecast_player_cards_internal.team_name,
            v_forecast_player_cards_internal.team_slug,
            v_forecast_player_cards_internal."position",
            v_forecast_player_cards_internal.price,
            v_forecast_player_cards_internal.active,
            v_forecast_player_cards_internal.total_points,
            v_forecast_player_cards_internal.opponent_name,
            v_forecast_player_cards_internal.venue,
            v_forecast_player_cards_internal.xi_probability,
            v_forecast_player_cards_internal.appearance_probability,
            v_forecast_player_cards_internal.over60_probability,
            v_forecast_player_cards_internal.x_minutes,
            v_forecast_player_cards_internal.core_xfp,
            v_forecast_player_cards_internal.x_bonus,
            v_forecast_player_cards_internal.xfp,
            v_forecast_player_cards_internal.value_score,
            v_forecast_player_cards_internal.projection_availability_probability,
            v_forecast_player_cards_internal.confidence,
            v_forecast_player_cards_internal.availability_type,
            v_forecast_player_cards_internal.availability_probability,
            v_forecast_player_cards_internal.canonical_reason,
            v_forecast_player_cards_internal.checked_at,
            v_forecast_player_cards_internal.suspension_end,
            v_forecast_player_cards_internal.injury_date,
            v_forecast_player_cards_internal.expected_return_date,
            v_forecast_player_cards_internal.suspension_fixture,
            v_forecast_player_cards_internal.primary_role,
            v_forecast_player_cards_internal.role_side,
            v_forecast_player_cards_internal.role_source,
            v_forecast_player_cards_internal.role_confidence
           FROM v_forecast_player_cards_internal) c
     LEFT JOIN scout_player_score_summary summary ON (((summary.run_id = c.run_id) AND (summary.player_id = c.player_id))));
revoke all on public.v_forecast_player_cards_public from public,anon,authenticated;
grant select on public.v_forecast_player_cards_public to anon,authenticated,service_role;

-- Retain existing subscription verification and grants, broaden only explicit
-- run-id requests to the approved preview. NULL still returns official week.
CREATE OR REPLACE FUNCTION public.scout_pro_player_overlay(p_run_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(player_id integer, p25 numeric, p75 numeric, p90 numeric, six_plus_probability numeric, expected_goals numeric, expected_assists numeric, projection_availability_probability numeric, top25_score numeric, top25_rank integer, last2_xi_probability numeric, previous2_xi_probability numeric, last2_minutes numeric, previous2_minutes numeric, signal text, predicted_xi_probability numeric, role_x_minutes numeric, team_goal_share numeric, team_assist_share numeric, role_availability_probability numeric, xa_per90 numeric, xa_model_per90 numeric, xa_source text, xa_confidence numeric, shots integer, shots_on_target integer, key_passes integer, big_chances_created integer, touches_in_box integer, attack_contribution_share numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if (select auth.uid()) is null or not exists (select 1 from public.scout_subscriptions s where s.user_id=(select auth.uid()) and s.plan='pro' and s.status in ('active','trialing') and (s.valid_until is null or s.valid_until>now())) then raise exception 'pro subscription required' using errcode='42501'; end if;
 return query select c.player_id,c.p25,c.p75,c.p90,c.six_plus_probability,c.expected_goals,c.expected_assists,c.projection_availability_probability,c.top25_score,c.top25_rank,c.last2_xi_probability,c.previous2_xi_probability,c.last2_minutes,c.previous2_minutes,c.signal,c.predicted_xi_probability,c.role_x_minutes,c.team_goal_share,c.team_assist_share,c.role_availability_probability,c.xa_per90,c.xa_model_per90,c.xa_source,c.xa_confidence,c.shots,c.shots_on_target,c.key_passes,c.big_chances_created,c.touches_in_box,c.attack_contribution_share from public.v_forecast_player_cards_internal c where (p_run_id is null and c.is_current) or c.run_id=p_run_id;
end $function$;
