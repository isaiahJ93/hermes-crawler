# Production Enrichment & Document Eval (Move 16)
`src/leads/ranking/enrichScaleEval.ts`. Staged fixture load (1k/5k) for enrichment +
document pipelines. Hard bars all held: **metadata-only accepted relationships = 0**
(metadata never creates an edge), duplicate metadata records = 0, duplicate documents =
0, winner/bidder confusion = 0, lost completed work = 0, enrichment deterministic.
