import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkedJointConfig,jointAnchorId,jointAnchorBenchmark,jointMetaKey,nextWeeklyModel,rebindJointPlan,releaseFactors} from '../supabase/functions/weekly-model-lifecycle/jointReleasePolicy.mjs';
const standard={gameweek:15,model_version:'ScoutPlus 3.3 RC3 / GW15 • enrichment-v1 • 50K',config_version:'nb2'};
const trial={...standard,model_version:standard.model_version.replace('enrichment-v1','joint-scoreline-v3'),config_version:'nb2|joint-scoreline-v3'};
const players=Array.from({length:456},(_,i)=>({player_id:i+1,availability:i===0?0:1}));
const anchor={version:"joint-scoreline-resample-v3",gameweek:15,run_id:jointAnchorId,benchmark_version:jointAnchorBenchmark,
  targets:players.map(p=>({player_id:p.player_id,delta_points:.5,delta_minutes:4}))};
const request={gameweek:15,runId:'new-run',benchmark:'new-benchmark',players};
test('same-week refresh keeps exact validated suffix, baseline stays passive',()=>{
  assert.deepEqual(checkedJointConfig(trial,'nb2'),{joint:true,configVersion:'nb2|joint-scoreline-v3'});
  assert.deepEqual(checkedJointConfig(standard,'nb2'),{joint:false,configVersion:'nb2'});
  assert.throws(()=>checkedJointConfig(trial,'changed'),/BASE_CONFIG_CHANGED/);
  assert.throws(()=>checkedJointConfig({...trial,gameweek:16},'nb2'),/BINDING_MISMATCH/);
  assert.throws(()=>checkedJointConfig({...trial,model_version:standard.model_version},'nb2'),/BINDING_MISMATCH/);
});
test('rebind exact week and roster; never apply deltas to unavailable players',()=>{
  const reb=rebindJointPlan(anchor,request);
  assert.equal(reb.run_id,request.runId);
  assert.equal(reb.benchmark_version,request.benchmark);
  assert.deepEqual(reb.targets[0],{player_id:1,delta_points:0,delta_minutes:0});
  assert.deepEqual(reb.targets[1],anchor.targets[1]);
  assert.equal(anchor.targets[0].delta_minutes,4);
  for(const changes of [{gameweek:16},{players:players.slice(1)},{players:[players[1],...players.slice(1)]},
    {players:[{...players[0],player_id:999},...players.slice(1)]}])
    assert.throws(()=>rebindJointPlan(anchor,{...request,...changes}),/JOINT_RELEASE_/);
  assert.throws(()=>rebindJointPlan({...anchor,run_id:'unapproved'},request),/BINDING_MISMATCH/);
});
test('next week drops the scoped plan and restores the known signed model signature',()=>{
  assert.equal(nextWeeklyModel(trial,16),standard.model_version.replace('GW15','GW16'));
  assert.throws(()=>nextWeeklyModel(trial,17),/NEXT_WEEK_INVALID/);
  const source={a:1,[jointMetaKey]:anchor};
  assert.deepEqual(releaseFactors(source),{a:1});
  assert.ok(source[jointMetaKey]);
  assert.notEqual(releaseFactors(source,rebindJointPlan(anchor,request))[jointMetaKey],anchor);
});
