import test from "node:test";
import assert from "node:assert/strict";
import {forwardMinutesShadow} from "../supabase/functions/weekly-model-lifecycle/forwardMinutesShadow.mjs";

const base = {
  position:"FWD", baselineMinutes:10, starterProbability:.1,
  substituteAppearanceProbability:.65,
  starterDurations:[78,88], starterDurationWeights:[.5,.5],
  substituteMinutes:[12,22], substituteDurationWeights:[.5,.5],
  evidence:{
    first_kickoff_at:"2026-12-20T17:00:00Z",
    snapshot_at:"2026-12-20T10:00:00Z",
    starter_probability_verified:true, substitute_probability_verified:true,
    starter_duration_verified:true, substitute_duration_verified:true
  }
};

test("forward shadow decomposes starter and substitute paths instead of applying a blanket multiplier",()=>{
  const out=forwardMinutesShadow(base);
  assert.equal(out.applied,true);
  assert.equal(out.candidate_minutes,18.25);
  assert.equal(out.components.expected_starter_minutes,8.3);
  assert.equal(out.components.expected_substitute_minutes,9.95);
  assert.equal(out.live_safe,false);
});

test("high starter probability uses starter duration and does not add substitute minutes on top",()=>{
  const out=forwardMinutesShadow({...base,starterProbability:.9});
  assert.equal(out.candidate_minutes,75.81);
  assert.ok(out.candidate_minutes<=88);
});

test("missing or unverified evidence and post-kickoff snapshots fail closed",()=>{
  assert.equal(forwardMinutesShadow({...base,evidence:{...base.evidence,substitute_duration_verified:false}}).applied,false);
  assert.equal(forwardMinutesShadow({...base,evidence:{...base.evidence,snapshot_at:"2026-12-20T18:00:00Z"}}).reason,"snapshot_not_pre_kickoff");
  assert.equal(forwardMinutesShadow({...base,starterProbability:1.2}).reason,"probability_out_of_range");
});

test("non-forwards and malformed duration distributions never receive a correction",()=>{
  assert.equal(forwardMinutesShadow({...base,position:"MID"}).reason,"forward_only");
  assert.equal(forwardMinutesShadow({...base,starterDurationWeights:[0,0]}).reason,"invalid_duration_profile");
});
