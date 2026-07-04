# Gold Label Changelog — leads-gold corpus

Discipline (D1): labels are never silently modified. Every change records old
label, proposed label, reason, evidence, operator approval. Model-generated
candidate labels enter as `ratified: false` until the operator blesses them.
Disagreements/ambiguous cases are parked in the operator-review section below.

## v0.1 (2026-07-04) — RATIFIED baseline
- All 10 entity-resolution cases, 10 trigger cases, 8 gap-phrasing cases and
  2 discovery-fixture bars ratified as-authored (rationales inline in
  `bench/leads/gold.ts`). Provisional baseline; corpus expansion pending.

## Pending operator review
- (none)

## Change template
- case id · old label · proposed label · reason · evidence · approved by/date
