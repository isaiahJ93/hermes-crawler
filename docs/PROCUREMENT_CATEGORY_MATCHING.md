# Procurement Category Matching (Move 3)

`src/leads/match/categories.ts` — replaces pilot-1 token overlap.

## Chain
company capability → canonical taxonomy → buyer category / tender text →
opportunity match. Both sides pass through the SAME taxonomy.

## Strength ladder
- `exact_structured_code` — source-provided category/CPV/UNSPSC code mapped via
  `SOURCE_CATEGORY_MAPPINGS`. **Dormant**: no current Gulf source exposes public
  category codes to us (ADGPG's `Tender/Details` SCAPI endpoint 302-redirects to
  an error page for every payload shape we tried — POST/GET, TenderID/id/tenderId,
  JSON/form; documented, not bypassed. The list endpoint carries no category
  field). Interface + curation queue are ready for when codes arrive.
- `curated_taxonomy` — tender text and company evidence hit the SAME taxonomy
  capability. Promotable.
- `strong_semantic` — tender hits a parent/child/sibling of an evidenced
  capability. Promotable.
- `weak_text` — only non-taxonomy token overlap. NEVER promotes (spec).
- `unsupported` — nothing connects.

## Guards
- Generic words can never match (enforced in the taxonomy layer).
- `NEGATIVE_PAIRS` disqualify categorically-incompatible pairings (e.g. catering
  tender vs an MEP-only company) even if a stray synonym fires.
- Unmapped structured codes queue human review instead of guessing.

## Explainability
Every match exposes: companyCapabilityId, opportunityCategoryHit, strength,
mappingPath (human-readable chain), sourceEvidence (both sides), uncertainty,
disqualifiers, humanReviewRequired. `PROMOTABLE_STRENGTHS` gates promotion; the
pilot records the full ladder tally so improvement over token overlap is
measurable.

Tests: `test/unit/leads/matching.test.ts` (8 — curated, strong-semantic,
generic guard, weak-never-promotes, negative mapping, exact-code via curation,
unmapped-code human review, multi-capability × multi-tender tallies).
