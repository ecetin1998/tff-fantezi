/**
 * Forward minutes shadow candidate.
 *
 * Separates expected minutes into mutually exclusive starter and non-starter
 * paths. It is deliberately not wired into the live lifecycle/simulator.
 * Inputs must be frozen, source-verified pre-kickoff probabilities and
 * starter/substitute duration profiles. Missing provenance fails closed.
 */
const finite = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round = value => Math.round(value * 100) / 100;
const stamp = value => {
  const parsed = Date.parse(value || "");
  return Number.isFinite(parsed) ? parsed : null;
};

function weightedMean(values, weights) {
  if (!Array.isArray(values) || !Array.isArray(weights) || !values.length ||
      values.length !== weights.length) return null;
  let totalWeight = 0, total = 0;
  for (let i = 0; i < values.length; i++) {
    if (!finite(values[i]) || !finite(weights[i]) || Number(values[i]) < 0 || Number(weights[i]) < 0) return null;
    totalWeight += Number(weights[i]);
    total += Number(values[i]) * Number(weights[i]);
  }
  return totalWeight > 0 ? total / totalWeight : null;
}

export function forwardMinutesShadow({
  position,
  baselineMinutes,
  starterProbability,
  substituteAppearanceProbability,
  starterDurations,
  starterDurationWeights,
  substituteMinutes,
  substituteDurationWeights,
  evidence = {}
} = {}) {
  const unchanged = reason => ({
    applied: false, reason,
    baseline_minutes: finite(baselineMinutes) ? round(clamp(Number(baselineMinutes), 0, 88)) : null,
    candidate_minutes: finite(baselineMinutes) ? round(clamp(Number(baselineMinutes), 0, 88)) : null,
    delta_minutes: 0, components: null, live_safe: false
  });
  if (position !== "FWD") return unchanged("forward_only");
  if (!finite(baselineMinutes) || !finite(starterProbability) ||
      !finite(substituteAppearanceProbability)) return unchanged("missing_probability_or_baseline");
  const kickoff = stamp(evidence.first_kickoff_at);
  const observed = stamp(evidence.snapshot_at);
  if (kickoff === null || observed === null || observed >= kickoff) return unchanged("snapshot_not_pre_kickoff");
  if (evidence.starter_probability_verified !== true ||
      evidence.substitute_probability_verified !== true ||
      evidence.starter_duration_verified !== true ||
      evidence.substitute_duration_verified !== true) return unchanged("unverified_role_or_duration_evidence");
  const startP = Number(starterProbability);
  const subP = Number(substituteAppearanceProbability);
  if (startP < 0 || startP > 1 || subP < 0 || subP > 1) return unchanged("probability_out_of_range");
  const starterMean = weightedMean(starterDurations, starterDurationWeights);
  const substituteMean = weightedMean(substituteMinutes, substituteDurationWeights);
  if (starterMean === null || substituteMean === null) return unchanged("invalid_duration_profile");
  const expectedStarter = startP * starterMean;
  const expectedSubstitute = (1 - startP) * subP * substituteMean;
  const candidate = clamp(expectedStarter + expectedSubstitute, 0, 88);
  const baseline = clamp(Number(baselineMinutes), 0, 88);
  return {
    applied: true,
    reason: "verified_starter_substitute_mixture_shadow",
    baseline_minutes: round(baseline),
    candidate_minutes: round(candidate),
    delta_minutes: round(candidate - baseline),
    components: {
      starter_probability: round(startP),
      starter_mean_minutes: round(starterMean),
      expected_starter_minutes: round(expectedStarter),
      substitute_appearance_probability_when_not_starting: round(subP),
      substitute_mean_minutes: round(substituteMean),
      expected_substitute_minutes: round(expectedSubstitute)
    },
    live_safe: false
  };
}
