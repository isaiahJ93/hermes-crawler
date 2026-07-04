# Live Edge/Lead Conversion Phase 8 (Move 11)
`src/leads/ranking/liveConversion.ts`. Classifies accepted live edges into 5 classes
via the frozen linkage-v3 gate: opportunity_linked / structural_vaultry_fit /
research_candidate / strategic_watch / reject. **Metadata-only NEVER promotes (hard
reject)**; accepted_inferred-only paths cannot promote; incomplete opportunity paths
stay non-opportunity (structural fit); no forced edge/lead count; no relationship-like
marketing language.
