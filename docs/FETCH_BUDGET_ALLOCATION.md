# Fetch-Budget Allocation (Move 5)
`src/leads/ranking/budget.ts`. Allocates a bounded fetch budget: 70% exploit
(fetch_first+high) / 20% medium / 10% exploration. reject+defer never fetched. A
source-diversity floor (maxPerSource) prevents one high-volume sitemap consuming the
whole budget. The exploration lane is PRESERVED so ranking mistakes stay detectable
(unbiased comparison). Reports unused budget + skipped-by-budget + skipped-by-band +
per-source counts.
