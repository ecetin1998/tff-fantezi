# Frozen participation calibration experiment
This is an offline test of a change to forecast probabilities, not a display change. Reweight the simulated nonappearance atom independently from the points distribution conditional on playing. Preserve hard-zero or almost certain participation and skip ambiguous histograms. Nothing here is called by production.

Historical point histograms are matched to the original published pre-match benchmark (50K draws, integer bins, total mass and sum of points checked), with actual-source availability before the training cutoff. Train MH7–12 (2,729 rows), evaluate MH13–14 (912; 549 played). The evaluated source forecasts' actuals are held out when fitting. Features were explored on MH11–12 prior to comparing candidate performance in the final weeks; a new locked MH15 forecast is a separate forward check.

|Metric (lower better)|Frozen baseline|Participation candidate|
|---|---:|---:|
|Full-distribution CRPS, all|0.96200|0.96022|
|Point MAE, all|1.48063|1.49883|
|Point MAE, played|1.88823|1.86418|
|Minute MAE, all|22.15942|22.99034|
|Appearance Brier, all|0.15820|0.15552|

**Not promoted.** The full-sample point and minute errors worsened. Overall interval coverage alone is not a release criterion. Do not replay or replace the frozen public snapshot. Prefer verifying shortly-before-kickoff absences and separate lineup-vs-substitute duration modeling; keep squad constraints wired into the live simulator before any promotion. Validate at least three further independent weeks and treat high-xFP players as a separate diagnostic cohort.

Run `node --test test/participation-shadow.test.mjs`. The offline CLI `node scripts/audit_frozen_participation_calibration.mjs frozen-input.json` accepts the object {cutoff, training, evaluation}; rows include frozen ordered [score, probability] bins, snapshotAt, kickoff, actualAvailableAt, xMinutes as minutes, appearance, xi, position, actualMinutes and actualPoints. Never train with actuals made available after cutoff. Do not commit raw exports.
