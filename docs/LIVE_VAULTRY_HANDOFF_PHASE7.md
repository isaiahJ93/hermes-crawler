# Live Vaultry Handoff Phase 7 (Move 14)
`src/leads/output/proposalValidation.ts` (body-derived handoff, reused). Validates one
end-to-end ranked-live-derived package: ranked body/document → accepted edge →
completed opportunity path → QA-clean lead package → propose-only Vaultry endpoint.
Eligible ONLY if the path is direct-strength promotable + authoritative + boundary-
clean. Idempotency + retry-safe + ledger + no-secret-logs. If no QA-clean live-derived
package exists or API unavailable: retain dry-run validation; do NOT fabricate a
package to exercise the endpoint. Hermes stays propose-only.
