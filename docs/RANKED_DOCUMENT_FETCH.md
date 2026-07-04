# Ranked Document Fetch (Move 8)
`src/leads/ranking/ranker.ts` + `features.ts` (document structure signals). Prioritises
12 high-yield procurement document classes (award/bidder/prequalification/technical+
financial evaluation/procurement-plan/contractor/supplier/category/amendment/award-
value/appointment) by filename + anchor + referring page + MIME + URL path + entities
+ procurement vocabulary + date + authority + historic yield. PDF/XLSX prioritised;
MIME validated (no file-type trust); document rank does NOT imply winner status;
extraction/acceptance rules unchanged.
