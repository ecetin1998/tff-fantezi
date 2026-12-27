import {createClient} from "https://esm.sh/@supabase/supabase-js@2"
import {mh8CalculatedAdvancedLagAccepted,mh10OwnerApprovedAdvancedLagAccepted,mh11OwnerApprovedAdvancedLagAccepted,mh12OwnerApprovedAdvancedLagAccepted,mh13OwnerApprovedAdvancedLagAccepted,mh14OwnerApprovedAdvancedLagAccepted} from "./mh8AdvancedLag.mjs"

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
  const header=decodeJson(parts[0]),payload=decodeJson(parts[1])
  const now=Math.floor(Date.now()/1000)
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
async function officialCoverage(sb:any,gw:number,rows:any[]){
  if(!rows.some(r=>r.source_kind==="tff_official_2026_27"))return null
  const {data,error}=await sb.rpc("scout_tff_week_audit",{g:gw})
  if(error)throw error
  const valid=data?.official===true && data.records===rows.length && data.played===rows.filter(r=>Number(r.minutes)>0).length && data.played>=198 && data.minutes>0
  // Official scoring is complete. Secondary event data may be sparse and stays unknown.
  return {...data,valid,eligible:valid && data.covered>=0.98*data.played && data.uncovered_minutes<=0.01*data.minutes}
}
async function verifiedActions(sb:any,gw:number,rows:any[]){
  if(gw<16||gw>34||!rows.length||!rows.every(w=>w.is_final && w.source_kind==="scout_highlightly_calculated_v1" && w.minutes!=null && Number(w.minutes)>=0 && (Number(w.minutes)>0 || Number(w.points)===0)))return false
  const played=rows.filter(w=>Number(w.minutes)>0)
  const q=await sb.from("scout_verified_weekly_attack").select("player_id,match_id,shots,shots_on_target,key_passes").eq("season","2026-27").eq("gameweek",gw)
  if(q.error)throw q.error
  const ids=new Set(q.data.filter((a:any)=>[a.shots,a.shots_on_target,a.key_passes].every(v=>Number.isInteger(v)&&v>=0)).map((a:any)=>a.match_id+"/"+a.player_id))
  return played.length>=198 && new Set(played.map(w=>w.match_id)).size===9 && played.every(w=>ids.has(w.match_id+"/"+w.player_id))
}
function ageHours(value:string|null|undefined){
  if(!value)return Infinity
  const ts=new Date(value).getTime()
  return Number.isFinite(ts)?Math.max(0,(Date.now()-ts)/36e5):Infinity
}
const JOINT_RELEASE_ANCHOR="628301d2-1dc2-4063-902a-d2c0bd7083dc"
const JOINT_STANDARD_MH15="c32aa862-699b-430c-9f4d-c43963dc6f0a"
const jointLabel=(v:string)=>String(v||"").split("•").some(x=>x.trim()==="joint-scoreline-v3")
function engineSignature(value:string){
  return String(value||"").replace(/\b(?:GW|MH)\s*\d+\b/gi,"GW#").replace(/\s+/g," ").trim()
}
function goalConfigFingerprint(row:any){
  if(!row?.version)return ""
  return [
    row.version,
    row.alpha_used!=null?`alpha=${row.alpha_used}`:null,
    row.gate_benchmark||null
  ].filter(Boolean).join("|")
}
async function latestTimestamp(sb:any,table:string,column:string){
  const q=await sb.from(table).select(column).not(column,"is",null).order(column,{ascending:false}).limit(1).maybeSingle()
  if(q.error)throw q.error
  return q.data?.[column]||null
}
async function upsertGate(sb:any,runId:string,patch:any){
  const existing=await sb.from("scout_run_release_gates").select("*").eq("run_id",runId).maybeSingle()
  if(existing.error)throw existing.error
  const row={
    run_id:runId,
    qa_pass:Boolean(existing.data?.qa_pass),
    data_integrity_pass:Boolean(existing.data?.data_integrity_pass),
    backtest_pass:Boolean(existing.data?.backtest_pass),
    availability_freshness:Boolean(existing.data?.availability_freshness),
    checked_by:"github-actions/model-refresh",
    details:existing.data?.details||{},
    checked_at:new Date().toISOString(),
    ...patch,
    details:{...(existing.data?.details||{}),...(patch.details||{})},
  }
  const w=await sb.from("scout_run_release_gates").upsert(row,{onConflict:"run_id"})
  if(w.error)throw w.error
}

function mh15OwnerApprovedAdvancedLagAccepted({gameweek,activePlayers,stats,teamStats,matches,weekly,advancedWeekly}:any){
  if(Number(gameweek)!==15 || ![activePlayers,stats,teamStats,matches,weekly,advancedWeekly].every(Array.isArray) ||
     activePlayers.length!==456 || stats.length!==456 || teamStats.length!==18 ||
     matches.length!==9 || weekly.length!==456 || advancedWeekly.length!==342) return false;
  const ids=new Set(activePlayers.map((p:any)=>Number(p.id)));
  const matchIds=new Set(matches.map((m:any)=>Number(m.match_id)));
  const played=new Set(weekly.filter((w:any)=>Number(w.minutes)>0).map((w:any)=>Number(w.player_id)));
  const advancedIds=new Set(advancedWeekly.map((a:any)=>Number(a.player_id)));
  if(ids.size!==456 || matchIds.size!==9 || played.size!==272 ||
     new Set(stats.map((s:any)=>Number(s.player_id))).size!==456 ||
     new Set(teamStats.map((t:any)=>Number(t.team_id))).size!==18 ||
     new Set(weekly.map((w:any)=>Number(w.player_id))).size!==456 ||
     advancedIds.size!==342 || [...played].some(id=>!advancedIds.has(id))) return false;
  if(matches.some((m:any)=>m.match_status!=="Bitti" || m.fantasy_closure!=="KAPANDI")) return false;
  if(stats.some((s:any)=>!ids.has(Number(s.player_id)) || Number(s.through_gameweek)!==15 ||
      ![7,9,12,13,14,15].includes(Number(s.advanced_through_gameweek)))) return false;
  if(weekly.some((w:any)=>!ids.has(Number(w.player_id)) || !matchIds.has(Number(w.match_id)) ||
      w.is_final!==true || !Number.isInteger(Number(w.minutes)) || Number(w.minutes)<0 ||
      !Number.isInteger(Number(w.points)) || !Number.isInteger(Number(w.base_points)) ||
      !Number.isInteger(Number(w.bonus_points)) || Number(w.points)!==Number(w.base_points)+Number(w.bonus_points) ||
      Number(w.bonus_points)<0 || Number(w.bonus_points)>3 ||
      (Number(w.minutes)===0 && Number(w.points)!==0))) return false;
  if(weekly.filter((w:any)=>w.source_kind==="mh15_owner_approved_highlightly_events").length!==272 ||
     weekly.filter((w:any)=>w.source_kind==="mh15_owner_approved_nonappearance_zero").length!==184 ||
     weekly.filter((w:any)=>Number(w.minutes)>0).length!==272 ||
     weekly.filter((w:any)=>Number(w.minutes)===0).length!==184) return false;
  return advancedWeekly.every((a:any)=>ids.has(Number(a.player_id)) && Number(a.gameweek)===15);
}

Deno.serve(async(req:Request)=>{
  try{
    if(!(await authorized(req)))return Response.json({error:"unauthorized"},{status:401})
    const body=await req.json().catch(()=>({}))
    const stage=String(body.stage||"")
    const runId=body.run_id?String(body.run_id):null
    const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)

    if(stage==="ingest"){
      const endpoint=String(Deno.env.get("SCOUT_INGEST_URL")||"").trim()
      const strict=body.strict!==false
      let upstreamStatus:number|null=null
      let upstreamError:string|null=null
      let internal:any=null
      if(!endpoint){
        const sync=await sb.rpc("scout_ingest",{p_fetch:!strict})
        if(sync.error) return Response.json({error:"scout_ingest",detail:sync.error.message},{status:502})
        internal=sync.data
        upstreamStatus=internal?.queued?202:200
      }else{
        const token=String(Deno.env.get("SCOUT_INGEST_TOKEN")||"").trim()
        try{
          const response=await fetch(endpoint,{method:"POST",headers:token?{authorization:"Bearer "+token}:{}})
          upstreamStatus=response.status
          if(!response.ok)upstreamError="upstream ingest failed"
        }catch(error:any){
          upstreamError=String(error?.message||error)
        }
        if(upstreamError&&strict)return Response.json({error:upstreamError,status:upstreamStatus,upstream_configured:true},{status:502})
      }
      const sources={
        availability:await latestTimestamp(sb,"scout_availability","checked_at"),
        player_stats:await latestTimestamp(sb,"scout_player_season_stats","updated_at"),
        team_stats:await latestTimestamp(sb,"scout_team_season_stats","source_updated_at"),
        match_history:await latestTimestamp(sb,"scout_match_history","source_updated_at"),
        weekly_points:await latestTimestamp(sb,"scout_player_weekly_points","source_updated_at"),
      }
      const currentRun=await sb.from("scout_model_runs").select("gameweek").eq("is_current",true).eq("status","ready").limit(1).single()
      if(currentRun.error)throw currentRun.error
      const gw=Number(currentRun.data.gameweek)
      const [playersQ,pstatsQ,tstatsQ,histQ,weeklyQ,targetQ,advancedWeeklyQ]=await Promise.all([
        sb.from("scout_players").select("id").eq("active",true),
        sb.from("scout_player_season_stats").select("player_id,through_gameweek,advanced_through_gameweek,minutes").eq("season","2026-27").eq("through_gameweek",gw),
        sb.from("scout_team_season_stats").select("team_id").eq("through_gameweek",gw),
        sb.from("scout_match_history").select("match_id,match_status,fantasy_closure").eq("season","2026-27").eq("gameweek",gw),
        sb.from("scout_player_weekly_points").select("player_id,match_id,minutes,points,base_points,bonus_points,source_kind,is_final").eq("gameweek",gw),
        sb.from("scout_match_history").select("match_id,home_team_id,away_team_id").eq("season","2026-27").eq("gameweek",gw+1),
        sb.from("scout_player_advanced_weekly").select("player_id,gameweek").neq("source","final_nonappearance_zero").eq("season","2026-27").eq("gameweek",gw)
      ])
      for(const q of [playersQ,pstatsQ,tstatsQ,histQ,weeklyQ,targetQ,advancedWeeklyQ])if(q.error)throw q.error
      const activeIds=new Set((playersQ.data||[]).map((x:any)=>Number(x.id)))
      const activeStats=(pstatsQ.data||[]).filter((x:any)=>activeIds.has(Number(x.player_id)))
      const playedCurrentIds=new Set((weeklyQ.data||[]).filter((x:any)=>Number(x.minutes||0)>0).map((x:any)=>Number(x.player_id)))
      const advancedMissing=activeStats.filter((x:any)=>playedCurrentIds.has(Number(x.player_id))&&Number(x.advanced_through_gameweek||0)<gw)
      // MH8, MH10 and MH11 owner-approved weeks may use source-labelled, audited
      // historical xG/xA without changing advanced freshness markers.
      const lagInputs={
        gameweek:gw,activePlayers:playersQ.data||[],stats:activeStats,
        teamStats:tstatsQ.data||[],matches:histQ.data||[],weekly:weeklyQ.data||[]
      }
      const acceptedLag=mh8CalculatedAdvancedLagAccepted(lagInputs)||
        mh10OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh11OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh12OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh13OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh14OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh15OwnerApprovedAdvancedLagAccepted({...lagInputs,advancedWeekly:advancedWeeklyQ.data||[]})
      const fixtureCount=(histQ.data||[]).length
      const finalMatches=new Set((weeklyQ.data||[]).filter((x:any)=>x.is_final).map((x:any)=>String(x.match_id))).size
      const targetTeams=new Set((targetQ.data||[]).flatMap((x:any)=>[Number(x.home_team_id),Number(x.away_team_id)]))
      const coverage={
        gameweek:gw,
        active_players:activeIds.size,
        player_stats:activeStats.length,
        team_stats:(tstatsQ.data||[]).length,
        fixtures:fixtureCount,
        closed_fixtures:(histQ.data||[]).filter((x:any)=>x.match_status==="Bitti"&&x.fantasy_closure==="KAPANDI").length,
        final_actual_matches:finalMatches,
        advanced_missing_played:advancedMissing.length,
        approved_independent_advanced_lag:acceptedLag,
        target_gameweek:gw+1,
        target_fixtures:(targetQ.data||[]).length,
        target_teams:targetTeams.size
      }
      const official=await officialCoverage(sb,gw,weeklyQ.data||[])
      const currentEvidence=official?.eligible ?? await verifiedActions(sb,gw,weeklyQ.data||[])
      const coverageIssues=[
        activeStats.length!==activeIds.size?"player_stats":null,
        (tstatsQ.data||[]).length!==18?"team_stats":null,
        advancedMissing.length&&!acceptedLag&&!currentEvidence?"advanced_stats":null,
        fixtureCount>0&&coverage.closed_fixtures!==fixtureCount?"match_closure":null,
        fixtureCount>0&&finalMatches!==fixtureCount?"weekly_actuals":null,
        !(targetQ.data||[]).length||targetTeams.size!==18?"next_fixtures":null
      ].filter(Boolean)
      const stale=Object.entries(sources).filter(([,value])=>ageHours(value as string)>24).map(([name,value])=>({name,value,age_hours:ageHours(value as string)}))
      const ok=!upstreamError&&!stale.length&&!coverageIssues.length
      if(!ok&&strict)return Response.json({ok:false,error:upstreamError||"source data is stale",sources,stale,coverage,coverage_issues:coverageIssues,upstream_configured:Boolean(endpoint||internal),ingest:internal,upstream_status:upstreamStatus},{status:409})
      return Response.json({ok,sources,stale,coverage,coverage_issues:coverageIssues,upstream_configured:Boolean(endpoint||internal),upstream_called:Boolean(endpoint||internal),ingest:internal,upstream_status:upstreamStatus,upstream_error:upstreamError})
    }

    if(stage==="advanced_freshness"){
      const current=await sb.from("scout_model_runs").select("gameweek").eq("is_current",true).eq("status","ready").limit(1).single()
      if(current.error)throw current.error
      const gw=Number(current.data.gameweek)
      const latestStats=await sb.from("scout_player_season_stats").select("through_gameweek").eq("season","2026-27").order("through_gameweek",{ascending:false}).limit(1).maybeSingle()
      if(latestStats.error)throw latestStats.error
      const observedGw=Number(latestStats.data?.through_gameweek||0)
      if(!observedGw)return Response.json({ok:false,pass:false,current_gameweek:gw,error:"no season stats coverage"},{status:409})
      const [participantsQ,statsQ,allWeeklyQ,teamsQ,matchesQ,activeQ,advancedWeeklyQ]=await Promise.all([
        sb.from("scout_player_weekly_points").select("player_id,minutes").eq("gameweek",observedGw).gt("minutes",0),
        sb.from("scout_player_season_stats").select("player_id,through_gameweek,advanced_through_gameweek").eq("season","2026-27").eq("through_gameweek",observedGw),
        sb.from("scout_player_weekly_points").select("player_id,match_id,minutes,points,base_points,bonus_points,source_kind,is_final").eq("gameweek",observedGw),
        sb.from("scout_team_season_stats").select("team_id").eq("through_gameweek",observedGw),
        sb.from("scout_match_history").select("match_id,match_status,fantasy_closure").eq("season","2026-27").eq("gameweek",observedGw),
        sb.from("scout_players").select("id").eq("active",true),
        sb.from("scout_player_advanced_weekly").select("player_id,gameweek").neq("source","final_nonappearance_zero").eq("season","2026-27").eq("gameweek",observedGw)
      ])
      for(const q of [participantsQ,statsQ,allWeeklyQ,teamsQ,matchesQ,activeQ,advancedWeeklyQ])if(q.error)throw q.error
      const lagInputs={
        gameweek:observedGw,activePlayers:activeQ.data||[],
        stats:statsQ.data||[],teamStats:teamsQ.data||[],
        matches:matchesQ.data||[],weekly:allWeeklyQ.data||[]
      }
      const acceptedLag=mh8CalculatedAdvancedLagAccepted(lagInputs)||
        mh10OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh11OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh12OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh13OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh14OwnerApprovedAdvancedLagAccepted(lagInputs)||
        mh15OwnerApprovedAdvancedLagAccepted({...lagInputs,advancedWeekly:advancedWeeklyQ.data||[]})
      const participantIds=new Set((participantsQ.data||[]).map((x:any)=>Number(x.player_id)))
      const markers=new Map((statsQ.data||[]).map((x:any)=>[Number(x.player_id),Number(x.advanced_through_gameweek||0)]))
      const remaining=[...participantIds].filter((id:number)=>(markers.get(id)||0)<observedGw)
      // Historical exception checks the original observations, excluding synthetic DNP rows.
      const official=await officialCoverage(sb,observedGw,allWeeklyQ.data||[])
      const evidence=official ? official.valid && official.covered===official.played : await verifiedActions(sb,observedGw,allWeeklyQ.data||[])
      const pass=official ? official.eligible : acceptedLag || remaining.length===0 || evidence
      return Response.json({
        ok:pass,pass,current_gameweek:gw,observed_gameweek:observedGw,
        official_coverage:official,verified_weekly_actions:evidence,played_players:participantIds.size,advanced_current:participantIds.size-remaining.length,
        stale_played_players:remaining.length,stale_player_ids:remaining.slice(0,30),
        approved_independent_advanced_lag:acceptedLag,
        advanced_data_through_gameweek:remaining.length?Math.min(...(statsQ.data||[]).map((s:any)=>Number(s.advanced_through_gameweek||0))):observedGw,
        note:official ? "Official scoring audited; see official_coverage for missing secondary data. No imputation." : evidence && remaining.length ? "All played actions verified. Missing seasonal xG/xA remains unknown." : acceptedLag && observedGw===15
          ? "Owner-approved MH15→MH16 exception: all participants covered by weekly actions; incomplete season xG/xA separately tracked"
          : acceptedLag
            ? `MH${observedGw} owner-approved independent actuals; xG/xA stale for some players (markers preserved)`
            : pass
              ? `advanced data covers all MH${observedGw} participants`
              : `played-player advanced data must be ingested through MH${observedGw}`
      },{status:pass?200:409})
    }

    if(stage==="candidate"){
      const current=await sb.from("scout_model_runs").select("id,generated_at,source_updated_at").eq("is_current",true).maybeSingle()
      if(current.error)throw current.error
      const q=await sb.from("scout_model_runs")
        .select("id,gameweek,model_version,generated_at,source_updated_at,status,is_current")
        .eq("status","ready").eq("is_current",false)
        .order("generated_at",{ascending:false}).limit(1).maybeSingle()
      if(q.error)throw q.error
      if(!q.data)return Response.json({error:"no ready candidate run"},{status:409})
      if(current.data?.generated_at&&new Date(q.data.generated_at)<=new Date(current.data.generated_at)){
        return Response.json({error:"candidate is not newer than current run",candidate:q.data,current:current.data},{status:409})
      }
      return Response.json({ok:true,run_id:q.data.id,gameweek:q.data.gameweek,candidate:q.data})
    }

    if(!runId)return Response.json({error:"run_id required"},{status:400})

    if(stage==="qa"){
      const q=await sb.rpc("scout_run_qa",{p_run_id:runId})
      if(q.error)throw q.error
      const pass=Boolean(q.data?.pass)
      await upsertGate(sb,runId,{qa_pass:pass,details:{model_qa:q.data}})
      return Response.json({ok:pass,pass,result:q.data},{status:pass?200:409})
    }

    if(stage==="integrity"){
      const q=await sb.rpc("scout_data_integrity_qa",{p_run_id:runId})
      if(q.error)throw q.error
      const pass=Boolean(q.data?.pass)
      let av=await sb.from("scout_availability").select("checked_at").eq("run_id",runId).order("checked_at",{ascending:false}).limit(1).maybeSingle()
      if(av.error)throw av.error
      let availabilitySourceRunId=runId
      if(!av.data?.checked_at){
        const candidate=await sb.from("scout_model_runs").select("gameweek").eq("id",runId).single()
        if(candidate.error)throw candidate.error
        const current=await sb.from("scout_model_runs").select("id,gameweek").eq("is_current",true).eq("status","ready").limit(1).single()
        if(current.error)throw current.error
        if(Number(current.data.gameweek)===Number(candidate.data.gameweek)){
          av=await sb.from("scout_availability").select("checked_at").eq("run_id",current.data.id).order("checked_at",{ascending:false}).limit(1).maybeSingle()
          if(av.error)throw av.error
          availabilitySourceRunId=current.data.id
        }
      }
      const availabilityFresh=ageHours(av.data?.checked_at)<=24
      await upsertGate(sb,runId,{data_integrity_pass:pass,availability_freshness:availabilityFresh,details:{data_integrity:q.data,availability_source_run_id:availabilitySourceRunId}})
      return Response.json({ok:pass&&availabilityFresh,pass,availability_freshness:availabilityFresh,availability_source_run_id:availabilitySourceRunId,result:q.data},{status:pass&&availabilityFresh?200:409})
    }

    if(stage==="bugfix"){
      const q=await sb.rpc("scout_model_bugfix_qa",{p_run_id:runId})
      if(q.error)throw q.error
      const pass=Boolean(q.data?.pass)
      await upsertGate(sb,runId,{details:{bugfix_qa:q.data}})
      return Response.json({ok:pass,pass,result:q.data},{status:pass?200:409})
    }

    if(stage==="replay"){
      if(body.pass!==true)return Response.json({error:"replay must explicitly pass"},{status:409})
      await upsertGate(sb,runId,{backtest_pass:true,details:{replay:body.details||{pass:true}}})
      return Response.json({ok:true,pass:true})
    }

    if(stage==="model_gate"){
      const cycle=await sb.from("scout_weekly_lifecycle")
        .select("source_run_id,candidate_run_id,target_gameweek")
        .eq("candidate_run_id",runId).maybeSingle()
      if(cycle.error)throw cycle.error
      const parentRunId=cycle.data?.source_run_id||String(body.parent_run_id||"").trim()||null
      if(!parentRunId)return Response.json({error:"model validation parent missing"},{status:409})
      const [parent,candidate,goalDist]=await Promise.all([
        sb.from("scout_model_runs").select("id,gameweek,model_version,config_version").eq("id",parentRunId).single(),
        sb.from("scout_model_runs").select("id,gameweek,model_version,config_version").eq("id",runId).single(),
        sb.from("scout_goal_distribution_config")
          .select("version,distribution,alpha_used,active,gate_passed,gate_benchmark")
          .eq("active",true).order("created_at",{ascending:false}).limit(1).maybeSingle(),
      ])
      for(const q of [parent,candidate,goalDist])if(q.error)throw q.error
      let reference=parent.data
      // Only the persisted weekly lifecycle may move from the scoped MH15
      // trial to its already-validated standard engine for MH16.
      if(cycle.data?.source_run_id===parent.data.id&&Number(cycle.data?.target_gameweek)===16&&
         Number(parent.data.gameweek)===15&&jointLabel(parent.data.model_version)&&
         Number(candidate.data.gameweek)===16&&!jointLabel(candidate.data.model_version)){
        const baseline=await sb.from("scout_model_runs").select("id,gameweek,model_version,config_version")
          .eq("id",JOINT_STANDARD_MH15).eq("gameweek",15).single()
        if(baseline.error)throw baseline.error
        if(jointLabel(baseline.data.model_version))throw new Error("JOINT_RELEASE_STANDARD_PARENT_INVALID")
        reference=baseline.data
      }
      const parentGate=await sb.from("scout_run_release_gates").select("backtest_pass").eq("run_id",reference.id).single()
      if(parentGate.error)throw parentGate.error
      const sameEngine=engineSignature(reference.model_version)===engineSignature(candidate.data.model_version)
      const sameConfig=String(reference.config_version||"")===String(candidate.data.config_version||"")
      const activeGoalConfig=goalConfigFingerprint(goalDist.data)
      const gatedGoalDistChange=Boolean(
        !sameConfig&&goalDist.data?.active===true&&goalDist.data?.gate_passed===true&&
        String(goalDist.data?.distribution||"").toUpperCase()==="NB2"&&Number(goalDist.data?.alpha_used||0)>0&&
        String(candidate.data.config_version||"")===activeGoalConfig
      )
      const pass=sameEngine&&Boolean(parentGate.data.backtest_pass)&&(sameConfig||gatedGoalDistChange)
      await upsertGate(sb,runId,{
        backtest_pass:pass,
        details:{model_validation:{
          pass,same_engine:sameEngine,same_config:sameConfig,gated_goal_distribution_change:gatedGoalDistChange,
          goal_distribution_gate:goalDist.data?.gate_benchmark||null,inherited_from:reference.id,
          reason:!sameEngine
            ?"engine changed; full leakage-safe validation is required"
            :sameConfig
              ?"engine and config unchanged; inherit prior leakage-safe replay gate"
              :gatedGoalDistChange
                ?"goal distribution config changed through its recorded 50K component gate"
                :"config changed without an approved component gate"
        }}
      })
      return Response.json({
        ok:pass,pass,same_engine:sameEngine,same_config:sameConfig,
        gated_goal_distribution_change:gatedGoalDistChange,inherited_from:reference.id
      },{status:pass?200:409})
    }

    if(stage==="promote"){
      // Stop late in-week refreshes from being promoted after all real football
      // results are final. New-GW candidates are unaffected by this guard.
      const [candidateQ,activeQ]=await Promise.all([
        sb.from("scout_model_runs").select("gameweek,is_current,model_version,notes").eq("id",runId).single(),
        sb.from("scout_model_runs").select("id,gameweek,model_version").eq("is_current",true).single()
      ])
      if(candidateQ.error)throw candidateQ.error
      if(activeQ.error)throw activeQ.error
      if(String(candidateQ.data.notes||"").startsWith("weekly-preview:"))return Response.json({error:"PREVIEW_CANNOT_PROMOTE_AS_OFFICIAL"},{status:409})
      const candidateWeek=Number(candidateQ.data.gameweek)
      if(candidateWeek===15&&Number(activeQ.data.gameweek)===15&&
         jointLabel(activeQ.data.model_version)&&!jointLabel(candidateQ.data.model_version))
        return Response.json({error:"JOINT_RELEASE_SAME_WEEK_DOWNGRADE_BLOCKED"},{status:409})
      if(runId===JOINT_RELEASE_ANCHOR&&!candidateQ.data.is_current){
        const first=await sb.from("scout_match_predictions").select("kickoff_at").eq("run_id",runId)
          .order("kickoff_at",{ascending:true}).limit(1).single()
        if(first.error)throw first.error
        const cutoff=Date.parse(first.data.kickoff_at)-3600000
        if(activeQ.data.id!==JOINT_STANDARD_MH15||!Number.isFinite(cutoff)||Date.now()>=cutoff)
          return Response.json({error:"JOINT_RELEASE_PARENT_OR_DEADLINE_CHANGED"},{status:409})
      }
      if(candidateWeek===Number(activeQ.data.gameweek)&&!candidateQ.data.is_current){
        const first=await sb.from("scout_match_predictions").select("kickoff_at").eq("run_id",activeQ.data.id).order("kickoff_at").limit(1).single()
        if(first.error)throw first.error
        if(Date.now()>=Date.parse(first.data.kickoff_at))return Response.json({ok:false,reason:"GAMEWEEK_FORECAST_FROZEN_AT_KICKOFF",promotion_blocked:true},{status:409})
        const finalQ=await sb.from("scout_match_history")
          .select("match_id,match_status,home_goals,away_goals")
          .eq("season","2026-27").eq("gameweek",candidateWeek)
        if(finalQ.error)throw finalQ.error
        if((finalQ.data||[]).length===9&&
           (finalQ.data||[]).every((m:any)=>m.match_status==="Bitti"&&
             m.home_goals!==null&&m.away_goals!==null))
          return Response.json({
            ok:false,reason:"ALL_FOOTBALL_RESULTS_FINAL_AWAITING_FANTASY_ACTUALS",
            gameweek:candidateWeek,promotion_blocked:true
          },{status:409})
      }
      const q=await sb.rpc("scout_promote_run",{p_run_id:runId})
      if(q.error)throw q.error
      return Response.json({ok:true,result:q.data})
    }

    return Response.json({error:"unknown stage"},{status:400})
  }catch(error:any){
    return Response.json({error:String(error?.message||error)},{status:500})
  }
})
