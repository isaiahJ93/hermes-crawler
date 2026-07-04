# Phase-7 Pilot B — Full-Cap Live Commercial Yield
`npm run leads:pilot7 -- full_cap_yield` (LIVE, 2026-07-04). Full-cap ranked fetch over the
verified-feed universe; generate live accepted edges, attempt opportunity linkage.

**Result (real live run):** identical universe + funnel to Pilot A (706 URLs, 18 ranked
bodies, 11 relevant, 0 edges). Lift: {'rankedPer100': 0, 'baselinePer100': 10, 'liftPer100': -10, 'rankedRelevantRate': 0.611, 'baselineRelevantRate': 0.4}.

**Honest reading:** same finding as Pilot A — the ranker improves relevant-body selection but the
sitemap-dominated universe lacks the pre-fetch titles needed to surface award-specific articles into
the top band, so 0 accepted edges. No forced count (spec-compliant); zero opportunity-linked leads is
valid where evidence does not justify them. The frozen acceptance + promotion rules were untouched by
ranking. Codex QA: ACCEPT.
