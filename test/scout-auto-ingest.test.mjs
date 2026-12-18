import {test} from "node:test"
import assert from "node:assert/strict"
import {validFinalWeeklyPlayerRow as validRow} from "../supabase/functions/weekly-model-lifecycle/closureSource.mjs"
import {blendRecentVerifiedAttackRates as blend} from "../supabase/functions/weekly-model-lifecycle/recentVerifiedSeasonWindow.mjs"

test("provider closure: never score DNP or accept missing minutes",()=>{
  const w={source_kind:"scout_highlightly_calculated_v1",match_id:10,player_id:1,is_final:true,minutes:0,points:0,base_points:0,bonus_points:0}
  assert.ok(validRow(16,w))
  assert.ok(validRow(17,{...w,minutes:90,base_points:2,bonus_points:1,points:3}))
  for(const g of [15,35,16.5]) assert.equal(validRow(g,w),false)
  for(const row of [{minutes:null},{minutes:91},{points:1,bonus_points:1},{minutes:90,points:2}])
    assert.equal(validRow(16,{...w,...row}),false)
})
test("observed windows cannot leak or turn missing xA into zero",()=>{
 const window={source_name:"Scout_verified_match_exposure_v1",from_gameweek:12,to_gameweek:15,played_games:4,played_minutes:360,xg_observed_games:4,xg_observed_minutes:360,xg_per90:0.25,xa_observed_games:0,xa_observed_minutes:0,xa_per90:null}
 const check=targetWeek=>blend({window,targetWeek,xgPer90:0.1,xaPer90:0.1})
 assert.ok(check(16).usedXg)
 assert.equal(check(16).usedXa,false)
 assert.equal(check(15).usedXg,false)
 assert.equal(check(17).usedXg,false)
})
