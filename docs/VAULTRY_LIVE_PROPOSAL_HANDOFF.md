# Vaultry Live Proposal Handoff (Move 11)
`src/leads/output/proposalHandoff.ts`. Retry-safe, idempotent (deterministic
key + Idempotency-Key header), secret-safe (redaction before any logging)
propose-only posting over the Phase-1 OCDS boundary. Dry-run retained when
app/key absent (D3); QA-clean + proposable-opportunity gate; 5xx retries then
error, 4xx rejects; local ledger. Hermes PROPOSES only — no client creation/
matching, readiness, evidence approval, report release, outreach or pipeline
mutation. Enable: app running + verified URL + HERMES_API_KEY (never pasted/
logged/committed).
