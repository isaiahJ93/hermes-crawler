# News-Universe Metadata Enrichment (Move 3)
`src/leads/ranking/newsRankingProfiles.ts` (summariseUniverseEnrichment). Applies the
Phase-8 cheap enrichment (bounded preflight, byte-capped, no full-body) to the
QUALIFIED commercial universe. Records title/date coverage before/after + avg bytes +
failed enrichment. Metadata never becomes a relationship or lead.
