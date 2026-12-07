import test from 'node:test';import assert from 'node:assert/strict';
import {estimateTeamBalanced} from '../model/playerRecentRoleShadow.mjs';
const cutoff='2026-12-07T20:18:08Z', firstKickoffAt='2026-12-11T17:00:00Z';
const mk=(id,team,minutes,hardUnavailable=false)=>({id,team,minutes,hardUnavailable,xi:.7,appearance:hardUnavailable?0:.8,forecastAt:cutoff,firstKickoffAt,hist:hardUnavailable?[[0,1]]:[[0,.2],[2,.5],[6,.3]]});
const rows=[mk(1,1,45),mk(2,1,45),mk(3,1,0,true),mk(4,2,10)];
const history=rows.flatMap(r=>[12,13,14].map(week=>({week,id:r.id,forecastAt:'2026-11-10T00:00:00Z',firstKickoffAt:'2026-11-11T00:00:00Z',actualAvailableAt:'2026-12-07T20:07:44Z',minutes:r.minutes,xi:r.xi,actualMinutes:r.id===1?70:r.id===2?30:50,actualPoints:r.id===1?8:1})));
test('improves individual priors without creating or dropping team minutes',()=>{
 const q=estimateTeamBalanced({history,rows,week:15,cutoff});
 assert.ok(q[0].minutes>45);assert.ok(q[1].minutes<45);assert.ok(Math.abs(q[0].minutes+q[1].minutes-90)<1e-10);
 for(const z of q)assert.ok(Math.abs(z.hist.reduce((s,x)=>s+x[1],0)-1)<1e-10);
 assert.equal(q[2].minutes,0);assert.deepEqual(q[2].hist,[[0,1]]);assert.equal(q[3].minutes,10);
});
test('rejects future labels and duplicate snapshots',()=>{
 assert.throws(()=>estimateTeamBalanced({history:[...history,{...history[0],actualAvailableAt:cutoff}],rows,week:15,cutoff}),/future actual/);
 assert.throws(()=>estimateTeamBalanced({history:[...history,history[0]],rows,week:15,cutoff}),/future actual/);
});
