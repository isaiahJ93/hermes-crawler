# Australian Acceptance Pilot Report (workstream G)

**Date:** 2026-07-07 · **Mission:** `au-accept-1` — “Find NSW and Victoria civil, water and infrastructure supplier prospects with active public opportunities” · **Run:** single bounded pass (no scheduler) · `scripts/au-acceptance-pilot.ts` · Artifacts: `.data/au/pilots/au-accept-1/`

## FINAL VERDICT: `AUSTRALIA_COMPLETE_PENDING_GOLD_RATIFICATION`

Everything approved for this mission is implemented, wired and live-verified — shared-core jurisdiction safety (D1–D6), registry slice + CLI (B), the Australian deterministic overlays (C), the live-verified source slice (E), fixtures + Gold AU v1 + `leads:eval-au` (F), the separated profiles + audit lanes (A), and the 18-assertion acceptance pilot (G). The corpus is **staged `ratified:false` by protocol** — operator ratification of `leads-gold-au-v1.0-staged` is the one remaining gate, and I do not self-ratify.

## The 18 acceptance assertions

| # | Assertion | Result | Evidence |
|---|---|---|---|
| 1 | Australian-scoped mission created by the profile path | **PASS** | `leads_missions.au-accept-1.jurisdiction=australia`, 13 tasks |
| 2 | Compiled plan has ZERO Gulf source ids | **PASS** | `[src.au.sydney_water, src.au.tenders_vic]` |
| 3 | Geography resolves correctly (never GLOBAL/Gulf) | **PASS** | exactly `AU-NSW`, `AU-VIC` |
| 4 | AusTender fetched via its admitted execution path | **PASS** | playwright, HTTP 200, 7,062 chars |
| 5 | ≥10 ATM notices extracted | **PASS** | 10 detail pages from 12 public links, rate policy respected (1 req/5s) |
| 6 | ATM ID + agency + UNSPSC category + closing date captured | **PASS** | 9/10 complete (1 live notice publishes no category — left blank, not guessed) |
| 7 | Contract-notice row captures an ABN | **PASS (fixture-backed, disclosed)** | ABN `51824753556` from the ABN column; CN listing requires interactive search — labelled-synthetic fixture, disclosure in the packet |
| 8 | Contract-notice row captures an AUD value | **PASS (fixture-backed, disclosed)** | `2,500,000 AUD` from the value column |
| 9 | AEST/AEDT preserved on closing dates | **PASS** | live closes carry “(ACT Local Time)” verbatim, e.g. `8-Jul-2026 5:00 pm (ACT Local Time)` — never silently converted |
| 10 | Panel/prequalified/shortlisted create NO award edges | **PASS** | only `PANEL_MEMBER_OF`/bar-role edges; zero award predicates |
| 11 | ICN listing creates no participation/award edge | **PASS** | ICN sentence in `rejectedAuBars`, no edge |
| 12 | Australian evidence-gap language used | **PASS** | 15 aspects; absences all “not found across the reviewed sources”; every finding `operator_confirmation_required` |
| 13 | Every produced row stamped Australia | **PASS** | au: namespace ↔ jurisdiction column, 0 mismatches |
| 14 | No cross-jurisdiction edges | **PASS** | 0 in DB; live guard threw `JurisdictionScopeError` on an attempted AU→Gulf edge |
| 15 | Separate audit packet under the AU partition | **PASS** | `.data/au/pilots/au-accept-1/audit-packet.json` |
| 16 | Fresh-context Anthropic-lane review | **PASS — AUDIT_VERDICT: ACCEPT** | all 8 checks pass; correctly classified `deterministic_consistency_check` (producer stages all deterministic/rules) |
| 17 | All Gulf evals green after the pilot | **PASS** | 616 unit tests; eval/3/6/7/8/8_1 PASS; eval-au 36/36 PASS |
| 18 | Result labelled non-decisive | **PASS** | packet: “NON-DECISIVE — bounded acceptance pilot; no powered protocol ran; `decisiveClaimAllowed=false`” |

## Auditor findings incorporated
- Assertion 9’s “9/9” counts tz-labels over the 9 *field-complete* notices; all 10 fetched notices carry the label. Undercount in the conservative direction — noted, not reworked.
- The “dangling `|`” observation on `vocabularySample[0].term` is display truncation (`pattern.source.slice(0, 30)`); the stored rule is `/\bapproach(?:es)? to market\b|\bATM\b/` — no empty-string alternation.

## Honest limitations carried forward
1. **CN live rows**: AusTender CN results sit behind an interactive search form; assertions 7–8 ran on the labelled-synthetic fixture (real CN field vocabulary, disclosed everywhere it appears). Capture a live CN detail when a listing route verifies, then replace the fixture.
2. **QTenders**: blocked (SPA render error) — honest `blocked` record, disabled.
3. **SA Tenders / ICN / Sydney Water / buy.nsw**: listing/procurement depth unproven — recorded per-source; nothing deeper was claimed.
4. **Supply Nation Indigenous Business Direct**: login-gated — operator_assisted; no supplier status was asserted anywhere in this pilot.
5. **Gold AU v1**: `leads-gold-au-v1.0-staged`, all 34 cases `ratified:false` — awaiting operator ratification (the verdict’s “pending” term).

## Gulf regression floor (final state)
616 unit tests pass (582 baseline + 34 added across D/C/F) · `leads:eval` `eval3` `eval6` `eval7` `eval8` `eval8_1` all PASS at every workstream commit and after the pilot · Gulf registry/graph rows byte-identical (no id rewrites; backfill-only migration) · Gulf gold corpora untouched · `team:model-lint` PASS with both producer lanes.

## Operator next steps
1. Review + ratify (or amend) `bench/leads/goldAu.ts` (`leads-gold-au-v1.0-staged`).
2. Optional: verify an AusTender CN listing route interactively once, so the synthetic CN fixture can be replaced with a live capture.
3. Decide whether to widen the AU slice (post-pilot list in `docs/AU_SOURCE_ADMISSION_LEDGER.md`).
