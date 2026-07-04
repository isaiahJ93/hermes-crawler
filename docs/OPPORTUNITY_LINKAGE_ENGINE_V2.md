# Opportunity Linkage Engine v2 (Move 7)
`src/leads/engines/opportunityLinkageV2.ts`. Opportunity-linked requires ALL six:
direct capability + matched work package + EVIDENCED DIRECT relationship
(bidder/prequalified/registered/award/EPC/subcontract/supply/appointment) +
current timing + source coverage + no disqualifying conflict. 6 linkage forms.
Fails CLOSED to research_candidate; an inferred (non-direct) edge never promotes;
a conflict → reject. Every result exposes path/per-edge-evidence/timing/
confidence/missing-links/conflicts/why-now — no hidden inference chain.
