// Long-horizon estimate, not the weekly Monte Carlo or the production MILP.
import rules from '../rules/tff-fantasy.json' with {type:'json'}
import {ATTACK_FORMATIONS,ATTACK_SQUAD_LIMITS} from './managerCards.js'

export const CARD_IDS=['triple_captain','quad_captain','bench_boost','attack','unlimited_budget']
export const CARD_MIN_GAIN={triple_captain:0.1,quad_captain:0.1,bench_boost:0.1,attack:1,unlimited_budget:3}
const POS=['GK','DEF','MID','FWD']
const n=v=>Number.isFinite(Number(v))?Number(v):0
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const idKey=(w,h,a)=>[w,h,a].join(':')
const sameTeams=(rows,ids)=>rows.length===ids.size/2&&new Set(rows.flatMap(m=>[m.home_team_id,m.away_team_id])).size===ids.size&&rows.every(m=>ids.has(m.home_team_id)&&ids.has(m.away_team_id)&&m.home_team_id!==m.away_team_id)

export function normalizeRights(rights,defaultValue=0){
  return Object.fromEntries(CARD_IDS.map(k=>[k,clamp(Math.floor(n(rights?.[k]??defaultValue)),0,2)]))
}
// The fantasy game's renewed card allotment begins in MH17, irrespective
// of the real league's 17-round first leg. Keep fixture logic independent.
export const CARD_PLANNER_FIRST_WEEK=17
export const CARD_PLANNER_LAST_WEEK=34
export function cardPlannerStartWeek(currentWeek,kickoff,now=Date.now()){
  const current=clamp(Math.floor(n(currentWeek)),1,CARD_PLANNER_LAST_WEEK)
  const locked=Number.isFinite(kickoff)&&now>=kickoff-3600000
  return Math.max(CARD_PLANNER_FIRST_WEEK,current+(locked?1:0))
}
export function restorePlannerRights(stored,startWeek){
  const legacy=Boolean(stored?.rights?.[2]&&typeof stored.rights[2]==='object')
  const supplied=legacy?stored.rights[2]:stored?.rights
  const hasRights=Boolean(supplied&&CARD_IDS.some(card=>Object.hasOwn(supplied,card)))
  const week=Number(stored?.week)
  return {
    rights:normalizeRights(hasRights?supplied:null,startWeek===CARD_PLANNER_FIRST_WEEK?2:0),
    savedWeek:hasRights&&Number.isInteger(week)&&week>=CARD_PLANNER_FIRST_WEEK&&week<=CARD_PLANNER_LAST_WEEK?week:null,
    legacy
  }
}

// A postponed or incomplete round is not silently fabricated. For unpublished
// second-half pairings only, infer the reverse of a complete first-leg round.
export function buildSeasonFixtures(history,teamIds){
  const ids=new Set(teamIds.map(Number));const byWeek=new Map()
  for(const m of history){
    const g=n(m.gameweek),h=n(m.home_team_id),a=n(m.away_team_id)
    if(g<1||g>34||!ids.has(h)||!ids.has(a))continue
    const list=byWeek.get(g)||new Map();list.set(idKey(g,h,a),{...m,gameweek:g,home_team_id:h,away_team_id:a});byWeek.set(g,list)
  }
  return Array.from({length:34},(_,i)=>{
    const week=i+1,existing=[...(byWeek.get(week)?.values()||[])]
    if(sameTeams(existing,ids))return {week,source:'recorded',matches:existing}
    if(week>17&&!existing.length){
      const reverse=[...(byWeek.get(week-17)?.values()||[])]
      if(sameTeams(reverse,ids))return {week,source:'reverse',matches:reverse.map(m=>({gameweek:week,home_team_id:m.away_team_id,away_team_id:m.home_team_id}))}
    }
    return {week,source:'missing',matches:[]}
  })
}

export function buildPlannerModel(input){
  if(!input?.run?.gameweek)return null
  const teams=new Map(input.teams.filter(t=>t.active).map(t=>[n(t.id),{id:n(t.id),name:t.name,elo:1500}]))
  if(teams.size!==18)return null
  const stats=new Map(input.teamStats.map(t=>[n(t.team_id),t]))
  const valid=[...teams.keys()].map(id=>stats.get(id)).filter(t=>n(t?.xg_per_match)>0&&n(t?.xga_per_match)>0)
  if(valid.length!==teams.size)return null
  const mean=valid.reduce((s,t)=>s+n(t.xg_per_match),0)/valid.length
  for(const [id,t] of teams){t.xg=n(stats.get(id).xg_per_match);t.xga=n(stats.get(id).xga_per_match)}
  const fixtures=buildSeasonFixtures(input.history,[...teams.keys()])
  const current=n(input.run.gameweek)
  let finishedWeeks=0
  for(const round of fixtures){
    if(round.week>=current||round.source!=='recorded'||round.matches.some(m=>m.home_goals==null||m.away_goals==null||!['Bitti','finished','final','completed','FT'].includes(String(m.match_status))))continue
    finishedWeeks++
    const del=new Map()
    for(const m of round.matches){
      const h=teams.get(m.home_team_id),a=teams.get(m.away_team_id)
      const expected=1/(1+10**(-(h.elo+65-a.elo)/400))
      const x=n(m.home_goals),y=n(m.away_goals),actual=x>y?1:x===y?.5:0
      const k=24*(1+.25*Math.log1p(Math.abs(x-y)))
      del.set(h.id,k*(actual-expected));del.set(a.id,-k*(actual-expected))
    }
    for(const [id,delta] of del)teams.get(id).elo+=delta
  }
  // A minimum history prevents treating unobserved teams as equally strong.
  if(!finishedWeeks)return null
  const live=new Map(input.currentMatches.map(m=>[idKey(current,n(m.home_team_id),n(m.away_team_id)),m]))
  const scoring=new Map(input.playerStats.map(p=>[n(p.player_id),p]))
  const setups=new Map()
  for(const round of fixtures.filter(r=>r.week>=current&&r.matches.length)){
    const teamMatch=new Map()
    for(const m of round.matches){
      const h=teams.get(m.home_team_id),a=teams.get(m.away_team_id),diff=(h.elo-a.elo)/400
      const actual=round.week===current?live.get(idKey(current,h.id,a.id)):null
      const hg=actual?n(actual.home_xg):mean*(h.xg/mean)**.78*(a.xga/mean)**.78*Math.exp(.18+.18*diff)
      const ag=actual?n(actual.away_xg):mean*(a.xg/mean)**.78*(h.xga/mean)**.78*Math.exp(-.18-.18*diff)
      teamMatch.set(h.id,{id:h.id,opponent:a.name,team:h.name,home:true,gf:hg,ga:ag})
      teamMatch.set(a.id,{id:a.id,opponent:h.name,team:a.name,home:false,gf:ag,ga:hg})
    }
    setups.set(round.week,teamMatch)
  }
  const currentSetup=setups.get(current)
  if(!currentSetup)return null
  const players=input.players.filter(p=>p.active&&n(p.price)>0&&POS.includes(p.position)&&teams.has(n(p.team_id)))
  return {current,generatedAt:input.run.generated_at,finishedWeeks,fixtures,teams,players,scoring,setups,currentSetup}
}

function projectedPlayer(p,model,week,f){
  const s=model.scoring.get(n(p.id)),t=model.teams.get(n(p.team_id)),live=p.projection||{},liveF=model.currentSetup.get(t.id)
  const playedWeek=Math.max(1,n(s?.through_gameweek)||model.finishedWeeks)
  const played=n(s?.matches_played),start=n(s?.starts),minutes=n(s?.minutes)
  const recentWeight=s?0.28:1
  const histWeight=1-recentWeight
  const m=clamp(histWeight*minutes/playedWeek+recentWeight*n(live.x_minutes),0,90)
  const ap=clamp(histWeight*played/playedWeek+recentWeight*n(live.appearance_probability),0,1)
  const over=clamp(histWeight*.9*start/playedWeek+recentWeight*n(live.over60_probability),0,ap)
  let score=n(live.xfp)
  if(week!==model.current){
    const gp=rules.scoring.goal[p.position],cs=rules.scoring.clean_sheet[p.position]
    const goals=(.80*n(s?.xg_total)+.20*n(s?.goals))/playedWeek/Math.max(.65,t.xg)
    const assists=(.80*n(s?.xa_total??s?.assists)+.20*n(s?.assists))/playedWeek/Math.max(.65,t.xg)
    const liveG=live.expected_goals==null?goals:n(live.expected_goals)/Math.max(.65,liveF.gf)
    const liveA=live.expected_assists==null?assists:n(live.expected_assists)/Math.max(.65,liveF.gf)
    const goalShare=histWeight*goals+recentWeight*liveG,assistShare=histWeight*assists+recentWeight*liveA
    const base=(gf,ga)=>ap+over+gp*goalShare*gf+3*assistShare*gf+cs*over*Math.exp(-ga*m/90)
      -(['GK','DEF'].includes(p.position)?Math.max(0,ga*m/180-.2):0)+(p.position==='GK'?n(s?.saves)/playedWeek/3:0)-(n(s?.yellow_cards)+3*n(s?.red_cards))/playedWeek
    // Current xFP is the anchor for new players, while the rest reflect season form.
    if(!s||minutes===0)score=n(live.xfp)+base(f.gf,f.ga)-base(liveF.gf,liveF.ga)
    else score=base(f.gf,f.ga)+.55*clamp(n(s.actual_points)/playedWeek-base(t.xg,t.xga),-.5,2)
  }
  return {id:n(p.id),name:p.short_label||p.display_name||p.full_name,team:t.id,pos:p.position,price:n(p.price),score:Math.max(-.2,score),minutes:week===model.current?n(live.x_minutes):m,
    eligible:week===model.current?n(live.x_minutes)>=40&&n(live.xi_probability)>=.5:m>=40&&histWeight*start/playedWeek+recentWeight*n(live.xi_probability)>=.5}
}

const standard=rules.formations.map(f=>f.split('-').map(Number))
const attack=ATTACK_FORMATIONS.map(f=>f.split('-').map(Number))
const limitsFor=card=>card==='attack'?ATTACK_SQUAD_LIMITS:rules.squad
const budgetFor=card=>card==='unlimited_budget'?Infinity:card==='attack'?rules.budget+5:rules.budget
const multFor=card=>card==='quad_captain'?3:card==='triple_captain'?2:1
const benchWeight=card=>card==='bench_boost'?1:.1
const evaluate=(xi,bench,card)=>{
  const captain=xi.filter(p=>p.pos!=='GK').reduce((a,b)=>!a||b.score>a.score?b:a,null)
  if(!captain)return null
  const cost=[...xi,...bench].reduce((s,p)=>s+p.price,0)
  return {score:xi.reduce((s,p)=>s+p.score,0)+multFor(card)*captain.score+benchWeight(card)*bench.reduce((s,p)=>s+p.score,0),cost,captain,xi,bench,
    formation:POS.slice(1).map(pos=>xi.filter(p=>p.pos===pos).length).join('-')}
}
// Bounded deterministic greedy/Lagrangian roster search. Every returned lineup
// obeys position, budget, club cap, starter eligibility and defensive stack.
export function optimizeApproxSquad(players,card='none',baseline=null){
  const forms=card==='attack'?attack:standard,limits=limitsFor(card),budget=budgetFor(card)
  let best=null
  if(baseline&&card!=='attack')best=evaluate(baseline.xi,baseline.bench,card)
  const byPos=POS.map(pos=>players.filter(p=>p.pos===pos))
  const lambdas=Number.isFinite(budget)?[0,.12,.28,.48,.8,1.3,2.2]:[0]
  for(const lambda of lambdas){
    const rank=(p,weight)=>weight*p.score-lambda*p.price
    const starters=byPos.map(rows=>rows.filter(p=>p.eligible).sort((a,b)=>rank(b,1)-rank(a,1)||a.price-b.price||a.id-b.id))
    const reserves=byPos.map(rows=>[...rows].sort((a,b)=>rank(b,benchWeight(card))-rank(a,benchWeight(card))||a.price-b.price||a.id-b.id))
    for(const form of forms){
      const left=[1,...form],remain=POS.map((pos,i)=>limits[pos]-left[i])
      const xi=[],bench=[],used=new Set(),clubs=new Map(),def=new Map()
      let failed=false
      for(let i=0;i<15;i++){
        let choice=null,idx=-1,starter=false,value=-Infinity
        for(let j=0;j<4;j++){
          if(!left[j]&&!remain[j])continue
          const isXi=left[j]>0;const list=isXi?starters[j]:reserves[j]
          const candidate=list.find(p=>!used.has(p.id)&&(clubs.get(p.team)||0)<rules.max_per_club&&(!isXi||j>1||(def.get(p.team)||0)<2))
          if(!candidate)continue
          const v=rank(candidate,isXi?1:benchWeight(card))
          if(v>value){choice=candidate;idx=j;starter=isXi;value=v}
        }
        if(!choice){failed=true;break}
        used.add(choice.id);clubs.set(choice.team,(clubs.get(choice.team)||0)+1)
        if(starter){left[idx]--;xi.push(choice);if(idx<2)def.set(choice.team,(def.get(choice.team)||0)+1)}
        else{remain[idx]--;bench.push(choice)}
      }
      if(failed||xi.length!==11||bench.length!==4)continue
      const result=evaluate(xi,bench,card)
      if(result&&result.cost<=budget&&(!best||result.score>best.score+1e-8||Math.abs(result.score-best.score)<1e-8&&result.cost<best.cost))best=result
    }
  }
  return best
}

export function projectPlannerWeek(model,week){
  const round=model?.fixtures.find(r=>r.week===week),f=model?.setups.get(week)
  if(!f||!round)return {week,source:'missing',options:null}
  const scores=model.players.map(p=>projectedPlayer(p,model,week,f.get(n(p.team_id))))
  const normal=optimizeApproxSquad(scores)
  if(!normal)return {week,source:round.source,options:null}
  const options={}
  for(const card of CARD_IDS){
    const result=optimizeApproxSquad(scores,card,normal)
    if(!result){options[card]=null;continue}
    const extra=Math.max(0,result.score-normal.score)
    options[card]={extra:Math.round(extra*10)/10,captain:result.captain.name,captainTeam:model.teams.get(result.captain.team).name,
      captainOpponent:f.get(result.captain.team).opponent,cost:result.cost,formation:result.formation,normalCost:normal.cost,
      premiums:result.xi.filter(p=>p.price>=8).map(p=>({name:p.name,price:p.price})),
      bench:result.bench.map(p=>({name:p.name,score:Math.round(p.score*10)/10}))}
  }
  const attacks=[...f.values()].sort((a,b)=>b.gf-a.gf).slice(0,3).map(r=>({...r,gf:Math.round(r.gf*100)/100}))
  return {week,source:round.source,options,attacks,normalCost:normal.cost,normalScore:Math.round(normal.score*10)/10}
}

// Exact season allocation over 3^5 possible remaining-card counts. Rights are
// maxima, not instructions to use low-value cards. One card per round.
export function optimizeCardCalendar(weeks,rights){
  const caps=normalizeRights(rights)
  let states=new Map([[0,{score:0,choices:[]}]]);const powers=CARD_IDS.map((_,i)=>3**i)
  for(const row of weeks){
    const next=new Map()
    for(const [key,state] of states)for(let i=-1;i<CARD_IDS.length;i++){
      const card=CARD_IDS[i],gain=i<0?0:row.options?.[card]?.extra
      if(i>=0&&(gain==null||gain<CARD_MIN_GAIN[card]||Math.floor(key/powers[i])%3>=caps[card]))continue
      const k=i<0?key:key+powers[i];const s=state.score+gain
      if(!next.has(k)||s>next.get(k).score+1e-8)next.set(k,{score:s,choices:[...state.choices,{week:row.week,card:card||null,extra:gain}]})
    }
    states=next
  }
  const best=[...states.values()].sort((a,b)=>b.score-a.score)[0]||{score:0,choices:[]}
  const remaining={...caps}
  for(const choice of best.choices)if(choice.card)remaining[choice.card]--
  return {...best,remaining}
}
