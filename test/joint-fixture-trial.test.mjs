import test from 'node:test';
import assert from 'node:assert/strict';
import { createJointFixtureTrial, JOINT_TRIAL } from '../supabase/functions/run-live-sim-chunk/jointFixtureTrial.mjs';
const players=Array.from({length:18},(_,i)=>({id:i+1,avail:1}));
const matchups=Array.from({length:9},(_,i)=>({home_id:2*i+1,away_id:2*i+2}));
const args={gameweek:15,runId:'candidate',benchmark:'staging',draws:500,players,matchups};
const spec={version:JOINT_TRIAL,gameweek:15,run_id:'candidate',benchmark_version:'staging',
 targets:players.map(p=>({player_id:p.id,delta_points:0,delta_minutes:0}))};
test('ordinary runs are untouched and incorrect candidate binding fails',()=>{
 assert.equal(createJointFixtureTrial(args),null);
 assert.throws(()=>createJointFixtureTrial({...args,spec:{...spec,run_id:'published'}}),/INVALID_BINDING/);
});
test('resampled fixture scores, playing totals and goals remain internally consistent',()=>{
 const s=createJointFixtureTrial({...args,spec});
 for(let draw=0;draw<500;draw++)for(let match=0;match<9;match++){
  const mins=Array(18).fill(90),start=Array(18).fill(1),base=Array(18).fill(2),
    bonus=Array(18).fill(0),goals=Array(18).fill(0),assists=Array(18).fill(0);
  if(draw%2){const i=2*match;goals[i]=1;base[i]=6;}
  s.record({draw,matchId:100+match,indices:[2*match,2*match+1],
    score:[draw%2,0],mins,start,base,bonus,goals,assists});
 }
 const result=s.finalize(753,()=>Array(256).fill(0));
 assert.ok(result.rows.every(r=>r.sum_minutes===45000&&r.hist.reduce((n,x)=>n+x,0)===500));
 assert.equal(result.rows[0].sum_xgoal,250);
 assert.equal(result.rows[0].sum_fp,2000);
 assert.equal(result.rows[1].sum_fp,1000);
});

