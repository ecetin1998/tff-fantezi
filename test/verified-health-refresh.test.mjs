import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedHealthForecastChanges as changes} from '../supabase/functions/weekly-model-lifecycle/verifiedHealthRefresh.mjs';
const now=Date.parse('2026-12-08T08:00:00Z'),deadline=now+3600e3;
const row={player_id:390,availability_probability:'0',detail_source_updated_at:'2026-12-08T07:55:00Z',detail_source_label:'independently_verified_health_update',detail_source_url:'https://example.test/club-report'};
const args={availability:[row],projections:[{player_id:390,availability_probability:'0.5'}],now,deadline};
test('fresh independently verified pre-deadline change can start a gated refresh',()=>assert.deepEqual(changes(args),[390]));
test('unchanged, stale, future, unsupported, missing or post-deadline rows do not force a run',()=>{
 for(const override of [
   {projections:[{player_id:390,availability_probability:0}]},
   {projections:[]}, {deadline:now},
   ...[{detail_source_label:'availability_primary'},{detail_source_updated_at:'2026-12-06'},{detail_source_updated_at:'2026-12-09'}, {detail_source_url:''},{availability_probability:null}].map(x=>({availability:[{...row,...x}]}))
 ])assert.deepEqual(changes({...args,...override}),[]);
});
