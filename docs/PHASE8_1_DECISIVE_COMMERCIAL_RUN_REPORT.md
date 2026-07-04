# Super Saiyan Hermes — Phase 8.1 Decisive Commercial Run Report

**Date:** 2026-07-06 · **Branch:** `feature/super-saiyan-decisive-commercial-run` · **Spec:** `SUPER_SAIYAN_HERMES_PHASE_8_1_SPEC.md`.
**Objective:** execute the proof Phase 8 designed but did not complete — recover news/award indexes, enforce distinct
pilot execution, build a real procurement-document universe, and run the pre-registered commercial proof at adequate
scale (or stop honestly if the public source universe cannot support it).

## Headline

All 16 moves are implemented and tested (599 tests green, +32; leads:eval/eval3/eval6/eval7/eval8/eval8_1 all pass),
and the three Phase-8 execution problems are FIXED and PROVEN. The Codex QA returned **ACCEPT (high confidence, 0
findings, 0 escalations)** — the cleanest audit of the series — confirming pilot distinctness, zero arm overlap, the
document pilot's own path, and the honest source-limited verdict. Audit mode: **deterministic_consistency_check**.
Zero Hermes core patches.

## The three Phase-8 problems — FIXED

| Phase-8 problem | Phase-8.1 fix | Proven |
|---|---|---|
| Wrong source universe (corporate-heavy whole-site sitemaps) | News-index recovery + qualification; whole-site sitemaps EXCLUDED | Pilot A: only a verified title-bearing route (Mubadala RSS) admitted |
| Non-distinct pilots (same code path, identical artifacts) | Distinct pilot harness + code-enforced assertions | **3 distinct execution IDs + distinct artifact hashes** |
| Underpowered run mislabelled | Mechanical power gate (5 verdicts, no post-hoc reduction) | Pilot C: `underpowered_source_limited`, decisiveClaimAllowed=false |

## Live pilot results (real runs, audit-verified)

- **Pilot A (news_index_recovery):** 65 route attempts → 1 verified commercial route
  (Mubadala RSS, title coverage 1.0); qualified article universe = **5**; sourceLimited=true. EWEC/RCU/NEOM
  yielded no reachable qualified news route — reported honestly.
- **Pilot B (document_yield):** genuinely DISTINCT path (documentFetchJobs=5, articleEnrichmentJobs=0 — no
  fallback to the article path); **0 procurement documents** found → underpowered_source_limited.
- **Pilot C (powered_commercial_proof):** 5 distinct arms, **overlap rate 0** (zero); power verdict
  **`underpowered_source_limited`**, decisiveClaimAllowed=**False**.

## The honest conclusion

The EXECUTION MACHINERY is proven: genuinely distinct pilots (distinct execution IDs + artifact hashes), 5-arm
allocation with zero cross-arm overlap, and a mechanical power gate that CANNOT label an underpowered run decisive.
But **the public source universe cannot support a powered run**: only Mubadala's RSS (5 items) qualified; EWEC/RCU/NEOM
expose no reachable qualified commercial news index; zero linked procurement documents were found. Per the spec's
explicit stop condition — "stop honestly if the public source universe cannot support a powered run" — the correct
verdict is **`underpowered_source_limited`**, and no decisive commercial-yield claim is made. This is a legitimate,
honestly-demonstrated outcome, not a failure to fabricate one.

## Production evaluation (Move 16) + eval8_1

1k/5k decisive-run replay: hidden-arm-overlap = 0, identical-pilot-artifacts = 0, metadata-only relationships = 0,
winner/bidder confusion = 0, no lost work, arm allocation deterministic. leads:eval8_1 proves the full distinctness +
power-gate chain (whole-site-sitemap exclusion, qualification, zero arm overlap, distinct-doc-pilot, no-identical-
artifacts, underpowered-never-decisive, source-limited-honest; 9/9).

## Frozen bars (all held)

News indexes verified (no guessed feeds admitted); whole-site corporate sitemaps not principal indexes; metadata
never creates relationships/leads; ranking controls fetch order only; no evidence/promotion weakening; no bidder/winner
or MOU/award or mention/participation confusion; no snippet-as-evidence; no fuzzy merges; no inferred registration.
Zero core patches; upstream mergeability preserved.

## QA (Codex-only, fresh context) — audit mode disclosed

Pilot audit: **ACCEPT** (confidence high, audit mode **deterministic_consistency_check**, 0 findings,
0 escalations). Auditor: "Correctly classified as deterministic consistency check"; "Pilot distinctness is
evidenced by three distinct executionIds"; "Document pilot ran its own document-yield path"; "Powered pilot reports
overlapRate=0, satisfying the zero arm-overlap requirement." Cleanest audit of the series.

## Status taxonomy

**Implemented + unit-proven:** all 16 moves (index recovery, qualification, news enrichment/profiles, doc universe,
distinct execution enforcement, arm allocation, power gate, label protocol, ratification bundle, decisive-run eval).
**Live-tested:** all 3 distinct pilots. **Underpowered (source-limited):** the powered proof — honestly, mechanically.
**Staged:** Gold v6 (ratification bundle produced; awaiting operator; v5.0 remains baseline). **Blocked (environmental):**
EWEC/RCU/NEOM have no reachable qualified public commercial news index; 0 public procurement documents found.

## Exact next highest-ROI work

1. **Obtain title-bearing news feeds / public content APIs for EWEC, RCU, NEOM from the operator** (D8.1-SEARCH) — the
   binding constraint is source availability, not machinery. Mubadala's RSS is the only qualified route today.
2. Point the document pilot at **public procurement-portal document archives** (buyer award/bidder PDFs) — the newsroom
   pages carry no linked procurement documents.
3. With ≥100 qualified articles/arm + ≥50 documents, re-run Pilot C for an **adequately_powered** verdict (the machinery
   is ready and proven).
4. Ratify Gold v6 (D8.1-GOLD).

**STOPPED per the spec stop condition:** Moves 1-16 complete; all tests + 6 evals pass; three pilots execute DISTINCT
paths (verified: distinct execution IDs + artifact hashes); the powered verdict is produced (`underpowered_source_limited`
— honestly, not decisive); Codex audit reached ACCEPT (high, 0 findings) with audit mode recorded; all 21 docs written;
commits complete; tree clean; no jobs active. No push, no outreach, no client creation, no credentials, no readiness
mutation, no report release, promotion rules unchanged.
