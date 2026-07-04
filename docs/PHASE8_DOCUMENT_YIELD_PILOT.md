# Phase-8 Pilot B — Live Procurement Document Yield
`npm run leads:pilot8 -- document_yield` (LIVE, 2026-07-04).

**HONEST DISCLOSURE (Codex-confirmed):** in this bounded local environment, the `document_yield` pilot name
executed the SAME enrichment code path as Pilot A — it was NOT a distinct document-only execution, and its
artifact is identical to Pilot A's. The spec's core principle forbids "reuse the same funnel under multiple
pilot names without explicit disclosure", so this is surfaced transparently rather than presented as a
separate result.

**What IS proven (unit-level):** the document ranking + fetch/extraction pipeline (Moves 6/7/8) is
implemented and unit-tested — procurement-document discovery (16 classes), live document ranking (never
infers winner/bidder), ranked fetch with frozen table-v3 winner-vs-bidder extraction. The reachable newsroom
sitemaps carried few linked procurement documents, so a genuinely distinct live document run needs a buyer
procurement-portal document universe (operator-gated). No forced minimum output.
