import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CARD_IDS,normalizeRights,buildSeasonFixtures,optimizeApproxSquad,optimizeCardCalendar,buildPlannerModel,projectPlannerWeek} from '../lib/seasonCardPlanner.mjs'
import {ATTACK_FORMATIONS,ATTACK_SQUAD_LIMITS} from '../lib/managerCards.js'

const mk=(week,extras)=>({week,options:Object.fromEntries(CARD_IDS.map((c,i)=>[c,{extra:extras[i]||0}]))})
test('calendar maximizes across weeks instead of greedily assigning; honors maxima',()=>{
  const plan=optimizeCardCalendar([mk(18,[10,20]),mk(19,[9,1]),mk(20,[8,17])],{triple_captain:1,quad_captain:1})
  assert.equal(plan.score,29)
  assert.deepEqual(plan.choices.map(x=>x.card),['quad_captain','triple_captain',null])
  assert.equal(plan.remaining.triple_captain,0)
  assert.equal(plan.remaining.quad_captain,0)
})
test('no rights, missing weeks, and low-return cards remain unspent',()=>{
  const plan=optimizeCardCalendar([mk(19,[0,0,0,.9,2.9]),{week:20,options:null}],normalizeRights(null,2))
  assert.equal(plan.score,0)
  assert.equal(plan.remaining.attack,2);assert.equal(plan.remaining.unlimited_budget,2)
  assert.ok(plan.choices.every(x=>!x.card))
  assert.equal(optimizeCardCalendar([mk(19,[10,20,30,4,5])],normalizeRights(null,0)).score,0)
  assert.deepEqual(normalizeRights({attack:99,quad_captain:-2}),{triple_captain:0,quad_captain:0,bench_boost:0,attack:2,unlimited_budget:0})
})
test('reverse full first-leg fixtures only; recorded second-leg takes precedence',()=>{
  const matches=[{gameweek:1,home_team_id:1,away_team_id:2},{gameweek:1,home_team_id:3,away_team_id:4},
    {gameweek:2,home_team_id:1,away_team_id:3},{gameweek:18,home_team_id:1,away_team_id:4},{gameweek:18,home_team_id:2,away_team_id:3}]
  const a=buildSeasonFixtures(matches,[1,2,3,4])
  assert.equal(a[17].source,'recorded');assert.equal(a[18].source,'missing')
  const b=buildSeasonFixtures(matches.slice(0,2),[1,2,3,4])
  assert.equal(b[17].source,'reverse');assert.deepEqual(b[17].matches.map(x=>[x.home_team_id,x.away_team_id]),[[2,1],[4,3]])
})
const squadPool=Array.from({length:18},(_,t)=>['GK','DEF','MID','FWD'].flatMap((pos,i)=>[0,1,2].map(j=>({id:100*t+10*i+j,team:t+1,pos,price:4+j+t/10,score:2+i*1.3+j*.2,eligible:true,name:'P'+t+i+j})))).flat()
test('every card respects actual squad composition, budget, club cap, captain and formation',()=>{
  const normal=optimizeApproxSquad(squadPool)
  for(const c of ['none',...CARD_IDS]){
    const result=optimizeApproxSquad(squadPool,c,normal)
    assert.ok(result,c);assert.equal(result.xi.length,11);assert.equal(result.bench.length,4)
    const all=[...result.xi,...result.bench]
    assert.equal(new Set(all.map(x=>x.id)).size,15)
    assert.ok(result.captain.pos!=='GK')
    for(const t of new Set(all.map(x=>x.team)))assert.ok(all.filter(x=>x.team===t).length<=3)
    if(c==='attack'){
      for(const [pos,count] of Object.entries(ATTACK_SQUAD_LIMITS))assert.equal(all.filter(p=>p.pos===pos).length,count)
      assert.ok(ATTACK_FORMATIONS.includes(result.formation));assert.ok(result.cost<=105)
    }else{
      for(const [pos,count] of Object.entries({GK:2,DEF:5,MID:5,FWD:3}))assert.equal(all.filter(p=>p.pos===pos).length,count)
      if(c!=='unlimited_budget')assert.ok(result.cost<=100)
    }
  }
  const unlimited=optimizeApproxSquad(squadPool,'unlimited_budget',normal)
  assert.ok(unlimited.score>=normal.score)
})
test('no fabricated data with missing xG or no finalized scores',()=>{
  assert.equal(buildPlannerModel({run:{gameweek:17},teams:[],teamStats:[],history:[]}),null)
  assert.deepEqual(projectPlannerWeek(null,24),{week:24,source:'missing',options:null})
})

test('game allotment starts at MH17; a single 18-week calendar includes MH17 and MH34',async()=>{
  const {CARD_PLANNER_FIRST_WEEK,CARD_PLANNER_LAST_WEEK,cardPlannerStartWeek}=await import('../lib/seasonCardPlanner.mjs')
  assert.equal(CARD_PLANNER_FIRST_WEEK,17);assert.equal(CARD_PLANNER_LAST_WEEK,34)
  assert.equal(cardPlannerStartWeek(17,2_000_000_000,1_000_000_000),17)
  assert.equal(cardPlannerStartWeek(17,2_000_000_000,2_000_000_000),18)
  assert.equal(cardPlannerStartWeek(34,2_000_000_000,2_000_000_000),35)
  const rows=Array.from({length:18},(_,i)=>mk(i+17,[i===0?15:i===17?14:1,0,0,0,0]))
  const plan=optimizeCardCalendar(rows,{triple_captain:2})
  assert.equal(plan.choices.length,18)
  assert.deepEqual(plan.choices.filter(x=>x.card).map(x=>x.week),[17,34])
  assert.equal(plan.remaining.triple_captain,0)
})

test('legacy split storage retains second-period rights; current flat storage survives weekly rollovers',async()=>{
  const {restorePlannerRights}=await import('../lib/seasonCardPlanner.mjs')
  const legacy=restorePlannerRights({week:17,rights:{1:normalizeRights(null,0),2:{triple_captain:1,quad_captain:2,bench_boost:0,attack:2,unlimited_budget:1}}},17)
  assert.equal(legacy.legacy,true);assert.equal(legacy.rights.triple_captain,1);assert.equal(legacy.rights.bench_boost,0)
  const restored=restorePlannerRights({version:2,week:17,rights:legacy.rights},18)
  assert.deepEqual(restored.rights,legacy.rights);assert.equal(restored.savedWeek,17);assert.equal(restored.legacy,false)
  assert.equal(restorePlannerRights(null,17).rights.triple_captain,2)
  assert.equal(restorePlannerRights(null,20).rights.triple_captain,0)
})
