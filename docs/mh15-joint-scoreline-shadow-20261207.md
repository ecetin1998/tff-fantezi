# Preserve match results while testing player forecast improvements

This experimental scorer hook is opt-in only. It resamples complete existing match scenarios within each exact scoreline, not individual player point distributions. Integer reuse counts preserve all 50,000 scoreline scenarios and retain scoring, lineup, substitution, card and penalty correlations. It does not change the live model or generate a release gate. Every candidate must be explicitly tied to its gameweek, separate run and benchmark, preserve official absences, and pass minimum effective sample size per fixture.

Offline 50K scenario replay (earlier actuals only; historical development reused some weeks in assessing earlier versions):
- MH13 point MAE 1.4302→1.4133; played-only 1.8008→1.7914; minute MAE 22.20→21.69.
- MH14 point MAE 1.5316→1.5200; played-only 1.97725→1.97703; minute MAE 22.14→21.56.
- Exact scoreline draw counts were unchanged in all three replays. MH11 also improved in retrospective development. These are localized, small effects, not independent future results.
- Test the live 100 × 500 chunk schedule, an explicitly staged candidate, reconstructed recommendations and all standard publication gates before rollout. Since this changes the model, it must not inherit the current model's replay verdict as if engine/config were unchanged.
