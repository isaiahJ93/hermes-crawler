# Phase-6 Pilot A — Feed/Index to Article Body
`npm run leads:pilot6 -- feed_to_body` (LIVE, 2026-07-04). The exact Phase-5 bottleneck:
turn SPA-shell newsrooms into verified feeds → fetched article BODIES.

**Result (real live run — the bottleneck SOLVED):**
- **3 VERIFIED public index endpoints:** Mubadala RSS (10 items),
  EWEC sitemap (296), RCU sitemap (641). Verified = returned real records, not guessed.
- **806 article URLs discovered** (vs Phase-5's 43 from landing pages — ≈19×).
- **25 article BODIES fetched** with 12 relevant (vs Phase-5's ~1).
- **0 relationship candidates / 0 edges** from the sampled bodies.
- Feed failures honestly classified: {'src.project.ewec:http_404': 1, 'src.project.neom:http_404': 4, 'src.project.neom:empty': 1, 'src.project.rcu:http_404': 1, 'src.project.taqa:blocked': 2} — NEOM's guessed feeds all 404'd and were
  NEVER admitted (anti-fabrication rule proven live).

**Honest reading (audit-verified):** feed registration + body acquisition is the Phase-5
bottleneck SOLVED — 806 URLs via 3 verified feeds and 25 real bodies fetched, where Phase 5
got ~1. The per-body evidence ledger (`bodyRecords`, 25 entries with real URLs + char counts +
relevance grades) is persisted in the artifact. Zero edges is truthful and audit-confirmed: the
sampled bodies are EWEC corporate/about pages (vision-mission/values/contact → graded irrelevant)
and Mubadala partnership/investment announcements (graded research_candidate — 'partners'/'invests'
correctly NOT treated as award edges, the HARD rule working live). Converting bodies into edges
needs relevance-ranked fetch of award-specific articles. **Codex QA: ACCEPT (high confidence).**
Note: verified itemCounts (947) exceed discoveredUrls (806) due to the per-source 500-URL cap.
