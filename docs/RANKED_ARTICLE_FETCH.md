# Ranked Article Fetch (Move 7)
`src/leads/ranking/rankedYield.ts`. Pipeline: discover→features→rank→budget→fetch top-
ranked→classify relevance→extract relationships→accept edges. Preserves original
unranked order + rank position + explanation; persists fetched + skipped; static-fetch
first, render only where justified; records actual body relevance + edge yield;
updates historical source metrics. Does NOT auto-rewrite ranker weights.
