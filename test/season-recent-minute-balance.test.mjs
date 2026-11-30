import test from "node:test";
import assert from "node:assert/strict";
import {indexMinuteBalanceEvidence,seasonRecentMinuteBalance} from "../supabase/functions/weekly-model-lifecycle/seasonRecentMinuteBalance.mjs";
const cutoff="2026-12-04T17:00:00Z";
const early="2026-11-30T12:00:00Z";
const obs=(week,minutes,started=null,dnp=false,team=1)=>({week,minutes,started,dnp,team,teams:[1,2]});
const run=(history,options={})=>seasonRecentMinuteBalance({role:.6,bench:2.8,teamId:1,targetWeek:14,availability:1,history,...options});
test("season minutes dominate the recent four-week window; first XI reliability is bounded",()=>{
  const history=[...Array.from({length:9},(_,i)=>obs(i+1,90,true)),obs(10,90,true),obs(11,90,true),obs(12,75,true),obs(13,60,true)];
  const x=run(history);
  assert.equal(x.reason,"regular");
  const season=(11*90+75+60)/13,recent=(90+90+75+60)/4;
  assert.ok(Math.abs(x.seasonMinutes-season)<1e-9);
  assert.equal(x.recentMinutes,recent);
  assert.ok(x.role>.85&&x.role<=.95);
  assert.equal(x.bench,2.8);
  assert.equal(run(history,{role:x.role,bench:x.bench}).role,x.role);
});
test("three explicitly unused bench appearances reduce both weights; unknown zeros do not",()=>{
  const h=[obs(11,0,false,true),obs(12,0,false,true),obs(13,0,false,true)];
  assert.deepEqual([run(h).role,run(h).bench,run(h).reason],[.05,.04,"unused"]);
  assert.equal(run(h.slice(1)).role,.6);
  assert.equal(run(h,{protectedRole:true}).role,.6);
  assert.equal(run(h,{availability:.65}).role,.6);
  assert.equal(run(h,{teamId:9}).role,.6);
});
test("actual substitute history sets conditional bench weight without a starter-duration overwrite",()=>{
  const h=[obs(7,12,false),obs(8,0,false,true),obs(10,0,false,true),obs(11,22,false),obs(12,25,false),obs(13,0,false,true)];
  const x=run(h);
  assert.equal(x.reason,"sub");
  assert.equal(x.role,.25);
  assert.ok(Math.abs(x.bench-(.04+3*(.65*.5+.35*.5)))<1e-9);
});
test("evidence rejects late sources, unverified zeros, wrong fixtures, duplicate weeks and club changes",()=>{
  const matches=[10,11,12,13].map(w=>({match_id:w,gameweek:w,kickoff_at:"2026-10-01T12:00:00Z",match_status:"Bitti",home_team_id:1,away_team_id:2,home_team_name:"Club A",away_team_name:"Club B"}));
  const row=(week,minutes,id=7)=>({gameweek:week,match_id:week,player_id:id,team_name:"Club A",minutes,is_final:true,created_at:early,source_updated_at:early});
  const box=(week,minutes,id=7)=>({gameweek:week,match_id:week,player_id:id,team_id:1,minutes,is_substitute:true,observed_at:early});
  const map=indexMinuteBalanceEvidence({weekly:[row(10,0),row(11,0),row(12,90),row(13,0),row(12,90,8),row(12,90,8),{...row(10,70,9),source_updated_at:cutoff},{...row(10,90,10),team_name:"Unrelated club"},{...row(12,90,11),team_name:"Club B"}],boxes:[box(11,0),{...box(13,0),observed_at:cutoff}],matches,targetWeek:14,cutoffAt:cutoff});
  assert.deepEqual(map.get(7).map(x=>[x.week,x.minutes,x.dnp]),[[11,0,true],[12,90,false]]);
  assert.equal(map.get(8).length,0);
  assert.equal(map.has(9),false);
  assert.equal(map.has(10),false);
  assert.equal(map.get(11)[0].team,2);
  assert.equal(run(map.get(7)).role,.6);
});
test("availability and official role changes always override season evidence",()=>{
  const h=Array.from({length:13},(_,i)=>obs(i+1,90,true));
  for(const options of [{protectedRole:true},{availability:0},{availability:.65},{teamId:2}])assert.equal(run(h,options).role,.6);
});
