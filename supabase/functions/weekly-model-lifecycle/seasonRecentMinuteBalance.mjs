// Selection weights, not projected minutes. Preserve the simulator's 11/990
// pre-red-card budget and its separate duration distribution.
export const MINUTE_BALANCE_POLICY="season-recent-minute-balance-v1";
const finite=v=>v!==null&&v!==undefined&&Number.isFinite(Number(v));
const stamp=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
const mean=(rows,fn)=>rows.length?rows.reduce((n,r)=>n+fn(r),0)/rows.length:0;
const key=(r)=>Number(r.match_id)+":"+Number(r.player_id);

export function indexMinuteBalanceEvidence({weekly=[],boxes=[],matches=[],targetWeek,cutoffAt}={}){
  const target=Number(targetWeek),cutoff=stamp(cutoffAt);
  if(!Number.isInteger(target)||target<2||cutoff===null)throw new Error("MINUTE_BALANCE_INVALID_CUTOFF");
  const fixtures=new Map(matches.filter(m=>m.match_status==="Bitti"&&Number(m.gameweek)<target&&stamp(m.kickoff_at)!==null&&stamp(m.kickoff_at)<cutoff).map(m=>[Number(m.match_id),m]));
  const boxMap=new Map(),duplicateBoxes=new Set();
  for(const h of boxes){
    const match=fixtures.get(Number(h.match_id)),obs=stamp(h.observed_at);
    if(!match||Number(h.gameweek)!==Number(match.gameweek)||obs===null||obs>=cutoff||obs<=stamp(match.kickoff_at)||!finite(h.minutes)||!finite(h.team_id)||![Number(match.home_team_id),Number(match.away_team_id)].includes(Number(h.team_id)))continue;
    const k=key(h);
    if(boxMap.has(k))duplicateBoxes.add(k);
    else boxMap.set(k,h);
  }
  const byPlayer=new Map(),seen=new Set(),duplicateWeeks=new Set();
  for(const r of weekly){
    const match=fixtures.get(Number(r.match_id)),w=Number(r.gameweek),created=stamp(r.created_at),observed=stamp(r.source_updated_at);
    if(!match||Number(match.gameweek)!==w||!r.is_final||!finite(r.minutes)||Number(r.minutes)<0||Number(r.minutes)>90||created===null||observed===null||created>=cutoff||observed>=cutoff)continue;
    // The historical club must be identified, not inferred from the fact
    // that the current club happened to be one of the two participants.
    const home=r.team_name===match.home_team_name&&typeof r.team_name==="string";
    const away=r.team_name===match.away_team_name&&typeof r.team_name==="string";
    if(home===away||observed<=stamp(match.kickoff_at)||created<=stamp(match.kickoff_at))continue;
    const historicalTeam=Number(home?match.home_team_id:match.away_team_id);
    const k=key(r),wk=Number(r.player_id)+":"+w;
    if(seen.has(wk)){duplicateWeeks.add(wk);continue}seen.add(wk);
    const raw=duplicateBoxes.has(k)?null:boxMap.get(k);
    const h=raw&&Number(raw.team_id)===historicalTeam&&Math.abs(Number(raw.minutes)-Number(r.minutes))<=1?raw:null;
    // Unknown zeros are not a benching observation. Only an explicitly
    // recorded unused substitute is negative role evidence.
    const dnp=Number(r.minutes)===0&&h?.is_substitute===true&&Number(h.minutes)===0;
    if(Number(r.minutes)===0&&!dnp)continue;
    const started=h?.is_substitute===true?false:h?.is_substitute===false?true:null;
    const id=Number(r.player_id),list=byPlayer.get(id)||[];
    list.push({week:w,minutes:Number(r.minutes),started,dnp,team:historicalTeam,teams:[Number(match.home_team_id),Number(match.away_team_id)]});
    byPlayer.set(id,list);
  }
  for(const [id,rows] of byPlayer)byPlayer.set(id,rows.filter(r=>!duplicateWeeks.has(id+":"+r.week)));
  return byPlayer;
}

export async function fetchMinuteBalanceEvidence(sb,targetWeek,cutoffAt,matches){
  const page=async(table,cols,build)=>{
    const all=[];
    for(let offset=0;offset<20000;offset+=500){
      const res=await build(sb.from(table).select(cols)).range(offset,offset+499);
      if(res.error)throw res.error;
      const rows=res.data||[];all.push(...rows);
      if(rows.length<500)return all;
    }
    throw new Error("MINUTE_BALANCE_PAGINATION_LIMIT_"+table);
  };
  const [weekly,boxes]=await Promise.all([
    page("scout_player_weekly_points","player_id,gameweek,match_id,team_name,minutes,is_final,created_at,source_updated_at",q=>q.lt("gameweek",targetWeek).eq("is_final",true).lt("created_at",cutoffAt).lt("source_updated_at",cutoffAt).order("gameweek").order("player_id").order("match_id")),
    page("scout_highlightly_player_matches","player_id,provider_player_id,team_id,gameweek,match_id,minutes,is_substitute,observed_at",q=>q.eq("season","2026-27").lt("gameweek",targetWeek).not("player_id","is",null).lt("observed_at",cutoffAt).order("gameweek").order("match_id").order("provider_player_id"))
  ]);
  return indexMinuteBalanceEvidence({weekly,boxes,matches,targetWeek,cutoffAt});
}

export function seasonRecentMinuteBalance({role,bench,history=[],teamId,targetWeek,availability,protectedRole=false}={}){
  let r=Number(role),b=Number(bench);
  const unchanged=()=>({role:r,bench:b,reason:"unchanged"});
  if(!finite(role)||r<=0||r>=1||!finite(bench)||b<0||!finite(teamId)||!Number.isInteger(Number(targetWeek))||protectedRole||Number(availability)<.8||!finite(availability))return unchanged();
  const target=Number(targetWeek),team=Number(teamId);
  const h=history.filter(x=>x.week<target&&(x.team===null?x.teams?.includes(team):x.team===team));
  const recent=h.filter(x=>x.week>=target-4);
  const active=h.filter(x=>x.minutes>0);
  const last=recent.find(x=>x.week===target-1);
  // 60+ minutes is only a weaker role proxy when a source lineup is absent.
  // It is never labelled a verified first XI.
  const startProxy=x=>x.started===true?1:x.started===false?0:x.minutes>=60?1:0;
  const seasonMin=mean(h,x=>x.minutes),recentMin=mean(recent,x=>x.minutes);
  const blendMin=.65*seasonMin+.35*recentMin;
  const blendStart=.65*mean(h,startProxy)+.35*mean(recent,startProxy);
  let reason="unchanged";
  if(h.length>=5&&recent.length>=2&&last?.minutes>=45&&active.length>=5){
    const targetRole=Math.min(.95,.10+.90*(.7*blendStart+.3*blendMin/90));
    if(blendMin>=60&&blendStart>=.68&&targetRole>r){r=targetRole;reason="regular";}
  }
  const recentDnp=recent.filter(x=>x.dnp).length;
  const recentSubs=recent.filter(x=>x.started===false&&x.minutes>0).length;
  const lastThree=recent.filter(x=>x.week>=target-3);
  if(lastThree.length===3&&new Set(lastThree.map(x=>x.week)).size===3&&lastThree.every(x=>x.dnp)){
    r=Math.min(r,.05);b=Math.min(b,.04);reason="unused";
  }else if(recentSubs+recentDnp>=3&&recent.every(x=>x.started===false)){
    const seasonBench=h.filter(x=>x.started===false);
    const seasonSubRate=mean(seasonBench,x=>+(x.minutes>0));
    const recentSubRate=recentSubs/(recentSubs+recentDnp);
    b=.04+3*(.65*seasonSubRate+.35*recentSubRate);
    if(recentSubs>=2&&r>.25){r=.25;reason="sub";}
    else if(recentDnp>=2&&recentSubs===0){r=Math.min(r,.12);reason="unused";}
    else if(reason==="unchanged")reason="bench";
  }
  return {role:r,bench:b,reason,seasonMinutes:seasonMin,recentMinutes:recentMin,evidence:h.length,recentEvidence:recent.length};
}
