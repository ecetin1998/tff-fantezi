import {test} from "node:test";
import assert from "node:assert/strict";
import {istanbulNextMidnight,nextForecastPolicy,previewMatchEvidence,scopedPreviewAvailability,contentRows} from "../supabase/functions/weekly-model-lifecycle/nextWeekPreview.mjs";
import {readFileSync} from "node:fs";
const kickoff="2026-12-18T17:00:00Z";
test("Friday 20:00 kickoff keeps the current forecast until Saturday midnight Istanbul",()=>{
  assert.equal(istanbulNextMidnight(kickoff),"2026-12-18T21:00:00.000Z");
  assert.equal(nextForecastPolicy({firstKickoff:kickoff,now:Date.parse("2026-12-18T16:59:59Z"),targetReady:true}).buildPreview,false);
  const almost=nextForecastPolicy({firstKickoff:kickoff,now:Date.parse("2026-12-18T20:59:59Z"),targetReady:true});
  assert.equal(almost.buildPreview,true);assert.equal(almost.publicPreview,false);
  assert.equal(nextForecastPolicy({firstKickoff:kickoff,now:Date.parse("2026-12-18T21:00:00Z"),targetReady:true}).publicPreview,true);
});
test("next midnight crosses calendar year and missing fixtures prevent preview",()=>{
  assert.equal(istanbulNextMidnight("2026-12-31T20:00:00+03:00"),"2026-12-31T21:00:00.000Z");
  assert.equal(nextForecastPolicy({firstKickoff:kickoff,now:Date.parse("2026-12-20"),targetReady:false}).buildPreview,false);
  assert.equal(nextForecastPolicy({firstKickoff:kickoff,now:Date.parse("2026-12-20"),targetReady:true,closed:true}).buildPreview,false);
});
test("completed, uniquely mapped positive minutes can inform an ephemeral preview; no fantasy points or inferred zeroes",()=>{
  const players=[{id:1,team_id:6},{id:2,team_id:6},{id:3,team_id:6},{id:4,team_id:7}];
  const matches=[{gameweek:16,match_id:11,match_status:"Bitti",home_goals:1,away_goals:0,home_team_id:6,away_team_id:8},{gameweek:16,match_id:12,match_status:"Planlandı",home_team_id:7,away_team_id:9}];
  const observations=[{player_id:1,team_id:6,match_id:11,minutes:90,goals:1},{player_id:2,team_id:6,match_id:11,minutes:0},{player_id:3,team_id:6,match_id:11,minutes:70},{player_id:4,team_id:7,match_id:12,minutes:90}];
  const r=previewMatchEvidence({players,matches,observations,finalRows:[{player_id:3,gameweek:16}],week:16});
  assert.deepEqual(r.map(x=>[x.player_id,x.minutes,x.points]),[[1,90,null]]);
  assert.equal(r[0].source_kind,"preview_confirmed_match_minutes");
});
test("a served previous ban is not transplanted; upcoming verified ban stays in scope",()=>{
  const row={availability_type:"suspensions",availability_probability:0};
  assert.equal(scopedPreviewAvailability(row,[],17,"2027-01-17",null).availability_probability,1);
  assert.equal(scopedPreviewAvailability(row,[{affected_gameweeks:[17]}],17,"2027-01-17",null).availability_probability,0);
  assert.equal(scopedPreviewAvailability({availability_type:"injuries",availability_probability:0,expected_return_date:"2027-01-01"},[],17,"2027-01-17",null).availability_probability,.65);
});
test("fingerprints ignore ordering and intentional refresh timestamps",()=>{
  assert.deepEqual(contentRows([{id:2,checked_at:"A"},{id:1,checked_at:"B"}],["id"]),contentRows([{id:1,checked_at:"C"},{id:2,checked_at:"D"}],["id"]));
});
test("official promotion is explicitly blocked for preview and the workflow publishes without promoting",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  assert.match(read("supabase/functions/model-refresh-control/index.ts"),/PREVIEW_CANNOT_PROMOTE_AS_OFFICIAL/);
  const workflow=read(".github/workflows/weekly-model-lifecycle.yml");
  assert.match(workflow,/action:"publish_preview"/);
  assert.match(workflow,/Promote refreshed current MH\n[\s\S]*?outputs\.preview != 'true'/);
  assert.match(read("lib/data.js"),/function _getForecastRun\(\)/);
});
