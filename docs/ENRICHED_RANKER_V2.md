# Enriched Ranker v2 (Move 4)
`src/leads/ranking/enrichedRanker.ts` (`commercial-ranker-v2.0`). Injects the best
enriched title/heading/date into the feature model + re-ranks. 12 high-value combos
(known-project+awarded, buyer+contract, company+appointed, project+EPC, tender+result,
lot+winner…) boost; 5 weak combos (partnership/invests/innovation/supports/
collaboration) stay weak. Metadata-conflict/shell/blocked/failed penalties. The Phase-7
un-enriched score is RETAINED alongside the enriched score for fair before/after
comparison; band movement tracked; never overrides the hard careers-reject. Ranking
still controls fetch ORDER only.
