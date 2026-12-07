import test from 'node:test';
import assert from 'node:assert/strict';
import {MH14_INDEPENDENT_SOURCE, acceptedFinalSource, validFinalWeeklyPlayerRow} from '../supabase/functions/weekly-model-lifecycle/closureSource.mjs';
import {mh14OwnerApprovedAdvancedLagAccepted as accepts} from '../supabase/functions/model-refresh-control/mh8AdvancedLag.mjs';
const gap=[22,64,80,130,161,166,195,216,234,272,280,292,309,310,375,376,380,416,419,447,466,511,1546];
const ids=[...gap,...Array.from({length:433},(_,i)=>2000+i)];
function fixture(){
  return {gameweek:14,activePlayers:ids.map(id=>({id})),
    stats:ids.map(player_id=>({player_id,through_gameweek:14,advanced_through_gameweek:gap.includes(player_id)?13:14})),
    teamStats:Array.from({length:18},(_,i)=>({team_id:i+1})),
    matches:Array.from({length:9},(_,i)=>({match_id:317901+i,match_status:'Bitti',fantasy_closure:'KAPANDI'})),
    weekly:ids.map((player_id,i)=>({player_id,source_kind:MH14_INDEPENDENT_SOURCE,is_final:true,match_id:317901+i%9,
      minutes:i<273?45:0,base_points:i<114?3:i<273?2:0,bonus_points:i<30?3:0,points:(i<114?3:i<273?2:0)+(i<30?3:0)}))};
}
test('accepts the exact MH14 source without passing the label for another week',()=>{
  const row=fixture().weekly[0];
  assert.equal(acceptedFinalSource(15,MH14_INDEPENDENT_SOURCE),false);
  assert.equal(validFinalWeeklyPlayerRow(14,row),true);
  assert.equal(validFinalWeeklyPlayerRow(14,{...row,match_id:317910}),false);
  assert.equal(validFinalWeeklyPlayerRow(14,{...row,minutes:0}),false);
  assert.equal(validFinalWeeklyPlayerRow(14,{...row,minutes:91}),false);
});
test('accepts only the bounded advanced gaps on the reconciled audit',()=>{
  assert.equal(accepts(fixture()),true);
  for(const corrupt of [
    f=>{f.weekly[0].points++;f.weekly[0].base_points++},
    f=>{f.weekly[0].source_kind='fresh_closed_actual'},
    f=>{f.stats[23].advanced_through_gameweek=13},
    f=>{f.stats[0].advanced_through_gameweek=14;f.stats[23].advanced_through_gameweek=13},
    f=>{f.matches[1].fantasy_closure='AÇIK'},
    f=>{f.gameweek=15}
  ]){const f=fixture();corrupt(f);assert.equal(accepts(f),false);}
});
