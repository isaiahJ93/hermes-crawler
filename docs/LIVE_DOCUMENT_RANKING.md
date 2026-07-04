# Live Document Ranking (Move 7)
`src/leads/ranking/documentRanking.ts` (rankDocument). Exercises the document ranker
(first live use). Ranks by class-hint vocabulary + MIME + path + buyer/project entity
matches + authority + date + duplicate state. 6 bands. Ranking NEVER infers winner/
bidder/registration status and NEVER creates edges — fetch order only. Source-diversity
floor + document-type quotas + file-size/archive budgets. Award/bidder PDFs rank high;
generic brochures low; stale/dup deprioritised.
