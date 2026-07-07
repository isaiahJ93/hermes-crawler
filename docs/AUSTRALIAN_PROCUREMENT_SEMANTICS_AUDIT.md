# Australian Procurement Semantics Audit

**Date:** 2026-07-07 · Subsystems: `src/leads/ranking/vocabulary.ts` (commercial-vocab-v1.0), `src/leads/discovery/relationshipExtraction.ts` + `relationshipV2.ts`, `src/leads/graph/edgeAcceptance.ts`, `src/leads/discovery/procurementTableV3.ts`, `src/leads/plan/modes.ts`.

## Headline

**Mechanism: GENERIC_AND_REUSABLE. Lexicon: MISSING.** The relationship extractor, confusion bars and edge-acceptance gates are language-pattern-driven and jurisdiction-neutral — the same machinery that refuses “bidder = winner” on a Gulf award article will refuse it on an AusTender notice. But the *Australian vocabulary* those patterns must key on (approach to market, standing offer, panel, preferred tenderer, managing contractor, ECI, alliance, D&C…) appears **nowhere** in the vocabulary, ranking, or extraction term sets. Australian notices would be under-ranked (generic band) and their role distinctions under-extracted (unresolved rather than wrong — the failure mode is honest but blind).

## Concept-by-concept

| Australian concept | Current handling | Status |
|---|---|---|
| approach to market (ATM), ATM identifiers | absent (`ATM` 0 hits src) | MISSING |
| open/limited tender | “tender” generic terms exist in vocab; open/limited distinction absent | PARTIALLY_SUPPORTED |
| RFT / RFP | absent (`RFT` 0) | MISSING |
| RFQ / EOI | generic tokens present (`plan/modes.ts:214`, `intel/entities.ts:19`, traversal allow-paths) — Gulf-fixture framed, not AU ATM taxonomy | PARTIALLY_SUPPORTED |
| standing offer / panel / framework / head agreement | “framework_award” vocab class exists (`vocabulary.ts` positive classes); *standing offer/panel/head agreement* words absent | PARTIALLY_SUPPORTED (vocab class exists, AU terms unmapped) |
| work order / procurement plan | `procurement_plan` is a first-class vocab + record type (`procurementTableV3.ts:15`) | GENERIC_AND_REUSABLE |
| awarded contract / contract notice / variation | award classes exist; **contract-notice-vs-new-opportunity and variation-vs-fresh-award distinctions are not modelled** | PARTIALLY_SUPPORTED |
| shortlisted / preferred / successful / unsuccessful tenderer | `shortlisted` is a first-class record type; *preferred/successful/unsuccessful tenderer* phrasings absent | PARTIALLY_SUPPORTED |
| prequalified contractor / registered supplier / scheme membership | `prequalified`, `registered_supplier` roles exist (`ecosystemDeep.ts:14`; record types) — scheme-membership wording absent | PARTIALLY_SUPPORTED |
| principal / managing / head contractor, subcontractor, work package | `package_award`, `subcontract_award` vocab classes exist; the AU contractor-role nouns absent (0 hits) | PARTIALLY_SUPPORTED |
| ECI, alliance, D&C, construct-only, managing-contractor model, PPP | absent entirely | MISSING |

## Hard confusion bars

Existing, mechanically enforced, jurisdiction-neutral (evidence):

- **bidder ≠ winner; prequalified ≠ awarded** — `relationshipExtraction.ts:6` (header contract), `NON_AWARD` regex L59 rejects MOU/intent/“expected to be awarded”/“shortlist to bid”; winner/bidder/shortlisted/prequalified role split L17, L50-53; auditable via `output/auditIndependence.ts` `winner_bidder_distinction` deterministic check.
- **project mention ≠ participation; MOU ≠ award; consultant ≠ EPC** — `relationshipV2.ts:6` + extraction classes.
- **metadata alone never creates a relationship/lead** — Phase-8 frozen rule (gold v5/v6 hard bars).
- Fail-safe edge states: review → human_review, contradiction → disputed, unresolved identity never merges (`edgeAcceptance.ts:40-67`); only `accepted_direct` promotes (L122-124).

Required Australian bars **not yet encoded as vocabulary/rules** (all fit the existing bar mechanism):

| AU bar | Nearest existing machinery | Gap |
|---|---|---|
| panel member ≠ contract winner | prequalified≠awarded pattern class | “panel/standing offer/panellist” tokens + a `panel_member` record/role |
| shortlisted ≠ preferred tenderer; preferred ≠ executed contract | shortlisted class exists | “preferred tenderer/successful tenderer” tokens + staged-award state |
| head contractor ≠ every subcontractor | package/subcontract classes | head/principal/managing contractor role nouns |
| ICN listing ≠ award; scheme eligibility ≠ buyer registration | registration-never-inferred invariant (SOUL + gates) | ICN/scheme wording so the invariant *triggers* |
| Supply Nation registration ≠ procurement award | same invariant | Supply Nation vocabulary + Indigenous-status field discipline (see Indigenous audit) |
| contract notice ≠ new opportunity; variation ≠ fresh award | monitoring `amendment` type exists (`monitoring.ts:11-17`) | CN-vs-ATM and variation semantics in opportunity linkage |

## Ranking + capture consequences (today, unmodified)

- `vocabulary.ts` positive classes are transferable (contract_award, tender_issuance, prequalification, framework_award…) but example/high-signal strings are EN+**Arabic** with an `award value of AED` anchor (L46-49) — an AusTender award notice scores only on generic English terms; Arabic terms are dead weight for AU.
- `CURRENCY_RE` (`procurementTableV3.ts:37`) excludes AUD → award-value capture from AU tables **silently fails** (field null, not flagged).
- Table header recognition includes `cpv|unspsc` (L49) but no AU headers (ABN, agency, ATM ID, contract ID, state) — see entity/capability audit.
- Date handling: extraction uses generic ISO/text dates; **no timezone convention** — AusTender closing times are AEST/AEDT-sensitive; unmodeled today (dates carried as strings; risk of off-by-hours on close-of-business deadlines).

## Verdict

- Mechanism (extraction/acceptance/confusion bars): **GENERIC_AND_REUSABLE**.
- Australian lexicon + AU-specific bars + AUD/timezone capture: **MISSING**, deliverable as a deterministic overlay (new vocabulary entries, record/role tokens, currency + header extensions, linkage rules) without touching frozen Gulf rules — see implementation plan C.
