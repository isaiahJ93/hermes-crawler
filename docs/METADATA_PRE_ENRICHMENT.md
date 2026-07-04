# Metadata Pre-Enrichment (Move 2)
`src/leads/ranking/metadataEnrichment.ts`. Enriches bare-sitemap URLs BEFORE ranking
via a bounded preflight (HEAD/bounded-GET) extracting ONLY metadata: title/h1/meta-
desc/OG/JSON-LD headline+date+type + linked documents + shell/login/paywall signal.
CandidateMetadataEnvelope; byte-capped (first ~8KB), idempotent, NO full-body parse,
render only for a tiny operator subset. Honest quality rich/usable/thin/shell/blocked/
failed. **Metadata NEVER creates a relationship or a lead** (structural invariant).
