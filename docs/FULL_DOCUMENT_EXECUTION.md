# Full Document Execution (Move 12)
Orchestration reusing `rankedDocFetch.ts` (safe fetch → MIME validate → hash dedup →
table-v3 extract → winner/bidder/prequal classify → edge accept). Hard bars: winner/
bidder confusion = 0, prequalified/awarded confusion = 0, unsupported accepted edges = 0,
duplicate document records = 0, duplicate graph edges = 0. Exercised live in Pilot B (the
distinct document path).
