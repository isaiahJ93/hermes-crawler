# Distinct Article Evaluation Arms (Move 7)
`src/leads/ranking/armAllocation.ts`. Allocates the qualified universe into 5 arms
(A-phase6-order/B-stratified-random/C-phase7-unenriched/D-phase8-enriched/E-enriched+
profiles) with ZERO cross-arm item overlap — round-robin disjoint-partition
construction (fixes the Phase-8 overlapping-bodies bug). Equal budget per arm, seeded
deterministic random arm, per-source stratification; overlap + excluded + unused
reports; valid iff overlap=0; handles a source-limited universe.
