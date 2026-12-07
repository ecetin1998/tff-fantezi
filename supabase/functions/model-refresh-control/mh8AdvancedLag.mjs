/**
 * One-time explicit MH8 owner-approved source fallback for MH9 forecasting:
 * advanced xG/xA remain at MH7, while MH8 actual goals, minutes and base/bonus
 * Fantasy points are finalized with independent source provenance.
 * This never changes/forges advanced_through_gameweek.
 */
export function mh8CalculatedAdvancedLagAccepted({gameweek,activePlayers,stats,teamStats,matches,weekly}) {
  if(Number(gameweek)!==8 || !Array.isArray(activePlayers) || activePlayers.length!==456 ||
     !Array.isArray(stats) || stats.length!==456 ||
     !Array.isArray(teamStats) || teamStats.length!==18 ||
     !Array.isArray(matches) || matches.length!==9 ||
     !Array.isArray(weekly) || weekly.length!==456)return false;
  const ids=new Set(activePlayers.map(x=>Number(x.id)));
  if(ids.size!==456 || new Set(stats.map(x=>Number(x.player_id))).size!==456 ||
     new Set(teamStats.map(x=>Number(x.team_id))).size!==18 ||
     new Set(matches.map(x=>Number(x.match_id))).size!==9 ||
     new Set(weekly.map(x=>Number(x.player_id))).size!==456)return false;
  if(stats.some(s=>!ids.has(Number(s.player_id)) ||
       Number(s.through_gameweek)!==8 || Number(s.advanced_through_gameweek)!==7))
    return false;
  if(matches.some(x=>x.match_status!=="Bitti" || x.fantasy_closure!=="KAPANDI"))
    return false;
  if(weekly.some(w=>!ids.has(Number(w.player_id)) || w.is_final!==true ||
      w.source_kind!=="independently_calculated_source_events" ||
      w.minutes==null || !Number.isFinite(Number(w.minutes)) || Number(w.minutes)<0 ||
      !Number.isInteger(Number(w.points)) ||
      !Number.isInteger(Number(w.base_points)) ||
      !Number.isInteger(Number(w.bonus_points)) ||
      Number(w.points)!==Number(w.base_points)+Number(w.bonus_points) ||
      Number(w.bonus_points)<0 || Number(w.bonus_points)>3))return false;
  if(weekly.filter(w=>Number(w.minutes)>0).length!==286 ||
     weekly.filter(w=>Number(w.minutes)===0 && Number(w.points)===0).length!==170 ||
     weekly.reduce((sum,w)=>sum+Number(w.points),0)!==803 ||
     weekly.reduce((sum,w)=>sum+Number(w.bonus_points),0)!==113)return false;
  return true;
}

/**
 * MH10-only user-approved independent closure for generating MH11.
 * Historical xG/xA may lag; this never forges advanced_through_gameweek.
 * All scores and match closings must match the observed 2026-27 MH10 snapshot.
 */
export function mh10OwnerApprovedAdvancedLagAccepted({gameweek,activePlayers,stats,teamStats,matches,weekly}) {
  if(Number(gameweek)!==10 ||
     !Array.isArray(activePlayers) || activePlayers.length!==456 ||
     !Array.isArray(stats) || stats.length!==456 ||
     !Array.isArray(teamStats) || teamStats.length!==18 ||
     !Array.isArray(matches) || matches.length!==9 ||
     !Array.isArray(weekly) || weekly.length!==456) return false;
  const ids=new Set(activePlayers.map(x=>Number(x.id)));
  if(ids.size!==456 || new Set(stats.map(x=>Number(x.player_id))).size!==456 ||
     new Set(teamStats.map(x=>Number(x.team_id))).size!==18 ||
     new Set(matches.map(x=>Number(x.match_id))).size!==9 ||
     new Set(weekly.map(x=>Number(x.player_id))).size!==456) return false;
  if(matches.some(x=>x.match_status!=="Bitti" || x.fantasy_closure!=="KAPANDI"))return false;
  if(stats.some(s=>!ids.has(Number(s.player_id)) ||
      Number(s.through_gameweek)!==10 ||
      ![7,9,10].includes(Number(s.advanced_through_gameweek))))return false;
  if(weekly.some(w=>!ids.has(Number(w.player_id)) || w.is_final!==true ||
      w.source_kind!=="mh10_owner_approved_independent_score_events" ||
      w.minutes==null || !Number.isFinite(Number(w.minutes)) || Number(w.minutes)<0 ||
      !Number.isInteger(Number(w.points)) ||
      !Number.isInteger(Number(w.base_points)) ||
      !Number.isInteger(Number(w.bonus_points)) ||
      Number(w.points)!==Number(w.base_points)+Number(w.bonus_points) ||
      Number(w.bonus_points)<0 || Number(w.bonus_points)>3 ||
      (Number(w.minutes)===0 && Number(w.points)!==0)))return false;
  if(weekly.filter(w=>Number(w.minutes)>0).length!==284 ||
     weekly.filter(w=>Number(w.minutes)===0).length!==172 ||
     weekly.reduce((sum,w)=>sum+Number(w.points),0)!==809 ||
     weekly.reduce((sum,w)=>sum+Number(w.bonus_points),0)!==54)return false;
  return true;
}


/**
 * MH11 owner-approved independent finals -> MH12 forecasting.
 * 456 original players, 9 closed fixtures, 806 calculated fantasy points.
 * Historical xG/xA data may still be measured through MH7 or MH9; preserve
 * advanced_through_gameweek and NEVER pretend those are MH11 advanced stats.
 * Any missing or inconsistent closure evidence fails the gate.
 */
export function mh11OwnerApprovedAdvancedLagAccepted({gameweek,activePlayers,stats,teamStats,matches,weekly}) {
  if(Number(gameweek)!==11 || !Array.isArray(activePlayers) || activePlayers.length!==456 ||
     !Array.isArray(stats) || stats.length!==456 ||
     !Array.isArray(teamStats) || teamStats.length!==18 ||
     !Array.isArray(matches) || matches.length!==9 ||
     !Array.isArray(weekly) || weekly.length!==456)return false;
  const ids=new Set(activePlayers.map(x=>Number(x.id)));
  if(ids.size!==456 || new Set(stats.map(x=>Number(x.player_id))).size!==456 ||
     new Set(teamStats.map(x=>Number(x.team_id))).size!==18 ||
     new Set(matches.map(x=>Number(x.match_id))).size!==9 ||
     new Set(weekly.map(x=>Number(x.player_id))).size!==456)return false;
  if(matches.some(m=>m.match_status!=="Bitti" || m.fantasy_closure!=="KAPANDI"))return false;
  if(stats.some(s=>!ids.has(Number(s.player_id)) || Number(s.through_gameweek)!==11 ||
    ![7,9,11].includes(Number(s.advanced_through_gameweek))))return false;
  if(weekly.some(w=>!ids.has(Number(w.player_id)) || w.is_final!==true ||
    w.source_kind!=="mh11_owner_approved_independent_score_events" ||
    w.minutes==null || !Number.isFinite(Number(w.minutes)) ||
    Number(w.minutes)<0 || Number(w.minutes)>90 ||
    !Number.isInteger(Number(w.points)) ||
    !Number.isInteger(Number(w.base_points)) ||
    !Number.isInteger(Number(w.bonus_points)) ||
    Number(w.points)!==Number(w.base_points)+Number(w.bonus_points) ||
    Number(w.bonus_points)<0 || Number(w.bonus_points)>3 ||
    (Number(w.minutes)===0 && Number(w.points)!==0)))return false;
  return weekly.filter(w=>Number(w.minutes)>0).length===278 &&
    weekly.filter(w=>Number(w.minutes)===0).length===178 &&
    weekly.reduce((sum,w)=>sum+Number(w.points),0)===806 &&
    weekly.reduce((sum,w)=>sum+Number(w.bonus_points),0)===79;
}


/**
 * MH12 owner-approved independent actuals -> MH13 forecasting.
 * 266 truly observed Highlightly advanced-match inputs were persisted with their
 * real source. Twelve last-minute TFF-confirmed substitutions were incorrectly
 * zeroed by the upstream box and DO NOT HAVE observed xG/xA. Preserve their
 * advanced_through_gameweek rather than forge zero advanced stats or claim MH12
 * coverage. This exception is restricted to those twelve verified identities
 * and to the exact, closed, source-backed MH12 ledger.
 */
export function mh12OwnerApprovedAdvancedLagAccepted({gameweek,activePlayers,stats,teamStats,matches,weekly}) {
  if(Number(gameweek)!==12 || !Array.isArray(activePlayers) || activePlayers.length!==456 ||
     !Array.isArray(stats) || stats.length!==456 ||
     !Array.isArray(teamStats) || teamStats.length!==18 ||
     !Array.isArray(matches) || matches.length!==9 ||
     !Array.isArray(weekly) || weekly.length!==456) return false;
  const ids=new Set(activePlayers.map(p=>Number(p.id)));
  if(ids.size!==456 || new Set(stats.map(s=>Number(s.player_id))).size!==456 ||
     new Set(teamStats.map(t=>Number(t.team_id))).size!==18 ||
     new Set(matches.map(m=>Number(m.match_id))).size!==9 ||
     new Set(weekly.map(w=>Number(w.player_id))).size!==456)return false;
  if(matches.some(m=>m.match_status!=="Bitti"||m.fantasy_closure!=="KAPANDI"))return false;
  if(weekly.some(w=>!ids.has(Number(w.player_id)) || w.is_final!==true ||
     w.source_kind!=="mh12_owner_approved_independent_score_events" ||
     !Number.isFinite(Number(w.minutes))||Number(w.minutes)<0||Number(w.minutes)>90||
     !Number.isInteger(Number(w.points))||!Number.isInteger(Number(w.base_points))||
     !Number.isInteger(Number(w.bonus_points))||
     Number(w.points)!==Number(w.base_points)+Number(w.bonus_points)||
     Number(w.bonus_points)<0||Number(w.bonus_points)>3||
     (Number(w.minutes)===0&&Number(w.points)!==0)))return false;
  const observed=weekly.filter(w=>Number(w.minutes)>0);
  if(observed.length!==278||weekly.length-observed.length!==178||
     weekly.reduce((n,w)=>n+Number(w.points),0)!==742 ||
     weekly.reduce((n,w)=>n+Number(w.bonus_points),0)!==81)return false;
  const expectedLag=new Set([215,220,275,284,423,428,431,443,448,515,1372,1504]);
  const playedIds=new Set(observed.map(w=>Number(w.player_id)));
  const lagged=new Set(stats.filter(s=>playedIds.has(Number(s.player_id)) &&
     Number(s.advanced_through_gameweek||0)<12).map(s=>Number(s.player_id)));
  if(lagged.size!==expectedLag.size ||
     [...lagged].some(id=>!expectedLag.has(id)))return false;
  return stats.every(s=>ids.has(Number(s.player_id)) &&
    Number(s.through_gameweek)===12 &&
    Number(s.advanced_through_gameweek||0)<=12);
}


/** MH13-only owner-approved fallback for MH14. Keep source freshness markers
 * unchanged; only the enumerated lagged participants are permitted. */
export function mh13OwnerApprovedAdvancedLagAccepted({gameweek,activePlayers,stats,teamStats,matches,weekly}) {
  if(Number(gameweek)!==13 || ![activePlayers,stats,teamStats,matches,weekly].every(Array.isArray) ||
     activePlayers.length!==456 || stats.length!==456 || teamStats.length!==18 ||
     matches.length!==9 || weekly.length!==456) return false;
  const ids=new Set(activePlayers.map(p=>Number(p.id)));
  const matchIds=new Set(matches.map(m=>Number(m.match_id)));
  if(ids.size!==456 || new Set(stats.map(s=>Number(s.player_id))).size!==456 ||
     new Set(teamStats.map(t=>Number(t.team_id))).size!==18 || matchIds.size!==9 ||
     new Set(weekly.map(w=>Number(w.player_id))).size!==456) return false;
  if(matches.some(m=>!Number.isInteger(Number(m.match_id)) || Number(m.match_id)<317892 ||
     Number(m.match_id)>317900 || m.match_status!=="Bitti" || m.fantasy_closure!=="KAPANDI")) return false;
  const kinds=["mh13_owner_approved_highlightly_partial","mh13_owner_approved_tff_reconciled","mh13_owner_approved_roster_reconciled"];
  if(weekly.some(w=>!ids.has(Number(w.player_id)) || w.is_final!==true ||
     !matchIds.has(Number(w.match_id)) || !kinds.includes(w.source_kind) ||
     ((w.source_kind===kinds[1]) !== (Number(w.match_id)===317900)) ||
     w.minutes==null || w.points==null || w.base_points==null || w.bonus_points==null ||
     !Number.isFinite(Number(w.minutes)) || Number(w.minutes)<0 || Number(w.minutes)>90 ||
     !Number.isInteger(Number(w.points)) || !Number.isInteger(Number(w.base_points)) ||
     !Number.isInteger(Number(w.bonus_points)) || Number(w.bonus_points)<0 || Number(w.bonus_points)>3 ||
     Number(w.points)!==Number(w.base_points)+Number(w.bonus_points) ||
     (Number(w.minutes)===0&&(Number(w.points)!==0||Number(w.base_points)!==0||Number(w.bonus_points)!==0)) ||
     (w.source_kind===kinds[2]&&(Number(w.player_id)===498?Number(w.minutes)!==1:Number(w.minutes)!==0)))) return false;
  if(kinds.some((k,i)=>weekly.filter(w=>w.source_kind===k).length!==[319,49,88][i]) ||
     new Set(weekly.map(w=>Number(w.match_id))).size!==9 ||
     weekly.filter(w=>Number(w.minutes)>0).length!==276 ||
     weekly.reduce((n,w)=>n+Number(w.points),0)!==720 ||
     weekly.reduce((n,w)=>n+Number(w.bonus_points),0)!==81) return false;
  const played=new Set(weekly.filter(w=>Number(w.minutes)>0).map(w=>Number(w.player_id)));
  const allowed=new Set([44,82,88,102,112,154,215,242,285,295,300,303,319,364,371,395,423,429,443,498,520,541,559,601,1372,1504,1540,1571,1605,1607]);
  return stats.every(s=>ids.has(Number(s.player_id)) && Number(s.through_gameweek)===13 &&
    [7,9,12,13].includes(Number(s.advanced_through_gameweek)) &&
    (!played.has(Number(s.player_id)) || Number(s.advanced_through_gameweek)===13 || allowed.has(Number(s.player_id))));
}

/** MH14 only: 250 advanced boxes, 23 documented lacunae. Do not rewrite markers. */
export function mh14OwnerApprovedAdvancedLagAccepted({gameweek,activePlayers,stats,teamStats,matches,weekly}) {
  if (Number(gameweek)!==14 || ![activePlayers,stats,teamStats,matches,weekly].every(Array.isArray) ||
      activePlayers.length!==456 || stats.length!==456 || teamStats.length!==18 || matches.length!==9 || weekly.length!==456) return false;
  const ids=new Set(activePlayers.map(p=>Number(p.id))), matchIds=new Set(matches.map(m=>Number(m.match_id)));
  if (ids.size!==456 || matchIds.size!==9 || new Set(teamStats.map(t=>Number(t.team_id))).size!==18 ||
      new Set(stats.map(s=>Number(s.player_id))).size!==456 || new Set(weekly.map(w=>Number(w.player_id))).size!==456 ||
      matches.some(m=>!Number.isInteger(Number(m.match_id)) || Number(m.match_id)<317901 || Number(m.match_id)>317909 ||
        m.match_status!=="Bitti" || m.fantasy_closure!=="KAPANDI")) return false;
  if (weekly.some(w=>!ids.has(Number(w.player_id)) || !matchIds.has(Number(w.match_id)) ||
      w.source_kind!=="mh14_owner_approved_tff_fotmob_events" || w.is_final!==true ||
      [w.minutes,w.points,w.base_points,w.bonus_points].some(v=>v==null || !Number.isInteger(Number(v))) ||
      Number(w.minutes)<0 || Number(w.minutes)>90 || Number(w.bonus_points)<0 || Number(w.bonus_points)>3 ||
      Number(w.points)!==Number(w.base_points)+Number(w.bonus_points) ||
      (Number(w.minutes)===0 && (Number(w.points)!==0 || Number(w.base_points)!==0 || Number(w.bonus_points)!==0)))) return false;
  const played=new Set(weekly.filter(w=>Number(w.minutes)>0).map(w=>Number(w.player_id)));
  if (played.size!==273 || new Set(weekly.map(w=>Number(w.match_id))).size!==9 ||
      weekly.reduce((s,w)=>s+Number(w.points),0)!==750 ||
      weekly.reduce((s,w)=>s+Number(w.bonus_points),0)!==90) return false;
  if (stats.some(s=>!ids.has(Number(s.player_id)) || Number(s.through_gameweek)!==14 ||
      Number(s.advanced_through_gameweek||0)>14 || Number(s.advanced_through_gameweek||0)<0)) return false;
  const explicitGaps=new Set([22,64,80,130,161,166,195,216,234,272,280,292,309,310,375,376,380,416,419,447,466,511,1546]);
  const lagged=stats.filter(s=>played.has(Number(s.player_id)) && Number(s.advanced_through_gameweek||0)<14);
  return lagged.length===explicitGaps.size && lagged.every(s=>explicitGaps.has(Number(s.player_id)));
}
