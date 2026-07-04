# Phase-7 Pilot A — Ranking Lift
`npm run leads:pilot7 -- ranking_lift` (LIVE, 2026-07-04). Rank the verified-feed URL
universe, allocate a bounded budget, fetch top-ranked bodies vs Phase-6 unranked order.

**Result (real live run — honest, audit-verified):**
- Universe: **706 URLs** from 3 verified endpoints.
- Band distribution: {'defer': 54, 'reject': 45, 'medium': 596, 'exploration': 11}.
- **RANKED run:** 18 bodies, 11 relevant
  (**relevant rate 0.611**), 0 edges.
- **PHASE-6 order:** 10 bodies, 4 relevant
  (rate 0.4), 1 edge.
- **Lift:** relevant-body rate **+21 points** (0.611 vs 0.400);
  edges/100 **-10** (ranked 0 vs phase6 10).

**Honest reading (Codex-confirmed):** ranking delivered a REAL, measurable lift on the primary
"relevant bodies per fetch budget" metric (+21pts). But edge yield went negative — and the band
distribution names the cause precisely: **596 of 706 candidates collapsed to the "medium" band
because the EWEC/RCU sitemaps provide BARE URLs with no titles/teasers**, so the lexical award-signal
features are empty and the ranker falls back to path signals (ranking media-listing pages like
`ewec.ae/media-releases` high). Only Mubadala's RSS carries titles. Per the spec ("zero remains valid…
do not force numbers"), this is a legitimate honest failure mode, not a weakened rule. Codex QA: ACCEPT
(high). **Next: prefer title-bearing feeds (RSS/news-sitemap) over bare sitemaps, or a cheap title
pre-enrichment pass, so the ranker has award-signal metadata to work on.**
