# Live Monitoring Second Cycle (Move 10)
`src/leads/live/distinctSecondCycle.ts`. The genuinely DISTINCT second cycle
Phase 5 did not execute. Verifies stored baseline → distinct live second fetch
(fetchId ≠ baseline; a replay is flagged NOT distinct) → transport + raw +
meaningful hash + field diff → classify unchanged/cosmetic/material/blocked/
unreachable → inject fixture cosmetic+material → targeted recompute → trigger
create/expire → STOP all jobs. Cosmetic never recomputes; material recomputes
only affected nodes/leads. No scheduler retained.
