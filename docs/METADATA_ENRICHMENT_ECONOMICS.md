# Metadata Enrichment Economics (Move 5)
`src/leads/ranking/enrichedRanker.ts` (computeEconomics). Measures title/heading/date
coverage before/after, medium-band collapse reduction, band-movement-up, bytes+latency
per enrichment, full-body-fetches-avoided (shell/blocked never full-fetched), and cost
per additional relevant body. Determines whether cheap pre-enrichment shows a
defensible cost/yield advantage — or is rejected honestly.
