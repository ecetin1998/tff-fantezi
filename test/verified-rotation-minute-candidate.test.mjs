import test from 'node:test'
import assert from 'node:assert/strict'
import {verifiedRotationCandidate as adjust} from '../supabase/functions/weekly-model-lifecycle/verifiedRotationCandidate.mjs'
const base={baselineRole:.55,baselineBench:1,availability:1,targetWeek:14,cutoffAt:'2026-12-04T17:00:00Z'}
const row=(w,started,min,overrides={})=>({w,started,min,verified:true,observed_at:'2026-11-30T20:00:00Z',...overrides})
const start=[10,11,12,13].map(w=>row(w,true,90))
const bench=[10,11,12,13].map(w=>row(w,false,0))
test('confirmed four-match first choice is separated from confirmed unused backup',()=>{
  assert.equal(adjust({...base,history:start}).role,.92)
  const result=adjust({...base,baselineRole:.84,history:bench})
  assert.equal(result.role,.035);assert.equal(result.bench,.15)
})
test('regular actual substitutes retain chances without artificially increasing starts',()=>{
  const result=adjust({...base,history:[row(11,false,0),row(12,false,20),row(13,false,15)]})
  assert.equal(result.role,.55);assert.equal(result.bench,1.6)
})
test('missing, post-cutoff or duplicate observations are not proof of benching',()=>{
  for(const history of [
    [row(13,false,0)], [row(13,false,0),row(12,false,0),row(10,false,0,{verified:false})],
    [row(13,false,0),row(12,false,0),row(12,false,0)],
    [row(13,false,0),row(12,false,0),row(11,false,0,{observed_at:'2026-12-05T00:00:00Z'})],
    [row(13,false,0),row(12,false,0),row(11,false,null)]
  ])assert.equal(adjust({...base,history}).reason,'unchanged')
})
test('injury, suspension, official rotation override and mixed history remain conservative',()=>{
  assert.equal(adjust({...base,availability:.65,history:start}).role,.55)
  assert.equal(adjust({...base,officialOverride:true,history:bench}).role,.55)
  assert.equal(adjust({...base,history:[row(11,true,90),row(12,true,90),row(13,false,0)]}).role,.55)
})
