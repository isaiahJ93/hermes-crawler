# Procurement Document Discovery v2 (Move 6)
`src/leads/ranking/documentRanking.ts` (discoverDocument). First-class candidate
universe of 16 procurement document classes (award-notice/bidder-list/tender-result/
prequalification/shortlist/technical+financial-eval/procurement-plan/framework/
supplier/contractor/category/appointment/amendment/corrigendum/award-value). Predicts
class from filename+anchor as a HINT (never asserted before validation); preserves
referring-page + anchor provenance; records known-entity matches; dedup mirrors.
