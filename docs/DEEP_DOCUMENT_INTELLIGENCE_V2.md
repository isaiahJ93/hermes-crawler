# Deep Document Intelligence v2 (Move 3)
`src/leads/discovery/documentV2.ts`. Table extraction (award/bidder/prequal/
procurement-plan kinds), CPV+UNSPSC codes, value/date facts with table+cell
provenance, direct-table-fact vs model-interpretation flag, amendment comparison
(deadline/value/cancellation), duplicate/superseded detection, original-language
+ English-normalization separation, winner-vs-bidder distinction. Native-only, no
OCR loops; ambiguity→HumanReviewQueue; no invented values/dates/winners.
