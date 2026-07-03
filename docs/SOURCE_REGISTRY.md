# Source Registry (Phase 1)

Authoritative catalogue of places Hermes can research. `src/leads/registry/`.

- **Shape:** spec-verbatim `ResearchSource` (`types.ts`) — sourceType, authority, geographies,
  sectors, entity/opportunity types, accessMethod, health fields, knownLimitations, provenancePolicy.
- **Seed (`seed.ts`):** every record traces to a real URL proven in earlier phases (2 adapters,
  6 Gulf priority targets incl. honestly-blocked ones, 12 UAE government/buyer sources from the
  reverified evidence map, 4 reputable news publishers, operator lead catalogue, one DISABLED
  discovery-only search engine). Nothing invented; blocked/login sources stay registered so
  coverage reports them.
- **Persistence (`store.ts`):** Postgres `leads_sources` (seed refreshes descriptive fields,
  preserves mutable state), `leads_source_outcomes` per attempt; health fields
  (success/meaningful rates, latency, lastFailureClass) roll up automatically.
- **CLI:** `npm run leads -- sources list|inspect|enable|disable|test|health`.
- **Rules:** duplicate identities rejected; search engines must be `discovery_only`; adapter
  sources need `adapterId`; provenance policy mandatory (OFFICIAL/SECONDARY/DISCOVERY/OPERATOR).
