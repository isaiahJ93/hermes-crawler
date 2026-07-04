# Phase-7 Pilot C — Monitoring Normalisation
`npm run leads:pilot7 -- monitoring_normalisation` (LIVE, 2026-07-04). Fixes the Phase-6 Pilot-C
false-material rate (10/15 material on dynamic landing pages).

**Result (real live run):** 15 sources, 0 unreachable. Raw (Phase-6-style)
material: **9** → normalized (Phase-7) material: **8** —
**false-material reduction of 1**. Injected real deadline change **still detected:
True** (recall preserved).

**Honest reading (Codex-confirmed):** field normalisation moves in the right direction — it reclassified
a dynamic-only change from material to cosmetic while STILL catching the injected real material change,
so recall is preserved (no suppression of real commercial changes). The reduction is modest (1/9)
because the reachable buyer/gov LANDING pages carry heavy dynamic content (rotating banners, live
counters) that even normalisation leaves as changed; the biggest gains come on structured tender/award
pages with field snapshots (unit-proven). No distinct scheduler left active. Codex QA: ACCEPT.
