import test from "node:test";
import assert from "node:assert/strict";
import {classifyPlayedFixtureBan} from "../supabase/functions/refresh-availability/suspensionWeek.mjs";
import {scopeVerifiedBan} from "../supabase/functions/weekly-model-lifecycle/suspensionWeek.mjs";
const greenwood={played:90,primaryBan:true,seasonYellow:3,matchYellow:1,matchRed:0,fixtureDate:"2026-12-18",secondary:{availability_type:"suspensions",source_start:"2026-12-19",source_return:"2027-01-17",reason:"Sarı kart cezası"},nextFixtureDate:"2027-01-17"};
test("MH16 played, fourth yellow is a MH17 ban",()=>assert.deepEqual(classifyPlayedFixtureBan(greenwood),{clearCurrent:true,nextWeekYellowBan:true}));
test("no retrospective ban, but no automatic future ban without verified threshold",()=>assert.deepEqual(classifyPlayedFixtureBan({...greenwood,seasonYellow:2}),{clearCurrent:true,nextWeekYellowBan:false}));
test("unplayed player remains unchanged",()=>assert.deepEqual(classifyPlayedFixtureBan({...greenwood,played:0}),{clearCurrent:false,nextWeekYellowBan:false}));
test("no auto-ban without second source",()=>assert.deepEqual(classifyPlayedFixtureBan({...greenwood,secondary:null}),{clearCurrent:true,nextWeekYellowBan:false}));
test("confirmed MH17 ban applies only to MH17, clears after served",()=>{
  const cases=[{team_id:6,offense_gameweek:16,affected_gameweeks:[17],reason:"yellow card ban",source_url:"https://wmrtips.com/tr/sakatlar/sueper-lig/"}];
  const base={availability_type:"baseline",availability_probability:1};
  assert.equal(scopeVerifiedBan({availability:base,cases,gameweek:16,teamId:6}).availability_probability,1);
  const mh17=scopeVerifiedBan({availability:base,cases,gameweek:17,teamId:6,fixtureLabel:"MH17"});
  assert.equal(mh17.availability_probability,0);assert.equal(mh17.suspension_fixture,"MH17");
  assert.equal(scopeVerifiedBan({availability:mh17,cases,gameweek:18,teamId:6}).availability_probability,1);
  assert.equal(scopeVerifiedBan({availability:base,cases,gameweek:17,teamId:7}).availability_probability,1);
});