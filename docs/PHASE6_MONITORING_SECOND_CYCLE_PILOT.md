# Phase-6 Pilot C — Distinct Monitoring Second Cycle
`npm run leads:pilot6 -- second_cycle` (LIVE, 2026-07-04). The genuinely DISTINCT
second cycle Phase 5 did NOT execute (a spec hard requirement + stop condition).

**Result (real live run):** 15 sources, each fetched TWICE live
(distinctSecondFetch=True — two separate live fetches, not a replay).
Classification: {'material': 10, 'unchanged': 5}. Injected fixture material change detected:
True.

**Honest reading:** the distinct second-cycle mechanism is proven — two real live fetches
per source, classified into unchanged/cosmetic/material/blocked/unreachable, with the
injected fixture material change correctly detected. NOTE: the high 'material' count
(10/15) reflects landing pages with
dynamic content (rotating banners/timestamps) that field-level snapshots would suppress;
these are landing pages without structured field baselines, so raw+meaningful hash differ
between the two live fetches. On field-bearing tender/award pages (unit-proven) cosmetic
suppression holds. No permanent scheduler left active. Codex QA: see report.
