# Buyer Ecosystems (Move 4)

`src/leads/graph/buyerEcosystem.ts` (Postgres `leads_buyer_ecosystems`).
Persistent per-buyer record: portals, work groups, category codes, projects,
consultants, EPCs, suppliers, historic awards, registration/prequal pathways,
recurring requirements, likely future packages (labelled inference), provenance.

Supplier status is DISTINGUISHED and never inferred upward without evidence:
registered_supplier (requires portal/document evidence) / historic_contractor /
award_recipient / project_participant / likely_relevant_supplier / unknown.
Merge keeps the highest EVIDENCED status, never downgrades, never upgrades on
zero evidence. Supports known-partner, adjacent-supplier, historic-award,
recurring-work-group, registration-gap and cross-buyer analysis.
