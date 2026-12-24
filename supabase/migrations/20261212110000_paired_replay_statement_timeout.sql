-- Keep the shadow paired-replay accumulator merge from timing out on 50K chunked histograms.
-- This RPC writes only scout_replay_sim_accum; it does not finalize or publish live projections.
alter function public.merge_replay_sim_chunk(integer,text,integer,jsonb)
  set statement_timeout = '300s';
