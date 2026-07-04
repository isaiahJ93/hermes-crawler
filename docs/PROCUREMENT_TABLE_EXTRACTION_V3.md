# Procurement Table Extraction v3 (Move 6)
`src/leads/discovery/procurementTableV3.ts`. Typed `ProcurementTableRecord`
(winner/bidder/shortlisted/prequalified/disqualified/category/procurement_plan/
award_value). Winner-vs-bidder decided by TABLE type + explicit status cell,
NEVER guessed (default is bidder, never winner). Continuation rows inherit the
company; amount taken ONLY from the amount column (no adjacent-row inference).
EN+AR headers; Arabic name retained separately; strong-key company resolution;
ambiguous → review; cell/row provenance.
