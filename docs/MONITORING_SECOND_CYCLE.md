# Monitoring Second Cycle (Move 9)
`src/leads/live/monitoringSecondCycle.ts`. Baseline verify → second cycle →
injected cosmetic + material fixtures → targeted recompute → no-change
suppression. Reuses the Phase-4 detectChange (ETag/Last-Modified/content-hash/
meaningful-hash/field-diff). Cosmetic changes never recompute; material changes
recompute ONLY affected nodes+leads; metrics for false-material + missed-fixture.
Bounded orchestrator — NO permanent scheduler remains after a run.
