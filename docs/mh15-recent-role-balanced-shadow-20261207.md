# MH15 recent comparable player-role shadow v2

Build a new marginal forecast from each player's older outcomes in matches with comparable expected minutes and starting probability, weighted by recency and shrunk when evidence is sparse. Conserve each team's baseline expected minute total by scaling the larger sign of player minute deltas. The same scale applies to the score-distribution blend. Preserve the hard-unavailable rows. This is a shadow experiment, not a new joint simulation, optimizer input or production release.

Parameters chosen on MH10–12 before comparison on MH13–14. Subject to retrospective development reuse; independent pre-match forward evaluation is still required. Each fit requires at least three records, with final outcomes available before that target's pre-match snapshot. MH15 shadow output was generated while MH14 was final and before any MH15 matches with the same frozen 50K baseline.

| MH13–14 metric | Frozen | v2 |
|---|---:|---:|
| Point MAE all / played | 1.481 / 1.888 | 1.451 / 1.877 |
| Minute MAE, all | 22.16 | 21.14 |
| Point MAE for fixed baseline expected-30+ cohort | 1.944 | 1.918 |
| Minute MAE for fixed baseline expected-30+ cohort | 27.01 | 25.90 |
| 0 actual minutes, predicted at least 30 | 84 | 75 |
| At least 60 actual minutes, predicted below 30 | 38 | 33 |
| Full-distribution CRPS | 0.9620 | 0.9390 |
| Central 50% interval score (penalizes width and misses) | 4.3443 | 4.2489 |
| Brier, 6+ | 0.08180 | 0.08028 |
| xFP-ranked Top 25 realized points per week | 113.5 | 124.0 |

Important caveats: high-xFP mean overestimation increased despite lower absolute error; MH10 alone did not improve on point MAE; range width did not shrink; team expected minute totals are preserved exactly but per-draw lineup/goal/bonus correlations are not guaranteed by a marginal blend. Do not use this code to publish recommendations or claim the 'team channels and set pieces' source gap is closed. Run `node --test test/player-recent-role-shadow.test.mjs`.
