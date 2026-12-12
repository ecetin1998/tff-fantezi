// Paired, leakage-safe holdout evaluation. Pure/read-only; never promotes or writes model state.
const finite = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const n = Number;
const round = (v, d = 4) => v === null ? null : Number(v.toFixed(d));
const key = (gw, id) => `${Number(gw)}|${Number(id)}`;
const empty = () => ({
  n: 0, minuteAbs: 0, minuteTP: 0, minuteFP: 0, minuteFN: 0,
  xfpAbs: 0, xfpN: 0, brier: 0, brierN: 0, savesAbs: 0, savesSq: 0, savesN: 0,
  intervalScore: 0, intervalN: 0, intervalCovered: 0
});
const scoreInterval = (lo, hi, y, alpha = 0.35) =>
  (hi - lo) + (2 / alpha) * Math.max(0, lo - y) + (2 / alpha) * Math.max(0, y - hi);

// Exact owner-approved closure source kinds currently present in production.
// Keep this allowlist explicit: a generic "final" flag is not source provenance.
const approvedActualSources = new Set([
  "fresh_closed_actual",
  "mh12_owner_approved_independent_score_events",
  "mh13_owner_approved_highlightly_partial",
  "mh13_owner_approved_roster_reconciled",
  "mh13_owner_approved_tff_reconciled",
  "mh14_owner_approved_tff_fotmob_events"
]);
const hasApprovedActualSource = actual =>
  approvedActualSources.has(String(actual.source_kind || ""));

function add(group, forecast, actual) {
  const pm = n(forecast.predicted_minutes), am = n(actual.minutes);
  group.n++;
  group.minuteAbs += Math.abs(pm - am);
  const pred30 = pm >= 30, actual30 = am >= 30;
  if (pred30 && actual30) group.minuteTP++;
  if (pred30 && !actual30) group.minuteFP++;
  if (!pred30 && actual30) group.minuteFN++;
  if (finite(forecast.predicted_xfp) && finite(actual.points))
    { group.xfpAbs += Math.abs(n(forecast.predicted_xfp) - n(actual.points)); group.xfpN++; }
  if (finite(forecast.six_plus_probability) && finite(actual.points)) {
    const p = n(forecast.six_plus_probability), y = n(actual.points) >= 6 ? 1 : 0;
    if (p >= 0 && p <= 1) { group.brier += (p - y) ** 2; group.brierN++; }
  }
  if (actual.saves_source_verified === true && finite(forecast.predicted_saves) && finite(actual.saves)) {
    const e = n(forecast.predicted_saves) - n(actual.saves);
    group.savesAbs += Math.abs(e); group.savesSq += e * e; group.savesN++;
  }
  if (finite(forecast.p25) && finite(forecast.p90) && n(forecast.p25) <= n(forecast.p90) && finite(actual.points)) {
    const lo = n(forecast.p25), hi = n(forecast.p90), y = n(actual.points);
    group.intervalScore += scoreInterval(lo, hi, y);
    group.intervalN++;
    if (y >= lo && y <= hi) group.intervalCovered++;
  }
}
function finish(g) {
  return {
    n: g.n, minute_mae: g.n ? round(g.minuteAbs / g.n) : null,
    precision_30_plus: g.minuteTP + g.minuteFP ? round(g.minuteTP / (g.minuteTP + g.minuteFP)) : null,
    recall_30_plus: g.minuteTP + g.minuteFN ? round(g.minuteTP / (g.minuteTP + g.minuteFN)) : null,
    xfp_n: g.xfpN, xfp_mae: g.xfpN ? round(g.xfpAbs / g.xfpN) : null,
    six_plus_n: g.brierN, six_plus_brier: g.brierN ? round(g.brier / g.brierN) : null,
    saves_n: g.savesN, saves_mae: g.savesN ? round(g.savesAbs / g.savesN) : null,
    saves_mse: g.savesN ? round(g.savesSq / g.savesN) : null,
    interval_n: g.intervalN, interval_score_65: g.intervalN ? round(g.intervalScore / g.intervalN) : null,
    interval_coverage: g.intervalN ? round(g.intervalCovered / g.intervalN) : null
  };
}

export function evaluatePairedHoldouts({ weeks = [], baseline = [], candidate = [], actuals = [],
  expectedCandidateCodeSha = "", expectedBaselineCodeSha = "" } = {}) {
  const eligibleWeeks = new Map();
  const excludedWeeks = [];
  for (const w of weeks) {
    const kickoff = Date.parse(w.first_kickoff_at || "");
    const snapshot = Date.parse(w.snapshot_at || "");
    const valid = w.status === "closed" && w.prediction_mode === "live_frozen" &&
      w.run_id && Number.isFinite(kickoff) && Number.isFinite(snapshot) && snapshot < kickoff &&
      w.code_sha === expectedCandidateCodeSha && w.baseline_code_sha === expectedBaselineCodeSha;
    if (valid) eligibleWeeks.set(Number(w.gameweek), w);
    else excludedWeeks.push({ gameweek: Number(w.gameweek), reason: w.status !== "closed" ? "week_not_closed" :
      w.prediction_mode !== "live_frozen" ? "not_live_frozen" :
      !(Number.isFinite(kickoff) && Number.isFinite(snapshot) && snapshot < kickoff) ? "snapshot_not_pre_kickoff" :
      "code_sha_mismatch" });
  }
  const unique = rows => {
    const m = new Map(), dup = new Set();
    for (const row of rows) {
      const k = key(row.gameweek, row.player_id);
      if (m.has(k)) dup.add(k); else m.set(k, row);
    }
    for (const k of dup) m.delete(k);
    return { map: m, duplicates: dup };
  };
  const b = unique(baseline), c = unique(candidate), a = unique(actuals);
  const duplicateKeys = new Set([...b.duplicates, ...c.duplicates, ...a.duplicates]);
  const byWeek = new Map(), byPosition = new Map();
  let paired = 0, excludedUnverifiedZero = 0, excludedMissingOrDuplicate = duplicateKeys.size;
  const pairedWeeks = new Set();
  for (const gw of eligibleWeeks.keys()) byWeek.set(gw, { baseline: empty(), candidate: empty() });
  for (const [k, f] of c.map) {
    const gw = Number(f.gameweek), w = eligibleWeeks.get(gw);
    if (!w) continue;
    const rowKey = key(gw, f.player_id);
    if (duplicateKeys.has(rowKey)) continue;
    const bf = b.map.get(rowKey), actual = a.map.get(rowKey);
    if (!bf || !actual || !finite(f.predicted_minutes) || !finite(bf.predicted_minutes) ||
        !finite(actual.minutes) || !finite(actual.points) || actual.is_final !== true ||
        !hasApprovedActualSource(actual)) {
      excludedMissingOrDuplicate++; continue;
    }
    const played = n(actual.minutes) > 0;
    const verifiedDnp = n(actual.minutes) === 0 && n(actual.points) === 0 &&
      actual.dnp_source_verified === true && hasApprovedActualSource(actual);
    if (!played && !verifiedDnp) { excludedUnverifiedZero++; continue; }
    if (f.code_sha !== expectedCandidateCodeSha || bf.code_sha !== expectedBaselineCodeSha) {
      excludedMissingOrDuplicate++; continue;
    }
    paired++;
    pairedWeeks.add(gw);
    const pos = String(actual.position || f.position || "UNKNOWN");
    for (const [name, forecast] of [["baseline", bf], ["candidate", f]]) {
      add(byWeek.get(gw)[name], forecast, actual);
      const posKey = `${name}|${pos}`;
      if (!byPosition.has(posKey)) byPosition.set(posKey, empty());
      add(byPosition.get(posKey), forecast, actual);
    }
  }
  const weeksOut = [...eligibleWeeks.keys()].sort((x, y) => x - y);
  const weekResults = weeksOut.map(gameweek => {
    const baselineMetrics = finish(byWeek.get(gameweek).baseline);
    const candidateMetrics = finish(byWeek.get(gameweek).candidate);
    return { gameweek, baseline: baselineMetrics, candidate: candidateMetrics,
      delta: Object.fromEntries(["minute_mae","xfp_mae","six_plus_brier","saves_mae","saves_mse","interval_score_65"]
        .map(metric => [metric, baselineMetrics[metric] !== null && candidateMetrics[metric] !== null ?
          round(candidateMetrics[metric] - baselineMetrics[metric]) : null])) };
  });
  const positions = [...new Set([...byPosition.keys()].map(k => k.split("|")[1]))].sort();
  const positionResults = positions.map(position => ({
    position,
    baseline: finish(byPosition.get(`baseline|${position}`) || empty()),
    candidate: finish(byPosition.get(`candidate|${position}`) || empty())
  }));
  return {
    eligible: pairedWeeks.size >= 2 && paired > 0,
    eligible_weeks: weeksOut, paired_weeks: [...pairedWeeks].sort((x, y) => x - y),
    excluded_weeks: excludedWeeks, paired_player_weeks: paired,
    excluded_unverified_zero: excludedUnverifiedZero, excluded_missing_or_duplicate: excludedMissingOrDuplicate,
    per_week: weekResults, by_position: positionResults,
    write_mode: "read_only", auto_promote: false,
    guardrails: {
      minimum_independent_closed_weeks: 2, paired_rows_required_in_each_week: true,
      pre_kickoff_snapshot_required: true, exact_code_sha_required: true,
      final_actuals_required: true, unverified_zero_zero_excluded: true,
      duplicate_rows_excluded: true, saves_require_verified_source: true,
      no_automatic_weight_changes: true
    }
  };
}
