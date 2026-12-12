import test from "node:test";
import assert from "node:assert/strict";
import {evaluatePairedHoldouts} from "../supabase/functions/weekly-model-lifecycle/pairedHoldoutEvaluation.mjs";

const weeks = [12,13].map(gameweek => ({
  gameweek, status:"closed", prediction_mode:"live_frozen", run_id:`candidate-${gameweek}`,
  snapshot_at:`2026-11-${gameweek===12?"20":"27"}T10:00:00Z`,
  first_kickoff_at:`2026-11-${gameweek===12?"21":"28"}T12:00:00Z`,
  code_sha:"candidate-sha", baseline_code_sha:"baseline-sha"
}));
const rows = (sha, minutes, xfp, p6, saves) => [12,13].flatMap(gameweek => [
  {gameweek,player_id:1,code_sha:sha,position:"GK",predicted_minutes:minutes,predicted_xfp:xfp,
   six_plus_probability:p6,predicted_saves:saves,p25:1,p90:7},
  {gameweek,player_id:2,code_sha:sha,position:"FWD",predicted_minutes:minutes,predicted_xfp:xfp,
   six_plus_probability:p6,p25:1,p90:7}
]);
const actuals = [12,13].flatMap(gameweek => [
  {gameweek,player_id:1,is_final:true,source_kind:"mh12_owner_approved_independent_score_events",position:"GK",
   minutes:90,points:6,saves:4,saves_source_verified:true},
  {gameweek,player_id:2,is_final:true,source_kind:"mh12_owner_approved_independent_score_events",position:"FWD",
   minutes:0,points:0,dnp_source_verified:false}
]);

test("paired evaluator requires two closed pre-kickoff exact-SHA weeks and excludes unverified 0/0",()=>{
 const out=evaluatePairedHoldouts({weeks,baseline:rows("baseline-sha",60,3,.2,2),
  candidate:rows("candidate-sha",85,5,.5,4),actuals,
  expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(out.eligible,true);
 assert.deepEqual(out.eligible_weeks,[12,13]);
 assert.deepEqual(out.paired_weeks,[12,13]);
 assert.equal(out.paired_player_weeks,2);
 assert.equal(out.excluded_unverified_zero,2);
 assert.equal(out.per_week.length,2);
 assert.equal(out.per_week[0].baseline.minute_mae,30);
 assert.equal(out.per_week[0].candidate.minute_mae,5);
 assert.equal(out.per_week[0].delta.minute_mae,-25);
 assert.equal(out.per_week[0].candidate.saves_mae,0);
 assert.equal(out.write_mode,"read_only");
 assert.equal(out.auto_promote,false);
});

test("one populated holdout week is insufficient even if two weeks are closed",()=>{
 const out=evaluatePairedHoldouts({weeks,baseline:rows("baseline-sha",60,3,.2,2),
  candidate:rows("candidate-sha",85,5,.5,4).filter(x=>x.gameweek===12),
  actuals:actuals.filter(x=>x.gameweek===12),
  expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(out.paired_player_weeks,1);
 assert.deepEqual(out.paired_weeks,[12]);
 assert.equal(out.eligible,false);
});

test("post-kickoff, open, wrong-SHA and duplicated actual rows are excluded",()=>{
 const bad=[{...weeks[0],snapshot_at:"2026-11-22T12:00:00Z"},
  {...weeks[1],status:"open"}];
 const out=evaluatePairedHoldouts({weeks:bad,baseline:rows("baseline-sha",60,3,.2,2),
  candidate:rows("candidate-sha",85,5,.5,4),actuals,
  expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(out.eligible,false);
 assert.equal(out.paired_player_weeks,0);
 assert.equal(out.excluded_weeks.length,2);
 const wrong=evaluatePairedHoldouts({weeks,baseline:rows("baseline-sha",60,3,.2,2),
  candidate:rows("wrong-sha",85,5,.5,4),actuals,
  expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(wrong.paired_player_weeks,0);
 const dup=evaluatePairedHoldouts({weeks,baseline:rows("baseline-sha",60,3,.2,2),
  candidate:rows("candidate-sha",85,5,.5,4),actuals:[...actuals,actuals[0]],
  expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(dup.paired_player_weeks,1);
 assert.equal(dup.excluded_missing_or_duplicate,1);
});

test("production owner-approved source kinds are accepted; unknown sources and unverified DNP are excluded",()=>{
 const kinds=[
  "mh12_owner_approved_independent_score_events",
  "mh13_owner_approved_highlightly_partial",
  "mh13_owner_approved_roster_reconciled",
  "mh13_owner_approved_tff_reconciled",
  "mh14_owner_approved_tff_fotmob_events"
 ];
 const sourceActuals=kinds.flatMap((source_kind,i)=>[12,13].map(gameweek=>({
  gameweek,player_id:100+i,is_final:true,source_kind,position:"MID",minutes:45,points:3
 })));
 const out=evaluatePairedHoldouts({weeks,baseline:[],candidate:[],actuals:sourceActuals,
  expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(out.paired_player_weeks,0);
 const candidateRows=kinds.flatMap((source_kind,i)=>[12,13].map(gameweek=>({
  gameweek,player_id:100+i,code_sha:"candidate-sha",position:"MID",predicted_minutes:40
 })));
 const baselineRows=kinds.flatMap((source_kind,i)=>[12,13].map(gameweek=>({
  gameweek,player_id:100+i,code_sha:"baseline-sha",position:"MID",predicted_minutes:35
 })));
 const valid=evaluatePairedHoldouts({weeks,baseline:baselineRows,candidate:candidateRows,
  actuals:sourceActuals,expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(valid.paired_player_weeks,10);
 const unknown=sourceActuals.map(x=>({...x,source_kind:"unverified_manual_import"}));
 const rejected=evaluatePairedHoldouts({weeks,baseline:baselineRows,candidate:candidateRows,
  actuals:unknown,expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(rejected.paired_player_weeks,0);
});

test("zero-zero is admitted only with explicit independent DNP source; saves need verified source",()=>{
 const noSaveSource=actuals.map(x=>({
  ...x,
  dnp_source_verified:x.player_id===2,
  saves_source_verified:false
 }));
 const out=evaluatePairedHoldouts({weeks,baseline:rows("baseline-sha",60,3,.2,2),
  candidate:rows("candidate-sha",85,5,.5,4),actuals:noSaveSource,
  expectedCandidateCodeSha:"candidate-sha",expectedBaselineCodeSha:"baseline-sha"});
 assert.equal(out.paired_player_weeks,4);
 assert.equal(out.excluded_unverified_zero,0);
 assert.equal(out.per_week[0].candidate.saves_n,0);
});
