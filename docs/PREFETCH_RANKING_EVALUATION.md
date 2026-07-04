# Pre-Fetch Ranking Evaluation (Move 6)
`src/leads/ranking/rankEval.ts` + `scripts/leads-eval7.ts`. Frozen comparison of 5
strategies: A Phase-6 order, B random (seeded), C URL/title heuristic, D Phase-7
ranker, E ranker + source profile. Metrics: recall@K, precision@K, fetch-first-window
generic-FP rate. Hard bars: corporate/about don't dominate the top band; award
fixtures appear in top bands; ranking does not alter acceptance. leads:eval7 proves
the ranker ≥ Phase-6 order + random with 0 corporate top-band FPs (8/8).
