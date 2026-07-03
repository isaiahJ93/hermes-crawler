# Research Coverage Engine (Phase 11)

`src/leads/engines/coverage.ts` — first-class typed coverage: the 7 spec states over dimensions
initialised from the compiled plan (source classes, geographies, buyers, companies, modes,
evidence requirements, lead dimensions). `CoverageTracker.report()` answers: intended vs
investigated vs succeeded vs blocked vs unknown-remaining. `diminishingReturns()` implements the
planner stop condition; `isSettled()` gates mission completion. Mission coverage persists on
`leads_missions.coverage` and is queryable via `npm run leads -- coverage <missionId>`.
