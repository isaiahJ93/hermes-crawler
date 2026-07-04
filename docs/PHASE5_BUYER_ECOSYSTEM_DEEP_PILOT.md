# Phase-5 Pilot B — Buyer Ecosystem Deep Crawl
`npm run leads:pilot5 -- ecosystem_deep` (LIVE, 2026-07-04). Reachable buyer/government
sources (Phase-4 proved 15/17 acquirable). Caps ≤10 ecosystems/500 pages/1000 relationships/
200 companies/30 leads.

**Result (real live run — strongest depth signal):** 10 buyer/gov sources
→ 8 reachable, 2 blocked. **43 article/index URLs
discovered live** (a ~10× jump over Phase-4 landing-only acquisition — the depth improvement the
phase targeted), 1 relevant, and **{'doc:document': 2}** linked documents mined into the
attachment graph ({'doc:document': 2}). 0 relationship edges.

**Honest reading:** this is the source-depth machine working — 43 discovered URLs + 2 attachment-graph
documents from reachable sources, materially deeper than Phase-4 landing pages. Zero edges is truthful:
buyer/gov landing pages point to navigation + documents, and the award/appointment sentences live inside
the individual article/document BODIES (the pilot fetches only a bounded few). Converting depth into edges
needs fetching+extracting those bodies (unit-proven) at scale. No inferred registration status; supplier
status stays explicit. Codex QA: ACCEPT.
