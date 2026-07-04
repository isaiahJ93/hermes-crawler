# Lead Type Model (Move 1)

`src/leads/engines/leadType.ts`. Six types via FOUR separate scored dimensions —
no fused score:
- `opportunityPriority` — requires a direct-capability match + evidenced
  buyer/project relationship + current/emerging timing.
- `structuralVaultryFit` — qualifies WITHOUT a current opportunity: capability
  depth, ≥2 buyer ecosystems, evidence-heavy sector, recurring tender exposure,
  Gulf operations, public project history, fragmented public evidence, buyer-
  registration complexity.
- `commercialTiming` — active trigger OR open opportunity.
- `evidenceMaturityNeed` — Vaultry's own service surface.

Types: opportunity_linked / structural_vaultry_fit / triggered_prospect /
research_candidate / strategic_watch / reject. A structural-fit lead is NEVER
presented as an active opportunity (`opportunityPriority` stays <0.5 and the
rationale says "not opportunity-linked"). Promotion thresholds are UNCHANGED
from Phase 2. Every promoted lead explains which type it is and why. 9 tests.
