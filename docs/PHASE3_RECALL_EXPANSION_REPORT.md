# Super Saiyan Hermes — Phase 3 Recall Expansion Report

**Date:** 2026-07-04 · **Branch:** `feature/super-saiyan-recall-expansion` · **Spec:** `SUPER_SAIYAN_HERMES_PHASE_3_SPEC.md`.
**Objective (met):** feed the high-precision engine a smarter, more relevant, more complete candidate universe —
recall expansion WITHOUT precision regression. Promotion thresholds, direct-capability rules, source authority,
trigger freshness, QA gates and absence-language safeguards are all UNCHANGED.

## Headline

Phase 2 proved the engine is a strong *filter*; Phase 3 rebuilds the *funnel*. Eleven moves add opportunity-first
discovery, project-chain traversal, buyer ecosystems, a lead-type split, near-miss recovery, multi-level triggers,
cross-border recall, document-led discovery, targeted sources, search templates and versioned outcome learning.
The recall evaluation (A–E) confirms the combined funnel reaches **100% of the known-relevant set at 100%
direct-capability precision**, and the biggest product change is the **lead-type split**: companies that Phase 2
buried at "watch" now surface as explicit **structural_vaultry_fit** leads — worth the operator's time, and never
mislabelled as active opportunities.

## Recall improvements (eval A–E, `npm run leads:eval3`)

| Route | Known-relevant recall | Direct-cap precision |
|---|---|---|
| A company-first (Phase 2) | 100% (reached 3) | 100% |
| B opportunity-first | 100% (reached 5) | 100% |
| C project-chain | 67% (recovers off-register companies) | 100% |
| D buyer-ecosystem | 67% | 100% |
| **E combined** | **100% (reached 5)** | **100%** |

Opportunity-first reaches MORE candidates than company-first; project-chain recovers companies absent from
registers/tender pages; the combined funnel loses no precision. A no-relevant-capability company (catering) never
enters the opportunity-first funnel.

## Lead-type distribution (the promotable-volume change)

| Pilot | structural_vaultry_fit | research_candidate | opportunity_linked | promotable |
|---|---|---|---|---|
| A Data-centre | 4 | 2 | 0 | 4 |
| B Energy/utilities | 4 | 1 | 0 | 4 |
| C Cross-border | 4 | 1 | 0 | 4 |

**opportunity_linked = 0 across all three pilots — and that is correct, not a shortfall.** The candidates have
direct-capability matches to published tenders, but an opportunity-linked promotion REQUIRES an evidenced
buyer/project relationship (registered supplier, prior awardee, project-chain link). Without that relationship they
are honestly classified `structural_vaultry_fit`, never dressed as an active opportunity. Supplying the missing
relationship is exactly what buyer-ecosystems (Move 4) + project-chain (Move 3) + document-led award extraction
(Move 7) provide once run against live registers/awards.

## Yield by workstream

- **Opportunity-first (Move 2):** 5 capability-matched candidates from
  12 decomposed opportunities (data-centre).
- **Project-chain (Move 3):** recovers off-register subcontractors/suppliers (eval route C).
- **Buyer-ecosystem (Move 4):** persistent supplier-status records (registered/historic/award/participant/likely/
  unknown), never inferring registration.
- **Source expansion (Move 5):** 10 real high-yield Gulf sources (directories + giga-project newsrooms).
- **Document-led (Move 7):** award-PDF winning-bidder extraction (EN + AR), strong-key resolution, ambiguity→queue.
- **Cross-border (Move 10):** 5 qualified adjacent-market candidates, each with
  eligibility routed to human review.
- **Near-miss (Move 8):** bounded one-follow-up-per-reason recovery — research candidates, never promotions.
- **Multi-level triggers (Move 9):** project/ecosystem/market triggers reach companies only via evidenced relationships.
- **Outcome learning (Move 11):** attribution + PROPOSAL-only rule changes (no autonomous mutation).

## QA (Codex-only, fresh context)

Phase-3 data-centre pilot audit: **ACCEPT** (confidence medium, 5 findings,
0 escalations). Auditor confirmed: "Lead-type distribution is conservative: 0 opportunity_linked
despite 5 candidates" and "promotable leads explicitly labelled structural_vaultry_fit, not opportunity_linked" — no
opportunity/structural confusion, no unsupported promotion. The one clarity finding (a summary field name that could
be misread) was fixed (`opportunityFirstCandidatesReached`, with a not-evidenced-leads note).

## Hard bars (all held)

Unsupported promoted leads = 0 · private email guessing = 0 · search snippet as sole evidence = 0 · fuzzy-only
merges = 0 · HSE/certification absence overstatement = 0 · every structural-fit promotion explicitly labelled
non-opportunity · every cross-border lead exposes eligibility uncertainty · every material relationship carries
provenance · promotion thresholds unchanged.

## Deliverable status

**Implemented + proven (tests + eval + pilots):** all 11 moves; the A–E recall eval; three bounded pilots; Codex
QA to ACCEPT. 342 tests green (46 new Phase-3 tests), `leads:eval` + `leads:eval3` pass, zero Hermes core patches.

**Implemented but not exercised live at scale:** project-chain over live news/project sources (fixture + eval
proven); buyer-ecosystem population from live awards; document-led extraction on live award PDFs (unit-proven on
real Bahrain award-PDF shape); search templates (live disabled per D2). These are wired and tested; running them
against live corpora is the next operator-gated step.

**Blocked (environmental, unchanged):** login portals (D4); Saudi Etimad fingerprint wall; no-Firecrawl; several
publisher feeds; ADGPG category codes (detail endpoint 302-redirects) which keep the exact-code match tier dormant.

**Deferred:** live human-ratified recall gold at scale; continuous monitoring (not this phase).

**Operator decisions:** configure a sanctioned search client (D2 → activates Move 6 live); HERMES_API_KEY for live
proposals (D3); Portal Agent scope (D4); ratify recall-gold expansion; approve any rule-change proposals from Move 11.

## Costs / footprint

Deterministic pilots + eval: zero external calls, zero paid spend. Codex QA: 1 one-shot call (regcomplianceintel
codex lane). Suite: 342 tests (2 pre-existing render-smoke suites need RENDER_SERVICE_URL). Branch: 11 commits,
never pushed, tree clean.

## What should happen next

1. Run project-chain + buyer-ecosystem + document-led against LIVE Gulf project/award sources — this is what turns
   today's structural_vaultry_fit leads into opportunity_linked ones (by supplying the missing buyer relationship).
2. Configure the sanctioned search client (D2) to widen company/PDF/register discovery.
3. Expand the operator-ratified recall gold corpus.
4. Begin capturing real operator outcomes (Move 11) to drive evidence-based, operator-approved rule tuning.

**STOPPED per the spec stop condition:** all workstreams implemented + tested; three bounded pilots complete; Codex
QA reached a final ACCEPT; regression tests added; all 16 docs written; commits complete; tree clean. No push, no
monitoring, no outreach, no client creation, no portal credentials, promotion rules unchanged.
