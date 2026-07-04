# Phase-8 Pilot A — Metadata Enrichment Lift
`npm run leads:pilot8 -- enrichment_lift` (LIVE, 2026-07-04). The decisive Phase-7 fix:
give bare-sitemap URLs titles via cheap preflight, re-rank, compare bands.

**Result (real live run, audit-verified):**
- **Index quality hierarchy WORKS:** [{'sourceId': 'src.project.ewec', 'band': 'bare', 'titleCoverage': 0, 'needsEnrichment': True}, {'sourceId': 'src.project.mubadala', 'band': 'usable', 'titleCoverage': 1, 'needsEnrichment': False}, {'sourceId': 'src.project.rcu', 'band': 'bare', 'titleCoverage': 0, 'needsEnrichment': True}] — EWEC/RCU flagged `bare` (titleCoverage 0),
  Mubadala `usable` (titleCoverage 1). The system correctly identifies which sources need enrichment.
- **Cheap enrichment lifted title coverage 0.167 → 0.5** at
  **~7299 bytes/candidate** (an ~8KB preflight, far below full-body cost).
- **Medium-band collapse REDUCED 49 → 22** in the enriched subset.

**HONEST NEGATIVE (disclosed, Codex-confirmed):** enrichment REVEALED that the EWEC/RCU bare-sitemap URLs
are mostly CORPORATE pages ("Who we are", "Vision & Mission", "Values") — bandMovementUp = 0,
and the enriched ranker correctly DEMOTED them (down/reject). Enrichment does not manufacture award content;
the whole-site sitemaps are corporate-heavy, so enrichment surfaced few award articles from THESE sitemaps.
This is the honest, correct behaviour — and it points to the real next step: enrich a NEWS/award sub-index,
not the whole-site sitemap.

**Powered verdict:** `validated_direction_pending_a_powered_run` — 11 bodies vs the 100 target →
UNDERPOWERED, explicitly NOT decisive. Codex QA: ACCEPT (high, audit mode deterministic_consistency_check).
