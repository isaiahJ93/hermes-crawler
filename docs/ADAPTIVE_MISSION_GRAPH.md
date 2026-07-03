# Adaptive Mission Graph (Phase 4)

`src/leads/mission/graph.ts` over `leads_missions` + `leads_mission_events`.

- Mission state: status (planned/running/paused/review/done/cancelled), plan version, coverage,
  budget; every mutation logged as an event (`graph_revised`, `human_review_item`, …).
- **Branch admission (`admitBranch`)** applies the four spec guards deterministically:
  relevance threshold (0.6), branch-depth limit (3), duplicate suppression (task-key set),
  mission task budget. `applyBranch` bumps the plan version and logs the revision reason.
- Revision triggers come from the compiled plan (new company, new link, contradiction, amendment,
  blocked source, weak signal, failed qualification, new angle, coverage gap).
- The kanban board (M3) remains the operator-facing task ledger; missions reference it rather
  than replacing it — no parallel orchestration framework was created.
