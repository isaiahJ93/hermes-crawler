# Deterministic Ranking Engine (Move 3)
`src/leads/ranking/ranker.ts` (`commercial-ranker-v1.0`). CommercialRankResult: 6
priority bands (fetch_first/high/medium/exploration/defer/reject), 8 VISIBLE
component scores (lexical/entity/sourceAuthority/temporal/structure/historicalYield/
negativePenalty/duplicatePenalty), reasons + negativeReasons + expectedRelationship
Types. NO opaque model scalar — every score reproducible from features. **Ranking
decides FETCH PRIORITY ONLY**: high rank creates no relationship, no lead, and never
alters downstream evidence acceptance or promotion. Award ranks fetch_first; about/
careers reject; partnership below award; entity match boosts; stale decays; dup
penalised.
