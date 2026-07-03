# Commercial Intelligence Graph (Phase 5)

`src/leads/graph/` over `leads_entities` + `leads_relationships`.

- Spec-verbatim entity vocabulary (24 types) and relationship vocabulary (19 + PARENT_OF/BRANCH_OF).
- **Every edge carries provenance** (SourceRef[], merged distinct on re-confirmation),
  confidence, conflicting flag, firstSeen/lastConfirmed.
- **Entity resolution reuses `src/intel/company/resolve.ts` unchanged**: strong keys only
  (root domain, registration number, LinkedIn URL, phone last-8, name+phone); fuzzy name alone
  NEVER merges; same-name-no-key groups become `entity_merge_ambiguous` HumanReviewQueue items.
- Conflicting claims coexist as separate flagged edges; `npm run leads -- conflicts` lists them;
  `npm run leads -- provenance <entityId>` walks the evidence.
