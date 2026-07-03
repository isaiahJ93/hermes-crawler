# Research Modes (Phase 3)

`src/leads/plan/modes.ts` — 15 modes, each an EXECUTABLE strategy consumed by the pipeline
runners, with: purpose, source strategy, tool preferences, required outputs, coverage criteria,
stop conditions, escalation conditions, budget behaviour, suitable roles, plan-revision triggers,
and runtime knobs (`sourceFilter`, `authorityOrder`, `maxSourcesPerEntity`, `maxPagesPerSource`,
`discoveryAllowed`, `mayConcludeCommercially`, `budgetWeight`).

Modes alter execution: reconnaissance cannot conclude commercially and caps at 3 pages/source;
verification's sourceFilter admits ONLY official sources; depth spends 2× budget with 10
sources/entity; weak_signal is the only discovery-allowed sweep; negative_space records searched
coverage instead of asserting absence; red_team exists to kill leads, not polish them.
