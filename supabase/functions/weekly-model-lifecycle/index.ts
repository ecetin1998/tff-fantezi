import {freezeAttack} from "./attackCalibration.mjs"
import {scopeVerifiedBan} from "./suspensionWeek.mjs"
import {nextForecastPolicy,previewMatchEvidence,scopedPreviewAvailability,contentRows} from "./nextWeekPreview.mjs"
import {verifiedHealthForecastChanges} from "./verifiedHealthRefresh.mjs"
import {checkedJointConfig,isJointModel,jointAnchorBenchmark,jointAnchorId,jointMetaKey,jointWeek,nextWeeklyModel,rebindJointPlan,releaseFactors} from "./jointReleasePolicy.mjs"
import {createClient} from "https://esm.sh/@supabase/supabase-js@2"
import {applyOfficialMinutesEvidence,firstRecordedRate,observedPer90} from "./externalRole.mjs"
import {MH14_INDEPENDENT_SOURCE,validFinalWeeklyPlayerRow} from "./closureSource.mjs"
import {risingMinutesMomentum,trustedMinute} from "./momentum.mjs"
import {stabilizeVerifiedStarter} from "./verifiedStarter.mjs"
import {freezeKeeperSot} from "./keeperShotEvidence.mjs"
import {reconcileDefenderXa} from "./defenderXa.mjs"
import {fetchTrustedWeeklyEvidence} from "./weeklyEvidence.mjs"
import {roleTrendFromWeeklyEvidence} from "./roleTrend.mjs"
import {blendVerifiedAttackRate} from "./mh8Attack.mjs"
import {calibrateAttackRates} from "./roleAwareAttackRates.mjs"
import {starterDurationProfile} from "./starterDuration.mjs"
import {fetchMinuteBalanceEvidence,seasonRecentMinuteBalance,MINUTE_BALANCE_POLICY} from "./seasonRecentMinuteBalance.mjs"
import {regularStarterReliability} from "./regularStarterReliability.mjs"
import {sustainedStarterContinuity} from "./sustainedStarterContinuity.mjs"
import {restoreVerifiedSuspensionReturn} from "./suspensionReturn.mjs"
import {fetchSuspensionStartEvidence,roleRowsWithoutVerifiedBans} from "./suspensionReturn.mjs"
import {verifiedLineupFormations} from "./verifiedLineupFormations.mjs"
import {recentAttackForm,fetchRecentAttackEvidence,groupRecentAttack} from "./recentAttackForm.mjs"
import {alignAttackSourceWindow} from "./sourceWindowAttack.mjs"
import {blendRecentVerifiedAttackRates} from "./recentVerifiedSeasonWindow.mjs"
import {laggedVerifiedAttackForm} from "./laggedVerifiedAttackForm.mjs"
import {currentTacticalRole} from "./recentTacticalRole.mjs"
import {applyTeamMatchForm,recalibrateAnchoredMatchForm,auditMatchAllocation,auditRealizedModel} from "./teamRecentForm.mjs"
import {teamEloMatchFactor,TEAM_ELO_POLICY} from "./teamElo.mjs"
import {calibratedAttackWeights as credibleAttackWeights} from "./defenderOpportunity.mjs"
import {frozenAccuracyReport} from "./frozenAccuracy.mjs"
import {evaluateModelActionCandidates} from "./modelActionCandidates.mjs"
import {minuteStateAudit} from "./minuteStateAudit.mjs"
import {sourceCoverageReport} from "./sourceCoverage.mjs"
import {FORWARD_LEARNING_V1,verifyForwardHistory,parseForwardExperiment,forwardFeedbackRate} from "./activeForwardFeedback.mjs"

// GitHub Actions OIDC is verified inside this function; the Supabase gateway must not require a Supabase JWT.
const AUDIENCE="tff-fantezi-scout"
const ISSUER="https://token.actions.githubusercontent.com"
const REPOSITORY="ecetin1998/tff-fantezi"
const REPOSITORY_ID="1353738004"
const JWKS_URL="https://token.actions.githubusercontent.com/.well-known/jwks"

function decodeJson(value:string){
  const padded=value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=")
  return JSON.parse(atob(padded))
}
function decodeBytes(value:string){
  const padded=value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=")
  return Uint8Array.from(atob(padded),c=>c.charCodeAt(0))
}
async function verifyGithubOidc(token:string){
  const parts=token.split(".")
  if(parts.length!==3)return false
  const header=decodeJson(parts[0]),payload=decodeJson(parts[1]),now=Math.floor(Date.now()/1000)
  const audOk=Array.isArray(payload.aud)?payload.aud.includes(AUDIENCE):payload.aud===AUDIENCE
  if(
    header.alg!=="RS256"||!header.kid||payload.iss!==ISSUER||!audOk||
    Number(payload.exp||0)<now-30||Number(payload.nbf||0)>now+30||
    payload.repository_id!==REPOSITORY_ID||payload.repository!==REPOSITORY||
    payload.ref!=="refs/heads/main"||!["workflow_dispatch","schedule","push"].includes(String(payload.event_name||""))
  )return false
  const jwks=await fetch(JWKS_URL).then(r=>r.json())
  const jwk=(jwks.keys||[]).find((k:any)=>k.kid===header.kid)
  if(!jwk)return false
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"])
  return crypto.subtle.verify(
    {name:"RSASSA-PKCS1-v1_5"},key,decodeBytes(parts[2]),
    new TextEncoder().encode(parts[0]+"."+parts[1])
  )
}
async function authorized(req:Request){
  const auth=req.headers.get("authorization")||""
  if(!auth.startsWith("Bearer "))return false
  try{return await verifyGithubOidc(auth.slice(7))}catch{return false}
}
const n=(v:any,d=0)=>Number.isFinite(Number(v))?Number(v):d
const clamp=(lo:number,hi:number,v:number)=>Math.max(lo,Math.min(hi,v))
const avg=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0
const per90=(v:any,minutes:any,fallback=0)=>observedPer90(v,minutes,fallback)
const newer=(...xs:any[])=>xs.filter(Boolean).map(x=>new Date(x).getTime()).filter(Number.isFinite).sort((a,b)=>b-a)[0]||Date.now()

const officialEvidenceQuery=(sb:any)=>sb.from("scout_official_external_appearances")
  .select("match_ref,player_id,team_id,competition,finished_at,squad_status,started,minutes,source_url,source_updated_at")
  .gte("finished_at",new Date(Date.now()-35*86400000).toISOString())
  .lte("finished_at",new Date().toISOString())
  .order("finished_at",{ascending:false}).limit(10000)
function officialMatchEvidence(rows:any[],players:any[],cases:any[]=[],history:any[]=[],targetWeek=0){
  const known=new Map(players.map((p:any)=>[Number(p.id),p]))
  const latest=new Map<number,any>(),starters=new Map<string,Set<number>>()
  for(const e of rows||[]){
    const id=Number(e.player_id),p=known.get(id)
    if(!p||Number(p.team_id)!==Number(e.team_id))continue
    if(!latest.has(id))latest.set(id,e)
    if(e.started&&Number(e.minutes)>0){
      const key=String(e.match_ref)+"|"+e.team_id
      if(!starters.has(key))starters.set(key,new Set())
      starters.get(key)!.add(id)
    }
  }
  function sameSlot(player:any,p:any){
    if(!p||p.position!==player.position)return false
    const role=String(player.primary_role||"").toUpperCase(),other=String(p.primary_role||"").toUpperCase()
    const side=String(player.role_side||"").toUpperCase()
    if(player.position==="GK"||(player.position==="FWD"&&role==="ST"&&other===role))return true
    return player.position==="DEF"&&["FB","WB"].includes(role)&&["FB","WB"].includes(other)&&["L","R"].includes(side)&&side===String(p.role_side||"").toUpperCase()
  }
  function directCompetitor(player:any,event:any){
    const ids=starters.get(String(event.match_ref)+"|"+player.team_id)||new Set()
    return [...ids].some(id=>id!==Number(player.id)&&sameSlot(player,known.get(id)))
  }
  // A club match during a served league ban is meaningful even when the
  // forced absence spans >21 days. Never extend stale evidence for others.
  function banRelated(player:any,event:any){
    if(!player||!event||!["UEFA_CL","UEFA_EL","UEFA_ECL","TFF_CUP"].includes(event.competition))return false
    const ids=starters.get(String(event.match_ref)+"|"+player.team_id)||new Set()
    const t=Date.parse(event.finished_at)
    return cases.some(c=>{
      const weeks=(c.affected_gameweeks||[]).map(Number)
      if(!weeks.length||Math.max(...weeks)!==targetWeek-1||Number(c.team_id)!==Number(player.team_id))return false
      const returning=known.get(Number(c.player_id))
      if(!ids.has(Number(c.player_id))||!(Number(c.player_id)===Number(player.id)||(!event.started&&event.squad_status==="unused"&&sameSlot(player,returning))))return false
      const fixtures=history.filter(m=>weeks.includes(Number(m.gameweek))&&(Number(m.home_team_id)===Number(c.team_id)||Number(m.away_team_id)===Number(c.team_id)))
      if(new Set(fixtures.map(m=>Number(m.gameweek))).size!==weeks.length)return false
      const times=fixtures.map(m=>Date.parse(m.kickoff_at))
      return t>=Math.min(...times)&&t<=Math.max(...times)+2*86400000
    })
  }
  return {latest,directCompetitor,banRelated}
}
const sourceRevision=(value:any)=>new Date(value).toISOString().replace(/[-:TZ.]/g,"").slice(0,14)
const ageHours=(value:any)=>{
  if(!value)return Infinity
  const ts=new Date(value).getTime()
  return Number.isFinite(ts)?Math.max(0,(Date.now()-ts)/36e5):Infinity
}
async function snapshotHash(value:any){
  const payload=new TextEncoder().encode(JSON.stringify(value))
  const digest=await crypto.subtle.digest("SHA-256",payload)
  return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("")
}

function poisson(lambda:number,max=12){
  const out:number[]=[]
  let p=Math.exp(-lambda),sum=p
  out.push(p)
  for(let k=1;k<=max;k++){p=p*lambda/k;out.push(p);sum+=p}
  if(sum<.999999)out[out.length-1]+=1-sum
  return out
}
function matchPrediction(homeLambda:number,awayLambda:number){
  const hp=poisson(homeLambda),ap=poisson(awayLambda)
  let home=0,draw=0,away=0,over15=0,over25=0,over35=0,threeMargin=0
  const scores:{score:string,p:number}[]=[]
  for(let h=0;h<hp.length;h++)for(let a=0;a<ap.length;a++){
    const p=hp[h]*ap[a]
    scores.push({score:h+"-"+a,p})
    if(h>a)home+=p;else if(h===a)draw+=p;else away+=p
    if(h+a>=2)over15+=p
    if(h+a>=3)over25+=p
    if(h+a>=4)over35+=p
    if(Math.abs(h-a)>=3)threeMargin+=p
  }
  const total=home+draw+away||1
  scores.sort((a,b)=>b.p-a.p)
  return {
    home_win_probability:home/total,draw_probability:draw/total,away_win_probability:away/total,
    home_cs_probability:Math.exp(-awayLambda),away_cs_probability:Math.exp(-homeLambda),
    btts_probability:(1-Math.exp(-homeLambda))*(1-Math.exp(-awayLambda)),
    over15_probability:over15,over25_probability:over25,over35_probability:over35,
    three_goal_margin_probability:threeMargin,
    top_score:scores[0]?.score||"0-0",top_score_probability:scores[0]?.p||0,
    second_score:scores[1]?.score||"1-0",second_score_probability:scores[1]?.p||0,
    third_score:scores[2]?.score||"0-1",third_score_probability:scores[2]?.p||0,
  }
}
function matchupLambda(att:any,opp:any,home:boolean){
  const attXg=Math.max(.2,n(att?.xg_per_match,1.25))
  const oppXga=Math.max(.2,n(opp?.xga_per_match,1.25))
  const base=(attXg+oppXga)/2
  const attActual=n(att?.matches_played)>0?n(att?.goals_for)/n(att?.matches_played):attXg
  const oppActual=n(opp?.matches_played)>0?n(opp?.goals_against)/n(opp?.matches_played):oppXga
  const finish=clamp(.75,1.25,attActual/attXg)
  const concede=clamp(.75,1.25,oppActual/oppXga)
  const efficiency=Math.sqrt((.7+.3*finish)*(.7+.3*concede))
  return clamp(.2,4.0,base*efficiency*(home?1.05:.88))
}
function normalizedWeights(length:number){
  const raw=Array.from({length},(_,i)=>Math.max(1,5-i))
  const total=raw.reduce((a,b)=>a+b,0)||1
  return raw.map(x=>x/total)
}
async function linkLifecycle(sb:any,current:any,target:number,runId:string,benchmark:string,key:string,status:any){
  const now=new Date().toISOString()
  const q=await sb.from("scout_weekly_lifecycle").upsert({
    target_gameweek:target,
    source_gameweek:Number(current.gameweek),
    source_run_id:current.id,
    candidate_run_id:runId,
    benchmark_version:benchmark,
    execution_key:key,
    stage:"prepared",
    status:"running",
    details:{source_revision:sourceRevision(status.latest_source_at),latest_source_at:status.latest_source_at},
    started_at:now,
    updated_at:now,
    last_error:null,
  },{onConflict:"target_gameweek"})
  if(q.error)throw q.error
}

async function sourceStatus(sb:any,current:any){
  const gw=Number(current.gameweek),target=gw+1
  const [preds,hist,weekly,teamStats,playerStats,players,targetHist,availability]=await Promise.all([
    sb.from("scout_match_predictions").select("match_id,kickoff_at").eq("run_id",current.id),
    sb.from("scout_match_history").select("match_id,match_status,fantasy_closure,source_updated_at").eq("season","2026-27").eq("gameweek",gw),
    sb.from("scout_player_weekly_points").select("player_id,match_id,minutes,points,base_points,bonus_points,is_final,source_kind,source_updated_at").eq("gameweek",gw),
    sb.from("scout_team_season_stats").select("team_id,source_updated_at").eq("through_gameweek",gw),
    sb.from("scout_player_season_stats").select("player_id,updated_at").eq("season","2026-27").eq("through_gameweek",gw),
    sb.from("scout_players").select("id,team_id,updated_at").eq("active",true),
    sb.from("scout_match_history").select("match_id,home_team_id,away_team_id,kickoff_at,source_updated_at").eq("season","2026-27").eq("gameweek",target),
    sb.from("scout_availability").select("player_id,checked_at,detail_source_updated_at").eq("run_id",current.id)
  ])
  for(const q of [preds,hist,weekly,teamStats,playerStats,players,targetHist,availability])if(q.error)throw q.error
  const firstKickoff=(preds.data||[]).map((m:any)=>String(m.kickoff_at||"")).filter(Boolean).sort()[0]||null
  const fixtureCount=(preds.data||[]).length
  const closed=(hist.data||[]).filter((m:any)=>m.match_status==="Bitti"&&m.fantasy_closure==="KAPANDI").length
  const finalRows=(weekly.data||[]).filter((w:any)=>w.is_final)
  const finalMatches=new Set(finalRows.map((w:any)=>String(w.match_id))).size
  const activeIds=new Set((players.data||[]).map((p:any)=>Number(p.id)))
  // Finalization MUST cover every registered active player including reserves
  // who did not play. MH7 had exactly one sourced final row per 456 players.
  // One fabricated final point in each fixture can no longer advance MH9.
  const finalActiveRows=finalRows.filter((w:any)=>activeIds.has(Number(w.player_id)))
  const finalActiveIds=new Set(finalActiveRows.map((w:any)=>Number(w.player_id)))
  // Distinct source lineage: MH8 owner-approved computed actuals remain
  // labelled independently_calculated_source_events (not TFF official exports).
  const validFinalRows=finalActiveRows.every((w:any)=>validFinalWeeklyPlayerRow(gw,w))
  const finalByMatch=new Map<string,Set<number>>()
  for(const row of finalActiveRows){
    const id=String(row.match_id)
    if(!finalByMatch.has(id))finalByMatch.set(id,new Set())
    finalByMatch.get(id)!.add(Number(row.player_id))
  }
  const mh14AuditedSource=gw!==14 || !finalActiveRows.some((w:any)=>w.source_kind===MH14_INDEPENDENT_SOURCE) ||
    (finalActiveRows.every((w:any)=>w.source_kind===MH14_INDEPENDENT_SOURCE) &&
     finalActiveRows.filter((w:any)=>Number(w.minutes)>0).length===273 &&
     finalActiveRows.reduce((n:number,w:any)=>n+Number(w.points),0)===750 &&
     finalActiveRows.reduce((n:number,w:any)=>n+Number(w.bonus_points),0)===90);
  const finalizedPlayerCoverage=validFinalRows&&mh14AuditedSource&&
    finalActiveIds.size===activeIds.size&&
    finalActiveRows.length===activeIds.size&&
    [...finalByMatch.values()].every(ids=>ids.size>=22)&&
    finalByMatch.size===fixtureCount
  const playerStatActive=(playerStats.data||[]).filter((x:any)=>activeIds.has(Number(x.player_id))).length
  const targetTeams=new Set((targetHist.data||[]).flatMap((m:any)=>[Number(m.home_team_id),Number(m.away_team_id)]))
  const completeCurrent=fixtureCount>0&&closed===fixtureCount&&finalMatches===fixtureCount&&
    finalizedPlayerCoverage&&
    (teamStats.data||[]).length===18&&playerStatActive===activeIds.size
  const targetReady=(targetHist.data||[]).length>0&&targetTeams.size===18
  return {
    current_gameweek:gw,target_gameweek:target,current_run_id:current.id,first_kickoff_at:firstKickoff,current_started:Number.isFinite(Date.parse(firstKickoff||""))&&Date.now()>=Date.parse(firstKickoff||""),
    fixture_count:fixtureCount,closed_matches:closed,final_actual_matches:finalMatches,
    finalized_active_players:finalActiveIds.size,finalized_player_rows:finalActiveRows.length,
    finalized_player_coverage_pass:finalizedPlayerCoverage,
    active_players:activeIds.size,player_stats_current:playerStatActive,team_stats_current:(teamStats.data||[]).length,
    target_fixture_count:(targetHist.data||[]).length,target_team_count:targetTeams.size,
    complete_current:completeCurrent,target_ready:targetReady,ready_to_advance:completeCurrent&&targetReady,
    latest_source_at:new Date(newer(
      ...(hist.data||[]).map((x:any)=>x.source_updated_at),
      ...(weekly.data||[]).map((x:any)=>x.source_updated_at),
      ...(teamStats.data||[]).map((x:any)=>x.source_updated_at),
      ...(playerStats.data||[]).map((x:any)=>x.updated_at),
      ...(players.data||[]).map((x:any)=>x.updated_at),
      ...(availability.data||[]).map((x:any)=>x.detail_source_updated_at),
      ...(targetHist.data||[]).map((x:any)=>x.source_updated_at)
    )).toISOString()
  }
}


// A same-week refresh must not inherit stale position quotas from a prior
// simulation. Refresh from two independently verified, complete, closed XIs.
// No current/future fixture events are eligible before that fixture's kickoff.
async function fetchVerifiedTeamFormations(sb:any,targetWeek:number,players:any[],
  baseFormations:any,cutoffAt:string){
  const start=Math.max(1,targetWeek-2)
  const [evidenceQ,fixturesQ]=await Promise.all([
    sb.from("scout_match_player_evidence")
      .select("gameweek,match_id,player_id,started,verified_first_11,source_url,updated_at")
      .eq("season","2026-27").gte("gameweek",start).lt("gameweek",targetWeek)
      .eq("started",true).eq("verified_first_11",true),
    sb.from("scout_match_history")
      .select("gameweek,match_id,home_team_id,away_team_id,match_status,kickoff_at")
      .eq("season","2026-27").gte("gameweek",start).lt("gameweek",targetWeek)
  ])
  if(evidenceQ.error)throw evidenceQ.error
  if(fixturesQ.error)throw fixturesQ.error
  if((evidenceQ.data||[]).length>=1000)
    throw new Error("VERIFIED_LINEUP_EVIDENCE_PAGINATION_REQUIRED")
  return verifiedLineupFormations({
    targetWeek,cutoffAt,players,evidence:evidenceQ.data||[],
    matches:fixturesQ.data||[],baseFormations:baseFormations||{}
  })
}

async function prepare(sb:any,current:any,status:any,body:any={}){
  const preview=body.preview===true
  if(!status.ready_to_advance&&(!preview||!status.target_ready||!body.previewFingerprint))throw new Error("SOURCE_NOT_READY")
  const target=Number(status.target_gameweek)
  const statsWeek=preview?Number(body.statsWeek):Number(current.gameweek)
  const modelVersion=nextWeeklyModel(current,target)
  const goalConfigQ=await sb.from("scout_goal_distribution_config")
    .select("version,alpha_used,gate_benchmark").eq("active",true).order("created_at",{ascending:false}).limit(1).maybeSingle()
  if(goalConfigQ.error)throw goalConfigQ.error
  const codeSha=String(body.code_sha||"").trim()||null
  const configVersion=goalConfigQ.data?.version
    ?[goalConfigQ.data.version,goalConfigQ.data.alpha_used!=null?`alpha=${goalConfigQ.data.alpha_used}`:null,goalConfigQ.data.gate_benchmark||null].filter(Boolean).join('|')
    :null
  let priorMetaQuery=sb.from("scout_replay_input_meta").select("*").eq("gameweek",Number(current.gameweek))
  if(preview&&status.first_kickoff_at)priorMetaQuery=priorMetaQuery.lt("created_at",status.first_kickoff_at)
  const priorMetaQ=await priorMetaQuery.order("created_at",{ascending:false}).limit(1).maybeSingle()
  if(priorMetaQ.error)throw priorMetaQ.error
  if(!priorMetaQ.data)throw new Error("CURRENT_SIM_INPUT_META_MISSING")
  const priorBenchmark=String(priorMetaQ.data.benchmark_version)
  const baselineRevision=sourceRevision(status.latest_source_at)
  const officialQ=await officialEvidenceQuery(sb)
  if(officialQ.error)throw officialQ.error
  const latestOfficialAt=(officialQ.data||[]).reduce(
    (time:any,e:any)=>newer(time,e.source_updated_at),status.latest_source_at
  )
  const revision=preview?String(body.previewFingerprint):sourceRevision(latestOfficialAt)||baselineRevision
  const key=(preview?"weekly-preview:":"weekly-auto:")+current.id+":mh"+target+":"+revision
  const existing=await sb.from("scout_model_runs").select("*").eq("gameweek",target).eq("is_current",false)
    .ilike("notes","%"+key+"%").order("generated_at",{ascending:false}).limit(1).maybeSingle()
  if(existing.error)throw existing.error
  if(existing.data?.status==="ready"){
    const meta=await sb.from("scout_replay_input_meta").select("benchmark_version").eq("gameweek",target)
      .ilike("source_note","%"+key+"%").order("created_at",{ascending:false}).limit(1).maybeSingle()
    if(meta.error)throw meta.error
    if(meta.data){
      if(!preview)await linkLifecycle(sb,current,target,existing.data.id,String(meta.data.benchmark_version),key,status)
      return {reused:true,run_id:existing.data.id,gameweek:target,benchmark:meta.data.benchmark_version}
    }
  }

  let runId=existing.data?.id
  if(runId){
    for(const table of ["scout_squad_members","scout_squad_recommendations"]){
      // recommendation rows are cleaned by optimizer; no-op here for FK-safe reset.
      void table
    }
    for(const table of ["scout_player_projections","scout_role_signals","scout_availability","scout_match_predictions"]){
      const del=await sb.from(table).delete().eq("run_id",runId);if(del.error)throw del.error
    }
    const upd=await sb.from("scout_model_runs").update({
      status:"building",simulation_count:0,generated_at:new Date().toISOString(),
      source_updated_at:status.latest_source_at,source_cutoff:status.latest_source_at,
      code_sha:codeSha,config_version:configVersion,input_snapshot_hash:null,model_version:modelVersion
    }).eq("id",runId)
    if(upd.error)throw upd.error
  }else{
    runId=crypto.randomUUID()
    const ins=await sb.from("scout_model_runs").insert({
      id:runId,gameweek:target,
      model_version:modelVersion,
      generated_at:new Date().toISOString(),source_updated_at:status.latest_source_at,source_cutoff:status.latest_source_at,
      simulation_count:0,status:"building",is_current:false,notes:key+(preview?" • provisional next-week forecast; never promote":" • fail-closed weekly lifecycle"),
      code_sha:codeSha,config_version:configVersion
    })
    if(ins.error)throw ins.error
  }

  const benchmark=(preview?"weekly-preview-mh":"weekly-auto-mh")+target+"-"+String(current.id).slice(0,8)+"-"+revision
  for(const table of ["scout_replay_sim_accum","scout_replay_player_inputs","scout_replay_match_inputs","scout_replay_input_meta"]){
    const del=await sb.from(table).delete().eq("gameweek",target).eq("benchmark_version",benchmark)
    if(del.error)throw del.error
  }

  const [
    playersQ,rolesQ,availabilityQ,statsQ,teamStatsQ,fixturesQ,weeklyQ,priorInputsQ,teamsQ,currentProjQ,tacticalQ,teamHistoryQ,recentAttackQ,verifiedXiQ,disciplinaryQ,verifiedWindowQ
  ]=await Promise.all([
    sb.from("scout_players").select("id,full_name,team_id,position,price,primary_role,role_side,active").eq("active",true),
    sb.from("scout_role_signals").select("*").eq("run_id",current.id),
    sb.from("scout_availability").select("*").eq("run_id",current.id),
    sb.from("scout_player_season_stats").select("*").eq("season","2026-27").eq("through_gameweek",statsWeek),
    sb.from("scout_team_season_stats").select("*").eq("through_gameweek",statsWeek),
    sb.from("scout_match_history").select("*").eq("season","2026-27").eq("gameweek",target).order("kickoff_at"),
    fetchTrustedWeeklyEvidence(sb,target),
    sb.from("scout_replay_player_inputs").select("*").eq("gameweek",Number(current.gameweek)).eq("benchmark_version",priorBenchmark),
    sb.from("scout_teams").select("id,name"),
    sb.from("scout_player_projections").select("player_id,confidence,data_confidence").eq("run_id",current.id),
    sb.from("scout_player_tactical_role_observations")
      .select("player_id,team_id,gameweek,role,side,minutes,started,verified,observed_at,source_position_label")
      .eq("season","2026-27").gte("gameweek",Math.max(1,target-6)).lt("gameweek",target)
      .eq("verified",true),
    sb.from("scout_match_history").select("gameweek,match_id,kickoff_at,home_team_id,away_team_id,home_team_name,away_team_name,home_goals,away_goals,match_status,fantasy_closure")
      .eq("season","2026-27").gte("gameweek",1).lt("gameweek",target),
    fetchRecentAttackEvidence(sb,target),
    sb.from("scout_match_player_evidence")
      .select("player_id,gameweek,started,verified_first_11,minutes,source_url,updated_at")
      .eq("season","2026-27").gte("gameweek",Math.max(1,target-2)).lt("gameweek",target)
      .eq("started",true).eq("verified_first_11",true),
    sb.from("scout_verified_disciplinary_cases")
      .select("player_id,team_id,offense_gameweek,affected_gameweeks,reason,source_url")
      .eq("season","2026-27").lt("offense_gameweek",target),
    sb.from("scout_player_recent_verified_advanced_window")
      .select("player_id,from_gameweek,to_gameweek,played_games,played_minutes,xg_observed_games,xg_observed_minutes,xa_observed_games,xa_observed_minutes,xg_per90,xa_per90,source_name")
      .eq("season","2026-27").eq("to_gameweek",target-1)
  ])
  for(const q of [playersQ,rolesQ,availabilityQ,statsQ,teamStatsQ,fixturesQ,weeklyQ,priorInputsQ,teamsQ,currentProjQ,tacticalQ,teamHistoryQ,recentAttackQ,verifiedXiQ,disciplinaryQ,verifiedWindowQ])if(q.error)throw q.error
  const players=playersQ.data||[]
  if((availabilityQ.data||[]).length<players.length)throw new Error("AVAILABILITY_COVERAGE_INCOMPLETE")
  if((teamStatsQ.data||[]).length!==18)throw new Error("TEAM_STATS_INCOMPLETE")
  if(preview&&new Set((statsQ.data||[]).filter((r:any)=>players.some((p:any)=>Number(p.id)===Number(r.player_id))).map((r:any)=>Number(r.player_id))).size!==players.length)throw new Error("PREVIEW_BASELINE_PLAYER_STATS_INCOMPLETE")
  if(!(fixturesQ.data||[]).length)throw new Error("TARGET_FIXTURES_MISSING")

  const official=officialMatchEvidence(officialQ.data||[],players,disciplinaryQ.data||[],teamHistoryQ.data||[],target)
  const targetKickoff=(fixturesQ.data||[])[0]?.kickoff_at||new Date().toISOString()
  const teamKickoffs=new Map<number,string>()
  for(const match of fixturesQ.data||[]){
    for(const team of [Number(match.home_team_id),Number(match.away_team_id)]){
      if(!teamKickoffs.has(team))teamKickoffs.set(team,match.kickoff_at)
    }
  }
  const suspensionCasesByPlayer=new Map<number,any[]>()
  for(const c of disciplinaryQ.data||[]){
    const id=Number(c.player_id),list=suspensionCasesByPlayer.get(id)||[]
    list.push(c);suspensionCasesByPlayer.set(id,list)
  }
  const suspensionStartEvidence=await fetchSuspensionStartEvidence(sb,disciplinaryQ.data||[],target)
  const roleMap=new Map((rolesQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const avMap=new Map((availabilityQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const statsMap=new Map((statsQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const verifiedWindowMap=new Map((verifiedWindowQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const teamStats=new Map((teamStatsQ.data||[]).map((x:any)=>[Number(x.team_id),x]))
  const priorMap=new Map((priorInputsQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const teamNames=new Map((teamsQ.data||[]).map((x:any)=>[Number(x.id),x.name]))
  const projMap=new Map((currentProjQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const tacticalEvidence=new Map<number,any[]>()
  for(const obs of tacticalQ.data||[]){
    const id=Number(obs.player_id)
    if(!tacticalEvidence.has(id))tacticalEvidence.set(id,[])
    tacticalEvidence.get(id)!.push(obs)
  }
  const verifiedXiEvidence=new Map<number,any[]>()
  for(const xi of verifiedXiQ.data||[]){
    const id=Number(xi.player_id)
    if(!verifiedXiEvidence.has(id))verifiedXiEvidence.set(id,[])
    verifiedXiEvidence.get(id)!.push(xi)
  }
  const recentAdvanced=groupRecentAttack(recentAttackQ.data?.advanced||[])
  const recentVerified=groupRecentAttack(recentAttackQ.data?.verified||[])
  const previewRows=preview?previewMatchEvidence({players,matches:teamHistoryQ.data||[],observations:body.previewObservations||[],finalRows:weeklyQ.data||[],week:Number(current.gameweek)}):[]
  const previewPlayerMap=new Map<number,any>(previewRows.map((x:any)=>[Number(x.player_id),x]))
  const previewHealthMap=new Map<number,any>((body.previewHealth||[]).map((x:any)=>[Number(x.player_id),x]))
  const recent=new Map<number,any[]>()
  for(const w of [...previewRows,...(weeklyQ.data||[])]){
    const id=Number(w.player_id);if(!recent.has(id))recent.set(id,[]);recent.get(id)!.push(w)
  }
  const teamFixtures=new Map<number,any[]>()
  const targetSuspensionFixtures=new Map<number,string>()
  const matchInputs:any[]=[],matchPredictions:any[]=[]
  for(const fx of fixturesQ.data||[]){
    const hs=teamStats.get(Number(fx.home_team_id)),as=teamStats.get(Number(fx.away_team_id))
    if(!hs||!as)throw new Error("TEAM_STATS_MISSING_FOR_FIXTURE_"+fx.match_id)
    const baselineHome=matchupLambda(hs,as,true),baselineAway=matchupLambda(as,hs,false)
    const teamForm=applyTeamMatchForm({
      baselineHome,baselineAway,homeTeamId:Number(fx.home_team_id),
      awayTeamId:Number(fx.away_team_id),gameweek:target,matches:teamHistoryQ.data||[]
    })
    const elo=teamEloMatchFactor({
      homeId:Number(fx.home_team_id),awayId:Number(fx.away_team_id),history:teamHistoryQ.data||[],
      targetWeek:target,cutoffAt:targetKickoff,
      homeLambda:teamForm.homeLambda,awayLambda:teamForm.awayLambda
    })
    if(target>=12&&!elo.applied)throw new Error("SOURCE_VERIFIED_TEAM_ELO_MISSING_"+fx.match_id)
    const hl=elo.homeLambda,al=elo.awayLambda,prob=matchPrediction(hl,al)
    matchInputs.push({
      gameweek:target,benchmark_version:benchmark,match_id:Number(fx.match_id),
      home_team_id:Number(fx.home_team_id),away_team_id:Number(fx.away_team_id),
      home_lambda:hl,away_lambda:al,source_note:key+" • team xG/xGA + observed finishing/conceding blend"+
        (teamForm.applied?" • verified-team-form-v2":"")+
        (elo.applied?" • "+TEAM_ELO_POLICY+" shift="+elo.shift.toFixed(5):"")
    })
    matchPredictions.push({
      run_id:runId,match_id:Number(fx.match_id),gameweek:target,kickoff_at:fx.kickoff_at,
      home_team_id:Number(fx.home_team_id),away_team_id:Number(fx.away_team_id),
      home_xg:hl,away_xg:al,...prob,method:"weekly-auto-v1",
      model_note:preview?"Ön tahmin: son kesinleşen sezon verisi ve biten maçların sonuçları kullanıldı.":"Geçen hafta kapanışından sonra güncel takım xG/xGA ve gerçekleşen bitiricilik/savunma profiliyle üretildi."
    })
    // A suspension source row is sourced against the *current* week.
    // Preserve the ban, but display the candidate week's actual opponent.
    const localDateParts=new Intl.DateTimeFormat("en-GB",{
      timeZone:"Europe/Istanbul",day:"2-digit",month:"2-digit",year:"numeric"
    }).formatToParts(new Date(fx.kickoff_at))
    const part=(key:string)=>localDateParts.find((p:any)=>p.type===key)?.value||""
    const localDate=part("day")+"."+part("month")+"."+part("year")
    const fixtureLabel=localDate+" • "+
      (teamNames.get(Number(fx.home_team_id))||"—")+" - "+
      (teamNames.get(Number(fx.away_team_id))||"—")
    // If a future double gameweek has two matches, the earliest fixture is
    // the one a one-match suspension applies to.
    if(!targetSuspensionFixtures.has(Number(fx.home_team_id)))
      targetSuspensionFixtures.set(Number(fx.home_team_id),fixtureLabel)
    if(!targetSuspensionFixtures.has(Number(fx.away_team_id)))
      targetSuspensionFixtures.set(Number(fx.away_team_id),fixtureLabel)

    const h={opponent:teamNames.get(Number(fx.away_team_id))||"—",venue:"HOME"}
    const a={opponent:teamNames.get(Number(fx.home_team_id))||"—",venue:"AWAY"}
    teamFixtures.set(Number(fx.home_team_id),[...(teamFixtures.get(Number(fx.home_team_id))||[]),h])
    teamFixtures.set(Number(fx.away_team_id),[...(teamFixtures.get(Number(fx.away_team_id))||[]),a])
  }

  const inputRows:any[]=[],projectionRows:any[]=[],availabilityRows:any[]=[]
  const minuteBalanceEvidence=await fetchMinuteBalanceEvidence(sb,target,new Date(Math.min(Date.now(),Date.parse(targetKickoff))).toISOString(),teamHistoryQ.data||[])
  const roleDraft:any[]=[]
  const weightsByTeam=new Map<number,{id:number,goal:number,assist:number,available:number}[]>()
  for(const p of players){
    const id=Number(p.id),prior=priorMap.get(id)||{},s=statsMap.get(id)||{},r=roleMap.get(id)||{},storedAv=avMap.get(id)
    if(!storedAv)throw new Error("AVAILABILITY_MISSING_"+id)
    const cases=(suspensionCasesByPlayer.get(id)||[]).filter(c=>Number(c.team_id)===Number(p.team_id))
    const scoped=scopeVerifiedBan({availability:storedAv,cases,gameweek:target,teamId:p.team_id,fixtureLabel:targetSuspensionFixtures.get(Number(p.team_id))||null})
    const av=preview?scopedPreviewAvailability(scoped,cases,target,teamKickoffs.get(Number(p.team_id))||targetKickoff,(Number((previewHealthMap.get(id) as any)?.team_id)===Number(p.team_id)?previewHealthMap.get(id):null)):scoped
    const minuteHistory=recent.get(id)||[]
    const rows=minuteHistory.slice(0,5) // retain calibrated role/attack lookback
    const verifiedStarts=verifiedXiEvidence.get(id)||[]
    // Independently calculated MH8 0-minute entries can mean "not in
    // source", not verified DNP. Never teach role/bench probabilities
    // that they are real zero-minute appearances.
    const roleRows=roleRowsWithoutVerifiedBans(minuteHistory,suspensionCasesByPlayer.get(id)||[],p.team_id,target,teamKickoffs.get(Number(p.team_id))||targetKickoff).slice(0,5)
    const trustedRows=roleRows.filter(x=>trustedMinute(x)!==null)
    const durationProfile=starterDurationProfile({
      position:p.position,seasonStarts:s.starts,weekly:minuteHistory,
      verified:[...verifiedStarts.map(z=>({...z,verified:true,observed_at:z.updated_at})),...(tacticalEvidence.get(id)||[])],targetWeek:target,
      cutoffAt:teamKickoffs.get(Number(p.team_id))||targetKickoff
    })
    let durations=durationProfile.durations
    let durationWeights=durationProfile.duration_weights
    const recentMinuteRate=trustedRows.length?clamp(0,1,avg(trustedRows.slice(0,3).map(x=>n(x.minutes)/90))):n(prior.role_probability,n(r.predicted_xi_probability,.5))
    let roleProb=clamp(.01,.995,.65*n(r.predicted_xi_probability,n(prior.role_probability,.5))+.35*recentMinuteRate)
    // Existing minute weighting already gives recent games credit. Add only
    // a small residual uplift for a *sustained*, independently evidenced rise.
    const momentum=risingMinutesMomentum(roleRows,target,n(av.availability_probability,1))
    if(momentum.rising)roleProb=clamp(.01,.995,roleProb+momentum.role_uplift)
    // Sourced 60+ minutes in the immediately prior week are stronger lineup
    // evidence than a stale season-average role. Keep correction bounded;
    // a new official demotion/rotation signal below still takes precedence.
    const recentStarter=stabilizeVerifiedStarter({
      baseline:roleProb,weekly:rows,targetWeek:target,
      cutoffAt:teamKickoffs.get(Number(p.team_id))||targetKickoff,
      availability:n(av.availability_probability,1)
    })
    if(recentStarter.applied)roleProb=recentStarter.role
    const regularStarter=regularStarterReliability({
      baseline:roleProb,seasonStarts:s.starts,matchesPlayed:s.matches_played,
      weekly:minuteHistory,verified:verifiedStarts,tactical:tacticalEvidence.get(id)||[],teamId:p.team_id,targetWeek:target,
      cutoffAt:teamKickoffs.get(Number(p.team_id))||targetKickoff,
      availability:n(av.availability_probability,1)
    })
    if(regularStarter.applied)roleProb=regularStarter.role
    const sustainedStarter=sustainedStarterContinuity({
      baseline:roleProb,position:p.position,weekly:minuteHistory,
      targetWeek:target,cutoffAt:teamKickoffs.get(Number(p.team_id))||targetKickoff,
      availability:n(av.availability_probability,1)
    })
    if(sustainedStarter.applied)roleProb=sustainedStarter.role
    // Suspended 0-minute fixtures must not be mistaken for rotation.
    // Restore sourced PRE-ban regular-start role only after the TFF ban ends.
    const banReturn=restoreVerifiedSuspensionReturn({
      baseline:roleProb,targetWeek:target,availability:n(av.availability_probability,1),
      seasonStarts:s.starts,matchesPlayed:s.matches_played,
      cases:suspensionCasesByPlayer.get(id)||[],weekly:minuteHistory,
      tactical:[...(tacticalEvidence.get(id)||[]),...(suspensionStartEvidence.get(id)||[])],teamId:p.team_id,
      cutoffAt:teamKickoffs.get(Number(p.team_id))||targetKickoff
    })
    if(banReturn.applied)roleProb=banReturn.role
    const event=official.latest.get(id)
    const officialShift=applyOfficialMinutesEvidence({
      baseline:roleProb,durations,durationWeights,
      fixtureKickoff:teamKickoffs.get(Number(p.team_id))||targetKickoff,
      evidence:event,sameSlotStarter:event?official.directCompetitor(p,event):false,
      banRelated:official.banRelated(p,event),
      availability:n(av.availability_probability,1)
    })
    if(officialShift.applied){
      roleProb=officialShift.role;durations=officialShift.durations
      durationWeights=officialShift.duration_weights
    }
    const minuteBalance=seasonRecentMinuteBalance({role:roleProb,bench:n(prior.bench_weight,1),history:minuteBalanceEvidence.get(id)||[],teamId:p.team_id,targetWeek:target,availability:n(av.availability_probability,1),protectedRole:officialShift.applied||banReturn.applied})
    roleProb=minuteBalance.role
    const tactical=currentTacticalRole({
      baseRole:p.primary_role,baseSide:p.role_side,evidence:tacticalEvidence.get(id)||[],targetWeek:target,
      teamId:p.team_id,cutoffAt:teamKickoffs.get(Number(p.team_id))||targetKickoff
    })
    const minutes=Math.max(0,n(s.minutes))
    const priorRates=(prior.rates||[]).map(Number)
    const covered=alignAttackSourceWindow({stats:s,weekly:rows,targetWeek:target})
    // Explicit event/action completeness through MH11; xG/xA source
    // windows remain separate and their historic totals are NOT relabeled.
    const actionsAligned=minutes>=270&&
      Number(s.advanced_actions_through_gameweek)===Number(s.through_gameweek)&&
      Number(s.advanced_actions_verified_appearances)===Number(s.advanced_actions_played_appearances)
    const keysObserved=actionsAligned&&
      !String(s.advanced_actions_source||"").includes("keypasses missing")
    const xg90=covered.aligned&&covered.xgPer90!==null?covered.xgPer90:per90(s.xg_total,minutes,n(priorRates[0]))
    const provisional=preview&&statsWeek<Number(current.gameweek)?previewPlayerMap.get(id):null
    // Add only explicitly observed match event metrics, not missing-as-zero exposure.
    const observedRate=(field:string,fallback:number)=>provisional?.[field]!=null
      ?per90(n(s[field])+n(provisional[field]),minutes+n(provisional.minutes),fallback)
      :per90(s[field],minutes,fallback)
    const g90=observedRate("goals",n(priorRates[1]))
    const a90=observedRate("assists",n(priorRates[2]))
    const xaRaw=firstRecordedRate(s.xa_per90,s.xa_model_per90,prior.effective_xa_per90,priorRates[3])
    const xaReconcile=reconcileDefenderXa(s,p,rows.find(x=>Number(x.gameweek)===target-1),xaRaw)
    const xa90=covered.aligned&&covered.xaPer90!==null?covered.xaPer90:xaReconcile.rate
    const yc90=observedRate("yellow_cards",n(priorRates[4]))
    const rc90=observedRate("red_cards",n(priorRates[5]))
    const saves90=observedRate("saves",n(priorRates[6]))
    const shots90=per90(s.shots,minutes,n(priorRates[10]))
    const sot90=per90(s.shots_on_target,minutes,n(priorRates[11]))
    const calibrated=calibrateAttackRates({
      position:p.position,role:tactical.role,seasonMinutes:actionsAligned?minutes:covered.aligned?covered.coveredMinutes:minutes,
      seasonWeek:s.through_gameweek==null?null:Number(s.through_gameweek),
      advancedWeek:s.advanced_through_gameweek==null?null:Number(s.advanced_through_gameweek),
      shots:s.shots==null?null:Number(s.shots),keyPasses:s.key_passes==null?null:Number(s.key_passes),
      xgPer90:xg90,goalsPer90:g90,xaPer90:xa90,assistsPer90:a90,
      hasSourcedXg:s.xg_total!=null
    })
    const trustedAdvanced=actionsAligned||Number(s.advanced_through_gameweek)>=target-2
    const form=recentAttackForm({
      position:p.position,targetWeek:target,cutoffAt:targetKickoff,weekly:rows,
      advanced:recentAdvanced.get(id)||[],verified:recentVerified.get(id)||[],
      seasonShotsPer90:actionsAligned?shots90:covered.aligned?covered.shotsPer90:trustedAdvanced?shots90:null,
      seasonKeyPassesPer90:keysObserved&&minutes>0&&s.key_passes!=null
        ?90*n(s.key_passes)/minutes
        :actionsAligned?null:covered.aligned?covered.keyPassesPer90:
          trustedAdvanced&&minutes>0&&s.key_passes!=null?90*n(s.key_passes)/minutes:null,
      xgPer90:calibrated.xgPer90,xaPer90:calibrated.xaPer90
    })
    // New evidence channels are explicitly missing (-1) unless a complete,
    // same-gameweek season stats window exists. Never misread absent
    // provider actions as verified zero opportunities.
    const opportunityAligned=actionsAligned||
      (minutes>=270&&s.advanced_through_gameweek!=null&&
      s.through_gameweek!=null&&Number(s.advanced_through_gameweek)===Number(s.through_gameweek))
    const keyPass90=opportunityAligned&&(!actionsAligned||keysObserved)&&s.key_passes!=null
      ?90*n(s.key_passes)/minutes:-1
    const trustedShots90=opportunityAligned&&s.shots!=null?90*n(s.shots)/minutes:-1
    const attackForm=form.applied?form:laggedVerifiedAttackForm({
      position:p.position,targetWeek:target,cutoffAt:targetKickoff,weekly:rows,
      verified:recentVerified.get(id)||[],xgPer90:form.xgPer90,xaPer90:form.xaPer90
    })
    const recentSourceRates=blendRecentVerifiedAttackRates({
      xgPer90:attackForm.xgPer90,xaPer90:attackForm.xaPer90,
      window:verifiedWindowMap.get(id),targetWeek:target
    })
    const rates=[recentSourceRates.xgPer90,calibrated.goalsPer90,a90,recentSourceRates.xaPer90,
      yc90,rc90,saves90,n(priorRates[7]),n(priorRates[8]),n(priorRates[9]),shots90,sot90,
      keyPass90,trustedShots90]
    const attackNote=freezeAttack(rates,p.position,target,targetKickoff,minuteHistory,recentAdvanced.get(id),recentVerified.get(id))
    const availability=clamp(0,1,n(av.availability_probability,1))
    inputRows.push({
      gameweek:target,benchmark_version:benchmark,player_id:id,player_name:p.full_name,club_id:Number(p.team_id),
      position:p.position,price:n(p.price),availability,role_probability:roleProb,
      bench_weight:minuteBalance.bench,durations,duration_weights:durationWeights,rates,
      data_confidence:prior.data_confidence||projMap.get(id)?.confidence||"medium",
      has_individual_prior:Boolean(prior.has_individual_prior),
      source_note:key+attackNote+" • "+MINUTE_BALANCE_POLICY+" "+minuteBalance.reason+" • starter-duration-source-gated-v2 "+durationProfile.reason+" • starter-duration-long-window-v3 • starter-duration-single-short-shrink-v4 • sustained-starter-policy-v1"+(regularStarter.applied?" • season-starter-reliability-v1 +"+regularStarter.delta.toFixed(4):"")+(sustainedStarter.applied?" • sustained-starter-continuity-v1 +"+sustainedStarter.delta.toFixed(4):"")+(banReturn.applied?" • verified-suspension-return-v1 +"+banReturn.delta.toFixed(4):"")+(calibrated.applied?" • role-aware-attack-v1":"")+(form.applied?" • recent-attack-form-v2":"")+(attackForm.applied&&!form.applied?" • lagged-verified-form-v1":"")+(covered.aligned&&covered.advancedWeek<target-1?" • source-window-attack-v1":"")+(recentSourceRates.usedXg||recentSourceRates.usedXa?(target===12?" • recent-mh8-11-fotmob-window-v1":` • recent-mh${target-4}-${target-1}-fotmob-window-v1`):"")+(tactical.reason==="multi_match_verified_lineup"?" • tactical-role-evidence-v1 "+tactical.role+":"+String(tactical.side||"unknown"):"")+(momentum.rising?" • momentum-v1 +"+momentum.role_uplift:"")+(recentStarter.applied?" • verified-recent-starter-v1 +"+recentStarter.delta.toFixed(4):"")+(xaReconcile.adjusted?" • defender-xa-source-window-v1 "+xaReconcile.source_minutes+"dk":"")+(officialShift.applied?" • resmî maç: "+event.match_ref:""),
      sub_role:tactical.role||prior.sub_role||null,role_side:tactical.side||prior.role_side||null,
      effective_xa_per90:attackForm.xaPer90
    })
    const fx=teamFixtures.get(Number(p.team_id))||[]
    projectionRows.push({
      run_id:runId,player_id:id,opponent_name:fx.map(x=>x.opponent).join(" + ")||"—",
      venue:fx[0]?.venue||"HOME",xi_probability:0,appearance_probability:0,over60_probability:0,x_minutes:0,
      core_xfp:0,x_bonus:0,xfp:0,p25:0,p75:0,p90:0,six_plus_probability:0,
      value_score:0,data_confidence:prior.data_confidence||"medium",role_note:null,
      expected_goals:0,expected_assists:0,mc_standard_error:0,
      availability_source:preview?"weekly-preview":"weekly-lifecycle",availability_probability:availability,
      top25_score:null,top25_rank:null,top25_model_version:null,confidence:projMap.get(id)?.confidence||"medium"
    })
    const {last2Min,prev2Min,last2Xi,prev2Xi,trend:d}=roleTrendFromWeeklyEvidence(roleRows,target)
    const signal=officialShift.applied&&event.started&&Number(event.minutes)>=75
      ?"RESMÎ MAÇTA İLK 11":officialShift.applied&&event.squad_status==="unused"
      ?"RESMÎ MAÇTA YEDEK":banReturn.applied?"CEZADAN DÖNÜŞ":momentum.rising?momentum.signal:d!==null&&d>.20?"ROL YÜKSELİYOR":d!==null&&d<-.20?"ROL DÜŞÜYOR":"BELİRGİN DEĞİŞİM YOK"
    const {goal:goalWeight,assist:assistWeight}=credibleAttackWeights(
      p.position,tactical.role,rates)
    roleDraft.push({run_id:runId,player_id:id,last2_xi_probability:last2Xi,previous2_xi_probability:prev2Xi,last2_minutes:last2Min,previous2_minutes:prev2Min,signal,predicted_xi_probability:roleProb,x_minutes:0,availability_probability:availability,goalWeight,assistWeight,team_id:Number(p.team_id)})
    if(!weightsByTeam.has(Number(p.team_id)))weightsByTeam.set(Number(p.team_id),[])
    weightsByTeam.get(Number(p.team_id))!.push({id,goal:goalWeight,assist:assistWeight,available:availability})
    const {run_id:_,...copy}=av
    availabilityRows.push({
      ...copy,run_id:runId,
      ...(av.availability_type==="suspensions"
        ? {suspension_fixture:targetSuspensionFixtures.get(Number(p.team_id))||null}
        : {}),
    })
  }
  const roleRows=roleDraft.map(x=>{
    const peers=(weightsByTeam.get(x.team_id)||[]).filter(z=>z.available>0)
    const goalSum=peers.reduce((s,z)=>s+z.goal,0)||1,assistSum=peers.reduce((s,z)=>s+z.assist,0)||1
    const me=peers.find(z=>z.id===x.player_id)
    const {goalWeight,assistWeight,team_id,...row}=x
    return {...row,team_goal_share:me?me.goal/goalSum:0,team_assist_share:me?me.assist/assistSum:0}
  })

  const preparationQA=auditMatchAllocation({
    gameweek:target,fixtures:fixturesQ.data||[],matchInputs,
    expectedIds:new Set((playersQ.data||[]).map((p:any)=>Number(p.id))),playerInputs:inputRows,roleShares:roleRows
  })
  if(!preparationQA.pass)throw new Error("TEAM_PLAYER_PREP_QA_FAILED: "+preparationQA.failures.join(","))
  const keeperShotQ=await sb.from("scout_team_tactical_profiles")
    .select("team_id,through_gameweek,matches_played,shots_on_target_per_match,source_updated_at")
    .eq("season","2026-27").gte("through_gameweek",Math.max(1,target-6))
    .lt("through_gameweek",target);
  if(keeperShotQ.error)throw keeperShotQ.error
  const keeperShotEvidence=freezeKeeperSot(keeperShotQ.data||[],{
    gameweek:target,firstKickoff:targetKickoff
  });
  const verifiedFormations=await fetchVerifiedTeamFormations(sb,target,players,
    priorMetaQ.data.team_formations,targetKickoff)
  const meta={
    gameweek:target,benchmark_version:benchmark,
    temperature:n(priorMetaQ.data.temperature,1.7),assist_fraction:n(priorMetaQ.data.assist_fraction,.67),
    own_goal_fraction:n(priorMetaQ.data.own_goal_fraction,.031),simulation_seed:2026000000+target*1000,
    source_note:key+(preview?" • provisional; final baseline MH"+statsWeek+" + completed fixture evidence":" • generated from closed MH"+current.gameweek),
    formations:priorMetaQ.data.formations,team_formations:verifiedFormations.formations,
    lineup_factors:{...releaseFactors(priorMetaQ.data.lineup_factors),goalkeeper_sot_v1:keeperShotEvidence,adaptive_lineup_temperature_v1:true,
      verified_formations_v1:verifiedFormations.changed_teams,
      verified_formation_scenarios_v1:verifiedFormations.scenarios}
  }
  for(const [table,rows] of [
    ["scout_replay_input_meta",[meta]],["scout_replay_match_inputs",matchInputs],
    ["scout_replay_player_inputs",inputRows],["scout_match_predictions",matchPredictions],
    ["scout_availability",availabilityRows],["scout_player_projections",projectionRows],
    ["scout_role_signals",roleRows]
  ] as any[]){
    const ins=await sb.from(table).insert(rows)
    if(ins.error)throw new Error(table+": "+ins.error.message)
  }
  const inputHash=await snapshotHash({
    gameweek:target,benchmark,
    players:inputRows.map((x:any)=>[x.player_id,x.club_id,x.position,x.price,x.availability,x.role_probability,x.bench_weight,x.durations,x.duration_weights,x.rates,x.sub_role,x.role_side]),
    matches:matchInputs.map((x:any)=>[x.match_id,x.home_team_id,x.away_team_id,x.home_lambda,x.away_lambda]),
    goalkeeper_sot_v1:keeperShotEvidence,adaptive_lineup_temperature_v1:true
  })
  const metaUpdate=await sb.from("scout_model_runs").update({
    input_snapshot_hash:inputHash,source_cutoff:status.latest_source_at,code_sha:codeSha,config_version:configVersion
  }).eq("id",runId)
  if(metaUpdate.error)throw metaUpdate.error
  if(!preview)await linkLifecycle(sb,current,target,runId,benchmark,key,status)
  return {reused:false,run_id:runId,gameweek:target,benchmark,players:inputRows.length,matches:matchInputs.length,key}
}


// Explicit, source-backed MH10 live experiment. The cohort is pinned to a
// preserved pre-experiment baseline run; never use a newly-calibrated parent's
// xFP as its own selection criterion (oscillation/feedback leakage).
async function loadCurrentForwardFeedback(sb:any,gameweek:number){
  if(gameweek!==10)return null
  const cfgQ=await sb.from("scout_learning_log")
    .select("id,after_gameweek,status,component,notes")
    .eq("component","Aktif FOR Tahmin Geri Beslemesi")
    .eq("after_gameweek",9).order("id",{ascending:false}).limit(1).maybeSingle()
  if(cfgQ.error)throw cfgQ.error
  if(!cfgQ.data)throw new Error("MH10_FORWARD_FEEDBACK_CONFIG_MISSING")
  const cfg=parseForwardExperiment(cfgQ.data,gameweek)
  if(!cfg)throw new Error("MH10_FORWARD_FEEDBACK_NOT_APPROVED")
  const [runQ,baselineQ,forwardsQ,weeksQ,fixturesQ]=await Promise.all([
    sb.from("scout_model_runs").select("id,gameweek,status,is_current").eq("id",cfg.baselineRunId).single(),
    sb.from("scout_player_projections").select("player_id,xfp,x_minutes").eq("run_id",cfg.baselineRunId),
    sb.from("scout_players").select("id").eq("position","FWD"),
    sb.from("scout_backtest_weeks").select("gameweek,status,prediction_mode,snapshot_at,prediction_count,actual_count")
      .in("gameweek",[7,8,9]),
    sb.from("scout_match_history").select("gameweek,kickoff_at").eq("season","2026-27")
      .in("gameweek",[7,8,9])
  ])
  for(const q of [runQ,baselineQ,forwardsQ,weeksQ,fixturesQ])if(q.error)throw q.error
  if(runQ.data?.gameweek!==gameweek||runQ.data?.status!=="ready"||
    !(baselineQ.data||[]).length)throw new Error("MH10_FORWARD_FEEDBACK_BASELINE_MISSING")
  const fwdIds=(forwardsQ.data||[]).map((x:any)=>Number(x.id))
  if(!fwdIds.length)throw new Error("MH10_FORWARD_LEARNING_FWD_POOL_EMPTY")
  const [forecastsQ,actualsQ]=await Promise.all([
    sb.from("scout_backtest_players").select(
      "gameweek,player_id,prediction_mode,predicted_xfp,predicted_minutes,actual_points,actual_minutes")
      .in("gameweek",[7,8,9]).in("player_id",fwdIds).eq("prediction_mode","live_frozen"),
    sb.from("scout_player_weekly_points").select(
      "gameweek,player_id,minutes,points,source_kind,is_final")
      .in("gameweek",[7,8,9]).in("player_id",fwdIds).eq("is_final",true)
  ])
  if(forecastsQ.error)throw forecastsQ.error
  if(actualsQ.error)throw actualsQ.error
  const evaluation=verifyForwardHistory({
    weeks:weeksQ.data||[],fixtures:fixturesQ.data||[],
    forecasts:forecastsQ.data||[],actuals:actualsQ.data||[]
  })
  if(!evaluation.pass)throw new Error("FORWARD_FEEDBACK_HOLDOUT_GATE_FAILED: "+JSON.stringify(evaluation))
  const reference=new Map((baselineQ.data||[])
    .map((x:any)=>[Number(x.player_id),x]))
  const forwardIdSet=new Set(fwdIds)
  const selected=[...reference.values()].filter((x:any)=>
    forwardIdSet.has(Number(x.player_id))&&
    forwardFeedbackRate("FWD",x.xfp,x.x_minutes,true)<1)
  if(selected.length<3)throw new Error("MH10_FORWARD_FEEDBACK_COHORT_TOO_SMALL")
  return {reference,config:cfg,validation:evaluation,selected: selected.length}
}

async function boundReleasePlan(sb:any,gw:number,runId:string,benchmark:string,inputs:any[]){
  const q=await sb.from("scout_replay_input_meta").select("lineup_factors")
    .eq("gameweek",jointWeek).eq("benchmark_version",jointAnchorBenchmark).single()
  if(q.error)throw q.error
  return rebindJointPlan(q.data?.lineup_factors?.[jointMetaKey],{gameweek:gw,runId,benchmark,players:inputs})
}


// Provisional next-week forecast: use final canonical season aggregates, plus
// independently completed-match evidence. No official actual or backtest write.
async function prepareNextPreview(sb:any,current:any,status:any,body:any,policy:any){
  const gw=Number(current.gameweek),target=gw+1
  if(!policy.buildPreview||Number(status.target_fixture_count)!==9)return {refresh_required:false,reason:"PREVIEW_FIXTURES_OR_START_NOT_READY"}
  const statsWeek=Number(status.player_stats_current)===Number(status.active_players)&&Number(status.team_stats_current)===18?gw:gw-1
  const [av,obs,hist,fix,cases,health,players,ps,ts,roles,external,tactical,window,config]=await Promise.all([
    sb.from("scout_availability").select("player_id,availability_type,availability_probability,canonical_reason,expected_return_date,suspension_end,suspension_fixture").eq("run_id",current.id),
    sb.from("scout_highlightly_player_matches").select("player_id,team_id,match_id,minutes,goals,assists,saves,yellow_cards,red_cards,observed_at").eq("season","2026-27").eq("gameweek",gw).not("player_id","is",null),
    sb.from("scout_match_history").select("match_id,gameweek,match_status,home_goals,away_goals,kickoff_at").eq("season","2026-27").eq("gameweek",gw),
    sb.from("scout_match_history").select("match_id,home_team_id,away_team_id,kickoff_at").eq("season","2026-27").eq("gameweek",target),
    sb.from("scout_verified_disciplinary_cases").select("player_id,team_id,offense_gameweek,affected_gameweeks,reason,source_url").eq("season","2026-27").lt("offense_gameweek",target),
    sb.from("scout_verified_health_observations").select("player_id,team_id,availability_type,availability_probability,reason,source_url").eq("season","2026-27").lte("first_gameweek",target).gte("last_gameweek",target),
    sb.from("scout_players").select("id,team_id,position,price,primary_role,role_side").eq("active",true),
    sb.from("scout_player_season_stats").select("player_id,minutes,starts,goals,assists,xg_total,xa_total,xa_per90,shots,key_passes,yellow_cards,red_cards,saves").eq("season","2026-27").eq("through_gameweek",statsWeek),
    sb.from("scout_team_season_stats").select("team_id,matches_played,goals_for,goals_against,xg_per_match,xga_per_match").eq("through_gameweek",statsWeek),
    sb.from("scout_role_signals").select("player_id,predicted_xi_probability,last2_minutes,previous2_minutes").eq("run_id",current.id),
    officialEvidenceQuery(sb),
    sb.from("scout_player_tactical_role_observations").select("player_id,team_id,gameweek,role,side,started,minutes").eq("season","2026-27").eq("gameweek",gw).eq("verified",true),
    sb.from("scout_player_recent_verified_advanced_window").select("player_id,from_gameweek,to_gameweek,xg_per90,xa_per90,xg_observed_games,xa_observed_games").eq("season","2026-27").eq("to_gameweek",gw),
    sb.from("scout_goal_distribution_config").select("version,alpha_used,gate_benchmark").eq("active",true).limit(1)
  ])
  const queries=[av,obs,hist,fix,cases,health,players,ps,ts,roles,external,tactical,window,config]
  for(const q of queries)if(q.error)throw q.error
  if((ps.data||[]).length!==Number(status.active_players)||(ts.data||[]).length!==18)return {refresh_required:false,reason:"PREVIEW_FINAL_BASELINE_NOT_COMPLETE"}
  // Normalize content, not scraping timestamps or run timestamps. A successful
  // identical source refresh must not trigger another 50K computation.
  const rows=(q:any)=>contentRows(q.data||[],Object.keys(q.data?.[0]||{}).filter(k=>!["observed_at","checked_at","updated_at","source_updated_at"].includes(k)).sort())
  const fingerprint=await snapshotHash({target,statsWeek,inputs:queries.map(rows),code:String(body.code_sha||"")})
  const key="weekly-preview:"+current.id+":mh"+target+":"+fingerprint
  const existing=await sb.from("scout_model_runs").select("id,status,simulation_count").eq("gameweek",target).eq("is_current",false).ilike("notes",key+"%").order("generated_at",{ascending:false}).limit(1).maybeSingle()
  if(existing.error)throw existing.error
  if(existing.data?.status==="ready"&&Number(existing.data.simulation_count)>=50000){
    const publication=await sb.from("scout_forecast_publications").select("run_id").eq("source_gameweek",gw).maybeSingle()
    if(publication.error)throw publication.error
    if(publication.data?.run_id===existing.data.id)return {refresh_required:false,reason:"PREVIEW_INPUT_CONTENT_UNCHANGED",preview:true,gameweek:target,cutover_at:policy.cutoverAt}
  }
  const result=await prepare(sb,current,status,{...body,preview:true,previewFingerprint:fingerprint,statsWeek,previewObservations:obs.data||[],previewHealth:health.data||[]})
  return {...result,resume_simulation:result.reused===true,refresh_required:true,snapshot_allowed:false,preview:true,parent_run_id:current.id,cutover_at:policy.cutoverAt,
    suspension_return_policy:"verified-xi-ban-return-v2",baseline_through_gameweek:statsWeek}
}

async function publishNextPreview(sb:any,current:any,status:any,runId:string){
  const policy=nextForecastPolicy({firstKickoff:status.first_kickoff_at,targetReady:status.target_ready,closed:status.complete_current})
  const [run,gate]=await Promise.all([
    sb.from("scout_model_runs").select("id,gameweek,status,is_current,simulation_count,notes").eq("id",runId).single(),
    sb.from("scout_run_release_gates").select("qa_pass,data_integrity_pass,availability_freshness").eq("run_id",runId).single()
  ])
  if(run.error)throw run.error;if(gate.error)throw gate.error
  if(!policy.buildPreview||run.data.is_current||Number(run.data.gameweek)!==Number(current.gameweek)+1||run.data.status!=="ready"||Number(run.data.simulation_count)<50000||
      !String(run.data.notes||"").startsWith("weekly-preview:"+current.id+":")||!gate.data.qa_pass||!gate.data.data_integrity_pass||!gate.data.availability_freshness)
    throw new Error("PREVIEW_PUBLICATION_GATE_FAILED")
  const write=await sb.from("scout_forecast_publications").upsert({source_gameweek:Number(current.gameweek),forecast_gameweek:Number(run.data.gameweek),run_id:runId,visible_from:policy.cutoverAt,published_at:new Date().toISOString()},{onConflict:"source_gameweek"})
  if(write.error)throw write.error
  return {preview:true,published:true,run_id:runId,gameweek:run.data.gameweek,visible_from:policy.cutoverAt,is_current:false}
}

async function prepareCurrentRefresh(sb:any,current:any,body:any={}){
  const gw=Number(current.gameweek)
  const now=Date.now()
  const kickoffQ=await sb.from("scout_match_predictions")
    .select("kickoff_at").eq("run_id",current.id).order("kickoff_at",{ascending:true}).limit(1).maybeSingle()
  if(kickoffQ.error)throw kickoffQ.error
  const kickoff=kickoffQ.data?.kickoff_at?new Date(kickoffQ.data.kickoff_at).getTime():NaN
  if(!Number.isFinite(kickoff))return {refresh_required:false,reason:"CURRENT_KICKOFF_MISSING"}
  // A gameweek cannot keep producing *pre-match* 50K forecasts forever simply
  // because the official result/closure ingestion is missing. Continue rolling
  // updates throughout the gameweek, but stop three hours after the LAST
  // scheduled kickoff (normal final whistle plus reasonable match delays).
  // SourceStatus continues to require independently confirmed actuals AND a
  // complete next-week fixture before advancing. Never invent results.
  const lastKickoffQ=await sb.from("scout_match_predictions")
    .select("kickoff_at").eq("run_id",current.id)
    .order("kickoff_at",{ascending:false}).limit(1).maybeSingle()
  if(lastKickoffQ.error)throw lastKickoffQ.error
  const lastKickoff=lastKickoffQ.data?.kickoff_at
    ?new Date(lastKickoffQ.data.kickoff_at).getTime():NaN
  if(!Number.isFinite(lastKickoff))
    return {refresh_required:false,reason:"CURRENT_LAST_KICKOFF_MISSING",gameweek:gw}
  if(now>=lastKickoff+3*36e5){
    return {
      refresh_required:false,reason:"LAST_FIXTURE_WINDOW_ENDED_AWAITING_RESULTS",
      gameweek:gw,last_kickoff_at:new Date(lastKickoff).toISOString(),
      source_closure_required:true,next_gameweek:gw+1
    }
  }
  // A completed set of sourced football results ends the forecasting window,
  // even if kickoff+3h has not elapsed. Fantasy actuals remain a separate gate.
  const finishedQ=await sb.from("scout_match_history")
    .select("match_id,match_status,home_goals,away_goals")
    .eq("season","2026-27").eq("gameweek",gw)
  if(finishedQ.error)throw finishedQ.error
  if((finishedQ.data||[]).length===9&&
     (finishedQ.data||[]).every((m:any)=>m.match_status==="Bitti"&&
       m.home_goals!==null&&m.away_goals!==null)){
    return {refresh_required:false,
      reason:"ALL_FOOTBALL_RESULTS_FINAL_AWAITING_FANTASY_ACTUALS",
      gameweek:gw,source_closure_required:true,next_gameweek:gw+1}
  }
  const deadline=kickoff-36e5
  // Squad editing remains locked at the official deadline, but forecast *views*
  // can evolve while the gameweek is in progress. Before ANY post-kickoff
  // recomputation, require the immutable pre-first-kickoff backtest snapshot.
  // Its snapshot table must never be updated by later rolling forecast runs.
  const frozenQ=await sb.from("scout_backtest_weeks")
    .select("run_id,snapshot_at,prediction_mode,status,prediction_count")
    .eq("gameweek",gw).maybeSingle()
  if(frozenQ.error)throw frozenQ.error
  const frozen=frozenQ.data
  const hasFrozen=Boolean(frozen?.run_id)
  // Once published, preserve the original pre-kickoff forecast forever.
  // Later model improvements may refresh current public predictions, but must
  // never overwrite the immutable baseline used for honest MH9 backtests.
  const snapshotAllowed=now<kickoff&&!hasFrozen
  if(hasFrozen||now>=kickoff){
    if(!hasFrozen||frozen.prediction_mode!=="live_frozen"||
       !(new Date(frozen.snapshot_at).getTime()<kickoff)||
       Number(frozen.prediction_count||0)<1||
       !["open","closed"].includes(String(frozen.status||"")))
      throw new Error("PRE_KICKOFF_BACKTEST_SNAPSHOT_REQUIRED")
  }

  // A failed intraday preparation can leave metadata without corresponding inputs.
  const liveKey=String(current.notes||"").split("•").map(x=>x.trim()).find(k=>k.startsWith("intraday-mh"+gw+"-"))
  const liveMeta=sb.from("scout_replay_input_meta").select("*").eq("gameweek",gw)
  if(liveKey)liveMeta.eq("benchmark_version",liveKey)
  else liveMeta.not("benchmark_version","ilike","intraday-%")
  const [latestMetaQ,stableMetaQ,availabilityQ,rolesQ,goalConfigQ,playersUpdatedQ,currentProjectionQ,officialQ,playersQ,teamFixturesQ,attackSourceQ,tacticalQ,teamHistoryQ,recentAttackQ,disciplinaryQ,verifiedWindowQ]=await Promise.all([
    liveMeta
      .lt("created_at",new Date(kickoff).toISOString()).order("created_at",{ascending:false}).limit(1).maybeSingle(),
    sb.from("scout_replay_input_meta").select("benchmark_version").eq("gameweek",gw)
      .lt("created_at",new Date(kickoff).toISOString()).not("benchmark_version","ilike","intraday-%")
      .order("created_at",{ascending:false}).limit(1).maybeSingle(),
    sb.from("scout_availability").select("*").eq("run_id",current.id),
    sb.from("scout_role_signals").select("*").eq("run_id",current.id),
    sb.from("scout_goal_distribution_config").select("version,alpha_used,gate_benchmark").eq("active",true).order("created_at",{ascending:false}).limit(1).maybeSingle(),
    sb.from("scout_players").select("updated_at").eq("active",true).order("updated_at",{ascending:false}).limit(1).maybeSingle(),
    sb.from("scout_player_projections").select("player_id,opponent_name,venue,confidence,data_confidence,availability_probability").eq("run_id",current.id),
    officialEvidenceQuery(sb),
    sb.from("scout_players").select("id,full_name,price,team_id,position,primary_role,role_side").eq("active",true).order("id"),
    sb.from("scout_match_predictions").select("*")
      .eq("run_id",current.id).order("kickoff_at",{ascending:true}),
    sb.from("scout_verified_weekly_attack").select("player_id,gameweek,xg,xa,observed_at")
      .eq("season","2026-27").eq("gameweek",gw-1),
    sb.from("scout_player_tactical_role_observations")
      .select("player_id,team_id,gameweek,role,side,minutes,started,verified,observed_at,source_position_label")
      .eq("season","2026-27").gte("gameweek",Math.max(1,gw-6)).lt("gameweek",gw)
      .eq("verified",true),
    sb.from("scout_match_history").select("gameweek,match_id,kickoff_at,home_team_id,away_team_id,home_team_name,away_team_name,home_goals,away_goals,match_status,fantasy_closure")
      .eq("season","2026-27").gte("gameweek",1).lt("gameweek",gw),
    fetchRecentAttackEvidence(sb,gw),
    sb.from("scout_verified_disciplinary_cases")
      .select("player_id,team_id,offense_gameweek,affected_gameweeks")
      .eq("season","2026-27").lt("offense_gameweek",gw),
    sb.from("scout_player_recent_verified_advanced_window")
      .select("player_id,from_gameweek,to_gameweek,played_games,played_minutes,xg_observed_games,xg_observed_minutes,xa_observed_games,xa_observed_minutes,xg_per90,xa_per90,source_name")
      .eq("season","2026-27").eq("to_gameweek",gw-1)
  ])
  for(const q of [latestMetaQ,stableMetaQ,availabilityQ,rolesQ,goalConfigQ,playersUpdatedQ,currentProjectionQ,officialQ,playersQ,teamFixturesQ,attackSourceQ,tacticalQ,teamHistoryQ,recentAttackQ,disciplinaryQ,verifiedWindowQ])if(q.error)throw q.error
  if(!latestMetaQ.data)return {refresh_required:false,reason:"CURRENT_SIM_INPUT_META_MISSING"}

  const availabilityTimes=(availabilityQ.data||[])
    .map((x:any)=>x.checked_at)
    .filter(Boolean)
    .map((value:any)=>new Date(value).getTime())
    .filter(Number.isFinite)
  const availabilityLatest=availabilityTimes.length
    ?new Date(Math.max(...availabilityTimes)).toISOString()
    :null
  const availabilityAge=ageHours(availabilityLatest)
  const availabilitySourceTimes=(availabilityQ.data||[])
    .map((x:any)=>x.detail_source_updated_at)
    .filter(Boolean)
    .map((value:any)=>new Date(value).getTime())
    .filter(Number.isFinite)
  const availabilitySourceLatest=availabilitySourceTimes.length
    ?new Date(Math.max(...availabilitySourceTimes)).toISOString()
    :availabilityLatest
  if(!availabilityLatest||availabilityAge>24){
    return {
      refresh_required:false,reason:"AVAILABILITY_STALE",
      availability_checked_at:availabilityLatest,availability_age_hours:availabilityAge,
      deadline_at:new Date(deadline).toISOString()
    }
  }
  const officialSourceLatest=(officialQ.data||[]).reduce(
    (stamp:any,e:any)=>newer(stamp,e.source_updated_at),null
  )
  const attackObservedAt=(attackSourceQ.data||[]).reduce((stamp:any,e:any)=>newer(stamp,e.observed_at),null)
  const roleObservedAt=(tacticalQ.data||[]).reduce((stamp:any,e:any)=>newer(stamp,e.observed_at),null)
  const latestSourceAt=new Date(newer(
    availabilitySourceLatest,playersUpdatedQ.data?.updated_at,
    current.source_updated_at,officialSourceLatest,attackObservedAt,roleObservedAt
  )).toISOString()
  const hoursUntilDeadline=Math.max(0,(deadline-now)/36e5)
  // During a live week, respond to real source changes no faster than every 2h.
  const minInterval=!snapshotAllowed?2:hoursUntilDeadline<=12?2:hoursUntilDeadline<=48?6:24
  const generatedAge=ageHours(current.generated_at)
  const codeSha=String(body.code_sha||"").trim()||null
  const baseConfigVersion=goalConfigQ.data?.version
    ?[goalConfigQ.data.version,goalConfigQ.data.alpha_used!=null?`alpha=${goalConfigQ.data.alpha_used}`:null,goalConfigQ.data.gate_benchmark||null].filter(Boolean).join('|')
    :null
  const {joint,configVersion}=checkedJointConfig(current,baseConfigVersion)
  const sourceAdvanced=!current.source_updated_at||new Date(latestSourceAt).getTime()>new Date(current.source_updated_at).getTime()+60_000
  const configChanged=Boolean(configVersion)&&String(current.config_version||"")!==String(configVersion)
  const codeChanged=Boolean(codeSha)&&String(current.code_sha||"")!==String(codeSha)
  const structuralRefresh=configChanged||codeChanged
  const verifiedHealthChanges=verifiedHealthForecastChanges({
    availability:availabilityQ.data||[],projections:currentProjectionQ.data||[],now,deadline
  })
  const urgentVerifiedHealth=verifiedHealthChanges.length>0
  if(!(sourceAdvanced||structuralRefresh||urgentVerifiedHealth)||
     (!structuralRefresh&&!urgentVerifiedHealth&&generatedAge<minInterval)){
    return {
      refresh_required:false,
      reason:!(sourceAdvanced||structuralRefresh||urgentVerifiedHealth)?"SOURCE_AND_MODEL_UNCHANGED":"REFRESH_INTERVAL_NOT_REACHED",
      latest_source_at:latestSourceAt,model_age_hours:generatedAge,min_interval_hours:minInterval,
      config_changed:configChanged,code_changed:codeChanged,
      deadline_at:new Date(deadline).toISOString()
    }
  }

  // MH12 advanced team update was source-reconciled from 36 FT matches
  // across MH8–11. Fail closed on missing, duplicated or post-kickoff inputs.
  // Do not equate this team coverage to player-level xG/xA or deep channels.
  let verifiedTeamAdvanced:any=null
  if(gw===12){
    const [teamQ,sourceQ]=await Promise.all([
      sb.from("scout_team_season_stats")
        .select("team_id,advanced_matches,matches_played,through_gameweek")
        .eq("through_gameweek",11),
      sb.from("scout_verified_team_match_advanced")
        .select("team_id,gameweek,match_id,source_observed_at")
        .eq("season","2026-27").gte("gameweek",8).lte("gameweek",11)
    ])
    if(teamQ.error)throw teamQ.error
    if(sourceQ.error)throw sourceQ.error
    const sourceRows=sourceQ.data||[],teamRows=teamQ.data||[]
    const pairs=new Set(sourceRows.map((r:any)=>String(r.gameweek)+":"+String(r.team_id)))
    const firstKickoff=new Date(kickoff).getTime()
    if(teamRows.length!==18||teamRows.some((t:any)=>
       Number(t.advanced_matches)!==11||Number(t.matches_played)!==11)||
       sourceRows.length!==72||pairs.size!==72||!Number.isFinite(firstKickoff)||
       sourceRows.some((r:any)=>!Number.isFinite(Date.parse(r.source_observed_at))||
         Date.parse(r.source_observed_at)>=firstKickoff))
      throw new Error("MH12_VERIFIED_TEAM_ADVANCED_SOURCE_COVERAGE_MISSING")
    verifiedTeamAdvanced={policy:"fotmob-tff-team-advanced-mh8-11-v1",source_team_matches:72,
      source_fixtures:36,teams:18,through_week:11}
  }

  const sourceBenchmark=String(latestMetaQ.data.benchmark_version)
  const stableRoleBenchmark=String(stableMetaQ.data?.benchmark_version||sourceBenchmark)
  const [inputsQ,matchesQ,stableInputsQ,sourceStatsQ,weeklyRecentQ,stableMatchesQ,verifiedXiQ]=await Promise.all([
    sb.from("scout_replay_player_inputs").select("*").eq("gameweek",gw).eq("benchmark_version",sourceBenchmark).order("player_id"),
    sb.from("scout_replay_match_inputs").select("*").eq("gameweek",gw).eq("benchmark_version",sourceBenchmark).order("match_id"),
    stableRoleBenchmark===sourceBenchmark
      ?Promise.resolve({data:null,error:null})
      :sb.from("scout_replay_player_inputs").select("player_id,role_probability,bench_weight,durations,duration_weights,source_note,rates").eq("gameweek",gw).eq("benchmark_version",stableRoleBenchmark).order("player_id"),
    sb.from("scout_player_season_stats").select("player_id,through_gameweek,advanced_through_gameweek,advanced_actions_through_gameweek,advanced_actions_source,advanced_actions_verified_appearances,advanced_actions_played_appearances,minutes,starts,matches_played,shots,key_passes,goals,assists,xg_total,xa_total,xa_per90,xa_model_per90,xa_source")
      .eq("season","2026-27").eq("through_gameweek",gw-1),
    fetchTrustedWeeklyEvidence(sb,gw),
    stableRoleBenchmark===sourceBenchmark
      ?Promise.resolve({data:null,error:null})
      :sb.from("scout_replay_match_inputs").select("*")
        .eq("gameweek",gw).eq("benchmark_version",stableRoleBenchmark).order("match_id"),
    sb.from("scout_match_player_evidence")
      .select("player_id,gameweek,started,verified_first_11,minutes,source_url,updated_at")
      .eq("season","2026-27").gte("gameweek",Math.max(1,gw-2)).lt("gameweek",gw)
      .eq("started",true).eq("verified_first_11",true)
  ])
  for(const q of [inputsQ,matchesQ,stableInputsQ,sourceStatsQ,weeklyRecentQ,stableMatchesQ,verifiedXiQ])if(q.error)throw q.error
  if(!(inputsQ.data||[]).length||!(matchesQ.data||[]).length)throw new Error("CURRENT_SIM_INPUT_COVERAGE_MISSING")
  const stableInputsMap=new Map(((stableInputsQ.data||inputsQ.data)||[]).map((x:any)=>[Number(x.player_id),x]))
  const stableRoleMap=new Map([...stableInputsMap.entries()].map(([id,x]:any)=>[id,n(x.role_probability,.5)]))

  const revision=sourceRevision(latestSourceAt)
  const codeRevision=String(codeSha||"nocode").slice(0,8)
  const configRevision=String(goalConfigQ.data?.version||"noconfig").replace(/[^a-z0-9]+/gi,"-").slice(0,24)
  const benchmark=`intraday-mh${gw}-${revision}-${codeRevision}-${configRevision}-${String(current.id).slice(0,8)}`
  const existing=await sb.from("scout_model_runs")
    .select("id,status,input_snapshot_hash")
    .eq("gameweek",gw).eq("is_current",false)
    .ilike("notes","%"+benchmark+"%")
    .order("generated_at",{ascending:false}).limit(1).maybeSingle()
  if(existing.error)throw existing.error
  if(existing.data){
    if(joint){
      const existingMeta=await sb.from("scout_replay_input_meta").select("lineup_factors")
        .eq("gameweek",gw).eq("benchmark_version",benchmark).single()
      if(existingMeta.error)throw existingMeta.error
      const existingPlan=existingMeta.data?.lineup_factors?.[jointMetaKey]
      if(existingPlan?.run_id!==existing.data.id||existingPlan?.benchmark_version!==benchmark)
        throw new Error("JOINT_RELEASE_REUSED_PLAN_MISMATCH")
    }
    const reusedQ=await sb.from("scout_replay_player_inputs")
      .select("player_id",{head:true,count:"exact"}).eq("gameweek",gw)
      .eq("benchmark_version",benchmark)
      .ilike("source_note",gw===12?"%recent-mh8-11-fotmob-window-v1%":`%recent-mh${gw-4}-${gw-1}-fotmob-window-v1%`)
    if(reusedQ.error)throw reusedQ.error
    if((gw===12||gw===13)&&Number(reusedQ.count||0)<100)
      throw new Error("RECENT_SOURCE_WINDOW_REUSED_CANDIDATE_UNVERIFIED")
    const policyQ=await sb.from("scout_replay_player_inputs").select("player_id",{head:true,count:"exact"}).eq("gameweek",gw).eq("benchmark_version",benchmark).ilike("source_note","%verified-xi-ban-return-v2%")
    if(policyQ.error)throw policyQ.error
    if(Number(policyQ.count||0)!==Number(inputsQ.data?.length||0))throw new Error("SUSPENSION_POLICY_REUSED_CANDIDATE_UNVERIFIED")
    return {
      suspension_return_policy:"verified-xi-ban-return-v2",
      source_window_applied_players:Number(reusedQ.count||0),
      refresh_required:true,reused:true,snapshot_allowed:snapshotAllowed&&!joint,verified_health_changes:verifiedHealthChanges.length,run_id:existing.data.id,parent_run_id:current.id,gameweek:gw,benchmark,
      latest_source_at:latestSourceAt,deadline_at:new Date(deadline).toISOString(),
      min_interval_hours:minInterval,input_snapshot_hash:existing.data.input_snapshot_hash||null
    }
  }
  const weeklyMomentumRows=new Map<number,any[]>()
  for(const w of weeklyRecentQ.data||[]){
    const id=Number(w.player_id)
    if(!weeklyMomentumRows.has(id))weeklyMomentumRows.set(id,[])
    weeklyMomentumRows.get(id)!.push(w)
  }
  const verifiedXiEvidence=new Map<number,any[]>()
  for(const xi of verifiedXiQ.data||[]){
    const id=Number(xi.player_id)
    if(!verifiedXiEvidence.has(id))verifiedXiEvidence.set(id,[])
    verifiedXiEvidence.get(id)!.push(xi)
  }
  const longerMinuteHistory=new Map(weeklyMomentumRows)
  for(const [playerId,weekly] of longerMinuteHistory){
    weeklyMomentumRows.set(playerId,weekly.slice(0,5))
  }
  const sourceStatsMap=new Map((sourceStatsQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const verifiedWindowMap=new Map((verifiedWindowQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const recentAdvanced=groupRecentAttack(recentAttackQ.data?.advanced||[])
  const recentVerified=groupRecentAttack(recentAttackQ.data?.verified||[])
  const attackEvidence=new Map((attackSourceQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const tacticalEvidence=new Map<number,any[]>()
  for(const obs of tacticalQ.data||[]){
    const id=Number(obs.player_id)
    if(!tacticalEvidence.has(id))tacticalEvidence.set(id,[])
    tacticalEvidence.get(id)!.push(obs)
  }
  const suspensionCasesByPlayer=new Map<number,any[]>()
  for(const c of disciplinaryQ.data||[]){
    const id=Number(c.player_id),list=suspensionCasesByPlayer.get(id)||[]
    list.push(c);suspensionCasesByPlayer.set(id,list)
  }
  const suspensionStartEvidence=await fetchSuspensionStartEvidence(sb,disciplinaryQ.data||[],gw)
  const avMap=new Map((availabilityQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const roleMap=new Map((rolesQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const projectionMap=new Map((currentProjectionQ.data||[]).map((x:any)=>[Number(x.player_id),x]))
  const official=officialMatchEvidence(officialQ.data||[],playersQ.data||[],disciplinaryQ.data||[],teamHistoryQ.data||[],gw)
  const officialPlayers=new Map((playersQ.data||[]).map((p:any)=>[Number(p.id),p]))
  const targetKickoffs=new Map<number,string>()
  for(const match of teamFixturesQ.data||[]){
    for(const team of [Number(match.home_team_id),Number(match.away_team_id)]){
      if(!targetKickoffs.has(team))targetKickoffs.set(team,match.kickoff_at)
    }
  }

  const minuteBalanceEvidence=await fetchMinuteBalanceEvidence(sb,gw,new Date(Math.min(Date.now(),kickoff)).toISOString(),teamHistoryQ.data||[])
  const feedback=await loadCurrentForwardFeedback(sb,gw)
  // Intraday input identity follows the active roster, never yesterday's simulation.
  const previousInputs=new Map<number,any>((inputsQ.data||[]).map((r:any)=>[Number(r.player_id),r]))
  const teamProjection=new Map<number,any>()
  for(const r of inputsQ.data||[]){
    const previous=projectionMap.get(Number(r.player_id))
    if(previous?.opponent_name && previous.opponent_name!=="—")teamProjection.set(Number(r.club_id),previous)
  }
  const activeInputs=(playersQ.data||[]).map((p:any)=>{
    const id=Number(p.id),club=Number(p.team_id),prior=previousInputs.get(id)
    const identity={player_id:id,club_id:club,player_name:p.full_name,position:p.position,price:Number(p.price)}
    if(!teamProjection.has(club))throw new Error("MISSING_TEAM_FIXTURE_"+club)
    if(prior && prior.position===p.position && Number(prior.club_id)===club)return {...prior,...identity}
    const peers=(inputsQ.data||[]).filter((r:any)=>r.position===p.position && officialPlayers.has(Number(r.player_id)))
    if(!peers.length)throw new Error("NO_POSITION_BASELINE_"+p.position)
    const rates=Array.from({length:12},(_,k)=>{
      const values=peers.map((r:any)=>Number(r.rates?.[k])).filter((v:number)=>Number.isFinite(v)&&v>=0).sort((a:number,b:number)=>a-b)
      return values[Math.floor(values.length/2)]??0
    })
    rates.push(-1,-1,1,1,1)
    const recent=(weeklyMomentumRows.get(id)||[]).map((r:any)=>trustedMinute(r)).filter((v:any)=>v!=null)
    const role=clamp(.01,.95,recent.reduce((a:number,v:number)=>a+v,0)/(90*Math.max(3,recent.length)))
    const keeper=p.position==="GK"
    const seed={...identity,created_at:new Date().toISOString(),gameweek:gw,availability:1,role_probability:role,bench_weight:Math.max(.04,role),
      durations:keeper?[90]:[60,75,90],duration_weights:keeper?[1]:[.2,.4,.4],rates,
      data_confidence:"Düşük",has_individual_prior:false,sub_role:p.primary_role||null,role_side:p.role_side||null,
      source_note:"tff-roster-position-prior-v1"}
    stableInputsMap.set(id,seed)
    stableRoleMap.set(id,role)
    return seed
  })
  if(activeInputs.length!==officialPlayers.size || teamProjection.size!==18)throw new Error("ACTIVE_ROSTER_INCOMPLETE")
  const inputRows=activeInputs.map((x:any)=>{
    const av=avMap.get(Number(x.player_id))
    const availability=clamp(0,1,n(av?.availability_probability,x.availability))
    // Feedback guard: role_probability is a conditional lineup-selection weight, not the simulated XI result.
    // Re-feeding the previous simulated XI into the next intraday run recursively flattens
    // starters and inflates bench players on every refresh. Always anchor this weight to the
    // latest non-intraday baseline; availability remains a separate multiplier in simulation.
    const stableRole=n(stableRoleMap.get(Number(x.player_id)),n(x.role_probability,.5))
    const stableInput=stableInputsMap.get(Number(x.player_id)) as any || x
    const event=official.latest.get(Number(x.player_id))
    const player=officialPlayers.get(Number(x.player_id))
    const tactical=currentTacticalRole({
      baseRole:player?.primary_role||x.sub_role,baseSide:player?.role_side||x.role_side,
      evidence:tacticalEvidence.get(Number(x.player_id))||[],targetWeek:gw,
      teamId:player?.team_id||x.club_id,cutoffAt:targetKickoffs.get(Number(x.club_id))||new Date(kickoff).toISOString()
    })
    const roleRows=roleRowsWithoutVerifiedBans(longerMinuteHistory.get(Number(x.player_id))||[],suspensionCasesByPlayer.get(Number(x.player_id))||[],player?.team_id||x.club_id,gw,targetKickoffs.get(Number(x.club_id))||new Date(kickoff).toISOString()).slice(0,5)
    const momentum=risingMinutesMomentum(roleRows,gw,availability)
    // Never add the same rise twice: non-intraday inputs may already include it.
    const momentumBoost=String(stableInput.source_note||"").includes("momentum-v1")
      ?0:momentum.role_uplift
    const recentStarter=stabilizeVerifiedStarter({
      baseline:clamp(.01,.995,stableRole+momentumBoost),
      weekly:weeklyMomentumRows.get(Number(x.player_id))||[],targetWeek:gw,
      cutoffAt:targetKickoffs.get(Number(x.club_id))||new Date(kickoff).toISOString(),
      availability,alreadyApplied:String(stableInput.source_note||"").includes("verified-recent-starter-v1")
    })
    const stats=sourceStatsMap.get(Number(x.player_id)) as any
    const seasonMins=Number(stats?.minutes||0)
    const actionsAligned=seasonMins>=270&&stats?.advanced_actions_through_gameweek!=null&&
      Number(stats.advanced_actions_through_gameweek)===Number(stats.through_gameweek)&&
      Number(stats.advanced_actions_verified_appearances)===Number(stats.advanced_actions_played_appearances)
    const keysObserved=actionsAligned&&
      !String(stats?.advanced_actions_source||"").includes("keypasses missing")
    const verifiedStarts=verifiedXiEvidence.get(Number(x.player_id))||[]
    const regularStarter=regularStarterReliability({
      baseline:recentStarter.role,seasonStarts:stats?.starts,matchesPlayed:stats?.matches_played,
      weekly:longerMinuteHistory.get(Number(x.player_id))||[],verified:verifiedStarts,
      tactical:tacticalEvidence.get(Number(x.player_id))||[],teamId:player?.team_id||x.club_id,targetWeek:gw,cutoffAt:targetKickoffs.get(Number(x.club_id))||new Date(kickoff).toISOString(),
      availability,alreadyApplied:String(stableInput.source_note||"").includes("season-starter-reliability-v1")
    })
    const sustainedPreviouslyApplied=String(stableInput.source_note||"").includes("sustained-starter-continuity-v1")
    const sustainedStarter=sustainedStarterContinuity({
      baseline:regularStarter.role,position:player?.position||x.position,
      weekly:longerMinuteHistory.get(Number(x.player_id))||[],
      targetWeek:gw,cutoffAt:targetKickoffs.get(Number(x.club_id))||new Date(kickoff).toISOString(),
      availability,alreadyApplied:sustainedPreviouslyApplied
    })
    const durationProfile=starterDurationProfile({
      position:player?.position||x.position,seasonStarts:stats?.starts,
      weekly:longerMinuteHistory.get(Number(x.player_id))||[],
      verified:[...verifiedStarts.map(z=>({...z,verified:true,observed_at:z.updated_at})),...(tacticalEvidence.get(Number(x.player_id))||[])],
      targetWeek:gw,cutoffAt:targetKickoffs.get(Number(x.club_id))||new Date(kickoff).toISOString()
    })
    const banReturn=restoreVerifiedSuspensionReturn({
      baseline:sustainedStarter.role,targetWeek:gw,availability,
      seasonStarts:stats?.starts,matchesPlayed:stats?.matches_played,
      cases:suspensionCasesByPlayer.get(Number(x.player_id))||[],
      weekly:longerMinuteHistory.get(Number(x.player_id))||[],
      tactical:[...(tacticalEvidence.get(Number(x.player_id))||[]),...(suspensionStartEvidence.get(Number(x.player_id))||[])],
      teamId:player?.team_id||x.club_id,
      cutoffAt:targetKickoffs.get(Number(x.club_id))||new Date(kickoff).toISOString(),
      alreadyApplied:String(stableInput.source_note||"").includes("verified-suspension-return-v1")
    })
    const adjusted=applyOfficialMinutesEvidence({
      baseline:banReturn.role,durations:durationProfile.durations,durationWeights:durationProfile.duration_weights,
      fixtureKickoff:targetKickoffs.get(Number(x.club_id))||new Date(kickoff).toISOString(),evidence:event,
      sameSlotStarter:player&&event?official.directCompetitor(player,event):false,
      banRelated:official.banRelated(player,event),
      availability,
    })
    const minuteBalance=seasonRecentMinuteBalance({role:adjusted.role,bench:n(stableInput.bench_weight,n(x.bench_weight,1)),history:minuteBalanceEvidence.get(Number(x.player_id))||[],teamId:x.club_id,targetWeek:gw,availability,protectedRole:adjusted.applied||banReturn.applied||String(stableInput.source_note||"").includes("verified-suspension-return-v1")||String(stableInput.source_note||"").includes("resmî maç:")})
    const rates=(x.rates||[]).map(Number)
    const stableRates=Array.isArray(stableInput.rates)?stableInput.rates.map(Number):rates
    // Use the same aligned source policy in weekly and intraday passes.
    // Retain original stats fields; only the candidate rate is changed.
    const covered=alignAttackSourceWindow({
      stats,weekly:weeklyMomentumRows.get(Number(x.player_id))||[],targetWeek:gw
    })
    const rateRaw=stats?firstRecordedRate(stats.xa_per90,stats.xa_model_per90,rates[3]):rates[3]
    const xaReconcile=reconcileDefenderXa(stats,player,
      (weeklyMomentumRows.get(Number(x.player_id))||[]).find((w:any)=>Number(w.gameweek)===gw-1),
      rateRaw)
    rates[3]=covered.aligned&&covered.xaPer90!==null?covered.xaPer90:xaReconcile.rate // dated source denominator
    // MH8 is a single observed fixture, not a season snapshot. Mix only
    // present numeric evidence into the non-intraday baseline with heavy
    // shrinkage; missing xG/xA remains unknown and does not become zero.
    const mh8=attackEvidence.get(Number(x.player_id)) as any
    const history=(weeklyMomentumRows.get(Number(x.player_id))||[])
      .find((w:any)=>Number(w.gameweek)===gw-1)
    const observedMinutes=history?trustedMinute(history):null
    const xgUpdate=blendVerifiedAttackRate(
      covered.aligned&&covered.xgPer90!==null?covered.xgPer90:n(stableRates[0],rates[0]),
      mh8?.xg,observedMinutes,"xg")
    const xaUpdate=blendVerifiedAttackRate(rates[3],mh8?.xa,observedMinutes,"xa")
    // Always anchor to the stable, non-intraday input. Otherwise a second
    // refresh recursively discounts the same historical xG again.
    // Forecast priors are always grounded in the untouched stable baseline;
    // MH8 observations can refresh rates but must not compound an earlier shrink.
    // The MH12 stable input already carries the old weak role-aware shrink.
    // Recompute *sparse* candidates from immutable sourced season totals, not
    // from the previously calibrated input (which would leak stale priors).
    const seasonExposure=Number(stats?.minutes)
    const sourcedSparseXg=stats?.xg_total!=null&&Number.isFinite(seasonExposure)&&
      seasonExposure>0&&seasonExposure<270&&Number.isFinite(Number(stats.xg_total))
      ?Math.max(0,90*Number(stats.xg_total)/seasonExposure):null
    const alreadyCalibrated=String(stableInput.source_note||"").includes("role-aware-attack-v1")&&
      !covered.aligned&&sourcedSparseXg===null
    const calibrated=alreadyCalibrated
      ?{xgPer90:xgUpdate.rate,goalsPer90:n(stableRates[1],rates[1]),xaPer90:xaUpdate.rate,applied:false}
      :calibrateAttackRates({
        position:player?.position||x.position,role:tactical.role,
        seasonMinutes:stats?.minutes==null?null:(actionsAligned?Number(stats.minutes):
          covered.aligned?covered.coveredMinutes:Number(stats.minutes)),
        seasonWeek:stats?.through_gameweek==null?null:Number(stats.through_gameweek),
        advancedWeek:stats?.advanced_through_gameweek==null?null:Number(stats.advanced_through_gameweek),
        shots:stats?.shots==null?null:Number(stats.shots),
        keyPasses:stats?.key_passes==null?null:Number(stats.key_passes),
        xgPer90:sourcedSparseXg===null?xgUpdate.rate:sourcedSparseXg,
        goalsPer90:n(stableRates[1],rates[1]),
        xaPer90:xaUpdate.rate,assistsPer90:n(stableRates[2],rates[2]),
        hasSourcedXg:stats?.xg_total!=null
      })
    const trustedAdvanced=actionsAligned||Number(stats?.advanced_through_gameweek)>=gw-2
    const form=String(stableInput.source_note||"").includes("recent-attack-form-v2")
      ?{xgPer90:calibrated.xgPer90,xaPer90:calibrated.xaPer90,applied:false}
      :recentAttackForm({
        position:player?.position||x.position,targetWeek:gw,cutoffAt:kickoff,
        weekly:weeklyMomentumRows.get(Number(x.player_id))||[],
        advanced:recentAdvanced.get(Number(x.player_id))||[],
        verified:recentVerified.get(Number(x.player_id))||[],
        seasonShotsPer90:actionsAligned&&seasonMins>0?90*Number(stats.shots)/seasonMins:
          covered.aligned?covered.shotsPer90:trustedAdvanced?n(stableRates[10],0):null,
        seasonKeyPassesPer90:keysObserved&&seasonMins>0&&stats?.key_passes!=null
          ?90*Number(stats.key_passes)/seasonMins
          :actionsAligned?null:covered.aligned?covered.keyPassesPer90:
            trustedAdvanced&&seasonMins>0&&stats?.key_passes!=null
              ?90*Number(stats.key_passes)/seasonMins:null,
        xgPer90:calibrated.xgPer90,xaPer90:calibrated.xaPer90
      })
    const laggedInStableSource=String(stableInput.source_note||"").includes("lagged-verified-form-v1")
    const attackForm=form.applied||laggedInStableSource?form:laggedVerifiedAttackForm({
      position:player?.position||x.position,targetWeek:gw,cutoffAt:kickoff,
      weekly:weeklyMomentumRows.get(Number(x.player_id))||[],
      verified:recentVerified.get(Number(x.player_id))||[],
      xgPer90:form.xgPer90,xaPer90:form.xaPer90
    })
    const recentSourceRates=blendRecentVerifiedAttackRates({
      xgPer90:attackForm.xgPer90,xaPer90:attackForm.xaPer90,
      window:verifiedWindowMap.get(Number(x.player_id)),targetWeek:gw
    })
    rates[0]=recentSourceRates.xgPer90
    rates[1]=calibrated.goalsPer90
    rates[3]=recentSourceRates.xaPer90
    // Rebuild from current SOURCE season stats, not recursively from the
    // previous simulation. Mark unavailable/stale actions as unknown.
    const alignedOpportunity=actionsAligned||(seasonMins>=270&&stats?.advanced_through_gameweek!=null&&
      stats?.through_gameweek!=null&&Number(stats.advanced_through_gameweek)===Number(stats.through_gameweek))
    rates[12]=alignedOpportunity&&(!actionsAligned||keysObserved)&&stats?.key_passes!=null?
      90*Number(stats.key_passes)/seasonMins:-1
    rates[13]=alignedOpportunity&&stats?.shots!=null?90*Number(stats.shots)/seasonMins:-1
    const reference=feedback?.reference.get(Number(x.player_id)) as any
    rates[14]=forwardFeedbackRate(x.position,reference?.xfp,reference?.x_minutes,
      Boolean(feedback))
    const attackNote=freezeAttack(rates,x.position,gw,kickoff,longerMinuteHistory.get(Number(x.player_id)),recentAdvanced.get(Number(x.player_id)),recentVerified.get(Number(x.player_id)))
    return {
      ...x,benchmark_version:benchmark,availability,rates,
      sub_role:tactical.role||x.sub_role,role_side:tactical.side||x.role_side,
      role_probability:minuteBalance.role,bench_weight:minuteBalance.bench,
      effective_xa_per90:rates[3],
      durations:adjusted.applied?adjusted.durations:durationProfile.durations,
      duration_weights:adjusted.applied?adjusted.duration_weights:durationProfile.duration_weights,
      source_note:`intraday refresh from ${sourceBenchmark}; role baseline ${stableRoleBenchmark}; source ${latestSourceAt}`+attackNote+(String(x.source_note||"").includes("tff-roster-position-prior-v1")?" • tff-roster-position-prior-v1":"")
        +` • ${MINUTE_BALANCE_POLICY} ${minuteBalance.reason} • starter-duration-source-gated-v2 ${durationProfile.reason} • starter-duration-long-window-v3 • starter-duration-single-short-shrink-v4 • sustained-starter-policy-v1 • verified-xi-ban-return-v2`
        +(regularStarter.applied||String(stableInput.source_note||"").includes("season-starter-reliability-v1")?` • season-starter-reliability-v1 +${regularStarter.delta.toFixed(4)}`:"")
        +(sustainedStarter.applied||sustainedPreviouslyApplied?` • sustained-starter-continuity-v1 +${sustainedStarter.delta.toFixed(4)}`:"")
        +(banReturn.applied||String(stableInput.source_note||"").includes("verified-suspension-return-v1")?` • verified-suspension-return-v1 +${banReturn.delta.toFixed(4)}`:"")
        +(recentSourceRates.usedXg||recentSourceRates.usedXa?(gw===12?" • recent-mh8-11-fotmob-window-v1":` • recent-mh${gw-4}-${gw-1}-fotmob-window-v1`):"")
        +(momentum.rising?` • momentum-v1 +${momentumBoost}`:"")
        +(recentStarter.applied||String(stableInput.source_note||"").includes("verified-recent-starter-v1")?` • verified-recent-starter-v1 +${recentStarter.delta.toFixed(4)}`:"")
        +(actionsAligned?" • source-reconciled-actions-mh11-v1":"")
        +(xaReconcile.adjusted?` • defender-xa-source-window-v1 ${xaReconcile.source_minutes}dk`:"")
        +(xgUpdate.applied||xaUpdate.applied?` • mh8-attack-source-v1 ${xgUpdate.applied?"xg":""}${xaUpdate.applied?"+xa":""}`:"")
        +(calibrated.applied||alreadyCalibrated?` • role-aware-attack-v1`:"")
        +(form.applied||String(stableInput.source_note||"").includes("recent-attack-form-v2")?` • recent-attack-form-v2`:"")
        +(attackForm.applied&&!form.applied?` • lagged-verified-form-v1`:"")
        +(covered.aligned&&covered.advancedWeek<gw-1?` • source-window-attack-v1`:"")
        +(tactical.reason==="multi_match_verified_lineup"?` • tactical-role-evidence-v1 ${tactical.role}:${tactical.side||"unknown"}`:"")
        +(adjusted.applied?` • resmî maç: ${event.match_ref}`:"")
        +(rates[14]<1?` • active-fwd-event-share-v1 factor=${rates[14]}`:"")
    }
  })
  // Deployment race gate: code_sha comes from GitHub, which alone does not
  // prove that the Supabase Edge deployment had the matching code when this
  // request began. Never start 50K before the verified source window is
  // actually observed in the prepared player input source notes.
  const sourceWindowAppliedPlayers=inputRows.filter((row:any)=>
    String(row.source_note||"").includes(gw===12?"recent-mh8-11-fotmob-window-v1":`recent-mh${gw-4}-${gw-1}-fotmob-window-v1`)).length
  if(gw===13&&((verifiedWindowQ.data||[]).length!==inputRows.length||sourceWindowAppliedPlayers<100)){
    throw new Error("RECENT_MH13_SOURCE_WINDOW_NOT_CONSUMED: "+sourceWindowAppliedPlayers)
  }
  if(gw===12&&((verifiedWindowQ.data||[]).length!==inputRows.length ||
      sourceWindowAppliedPlayers<100)){
    throw new Error("RECENT_SOURCE_WINDOW_NOT_CONSUMED: fetched="+
      (verifiedWindowQ.data||[]).length+" expected="+inputRows.length+
      " applied="+sourceWindowAppliedPlayers)
  }
  const runId=crypto.randomUUID()
  const jointPlan=joint?await boundReleasePlan(sb,gw,runId,benchmark,inputRows):null
  const anchoredMatchInputs=new Map(((stableMatchesQ.data||matchesQ.data)||[]).map((x:any)=>[Number(x.match_id),x]))
  // Anchored non-intraday match lambdas prevent the same form boost
  // compounding on hourly/current-gameweek refreshes.
  const matchInputs=(matchesQ.data||[]).map((x:any)=>{
    const stable=anchoredMatchInputs.get(Number(x.match_id)) as any || x
    const factor=recalibrateAnchoredMatchForm({
      stableHome:Number(stable.home_lambda),stableAway:Number(stable.away_lambda),
      sourceNote:stable.source_note,
      homeTeamId:Number(x.home_team_id),awayTeamId:Number(x.away_team_id),
      gameweek:gw,matches:teamHistoryQ.data||[]
    })
    const elo=teamEloMatchFactor({
      homeId:Number(x.home_team_id),awayId:Number(x.away_team_id),
      history:teamHistoryQ.data||[],targetWeek:gw,cutoffAt:new Date(kickoff).toISOString(),
      homeLambda:factor.homeLambda,awayLambda:factor.awayLambda
    })
    if(gw>=12&&!elo.applied)throw new Error("SOURCE_VERIFIED_TEAM_ELO_MISSING_"+x.match_id)
    return {...x,benchmark_version:benchmark,
      home_lambda:elo.homeLambda,away_lambda:elo.awayLambda,
      source_note:`intraday refresh from ${stableRoleBenchmark}`+
        (factor.version==="v2"||factor.applied?" • verified-team-form-v2":"")+
        (elo.applied?" • "+TEAM_ELO_POLICY+" shift="+elo.shift.toFixed(5):"")}
  })
  const computedMatches=new Map(matchInputs.map((m:any)=>[Number(m.match_id),m]))
  const matchPredictions=(teamFixturesQ.data||[]).map((m:any)=>{
    const input=computedMatches.get(Number(m.match_id)) as any
    if(!input)throw new Error("MATCH_PREDICTION_INPUT_NOT_FOUND_"+m.match_id)
    const {run_id:_,...prior}=m
    return {...prior,run_id:runId,
      home_xg:input.home_lambda,away_xg:input.away_lambda,
      ...matchPrediction(Number(input.home_lambda),Number(input.away_lambda)),
      method:"weekly-auto-team-form-v2",
      model_note:"Kaynaklı son üç maç gol atma/yeme formu + sezon xG/xGA (ölçülü düzeltme)."}
  })
  const keeperShotQ=await sb.from("scout_team_tactical_profiles")
    .select("team_id,through_gameweek,matches_played,shots_on_target_per_match,source_updated_at")
    .eq("season","2026-27").gte("through_gameweek",Math.max(1,gw-6))
    .lt("through_gameweek",gw);
  if(keeperShotQ.error)throw keeperShotQ.error
  const keeperShotEvidence=freezeKeeperSot(keeperShotQ.data||[],{
    gameweek:gw,firstKickoff:new Date(kickoff).toISOString()
  });
  const verifiedFormations=await fetchVerifiedTeamFormations(sb,gw,playersQ.data||[],
    latestMetaQ.data.team_formations,new Date(kickoff).toISOString())
  const meta={...latestMetaQ.data,benchmark_version:benchmark,created_at:new Date().toISOString(),
    team_formations:verifiedFormations.formations,
    lineup_factors:{...releaseFactors(latestMetaQ.data.lineup_factors,jointPlan),goalkeeper_sot_v1:keeperShotEvidence,adaptive_lineup_temperature_v1:true,
      verified_formations_v1:verifiedFormations.changed_teams,
      verified_formation_scenarios_v1:verifiedFormations.scenarios,
      verified_team_advanced_v1:verifiedTeamAdvanced},
    source_note:`intraday refresh from ${sourceBenchmark}; source ${latestSourceAt}`+
      (feedback?` • active-fwd-event-share-v1 • baseline ${feedback.config.baselineRunId} • holdouts MH8/MH9 passed`:"")}
  delete (meta as any).id

  const runInsert=await sb.from("scout_model_runs").insert({
    id:runId,gameweek:gw,model_version:current.model_version,generated_at:new Date().toISOString(),
    source_updated_at:latestSourceAt,source_cutoff:latestSourceAt,simulation_count:0,status:"building",is_current:false,
    notes:`intraday ${snapshotAllowed?"pre-kickoff":"in-week rolling"} refresh • ${benchmark} • parent ${current.id} • source ${latestSourceAt}`+
      (feedback?` • active-fwd-event-share-v1 • reference ${feedback.config.baselineRunId} • ${feedback.selected} forwards`:""),
    code_sha:codeSha,config_version:configVersion
  })
  if(runInsert.error)throw runInsert.error

  const projectionRows=inputRows.map((x:any)=>{
    const previous={...(projectionMap.get(Number(x.player_id))||{}),opponent_name:teamProjection.get(Number(x.club_id)).opponent_name,venue:teamProjection.get(Number(x.club_id)).venue}
    return {
      run_id:runId,player_id:Number(x.player_id),opponent_name:previous.opponent_name||"—",venue:previous.venue||"HOME",
      xi_probability:0,appearance_probability:0,over60_probability:0,x_minutes:0,
      core_xfp:0,x_bonus:0,xfp:0,p25:0,p75:0,p90:0,six_plus_probability:0,value_score:0,
      data_confidence:previous.data_confidence||x.data_confidence||"medium",role_note:null,expected_goals:0,expected_assists:0,
      mc_standard_error:0,availability_source:"intraday-refresh",availability_probability:n(x.availability,1),
      top25_score:null,top25_rank:null,top25_model_version:null,confidence:previous.confidence||({Düşük:"low",Orta:"medium",Yüksek:"high",low:"low",medium:"medium",high:"high"} as Record<string,string>)[x.data_confidence]||"low"
    }
  })
  const availabilityRows=inputRows.map((r:any)=>{const x=avMap.get(Number(r.player_id)) as any;return x?{...x,run_id:runId}:{run_id:runId,player_id:r.player_id,availability_type:"baseline",availability_probability:r.availability,checked_at:latestSourceAt,detail_source_label:"tff_roster_baseline"}})
  const teamByPlayer=new Map((inputRows||[]).map((x:any)=>[Number(x.player_id),Number(x.club_id)]))
  const refreshedInputs=new Map(inputRows.map((x:any)=>[Number(x.player_id),x]))
  rolesQ.data=inputRows.map((r:any)=>roleMap.get(Number(r.player_id))||{player_id:r.player_id,x_minutes:0,availability_probability:r.availability})
  const roleBase=(rolesQ.data||[]).map((x:any)=>{
    const {run_id:_,...rest}=x
    const av=avMap.get(Number(x.player_id))
    const input=refreshedInputs.get(Number(x.player_id)) as any
    const history=weeklyMomentumRows.get(Number(x.player_id))||[]
    const trend=roleTrendFromWeeklyEvidence(history,gw)
    return {
      ...rest,run_id:runId,
      predicted_xi_probability:n((refreshedInputs.get(Number(x.player_id)) as any)?.role_probability,x.predicted_xi_probability),
      last2_xi_probability:trend.last2Xi,
      previous2_xi_probability:trend.prev2Xi,
      last2_minutes:trend.last2Min,
      previous2_minutes:trend.prev2Min,
      signal:(()=>{
        const event=official.latest.get(Number(x.player_id))
        const used=event&&String(input?.source_note||"").includes(String(event.match_ref))
        const momentum=risingMinutesMomentum(
          history,gw,
          n(av?.availability_probability,1))
        return used&&event.started&&Number(event.minutes)>=75?"RESMÎ MAÇTA İLK 11"
          :used&&event.squad_status==="unused"?"RESMÎ MAÇTA YEDEK"
          :momentum.rising?momentum.signal
          :trend.trend!==null&&trend.trend>.20?"ROL YÜKSELİYOR"
          :trend.trend!==null&&trend.trend<-.20?"ROL DÜŞÜYOR"
          :"BELİRGİN DEĞİŞİM YOK"
      })(),
      availability_probability:clamp(0,1,n(av?.availability_probability,x.availability_probability)),
      team_goal_share:credibleAttackWeights(input?.position,input?.sub_role,input?.rates||[]).goal,
      team_assist_share:credibleAttackWeights(input?.position,input?.sub_role,input?.rates||[]).assist,
      team_id:teamByPlayer.get(Number(x.player_id))
    }
  })
  const shareTotals=new Map<number,{goal:number,assist:number}>()
  for(const row of roleBase){
    if(!(row.availability_probability>0)||!Number.isFinite(row.team_id))continue
    const total=shareTotals.get(row.team_id)||{goal:0,assist:0}
    total.goal+=Math.max(0,n(row.team_goal_share))
    total.assist+=Math.max(0,n(row.team_assist_share))
    shareTotals.set(row.team_id,total)
  }
  const roleRows=roleBase.map((x:any)=>{
    const {team_id,...row}=x
    if(!(x.availability_probability>0))return {...row,team_goal_share:0,team_assist_share:0}
    const total=shareTotals.get(team_id)||{goal:0,assist:0}
    return {
      ...row,
      team_goal_share:total.goal>0?Math.max(0,n(x.team_goal_share))/total.goal:0,
      team_assist_share:total.assist>0?Math.max(0,n(x.team_assist_share))/total.assist:0
    }
  })

  const intradayQA=auditMatchAllocation({
    gameweek:gw,fixtures:teamFixturesQ.data||[],matchInputs,
    expectedIds:new Set((playersQ.data||[]).map((p:any)=>Number(p.id))),playerInputs:inputRows,roleShares:roleRows
  })
  if(!intradayQA.pass)throw new Error("INTRADAY_TEAM_PLAYER_QA_FAILED: "+intradayQA.failures.join(","))
  for(const [table,rows] of [
    ["scout_replay_input_meta",[meta]],["scout_replay_match_inputs",matchInputs],["scout_replay_player_inputs",inputRows],
    ["scout_match_predictions",matchPredictions],
    ["scout_availability",availabilityRows],["scout_player_projections",projectionRows],
    ["scout_role_signals",roleRows]
  ] as any[]){
    const ins=await sb.from(table).insert(rows)
    if(ins.error)throw new Error(table+": "+ins.error.message)
  }
  const inputHash=await snapshotHash({
    gameweek:gw,benchmark,
    players:inputRows.map((x:any)=>[x.player_id,x.club_id,x.position,x.price,x.availability,x.role_probability,x.bench_weight,x.durations,x.duration_weights,x.rates,x.sub_role,x.role_side]),
    matches:matchInputs.map((x:any)=>[x.match_id,x.home_team_id,x.away_team_id,x.home_lambda,x.away_lambda]),
    goalkeeper_sot_v1:keeperShotEvidence,adaptive_lineup_temperature_v1:true,
    ...(jointPlan?{[jointMetaKey]:jointPlan}:{})
  })
  const runUpdate=await sb.from("scout_model_runs").update({input_snapshot_hash:inputHash}).eq("id",runId)
  if(runUpdate.error)throw runUpdate.error
  return {
    refresh_required:true,snapshot_allowed:snapshotAllowed&&!joint,verified_health_changes:verifiedHealthChanges.length,run_id:runId,parent_run_id:current.id,gameweek:gw,benchmark,
    latest_source_at:latestSourceAt,deadline_at:new Date(deadline).toISOString(),
    min_interval_hours:minInterval,input_snapshot_hash:inputHash,
    source_window_applied_players:sourceWindowAppliedPlayers,
    suspension_return_policy:"verified-xi-ban-return-v2",
    suspension_return_applied_players:inputRows.filter((row:any)=>String(row.source_note||"").includes("verified-suspension-return-v1")).length
  }
}

Deno.serve(async(req:Request)=>{
  try{
    if(!(await authorized(req)))return Response.json({error:"unauthorized"},{status:401})
    const body=await req.json().catch(()=>({}))
    const action=String(body.action||"status")
    const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)
    const currentQ=await sb.from("scout_model_runs").select("*").eq("is_current",true).eq("status","ready").order("generated_at",{ascending:false}).limit(1).maybeSingle()
    if(currentQ.error)throw currentQ.error
    if(!currentQ.data)return Response.json({error:"current run missing"},{status:409})
    const current=currentQ.data
    const status=await sourceStatus(sb,current)

    if(action==="diagnose_sources"){
      // Read-only source health for the current prediction week, sourced only
      // from historical data timestamped BEFORE its earliest kickoff.
      const gw=Number(current.gameweek)
      const kickoff=await sb.from("scout_match_history")
        .select("kickoff_at").eq("season","2026-27").eq("gameweek",gw)
        .order("kickoff_at",{ascending:true}).limit(1).maybeSingle()
      if(kickoff.error)throw kickoff.error
      if(!kickoff.data?.kickoff_at)
        return Response.json({ok:false,error:"CURRENT_FIRST_KICKOFF_NOT_FOUND",no_writes:true},{status:409})
      const page=async(table:string,columns:string,modify:(q:any)=>any)=>{
        const result:any[]=[]
        for(let offset=0;offset<10000;offset+=500){
          const q=modify(sb.from(table).select(columns)).range(offset,offset+499)
          const response=await q
          if(response.error)throw response.error
          const rows=response.data||[]
          result.push(...rows)
          if(rows.length<500)return result
        }
        throw new Error("SOURCE_COVERAGE_PAGINATION_LIMIT_"+table)
      }
      const base=(q:any)=>q.gte("gameweek",Math.max(1,gw-3)).lt("gameweek",gw)
      const [players,weekly,advanced,verified,tactical,stats]=await Promise.all([
        page("scout_players","id,position,active",q=>q.eq("active",true).order("id")),
        page("scout_player_weekly_points",
          "gameweek,player_id,match_id,is_final,minutes,points,source_kind,source_updated_at",
          q=>base(q).order("gameweek").order("player_id").order("match_id")),
        page("scout_player_advanced_weekly",
          "gameweek,player_id,shots,key_passes,source_updated_at",
          q=>base(q.eq("season","2026-27")).order("gameweek").order("player_id")),
        page("scout_verified_weekly_attack",
          "gameweek,player_id,shots,key_passes,observed_at",
          q=>base(q.eq("season","2026-27")).order("gameweek").order("player_id")),
        page("scout_player_tactical_role_observations",
          "gameweek,player_id,verified,started,role,minutes,observed_at",
          q=>base(q.eq("season","2026-27")).order("gameweek").order("player_id")),
        page("scout_player_season_stats",
          "player_id,through_gameweek,advanced_through_gameweek,minutes",
          q=>q.eq("season","2026-27").eq("through_gameweek",gw-1).order("player_id"))
      ])
      return Response.json(sourceCoverageReport({
        gameweek:gw,cutoffAt:kickoff.data.kickoff_at,
        players,weekly,advanced,verified,tactical,stats
      }))
    }
    if(action==="diagnose_backtest"){
      // Protected, read-only, no historical rewriting and no automatic tuning.
      // Include only completed live_frozen PRE-KICKOFF snapshots, never the
      // rolling current run, training replay, or incomplete actuals.
      const weeksQ=await sb.from("scout_backtest_weeks")
        .select("gameweek,run_id,prediction_mode,status,snapshot_at,training_through_gameweek,prediction_count,actual_count")
        .eq("status","closed").eq("prediction_mode","live_frozen")
        .order("gameweek",{ascending:false}).limit(8)
      if(weeksQ.error)throw weeksQ.error
      const weeks=weeksQ.data||[]
      if(!weeks.length)return Response.json({ok:true,closed_weeks:[],sample:0,no_writes:true})
      const weekIds=weeks.map((w:any)=>Number(w.gameweek))
      async function getAll(table:string,columns:string,build:(q:any)=>any){
        const all:any[]=[]
        for(let offset=0;offset<15000;offset+=500){
          const query=build(sb.from(table).select(columns)).range(offset,offset+499)
          const result=await query
          if(result.error)throw result.error
          const batch=result.data||[]
          all.push(...batch)
          if(batch.length<500)return all
        }
        throw new Error("FROZEN_BACKTEST_PAGINATION_LIMIT")
      }
      const [players,positions,weeklyPositions,fixtures,availability,frozenProjections,verifiedXi]=await Promise.all([
        getAll("scout_backtest_players",
          "gameweek,player_id,prediction_mode,predicted_xfp,actual_points,predicted_minutes,actual_minutes,six_plus_probability,p25,p90",
          q=>q.in("gameweek",weekIds).eq("prediction_mode","live_frozen")
            .not("actual_points","is",null).order("gameweek").order("player_id")),
        getAll("scout_players","id,position,team_id",q=>q.order("id")),
        getAll("scout_player_weekly_points","gameweek,player_id,position,match_id,minutes,points,source_kind,is_final,source_updated_at",
          q=>q.in("gameweek",[...new Set([...weekIds,...weekIds.map(w=>w-1).filter(w=>w>=1)])])
            .eq("is_final",true).order("gameweek").order("player_id")),
        getAll("scout_match_history","gameweek,match_id,home_team_id,away_team_id,kickoff_at",
          q=>q.eq("season","2026-27").in("gameweek",weekIds).order("gameweek").order("kickoff_at")),
        getAll("scout_availability","run_id,player_id,availability_probability",
          q=>q.in("run_id",weeks.map(w=>w.run_id)).order("run_id").order("player_id")),
        getAll("scout_player_projections","run_id,player_id,xi_probability,appearance_probability,x_minutes",
          q=>q.in("run_id",weeks.map(w=>w.run_id)).order("run_id").order("player_id")),
        getAll("scout_match_player_evidence",
          "gameweek,match_id,player_id,started,verified_first_11,verified_substitution,minutes,source_url,evidence_note,updated_at",
          q=>q.eq("season","2026-27").in("gameweek",weekIds).order("gameweek").order("match_id").order("player_id"))
      ])
      const report=frozenAccuracyReport({weeks,players,positions,weeklyPositions,fixtures})
      const model_action_trials=evaluateModelActionCandidates({
        weeks,players,weeklyActuals:weeklyPositions,availability,fixtures
      })
      const minute_state_audit=minuteStateAudit({
        weeks,fixtures,players:positions,projections:frozenProjections,
        evidence:verifiedXi,actuals:weeklyPositions
      })
      return Response.json({...report,model_action_trials,minute_state_audit})
    }
    if(action==="audit_run"){
      // Always inspect actual replay inputs + probabilities, never a stale
      // dashboard cache; this is read only and safe during active MH.
      const runId=String(body.run_id||current.id)
      const runQ=await sb.from("scout_model_runs").select("*").eq("id",runId).single()
      if(runQ.error)throw runQ.error
      const run=runQ.data
      const gw=Number(run.gameweek)
      const noteBenchmark=String((run.notes||"").split(" • ")[1]||"").trim()
      let benchmark=String(body.benchmark||(runId===jointAnchorId?jointAnchorBenchmark:null)||
        ((noteBenchmark.startsWith("weekly-auto-mh")||noteBenchmark.startsWith("intraday-mh"))?noteBenchmark:"")).trim()
      // Weekly candidate notes contain a lifecycle key + human prose,
      // not the replay benchmark; resolve metadata instead of guessing.
      if(!benchmark){
        const lifecycleKey=String(run.notes||"").split(" • ")[0]
        const metaRef=await sb.from("scout_replay_input_meta")
          .select("benchmark_version").eq("gameweek",gw)
          .ilike("source_note","%"+lifecycleKey+"%")
          .order("created_at",{ascending:false}).limit(1).maybeSingle()
        if(metaRef.error)throw metaRef.error
        benchmark=String(metaRef.data?.benchmark_version||"")
      }
      if(!benchmark)return Response.json({ok:false,error:"AUDIT_BENCHMARK_MISSING"},{status:409})
      // Preview candidates explicitly bind the complete finalized season baseline.
      // A regular candidate is still required to use the immediately preceding week.
      let auditStatsWeek=gw-1
      if(String(run.notes||"").startsWith("weekly-preview:")){
        const baseline=await sb.from("scout_replay_input_meta").select("source_note").eq("gameweek",gw).eq("benchmark_version",benchmark).single()
        if(baseline.error)throw baseline.error
        const note=String(baseline.data?.source_note||"")
        const match=note.match(/final baseline MH(\d+) \+ completed fixture evidence/)
        if(!note.startsWith(String(run.notes).split(" • ")[0]+" •")||!match||![gw-2,gw-1].includes(Number(match[1])))
          throw new Error("PREVIEW_AUDIT_BASELINE_PROVENANCE_MISSING")
        auditStatsWeek=Number(match[1])
      }
      const [players,matches,fixtures,shares,projections,matchPreds,goalConfig,meta,teamStats,tactical]=await Promise.all([
        sb.from("scout_replay_player_inputs").select("player_id,club_id,position,rates,availability,source_note").eq("gameweek",gw).eq("benchmark_version",benchmark),
        sb.from("scout_replay_match_inputs").select("match_id,home_team_id,away_team_id,home_lambda,away_lambda,source_note").eq("gameweek",gw).eq("benchmark_version",benchmark),
        sb.from("scout_match_history").select("match_id,home_team_id,away_team_id").eq("season","2026-27").eq("gameweek",gw),
        sb.from("scout_role_signals").select("player_id,team_goal_share,team_assist_share").eq("run_id",runId),
        sb.from("scout_player_projections").select("player_id,expected_goals").eq("run_id",runId),
        sb.from("scout_match_predictions").select("match_id,home_xg,away_xg,home_cs_probability,away_cs_probability").eq("run_id",runId),
        sb.from("scout_goal_distribution_config").select("alpha_used,distribution,gate_passed").eq("active",true).order("created_at",{ascending:false}).limit(1).maybeSingle(),
        sb.from("scout_replay_input_meta").select("own_goal_fraction,lineup_factors").eq("gameweek",gw).eq("benchmark_version",benchmark).maybeSingle(),
        sb.from("scout_team_season_stats").select("team_id,through_gameweek,advanced_matches,matches_played").eq("through_gameweek",auditStatsWeek),
        sb.from("scout_team_tactical_profiles").select("team_id,through_gameweek,coverage,event_shot_sample,conceded_channel_sample_actions").eq("season","2026-27")
      ])
      for(const q of [players,matches,fixtures,shares,projections,matchPreds,goalConfig,meta,teamStats,tactical])if(q.error)throw q.error
      // An MH12+ unpublished candidate must demonstrate its XI quota inputs
      // were built with the source-verified formation policy. A SHA string alone
      // is NOT proof a newly deployed Edge Function prepared those inputs.
      if(gw>=12&&run.is_current!==true&&!Array.isArray(meta.data?.lineup_factors?.verified_formations_v1)){
        return Response.json({ok:false,pass:false,error:"SOURCE_VERIFIED_FORMATION_INPUT_PROVENANCE_MISSING",
          run_id:runId,gameweek:gw,benchmark,no_writes:true},{status:409})
      }
      if(gw>=12&&run.is_current!==true&&
        (!meta.data?.lineup_factors?.verified_formation_scenarios_v1||
         typeof meta.data.lineup_factors.verified_formation_scenarios_v1!=="object"||
         Array.isArray(meta.data.lineup_factors.verified_formation_scenarios_v1))){
        return Response.json({ok:false,pass:false,error:"SOURCE_VERIFIED_FORMATION_SCENARIOS_PROVENANCE_MISSING",
          run_id:runId,gameweek:gw,benchmark,no_writes:true},{status:409})
      }
      if(gw>=12&&run.is_current!==true&&
        (matches.data||[]).some((m:any)=>!String(m.source_note||"").includes(TEAM_ELO_POLICY))){
        return Response.json({ok:false,pass:false,error:"SOURCE_VERIFIED_TEAM_ELO_PROVENANCE_MISSING",
          run_id:runId,benchmark,no_writes:true},{status:409})
      }
      if(gw>=12&&run.is_current!==true&&
        (players.data||[]).some((r:any)=>!String(r.source_note||"").includes("starter-duration-long-window-v3"))){
        return Response.json({ok:false,pass:false,error:"STARTER_DURATION_LONG_WINDOW_PROVENANCE_MISSING",
          run_id:runId,gameweek:gw,benchmark,no_writes:true},{status:409})
      }
      if(gw>=12&&run.is_current!==true&&
        (players.data||[]).some((r:any)=>!String(r.source_note||"").includes("starter-duration-single-short-shrink-v4"))){
        return Response.json({ok:false,pass:false,error:"STARTER_DURATION_SINGLE_SHORT_OUTLIER_POLICY_MISSING",
          run_id:runId,gameweek:gw,benchmark,no_writes:true},{status:409})
      }
      // A new challenger cannot pass arithmetic QA with a stale Edge deployment
      // that silently omitted source-frozen two-week continuity calibration.
      if(gw>=12&&run.is_current!==true&&
        (players.data||[]).some((r:any)=>!String(r.source_note||"").includes("sustained-starter-policy-v1"))){
        return Response.json({ok:false,pass:false,
          error:"SUSTAINED_STARTER_POLICY_SOURCE_PROVENANCE_MISSING",
          run_id:runId,gameweek:gw,benchmark,no_writes:true},{status:409})
      }
      const roster=run.is_current===true ? null : await sb.from("scout_players").select("id").eq("active",true)
      if(roster?.error)throw roster.error
      const expectedIds=roster ? new Set((roster.data||[]).map((p:any)=>Number(p.id))) : new Set((projections.data||[]).map((p:any)=>Number(p.player_id)))
      const prep=auditMatchAllocation({expectedIds,
        gameweek:gw,fixtures:fixtures.data||[],matchInputs:matches.data||[],
        playerInputs:players.data||[],roleShares:shares.data||[]
      })
      const dist=goalConfig.data
      const alpha=dist?.gate_passed&&String(dist.distribution).toUpperCase()==="NB2"
        ?Number(dist.alpha_used):0
      const realized=auditRealizedModel({
        matchInputs:matches.data||[],matchPredictions:matchPreds.data||[],
        playerInputs:players.data||[],playerProjections:projections.data||[],
        alpha,ownFraction:n(meta.data?.own_goal_fraction,.031),
        simulationCount:Number(run.simulation_count)
      })
      const teamAdvanced=teamStats.data||[]
      const weakZones=(tactical.data||[]).filter((x:any)=>
        Number(x.event_shot_sample||0)<30||String(x.coverage)!=="event_verified")
      const warnings=[
        ...(teamAdvanced.length!==18?["TEAM_SEASON_STATS_INCOMPLETE"]:[]),
        ...(teamAdvanced.some((x:any)=>Number(x.advanced_matches)<Number(x.matches_played))?
          ["TEAM_ADVANCED_XG_LAGS_GOAL_FORM"]:[]),
        ...(weakZones.length?["INFERRED_WEAK_ZONE_NOT_SAFE_FOR_MULTIPLIERS"]:[]),
        ...prep.warnings,...realized.warnings
      ]
      const pass=prep.pass&&realized.pass&&teamAdvanced.length===18
      return Response.json({
        ok:pass,pass,run_id:runId,gameweek:gw,benchmark,
        allocation:prep,distribution:realized,warnings,
        team_advanced_rows:teamAdvanced.length,audit_baseline_through_gameweek:auditStatsWeek,
        inferred_weak_zones:weakZones.length,
        no_writes:true
      },{status:pass?200:409})
    }
    if(action==="audit_joint_release"){
      const [candidate,inputs,config,fixture]=await Promise.all([
        sb.from("scout_model_runs").select("id,gameweek,model_version,config_version,status,is_current,simulation_count").eq("id",jointAnchorId).single(),
        sb.from("scout_replay_player_inputs").select("player_id,availability").eq("gameweek",jointWeek).eq("benchmark_version",jointAnchorBenchmark).order("player_id"),
        sb.from("scout_goal_distribution_config").select("version,alpha_used,gate_benchmark").eq("active",true).order("created_at",{ascending:false}).limit(1).single(),
        sb.from("scout_match_predictions").select("kickoff_at").eq("run_id",jointAnchorId).order("kickoff_at",{ascending:true}).limit(1).single()
      ])
      for(const q of [candidate,inputs,config,fixture])if(q.error)throw q.error
      const base=[config.data.version,config.data.alpha_used!=null?`alpha=${config.data.alpha_used}`:null,config.data.gate_benchmark].filter(Boolean).join("|")
      const binding=checkedJointConfig(candidate.data,base)
      const probe=await boundReleasePlan(sb,jointWeek,"release-audit-no-run","release-audit-no-benchmark",inputs.data)
      const pass=binding.joint&&isJointModel(candidate.data)&&candidate.data.status==="ready"&&candidate.data.simulation_count===50000&&probe.targets.length===456
      const cutoff=Date.parse(fixture.data.kickoff_at)-3600000
      return Response.json({ok:pass,pass,run_id:jointAnchorId,current_run_id:current.id,
        before_deadline:Date.now()<cutoff,players:probe.targets.length,no_writes:true},{status:pass?200:409})
    }
    if(action==="status")return Response.json({ok:true,...status})
    if(action==="close_backtest"){
      if(!status.complete_current)return Response.json({ok:false,error:"current gameweek not fully closed",...status},{status:409})
      // The current live run may be a rolling post-deadline projection.
      // Close historical accuracy against the ORIGINAL frozen backtest run,
      // including its pre-deadline squad recommendations, never the latest.
      const frozenQ=await sb.from("scout_backtest_weeks")
        .select("run_id,snapshot_at,prediction_mode")
        .eq("gameweek",Number(current.gameweek)).single()
      if(frozenQ.error)throw frozenQ.error
      const frozen=frozenQ.data
      const matchQ=await sb.from("scout_match_predictions")
        .select("kickoff_at").eq("run_id",current.id).order("kickoff_at",{ascending:true}).limit(1).single()
      if(matchQ.error)throw matchQ.error
      if(!frozen?.run_id||frozen.prediction_mode!=="live_frozen"||
         !(new Date(frozen.snapshot_at).getTime()<new Date(matchQ.data.kickoff_at).getTime()))
        throw new Error("FROZEN_BACKTEST_RUN_REQUIRED")
      const q=await sb.rpc("scout_close_live_backtest",{p_run_id:frozen.run_id})
      if(q.error)throw q.error
      return Response.json({ok:true,result:q.data,frozen_run_id:frozen.run_id,live_run_id:current.id,...status})
    }
    if(action==="prepare"){
      const result=await prepare(sb,current,status,body)
      return Response.json({ok:true,...result})
    }
    if(action==="prepare_current"){
      const policy=nextForecastPolicy({firstKickoff:status.first_kickoff_at,targetReady:status.target_ready,closed:status.complete_current})
      const result=policy.started?await prepareNextPreview(sb,current,status,body,policy):await prepareCurrentRefresh(sb,current,body)
      return Response.json({ok:true,...result})
    }
    if(action==="resume_preview"){
      const policy=nextForecastPolicy({firstKickoff:status.first_kickoff_at,targetReady:status.target_ready,closed:status.complete_current})
      const runId=String(body.run_id||"")
      const runQ=await sb.from("scout_model_runs").select("id,gameweek,status,simulation_count,is_current,notes").eq("id",runId).single()
      if(runQ.error)throw runQ.error
      const run=runQ.data, key=String(run.notes||"").split(" • ")[0]
      if(!policy.buildPreview||run.is_current||run.status!=="ready"||Number(run.simulation_count)!==50000||
         Number(run.gameweek)!==Number(current.gameweek)+1||!key.startsWith("weekly-preview:"+current.id+":mh"+run.gameweek+":"))
        throw new Error("PREVIEW_RESUME_NOT_ALLOWED")
      const meta=await sb.from("scout_replay_input_meta").select("benchmark_version").eq("gameweek",run.gameweek).like("source_note",key+" •%").single()
      if(meta.error)throw meta.error
      return Response.json({ok:true,reused:true,resume_simulation:true,refresh_required:true,snapshot_allowed:false,preview:true,
        parent_run_id:current.id,run_id:runId,gameweek:run.gameweek,benchmark:meta.data.benchmark_version,
        suspension_return_policy:"verified-xi-ban-return-v2"})
    }
    if(action==="publish_preview"){
      const result=await publishNextPreview(sb,current,status,String(body.run_id||""))
      return Response.json({ok:true,...result})
    }
    if(action==="snapshot"){
      const runId=String(body.run_id||"")
      if(!runId)return Response.json({error:"run_id required"},{status:400})
      const q=await sb.rpc("scout_snapshot_live_backtest",{p_run_id:runId})
      if(q.error)throw q.error
      return Response.json({ok:true,result:q.data})
    }
    if(action==="verify"){
      const expected=Number(body.gameweek||status.target_gameweek)
      const runs=await sb.from("scout_model_runs").select("id,gameweek,is_current,status").eq("is_current",true)
      if(runs.error)throw runs.error
      const pass=(runs.data||[]).length===1&&Number(runs.data?.[0]?.gameweek)===expected&&runs.data?.[0]?.status==="ready"
      return Response.json({ok:pass,pass,current:runs.data?.[0]||null,expected_gameweek:expected},{status:pass?200:409})
    }
    return Response.json({error:"unknown action"},{status:400})
  }catch(error:any){
    return Response.json({error:String(error?.message||error)},{status:500})
  }
})
