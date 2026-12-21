export function istanbulNextMidnight(firstKickoff) {
  const t=Date.parse(firstKickoff);
  if(!Number.isFinite(t))return null;
  // Türkiye uses UTC+03:00 year-round. Date arithmetic handles month/year rollover.
  const local=new Date(t+3*3600000);
  return new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+1)-3*3600000).toISOString();
}
export function nextForecastPolicy({firstKickoff,now=Date.now(),targetReady=false,closed=false}){
  const kickoff=Date.parse(firstKickoff),at=Number(now);
  const cutoverAt=istanbulNextMidnight(firstKickoff);
  const started=Number.isFinite(kickoff)&&at>=kickoff;
  return {started,cutoverAt,buildPreview:started&&targetReady&&!closed,publicPreview:started&&targetReady&&at>=Date.parse(cutoverAt)};
}
export function previewMatchEvidence({players,matches,observations,finalRows,week}){
  const teams=new Map(players.map(p=>[Number(p.id),Number(p.team_id)]));
  const fixture=new Map(matches.filter(m=>Number(m.gameweek)===Number(week)&&m.match_status==="Bitti"&&m.home_goals!=null&&m.away_goals!=null).map(m=>[String(m.match_id),m]));
  const already=new Set(finalRows.filter(r=>Number(r.gameweek)===Number(week)).map(r=>Number(r.player_id)));
  const grouped=new Map();
  for(const o of observations){
    const id=Number(o.player_id),team=Number(o.team_id),minutes=Number(o.minutes),match=fixture.get(String(o.match_id));
    if(!match||already.has(id)||teams.get(id)!==team||![Number(match.home_team_id),Number(match.away_team_id)].includes(team)||!(minutes>0&&minutes<=130))continue;
    if(!grouped.has(id))grouped.set(id,[]);
    grouped.get(id).push(o);
  }
  return [...grouped.entries()].flatMap(([id,rows])=>rows.length===1?[{...rows[0],player_id:id,gameweek:week,points:null,is_final:true,source_kind:"preview_confirmed_match_minutes",source_updated_at:rows[0].observed_at,created_at:rows[0].observed_at}]:[]);
}
export function scopedPreviewAvailability(row,cases,targetWeek,kickoffAt,health){
  const activeCase=cases.some(c=>(c.affected_gameweeks||[]).some(w=>Number(w)===Number(targetWeek)));
  if(activeCase)return row; // the verified case was already applied by scopeVerifiedBan
  // An unscoped one-match ban from the previous/current fixture must not be recycled.
  if(row.availability_type==="suspensions")return {...row,availability_type:"baseline",availability_probability:1,reason:null,canonical_reason:null,source_reason:null,suspension_fixture:null,suspension_end:null,detail_source_label:"preview_no_target_week_ban"};
  if(health)return {...row,availability_type:health.availability_type,availability_probability:Number(health.availability_probability),reason:health.reason,canonical_reason:health.reason,source_reason:health.reason,source_url:health.source_url,detail_source_label:"verified_target_health",detail_source_url:health.source_url};
  const expected=String(row.expected_return_date||"").slice(0,10);
  const date=String(kickoffAt||"").slice(0,10);
  if(row.availability_type==="injuries"&&expected&&date&&expected<date){
    // A projected return is not proof of fitness; keep an explicit bounded risk.
    return {...row,availability_type:"risk",availability_probability:Math.max(Number(row.availability_probability||0),0.65),detail_source_label:"preview_expected_return_before_fixture"};
  }
  return row;
}
export function contentRows(rows,keys){
  return rows.map(row=>keys.map(k=>row[k]??null)).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
