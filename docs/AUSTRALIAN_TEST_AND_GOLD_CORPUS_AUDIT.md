# Australian Test & Gold Corpus Audit

**Date:** 2026-07-07 · Inventory of `test/` (7 integration, 6 smoke, ~76 unit — ~45 lead-specific under `test/unit/leads/`), `bench/leads/gold*.ts`, eval scripts `leads:eval{,3,6,7,8,8_1}` + pilots.

## Inventory

| Asset | Gulf | Australia |
|---|---|---|
| Gold corpora | v0.1, v2.0, v3.0, v4.0, **v5.0 — all operator-RATIFIED**; **v6.0 STAGED (`ratified:false`, `goldV6.ts:12`)**. Gulf-framed throughout (v0.1 fixtures = ADGPG/Bahrain adapter payloads, `gold.ts:22-25`; v4 anchors Mubadala/NEOM; v5 `rk09` uses `buyer.adnoc`) | **0 cases** |
| Fixtures | Abu Dhabi + Bahrain adapter HTML fixtures (`test/unit/{abudhabi,bahrain}-adapter.test.ts`); synthetic Alpha/Beta/Gamma LLC rule fixtures (jurisdiction-agnostic content, Gulf framing) | **0** (no AusTender/state/ICN payloads, no ABN fixtures, no AU award PDFs) |
| Live pilot outputs | Phases 3–8.1 pilot reports + artifacts (docs/, .data/) — all Gulf sources | **0** |
| Source-registry tests | Gulf reverification (`reverify:gulf`) + registry unit tests | **0** |
| Entity-resolution tests | generic strong-key tests | **0 AU-specific** (no ABN/ACN cases) |
| Procurement-language tests | Gulf/EN(+AR) vocabulary + ranking tests | **0** |
| Relationship-confusion tests | bidder≠winner, prequalified≠awarded, MOU≠award — ratified in gold v2–v5 | **0 AU variants** (panel≠award, ICN-listing≠award, Supply-Nation≠award, preferred≠executed, variation≠fresh-award) |
| Lead-classification tests | six-class routing tests incl. `gulfOperationsEvidenced` paths | **0** |

The one Australian string in the benchmark layer — `bench/h2h/corpus.ts:95` (`gov-au-tenders`, “AusTender; CloudFront-fronted”) — is a crawler WAF probe, not an intelligence fixture.

## Parity claims — none can be made

| Claim | Verdict | Basis |
|---|---|---|
| Implementation parity | **NO** | AU semantics/enums/signals absent from src (gap register #1-#15) |
| Source parity | **NO** | 0 AU sources vs 46 Gulf; live checks prove viability, not parity |
| Evaluation parity | **NO** | 0 AU gold cases vs 5 ratified Gulf corpora; nothing to regress against |
| Operational parity | **NO** | no AU mission has ever run; no AU pilot artifacts; no AU profile |
| Commercial-yield parity | **NO / UNMEASURABLE** | yield analytics exist (Phase 8) but no AU run to measure; any claim today would violate the power gate’s own discipline |

## Application ≠ intelligence parity (explicit, per the audit rule)

The Vaultry **application** (`~/tenderready`) recently reached Gulf↔Australia product parity — including an Australian source registry (24 sources), requirement model, verified statutory paths and eval goldens. **None of that is Hermes intelligence readiness**: it is a different codebase, a different registry (evidence-requirement sources, not lead-intelligence sources), different schemas, and its own eval corpus. No file in `hermes-crawler/src` imports or mirrors it. Conflating the two would overstate Australian Hermes readiness from “not implemented” to “mostly done” — the exact error this audit is instructed to avoid. Where the application work IS useful: as *reference intelligence* for building the AU source slice (its 24-source AU registry and honest access notes), and as the eventual consumer of AU lead packages via the existing propose-only handoff.

## What an Australian corpus must contain before any ratification claim (Phase F of the plan)

1. **Fixtures:** ≥1 AusTender ATM list page + ≥2 ATM details (rendered HTML), ≥1 contract-notice award table (CN with ABN + AUD value), 1 state-portal notice, 1 ICN work package, 1 procurement plan (PDF/XLSX), 1 panel/scheme page, 1 Supply Nation policy page, 2 company capability pages — captured through the admission path with provenance.
2. **Gold cases (staged `ratified:false` until operator ratification, per the v6 protocol):** AU vocabulary ranking (ATM award notice outranks corporate page); ABN strong-key merge + name-only non-merge; AUD value capture; panel≠award; preferred≠executed; ICN-listing≠award; Supply-Nation≠award + never-inferred; WHS/insurance evidence-gap “not found publicly”; deadline in AEST monitored as material; jurisdiction stamp = AU on every produced entity/edge.
3. **Regression floor:** all existing Gulf evals (`leads:eval`…`leads:eval8_1`) byte-identical / PASS, `reverify:gulf` untouched, contracts lint unchanged for Gulf rows — proving the AU overlay changed nothing Gulf.

## Verdict

Tests/evals for Australia: **MISSING** (Gulf corpus: GULF_ONLY by content, healthy by process — the staged-v6/ratification discipline is exactly the mechanism the AU corpus should reuse).
