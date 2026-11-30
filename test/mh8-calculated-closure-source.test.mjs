import test from "node:test";
import assert from "node:assert/strict";
import {acceptedFinalSource,validFinalWeeklyPlayerRow} from "../supabase/functions/weekly-model-lifecycle/closureSource.mjs";

const candidate={
  player_id:84,match_id:317852,minutes:90,points:17,
  base_points:14,bonus_points:3,is_final:true,
  source_kind:"independently_calculated_source_events",
};

test("MH8/MH9 independently computed totals allowed only after explicit finality",()=>{
  assert.equal(acceptedFinalSource(8,candidate.source_kind),true);
  assert.equal(acceptedFinalSource(7,candidate.source_kind),false);
  assert.equal(acceptedFinalSource(9,candidate.source_kind),true);
  assert.equal(acceptedFinalSource(10,candidate.source_kind),false);
  assert.equal(validFinalWeeklyPlayerRow(8,candidate),true);
  assert.equal(validFinalWeeklyPlayerRow(8,{...candidate,is_final:false}),false);
  assert.equal(validFinalWeeklyPlayerRow(9,candidate),true);
  assert.equal(validFinalWeeklyPlayerRow(10,candidate),false);
  assert.equal(validFinalWeeklyPlayerRow(10,{...candidate,source_kind:"mh10_owner_approved_independent_score_events"}),true);
  assert.equal(validFinalWeeklyPlayerRow(11,{...candidate,source_kind:"mh10_owner_approved_independent_score_events"}),false);
  assert.equal(validFinalWeeklyPlayerRow(11,{...candidate,source_kind:"mh11_owner_approved_independent_score_events"}),true);
  assert.equal(validFinalWeeklyPlayerRow(10,{...candidate,source_kind:"mh11_owner_approved_independent_score_events"}),false);
  assert.equal(validFinalWeeklyPlayerRow(11,{...candidate,source_kind:"mh11_owner_approved_independent_score_events",is_final:false}),false);
  assert.equal(validFinalWeeklyPlayerRow(11,{...candidate,source_kind:"mh11_owner_approved_independent_score_events",minutes:0,points:1,base_points:1,bonus_points:0}),false);
  assert.equal(validFinalWeeklyPlayerRow(8,{...candidate,source_kind:"unknown"}),false);
});

test("official source gate unchanged for other weeks",()=>{
  assert.equal(validFinalWeeklyPlayerRow(7,{
    ...candidate,source_kind:"fresh_closed_actual"
  }),true);
  assert.equal(validFinalWeeklyPlayerRow(9,{
    ...candidate,source_kind:"fresh_closed_actual"
  }),true);
});

test("do not accept missing or inconsistent Fantasy components",()=>{
  for(const invalid of [
    {minutes:null},{points:null},{base_points:null},
    {bonus_points:null},{bonus_points:4},{bonus_points:-1},
    {minutes:-1},{points:16},{base_points:13},
    {player_id:null},{match_id:null},
  ])assert.equal(validFinalWeeklyPlayerRow(8,{...candidate,...invalid}),false,
      JSON.stringify(invalid));
});

test("inferred zero-minute players cannot get synthetic positive points",()=>{
  assert.equal(validFinalWeeklyPlayerRow(8,{
    ...candidate,minutes:0,base_points:0,bonus_points:0,points:0
  }),true);
  assert.equal(validFinalWeeklyPlayerRow(8,{
    ...candidate,minutes:0,base_points:1,bonus_points:0,points:1
  }),false);
  assert.equal(validFinalWeeklyPlayerRow(10,{
    ...candidate,source_kind:"mh10_owner_approved_independent_score_events",
    minutes:0,base_points:1,bonus_points:0,points:1
  }),false);
});


test("MH13 accepts only its exact owner-approved reconciled source tags and matching fixture",()=>{
  const box={...candidate,match_id:317892,source_kind:"mh13_owner_approved_highlightly_partial"};
  const tff={...candidate,match_id:317900,source_kind:"mh13_owner_approved_tff_reconciled"};
  const dnp={...candidate,match_id:317893,source_kind:"mh13_owner_approved_roster_reconciled",
    minutes:0,points:0,base_points:0,bonus_points:0};
  const late={...dnp,player_id:498,minutes:1,points:-1,base_points:-1};
  for(const row of [box,tff,dnp,late]){
    assert.equal(validFinalWeeklyPlayerRow(13,row),true);
    assert.equal(validFinalWeeklyPlayerRow(12,row),false);
    assert.equal(validFinalWeeklyPlayerRow(14,row),false);
    assert.equal(validFinalWeeklyPlayerRow(13,{...row,is_final:false}),false);
  }
  for(const row of [
    {...box,match_id:317900},{...box,match_id:317891},{...box,match_id:317901},
    {...tff,match_id:317899},{...box,minutes:91},{...box,source_kind:"mh13_unverified"},
    {...dnp,points:1,base_points:1},{...dnp,minutes:1},{...late,minutes:2},
    {...dnp,base_points:-1,bonus_points:1},{...box,points:18},
  ]) assert.equal(validFinalWeeklyPlayerRow(13,row),false,JSON.stringify(row));
});
