/**
 * Only 2026-27 MH8/MH9 and individually owner-approved MH10/MH11/MH12/MH13 may advance from explicit INDEPENDENT
 * calculated actuals. Never relabel calculated points as official TFF exports.
 *
 * This does not itself close games or mark rows final; caller must enforce
 * all full-week DB QA and data provenance checks first.
 */
export const MH8_INDEPENDENT_SOURCE = "independently_calculated_source_events";
export const MH10_INDEPENDENT_SOURCE = "mh10_owner_approved_independent_score_events";
export const MH11_INDEPENDENT_SOURCE = "mh11_owner_approved_independent_score_events";
export const MH12_INDEPENDENT_SOURCE = "mh12_owner_approved_independent_score_events";
export const MH14_INDEPENDENT_SOURCE = "mh14_owner_approved_tff_fotmob_events";
export const MH15_INDEPENDENT_SOURCES = Object.freeze([
  "mh15_owner_approved_highlightly_events",
  "mh15_owner_approved_nonappearance_zero",
]);
// Exact source labels used for the 456-row owner-approved MH13 closure.
export const MH13_INDEPENDENT_SOURCES = Object.freeze([
  "mh13_owner_approved_highlightly_partial",
  "mh13_owner_approved_tff_reconciled",
  "mh13_owner_approved_roster_reconciled",
]);

export function acceptedFinalSource(gameweek, sourceKind) {
  if (sourceKind === "scout_highlightly_calculated_v1") return Number.isInteger(Number(gameweek)) && Number(gameweek)>=16 && Number(gameweek)<=34;
  if (sourceKind === "tff_official_2026_27") return Number.isInteger(Number(gameweek)) && Number(gameweek)>=1 && Number(gameweek)<=34;
  if (sourceKind === "fresh_closed_actual") return true;
  return ([8, 9].includes(Number(gameweek)) && sourceKind === MH8_INDEPENDENT_SOURCE)
    || (Number(gameweek) === 10 && sourceKind === MH10_INDEPENDENT_SOURCE)
    || (Number(gameweek) === 11 && sourceKind === MH11_INDEPENDENT_SOURCE)
    || (Number(gameweek) === 12 && sourceKind === MH12_INDEPENDENT_SOURCE)
    || (Number(gameweek) === 13 && MH13_INDEPENDENT_SOURCES.includes(sourceKind))
    || (Number(gameweek) === 14 && sourceKind === MH14_INDEPENDENT_SOURCE)
    || (Number(gameweek) === 15 && MH15_INDEPENDENT_SOURCES.includes(sourceKind));
}

export function validFinalWeeklyPlayerRow(gameweek, row) {
  if (!row || row.is_final !== true || !acceptedFinalSource(gameweek, row.source_kind))
    return false;
  const minute = row.minutes;
  const points = row.points;
  const base = row.base_points;
  const bonus = row.bonus_points;
  if (row.player_id == null || row.match_id == null ||
      minute == null || points == null || base == null || bonus == null)
    return false;
  const mins = Number(minute), p=Number(points), b=Number(base), bonusNum=Number(bonus);
  if (!Number.isFinite(mins) || mins < 0 ||
      !Number.isInteger(p) || !Number.isInteger(b) || !Number.isInteger(bonusNum) ||
      bonusNum < 0 || bonusNum > 3 || p!==b+bonusNum)
    return false;
  if (row.source_kind === "tff_official_2026_27" || row.source_kind === "scout_highlightly_calculated_v1")
    return Number.isInteger(mins) && mins<=90 && (mins>0 || (p===0 && b===0 && bonusNum===0));
  // MH13 uses eight completed box scores plus TFF-reconciled fixture 317900
  // and independently reconciled omitted roster entries. These are NOT official
  // Fantasy exports and cannot be used as evidence of advanced-data freshness.
  if (Number(gameweek) === 13 && MH13_INDEPENDENT_SOURCES.includes(row.source_kind)) {
    const matchId = Number(row.match_id);
    if (!Number.isInteger(matchId) || matchId < 317892 || matchId > 317900 || mins > 90)
      return false;
    if ((row.source_kind === MH13_INDEPENDENT_SOURCES[1]) !== (matchId === 317900))
      return false;
    if (row.source_kind === MH13_INDEPENDENT_SOURCES[2] &&
        (Number(row.player_id) === 498 ? mins !== 1 : mins !== 0))
      return false;
    if (mins === 0 && (p !== 0 || b !== 0 || bonusNum !== 0)) return false;
  }
  if (Number(gameweek) === 15 && MH15_INDEPENDENT_SOURCES.includes(row.source_kind)) {
    const match = Number(row.match_id);
    if (Number(gameweek)!==15 || !Number.isInteger(match) || match<317910 || match>317918 ||
        !Number.isInteger(mins) || mins>90 || (mins===0 && (p!==0 || b!==0 || bonusNum!==0))) return false;
  }
  if (row.source_kind === MH14_INDEPENDENT_SOURCE) {
    const match = Number(row.match_id);
    if (Number(gameweek)!==14 || !Number.isInteger(match) || match<317901 || match>317909 ||
        !Number.isInteger(mins) || mins>90 || (mins===0 && (p!==0 || b!==0 || bonusNum!==0))) return false;
  }
  // Inferred nonparticipants are zero-score candidates, never arbitrary points.
  if (mins === 0 && p !== 0 && [MH8_INDEPENDENT_SOURCE, MH10_INDEPENDENT_SOURCE, MH11_INDEPENDENT_SOURCE, MH12_INDEPENDENT_SOURCE].includes(row.source_kind))
    return false;
  return true;
}
