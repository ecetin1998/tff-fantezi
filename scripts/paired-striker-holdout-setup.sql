-- Shadow-only setup for #31 active FOR feedback holdout.
-- Run after paired-ablation MH12 and MH14 baselines reach 50K.
-- Candidate: eligible FWD rate[14]=0.65. Baseline: rate[14] absent => 1.0.
-- Eligibility is frozen-baseline xFP in [2.0,3.5) and expected minutes >=30.
begin;

do $$
begin
  if (select count(*) from scout_replay_sim_accum
      where gameweek=12 and benchmark_version='paired-ablation-mh12-baseline-20261212' and draws=50000) <> 456 then
    raise exception 'MH12 baseline replay must be complete (456 players x 50K)';
  end if;
  if (select count(*) from scout_replay_sim_accum
      where gameweek=14 and benchmark_version='paired-ablation-mh14-baseline-20261212' and draws=50000) <> 456 then
    raise exception 'MH14 baseline replay must be complete (456 players x 50K)';
  end if;
end $$;

-- Clone the frozen baseline inputs, match inputs, and meta for both variants.
insert into scout_replay_player_inputs
(gameweek,benchmark_version,player_id,player_name,club_id,position,price,availability,role_probability,bench_weight,durations,duration_weights,rates,data_confidence,has_individual_prior,source_note,created_at,sub_role,role_side,effective_xa_per90)
select gameweek,'paired-striker-mh12-baseline-20261212',player_id,player_name,club_id,position,price,availability,role_probability,bench_weight,durations,duration_weights,rates,data_confidence,has_individual_prior,source_note,created_at,sub_role,role_side,effective_xa_per90
from scout_replay_player_inputs where gameweek=12 and benchmark_version='paired-ablation-mh12-baseline-20261212'
on conflict do nothing;
insert into scout_replay_player_inputs
(gameweek,benchmark_version,player_id,player_name,club_id,position,price,availability,role_probability,bench_weight,durations,duration_weights,rates,data_confidence,has_individual_prior,source_note,created_at,sub_role,role_side,effective_xa_per90)
select gameweek,'paired-striker-mh12-candidate-20261212',player_id,player_name,club_id,position,price,availability,role_probability,bench_weight,durations,duration_weights,rates,data_confidence,has_individual_prior,source_note,created_at,sub_role,role_side,effective_xa_per90
from scout_replay_player_inputs where gameweek=12 and benchmark_version='paired-ablation-mh12-baseline-20261212'
on conflict do nothing;

insert into scout_replay_player_inputs
(gameweek,benchmark_version,player_id,player_name,club_id,position,price,availability,role_probability,bench_weight,durations,duration_weights,rates,data_confidence,has_individual_prior,source_note,created_at,sub_role,role_side,effective_xa_per90)
select gameweek,'paired-striker-mh14-baseline-20261212',player_id,player_name,club_id,position,price,availability,role_probability,bench_weight,durations,duration_weights,rates,data_confidence,has_individual_prior,source_note,created_at,sub_role,role_side,effective_xa_per90
from scout_replay_player_inputs where gameweek=14 and benchmark_version='paired-ablation-mh14-baseline-20261212'
on conflict do nothing;
insert into scout_replay_player_inputs
(gameweek,benchmark_version,player_id,player_name,club_id,position,price,availability,role_probability,bench_weight,durations,duration_weights,rates,data_confidence,has_individual_prior,source_note,created_at,sub_role,role_side,effective_xa_per90)
select gameweek,'paired-striker-mh14-candidate-20261212',player_id,player_name,club_id,position,price,availability,role_probability,bench_weight,durations,duration_weights,rates,data_confidence,has_individual_prior,source_note,created_at,sub_role,role_side,effective_xa_per90
from scout_replay_player_inputs where gameweek=14 and benchmark_version='paired-ablation-mh14-baseline-20261212'
on conflict do nothing;

insert into scout_replay_match_inputs
(gameweek,benchmark_version,match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note,created_at)
select gameweek,'paired-striker-mh12-baseline-20261212',match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note,created_at
from scout_replay_match_inputs where gameweek=12 and benchmark_version='paired-ablation-mh12-baseline-20261212'
on conflict do nothing;
insert into scout_replay_match_inputs
(gameweek,benchmark_version,match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note,created_at)
select gameweek,'paired-striker-mh12-candidate-20261212',match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note,created_at
from scout_replay_match_inputs where gameweek=12 and benchmark_version='paired-ablation-mh12-baseline-20261212'
on conflict do nothing;
insert into scout_replay_match_inputs
(gameweek,benchmark_version,match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note,created_at)
select gameweek,'paired-striker-mh14-baseline-20261212',match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note,created_at
from scout_replay_match_inputs where gameweek=14 and benchmark_version='paired-ablation-mh14-baseline-20261212'
on conflict do nothing;
insert into scout_replay_match_inputs
(gameweek,benchmark_version,match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note,created_at)
select gameweek,'paired-striker-mh14-candidate-20261212',match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note,created_at
from scout_replay_match_inputs where gameweek=14 and benchmark_version='paired-ablation-mh14-baseline-20261212'
on conflict do nothing;

insert into scout_replay_input_meta
(gameweek,benchmark_version,temperature,assist_fraction,own_goal_fraction,simulation_seed,source_note,created_at,formations,team_formations,lineup_factors)
select gameweek,'paired-striker-mh12-baseline-20261212',temperature,assist_fraction,own_goal_fraction,simulation_seed,source_note,created_at,formations,team_formations,lineup_factors
from scout_replay_input_meta where gameweek=12 and benchmark_version='paired-ablation-mh12-baseline-20261212'
on conflict do nothing;
insert into scout_replay_input_meta
(gameweek,benchmark_version,temperature,assist_fraction,own_goal_fraction,simulation_seed,source_note,created_at,formations,team_formations,lineup_factors)
select gameweek,'paired-striker-mh12-candidate-20261212',temperature,assist_fraction,own_goal_fraction,simulation_seed,source_note,created_at,formations,team_formations,lineup_factors
from scout_replay_input_meta where gameweek=12 and benchmark_version='paired-ablation-mh12-baseline-20261212'
on conflict do nothing;
insert into scout_replay_input_meta
(gameweek,benchmark_version,temperature,assist_fraction,own_goal_fraction,simulation_seed,source_note,created_at,formations,team_formations,lineup_factors)
select gameweek,'paired-striker-mh14-baseline-20261212',temperature,assist_fraction,own_goal_fraction,simulation_seed,source_note,created_at,formations,team_formations,lineup_factors
from scout_replay_input_meta where gameweek=14 and benchmark_version='paired-ablation-mh14-baseline-20261212'
on conflict do nothing;
insert into scout_replay_input_meta
(gameweek,benchmark_version,temperature,assist_fraction,own_goal_fraction,simulation_seed,source_note,created_at,formations,team_formations,lineup_factors)
select gameweek,'paired-striker-mh14-candidate-20261212',temperature,assist_fraction,own_goal_fraction,simulation_seed,source_note,created_at,formations,team_formations,lineup_factors
from scout_replay_input_meta where gameweek=14 and benchmark_version='paired-ablation-mh14-baseline-20261212'
on conflict do nothing;

-- Reset both striker variants to the exact paired baseline player inputs.
update scout_replay_player_inputs t set
  player_name=s.player_name,club_id=s.club_id,position=s.position,price=s.price,availability=s.availability,
  role_probability=s.role_probability,bench_weight=s.bench_weight,durations=s.durations,
  duration_weights=s.duration_weights,rates=s.rates,data_confidence=s.data_confidence,
  has_individual_prior=s.has_individual_prior,source_note=s.source_note,created_at=s.created_at,
  sub_role=s.sub_role,role_side=s.role_side,effective_xa_per90=s.effective_xa_per90
from scout_replay_player_inputs s
where t.gameweek=s.gameweek and t.player_id=s.player_id
  and ((t.gameweek=12 and t.benchmark_version in ('paired-striker-mh12-baseline-20261212','paired-striker-mh12-candidate-20261212')
        and s.benchmark_version='paired-ablation-mh12-baseline-20261212')
    or (t.gameweek=14 and t.benchmark_version in ('paired-striker-mh14-baseline-20261212','paired-striker-mh14-candidate-20261212')
        and s.benchmark_version='paired-ablation-mh14-baseline-20261212'));

-- Apply the candidate 0.65 event-share factor only to eligible FWDs.
with eligible as (
  select 12 gameweek,a.player_id
  from scout_replay_sim_accum a
  join scout_replay_player_inputs p on p.gameweek=a.gameweek and p.player_id=a.player_id and p.benchmark_version=a.benchmark_version
  where a.gameweek=12 and a.benchmark_version='paired-ablation-mh12-baseline-20261212'
    and p.position='FWD' and a.draws=50000 and a.sum_fp/a.draws>=2 and a.sum_fp/a.draws<3.5 and a.sum_minutes/a.draws>=30
  union all
  select 14 gameweek,a.player_id
  from scout_replay_sim_accum a
  join scout_replay_player_inputs p on p.gameweek=a.gameweek and p.player_id=a.player_id and p.benchmark_version=a.benchmark_version
  where a.gameweek=14 and a.benchmark_version='paired-ablation-mh14-baseline-20261212'
    and p.position='FWD' and a.draws=50000 and a.sum_fp/a.draws>=2 and a.sum_fp/a.draws<3.5 and a.sum_minutes/a.draws>=30
)
update scout_replay_player_inputs t
set rates=jsonb_set(s.rates,'{14}','0.65'::jsonb,true)
from scout_replay_player_inputs s
join eligible e on e.gameweek=s.gameweek and e.player_id=s.player_id
where t.gameweek=s.gameweek and t.player_id=s.player_id
  and t.benchmark_version=case when s.gameweek=12 then 'paired-striker-mh12-candidate-20261212' else 'paired-striker-mh14-candidate-20261212' end
  and s.benchmark_version=case when s.gameweek=12 then 'paired-ablation-mh12-baseline-20261212' else 'paired-ablation-mh14-baseline-20261212' end
  and s.position='FWD';

commit;
