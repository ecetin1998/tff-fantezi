-- Avoid repeated full-table scans when replay operations inspect all
-- benchmark versions by prefix (for example benchmark_version LIKE 'scoutplus%').
-- The INCLUDE column keeps count/min/max draw diagnostics index-only.
create index if not exists scout_replay_sim_accum_benchmark_gw_idx
  on public.scout_replay_sim_accum (benchmark_version text_pattern_ops, gameweek)
  include (draws);
