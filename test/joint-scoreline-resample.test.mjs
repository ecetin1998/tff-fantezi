import test from 'node:test';import assert from 'node:assert/strict';
import {scorelineRepeatCounts,calibrateFixtureScenarios} from '../supabase/functions/run-live-sim-chunk/jointScorelineResample.mjs';
test('preserves every scoreline draw count and all support',()=>{
 const k=[2,22,2,91,22,22,2,91,91,130];
 const {repeats,effectiveFraction}=scorelineRepeatCounts(k,[2,-1,0,-.5,1,0,1,.5,0,2],15);
 for(const s of new Set(k)) assert.equal(repeats.reduce((n,x,i)=>n+(k[i]===s?x:0),0),k.filter(x=>x===s).length);
 assert.ok(effectiveFraction>0&&effectiveFraction<=1);
 assert.equal(repeats[9],1);
});
test('keeps baseline with zero tilts',()=>assert.deepEqual([...scorelineRepeatCounts([1,0,1,2],[0,0,0,0],15).repeats],[1,1,1,1]));
test('invalid inputs fail closed',()=>{assert.throws(()=>scorelineRepeatCounts([1,2],[0,NaN]),/Invalid/);assert.throws(()=>scorelineRepeatCounts([1],[0,1]),/Missing/);});

test('reweights an entire scenario and preserves scoreline counts in calibration',()=>{
const keys=[],points=[],minutes=[];
for(let i=0;i<500;i++){
 keys.push(i%2);points.push(...(i%4<2?[0,5]:[5,0]));minutes.push(...(i%4<2?[25,65]:[65,25]));
}
const o=calibrateFixtureScenarios({keys,points,minutes,players:2,pointDelta:[1,-1],minuteDelta:[10,-10],seed:13});
assert.equal(o.repeats.reduce((n,x)=>n+x,0),500);
assert.equal(o.repeats.reduce((n,x,i)=>n+(keys[i]===1?x:0),0),250);
assert.ok(o.repeats.reduce((n,x,i)=>n+x*points[2*i],0)>1250);
assert.equal(o.repeats.reduce((n,x,i)=>n+x*(minutes[2*i]+minutes[2*i+1]),0),45000);
});
