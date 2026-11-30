import test from "node:test";
import assert from "node:assert/strict";
import {adaptiveLineupTemperature as temp} from "../supabase/functions/run-live-sim-chunk/formationScenario.mjs";
const p=(role,avail=1)=>({role,avail});
test("clear positional depth chart sharpens the group, not individual odds",()=>{
  const players=[p(.93),p(.88),p(.79),p(.40),p(.25)];
  assert.equal(temp(players,3,1.7,true),1);
  assert.equal(temp(players,2,1.7,true),1.7);
  assert.equal(temp(players,4,1.7,true),1.7);
  assert.equal(temp(players,3,1.7,false),1.7);
  assert.equal(temp(players,3,1.3,true),1.3);
});
test("uncertain availability, tight competition and invalid or insufficient evidence retain original temperature",()=>{
  assert.equal(temp([p(.9,.65),p(.45)],1,1.7,true),1.7);
  assert.equal(temp([p(.9),p(.8)],1,1.7,true),1.7);
  assert.equal(temp([p(.9),p(.4,0)],1,1.7,true),1.7);
  assert.equal(temp([p(1),p(.1)],1,1.7,true),1.7);
  assert.equal(temp([p(.9),p(.4)],0,1.7,true),1.7);
  assert.equal(temp([p(.9),p(.4)],1,1.7,true),1);
});
