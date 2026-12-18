import {test} from 'node:test'
import assert from 'node:assert/strict'
import {attackFactors,freezeAttack} from '../supabase/functions/weekly-model-lifecycle/attackCalibration.mjs'
import {credibleAttackWeights,calibratedAttackWeights} from '../supabase/functions/weekly-model-lifecycle/defenderOpportunity.mjs'
const rows=Array.from({length:8},(_,i)=>i<3?{m:90,g:.6,a:.25,s:5,k:3}:{m:90,g:.15,a:.06,s:2,k:1})
test('joint attacking growth is bounded, missing exposure and single spikes are neutral',()=>{
 const f=attackFactors('MID',rows)
 assert.ok(f.goal>1 && f.goal<=1.09 && f.assist>1 && f.assist<=1.09)
 assert.equal(attackFactors('MID',rows.map((r,i)=>i===1?{...r,a:null}:r)).goal,1)
 assert.equal(attackFactors('MID',rows.map((r,i)=>i===1?{...r,s:40}:r)).goal,1)
 assert.equal(attackFactors('MID',rows.slice(0,4)).goal,1)
 assert.deepEqual(attackFactors('GK',rows),{goal:1,assist:1})
})
test('sparse defenders shrink goal share only, legacy rates unchanged',()=>{
 const f=attackFactors('DEF',rows.map((r,i)=>({...r,g:i===0?.6:0,s:i===0?2:0,k:0})))
 assert.ok(f.goal<1 && f.goal>=.58)
 assert.equal(f.assist,1)
 const base=[.12,0,0,.1,...Array(11).fill(1)]
 const old=credibleAttackWeights('DEF','CB',base)
 assert.deepEqual(calibratedAttackWeights('DEF','CB',base),old)
 const next=calibratedAttackWeights('DEF','CB',[...base,f.goal,1])
 assert.equal(next.goal,old.goal*f.goal)
 assert.equal(next.assist,old.assist)
})
test('frozen rates ignore future evidence, DNP and previous adjustments',()=>{
 const data=rows.map((r,i)=>({gameweek:15-i,is_final:true,minutes:r.m,shots:r.s,key_passes:r.k,xg:r.g,xa:r.a,observed_at:'2026-12-01',source_updated_at:'2026-12-01'}))
 data.push({...data[0],gameweek:16,shots:30},{...data[0],gameweek:9,minutes:0})
 const rates=Array(14).fill(1)
 const apply=()=>freezeAttack(rates,'MID',16,'2026-12-18',data,data,data)
 apply()
 const frozen=[...rates]
 assert.ok(rates[15]>1)
 apply()
 assert.deepEqual(rates,frozen)
 data[0].observed_at='2026-12-19'
 apply()
 assert.deepEqual(rates.slice(15),[1,1])
})
