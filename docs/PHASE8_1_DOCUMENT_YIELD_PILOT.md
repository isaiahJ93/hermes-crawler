# Phase-8.1 Pilot B — Live Procurement Document Yield
`npm run leads:pilot8_1 -- document_yield` (LIVE, 2026-07-04, execution `exec.document_yield.run1`).

**Result (real live run — GENUINELY DISTINCT path):** the document pilot ran its OWN path
(**documentFetchJobs = 5**, **articleEnrichmentJobs = 0** — it did NOT fall
back to the article-enrichment path, the Phase-8 bug). It discovered **0 procurement
documents** from the reachable pages → verdict **underpowered_source_limited**.

**Honest reading (Codex-confirmed):** the distinct-execution assertion (Move 6) correctly reports that no
document work could complete because **zero linked procurement documents were found** on the reachable newsroom
pages — the public document universe is empty for these sources. This is the honest source-limited outcome, not a
fabrication; the pilot is operationally distinct (own execution ID + artifact schema) and did NOT substitute the
article path. source-limited: 0 valid public documents (< target 100)
