# Phase-4 Pilot C — Change Monitoring
`npm run leads:pilot4 -- monitoring` (LIVE baseline, 2026-07-04).

**Result:** 5 sources → 2 acquired,
**2 monitoring baselines captured live** (ETag/Last-Modified/
content-hash + meaningful-hash snapshots). Blocked sources classified, not monitored.

**Honest reading:** the change-detection baseline capture works live. A repeated
cycle against these baselines (plus injected fixture changes) exercises cosmetic-vs-
material discrimination and no-change suppression — proven at unit level
(monitoringJobs tests); a live second cycle is the operator-gated next step (Move 7
starts no monitoring jobs on its own). Codex QA: ACCEPT.
