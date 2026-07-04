# Change-Driven Monitoring (Move 7)
`src/leads/live/monitoring.ts`. Eligibility gate (stable identity, proven path,
meaningful prior yield, defined cadence, change policy, clear relevance). ETag/
Last-Modified/content-hash short-circuit no-change; meaningful (normalized) hash
+ field-level diff separate cosmetic from material; 18 material change types.
Cosmetic changes never notify/recompute; one changed page never recrawls a site;
recompute only affected nodes/leads; before/after evidence + change confidence
preserved; pause/resume + emergency stop. No outreach/client/report-release.
