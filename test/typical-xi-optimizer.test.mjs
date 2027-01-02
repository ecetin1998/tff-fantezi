import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {optimizerCoverage} from '../supabase/functions/run-staging-optimizer/coverage.mjs'

const file=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const optimizer=file('supabase/functions/run-staging-optimizer/index.ts')
const pitch=file('components/SquadPitchView.js')
const cards=file('components/ManagerCardRecommendations.js')
const data=file('lib/data.js')
const page=file('app/squads/page.js')

test('second XI maximizes exact weighted top-three conditional average, no forced overlap',()=>{
 assert.match(optimizer,/const typicalScore=\(player:any\)=>n\(player\.top3_weighted_avg\)\+0\.00001\*n\(player\.xfp\)/)
 assert.match(optimizer,/variant==="recommended"\?xfp:typicalScore\(r\)/)
 assert.match(optimizer,/const captainScore=variant==="recommended"\?xfp:typicalScore\(r\)/)
 assert.match(optimizer,/xi_top3_weighted_typical_primary_xfp_tiebreak_v1/)
 assert.doesNotMatch(optimizer,/constraints\.aggressiveOverlap/)
 assert.doesNotMatch(optimizer,/v\.aggressiveXfpFloor/)
})
test('no pseudo three score scenarios; exact run cohort requires real 50K data',()=>{
 assert.match(optimizer,/TOP3_50K_COVERAGE_INCOMPLETE/)
 assert.match(optimizer,/optimizerCoverage\(expected\.map/)
 assert.match(optimizer,/player_id,xfp,top3_weighted_avg,top3_coverage,top3_outcomes/)
})
test('rounded display does not round optimizer input, and xFP XI stays unmodified',()=>{
 assert.equal(Math.round(5.29),5)
 assert.equal(Math.round(5.50),6)
 assert.match(pitch,/Math\.round\(Number\(m\.top3_weighted_avg\|\|0\)\)/)
 assert.match(pitch,/scoreLabel\.includes\('Tipik'\)\?Math\.round\(Number\(xiXfp\)\)/)
 assert.match(pitch,/scenarioTip\(m\)/)
 assert.match(cards,/TİPİK PUAN 11/)
 assert.match(cards,/İlk 11 Tipik Puan toplamı/)
 assert.match(page,/◇ Tipik Puan 11:/)
 assert.match(data,/top3_weighted_avg:p\?\.projection\?\.top3_weighted_avg\?\?null/)
 assert.match(optimizer,/variant==="recommended"\?xfp:typicalScore\(r\)/)
})
test('weighted 3-most-frequent score differs from mode and xFP',()=>{
 const hist=[{pts:2,count:16850},{pts:8,count:6650},{pts:13,count:4850},{pts:1,count:11650},{pts:7,count:10000}]
 const top3=[...hist].sort((a,b)=>b.count-a.count).slice(0,3)
 const weighted=top3.reduce((s,x)=>s+x.pts*x.count,0)/top3.reduce((s,x)=>s+x.count,0)
 assert.equal(Math.round(weighted),3)
 assert.equal(top3[0].pts,2)
 assert.notEqual(weighted,6.87)
})

test('optimizer checks exact 456 and 495 cohorts, rejects missing/substituted/duplicate IDs and incomplete Top-3',()=>{
 const row=player_id=>({player_id,top3_weighted_avg:3,top3_coverage:.8,top3_outcomes:[{points:2,probability:.4},{points:4,probability:.4}]})
 for(const count of [456,495]){
  const ids=Array.from({length:count},(_,i)=>i+1), rows=ids.map(row)
  assert.equal(optimizerCoverage(ids,rows,ids),true)
  assert.equal(optimizerCoverage(ids,rows.slice(1),ids),false)
  assert.equal(optimizerCoverage(ids,[...rows.slice(1),row(count+1)],ids),false)
  assert.equal(optimizerCoverage(ids,[...rows.slice(1),rows[1]],ids),false)
  assert.equal(optimizerCoverage(ids,rows,[...ids.slice(1),count+1]),false)
  assert.equal(optimizerCoverage(ids,[{...rows[0],top3_coverage:null},...rows.slice(1)],ids),false)
  assert.equal(optimizerCoverage(ids,[{...rows[0],top3_weighted_avg:99},...rows.slice(1)],ids),false)
 }
})

import {fixedBench} from '../supabase/functions/_shared/fixedBench.mjs'
import {availabilitySummary,xiLabel} from '../lib/availabilitySummary.mjs'
test('fixed XI leaves bench to xFP then price within budget and club limits',()=>{
  const row=(player_id,position,price,xfp,team_id=player_id)=>({player_id,position,price,xfp,team_id})
  const starters=Array.from({length:11},(_,i)=>row(i+1,'MID',7,6,i%4))
  const xi=starters.map(p=>p.player_id)
  const old=[row(12,'GK',4,0),row(13,'DEF',5,3),row(14,'MID',5,2),row(15,'FWD',5,2)]
  const pool=[...starters,...old,row(16,'GK',4,4.56),row(17,'GK',4,7,1),row(18,'GK',5,4.56),row(19,'GK',10,9)]
  const result=fixedBench(pool,xi,old,{budget:100,max_per_club:3})
  assert.deepEqual(result.map(p=>p.player_id).sort(),[13,14,15,16])
  assert.deepEqual(xi,starters.map(p=>p.player_id))
})
test('availability totals are exclusive, missing XI is not zero',()=>{
  const rows=['injuries','risk','suspensions'].map(availability_type=>({availability_type,availability_probability:.5}))
  assert.deepEqual(availabilitySummary(rows),{injuries:1,risk:1,suspensions:1})
  assert.equal(xiLabel({xi_probability:'0.000'}),'%0')
  assert.equal(xiLabel({}),'—')
})
test('deadline messages and promotion use the fixture trigger calculation',()=>{
  const actions=file('app/actions.js')
  const code=actions.slice(actions.indexOf('function squadError'),actions.indexOf('export async function login'))
  const message=Function('SQUAD_SIZE','MAX_PLAYERS_PER_CLUB',code+'; return squadError')(15,3)
  assert.match(message('db: SQUAD_LOCKED'),/kilitlendi/)
  assert.match(message('GAMEWEEK_DEADLINE_MISSING'),/son tarihi/)
  const sql=file('supabase/migrations/20270102000200_promotion_deadline.sql')
  assert.match(sql,/perform private.sync_scout_gameweek_deadline/)
  assert.doesNotMatch(sql,/set deadline_at/i)
  assert.match(sql,/where g.locked_at is null/)
  assert.match(file('supabase/migrations/20260928193000_deadline_and_squad_page_perf.sql'),/min\(kickoff_at\)-interval '1 hour'/)
})

import {publicReport} from '../lib/publicReport.mjs'
test('report keeps low scores, excludes nonplayers, open weeks and unrelated runs',()=>{
  const week={status:'closed',prediction_mode:'live_frozen',gameweek:7,run_id:'first',recommended_xi_points:0,captain_points:-1}
  const player={gameweek:7,player_id:1,run_id:'first',predicted_xfp:4,minutes:1,is_final:true,points:1}
  const rows=publicReport([week,{...week,status:'open'}],[player,{...player,player_id:2},{...player,run_id:'late'}],
    [player,{...player,player_id:2,minutes:0},{...player,is_final:false,points:90}])
  assert.deepEqual(rows,[{week:7,xi:0,captain:-1,sample:1,mae:3}])
})
test('visitor detail is server markup with no premium charts or forecast props',()=>{
  for(const route of ['players','teams']){
    const page=file('app/'+route+'/[id]/page.js')
    const preview=page.split('if(!isPro)return')[1].split('<AccessGate')[0]
    assert.match(preview,/<h1>/)
    assert.match(preview,/<NextFixture/)
    assert.doesNotMatch(preview,/projection|xfp|p25|p90|role_signal|x_minutes|TeamRoster|WeeklyPointsChart/i)
  }
  assert.doesNotMatch(file('app/sitemap.js'),/backtest/)
})
