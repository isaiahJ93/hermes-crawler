# Live Proposal Handoff Validation (Move 12)
`src/leads/output/proposalValidation.ts`. Validates the typed propose-only handoff
against the EXACT boundary schema (the OpportunityProposal contract fields);
privilege-expanding fields (clientId/readiness/reportReleased/outreach/matched…)
and unknown fields are rejected before anything leaves. Fixture integration
report (valid/invalid/dedup/boundary-clean). Live posting optional (D5-API);
dry-run validated otherwise. Hermes stays propose-only — no client creation/
readiness/report-release/outreach/pipeline mutation.
