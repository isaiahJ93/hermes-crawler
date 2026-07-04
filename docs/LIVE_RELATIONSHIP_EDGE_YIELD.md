# Live Relationship Edge Yield (Move 9)
`src/leads/ranking/rankedYield.ts` (yieldLift). Generates real accepted graph edges
from ranked live bodies using the FROZEN Phase-6 extraction + acceptance rules. The
success metric is COMPARATIVE: accepted edges per 100 fetched bodies vs the Phase-6
unranked sample. No forced minimum edge count; zero unsupported accepted edges
(unresolved identity never merges). Exploit-vs-exploration yield tracked separately.
