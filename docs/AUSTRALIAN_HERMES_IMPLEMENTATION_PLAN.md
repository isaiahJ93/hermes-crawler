# Australian Hermes Implementation Plan (bounded — no Phase 1–8.1 rebuild)

**Date:** 2026-07-07 · Preferred outcome: **proven shared core + Australian source/configuration overlay + Australian deterministic semantic overlay + Australian profile & skills + Australian test corpus.** Shared-core changes are proposed ONLY where the audit proved the abstraction insufficient (workstream D). Every task lists: why · files · Gulf-impact · regression tests · artifact · dependency · effort · priority · stop condition. Gulf behaviour change is acceptable **nowhere**: the Gulf eval suite (`leads:eval`…`leads:eval8_1`), `reverify:gulf`, and contracts lint on existing rows are the regression floor for every task.

## D. Shared-core defects genuinely requiring code changes (P0 — do FIRST; all additive)

| ID | Task | Why | Files | Gulf change? | Regression | Artifact | Dep | Effort | Stop condition |
|---|---|---|---|---|---|---|---|---|---|
| D1 | Add `AU` jurisdiction: enum + ISO map + geo tokens (`australia/australian/nsw/vic/qld/wa/sa/tas/act/nt/commonwealth` → AU) | AU currently inexpressible; collapses to GLOBAL | `src/contracts/enums.ts:106`, `src/contracts/transform/opportunity.ts:17-24`, `src/leads/plan/compiler.ts:88-97` | No (additive values) | Gulf evals byte-identical; new unit tests for token map | typed AU jurisdiction | — | **S** | enum value + tokens land with tests; nothing else in this task |
| D2 | **Fail-closed geography**: unresolvable objective geography or empty scoped slice = compile ERROR (never match-all) for jurisdiction-scoped missions | Risk 1: `matchGeo` empty-pass silently runs AU objectives over Gulf sources | `src/leads/plan/compiler.ts:53-56,104` (+ mission input type) | **Behavioural change to a failure path only** — Gulf missions with recognised geos unaffected; verify explicitly | Gulf evals + a new test: Gulf mission compiles identically; AU-objective mission WITHOUT jurisdiction scope now errors | compile-time guard | D1 | **S** | guard + tests green; no ranking/acceptance edits |
| D3 | Jurisdiction partitioning: `jurisdiction` column on `leads_missions/entities/relationships/sources/source_outcomes/jobs` (backfill `gulf`), jurisdiction-prefixed NEW entity ids, cross-jurisdiction-edge lint | Risk 2: graph/lead co-mingling is irreversible after the first AU run | `src/leads/db.ts`, `graph/store.ts`, `registry/store.ts`, `live/jobs.ts` (+ additive SQL) | No (default-valued column; existing ids untouched) | Gulf evals; `leads sources list` identical; new partition tests | partitioned stores | D1 | **M** | schema + stamps + lint only; no data rewrite |
| D4 | Generalise `gulfOperationsEvidenced` → home-market-scoped signal (Gulf profile maps identically) | Named Gulf boolean in core scoring penalises AU by construction | `src/leads/engines/leadType.ts:32,94` (+ call sites) | **Semantic-preserving rename** — must be proven | goldV5 lead-type cases byte-identical | neutral signal | D1 | **XS** | if any Gulf gold diff appears → STOP, revert, redesign as overlay |
| D5 | AUD in currency capture + AU table headers (ABN/agency/ATM id/CN id/state) as additive columns | silent under-capture of AU award tables | `src/leads/discovery/procurementTableV3.ts:37,46-49` | No (additive regex/headers; frozen winner/bidder rules untouched) | table-v3 unit tests incl. existing Gulf fixtures unchanged | AU-capable table extraction | — | **S** | no changes to record-type decision rules |
| D6 | Timezone-aware closing dates (store tz label; AEST/AEDT for AU sources) | close-of-business deadlines off-by-hours risk | date fields in extraction/monitoring records (additive `tz` field) | No | monitoring gold cases unchanged | tz-labelled deadlines | D1 | **S** | label + parse only; no scheduling logic |

## A. Profile-only work

| ID | Task | Why / notes | Gulf change? | Effort | Priority | Dep |
|---|---|---|---|---|---|---|
| A1 | Rename profile → `vaultrygulfintelligence` (dir copy, lane re-registration, wiring doc + smoke update) | truth-in-naming; frees the namespace | No (identity only) | S | P1 | operator approval |
| A2 | Create `vaultryaustraliaintelligence`: SOUL (shared invariants verbatim + AU expertise §: ATM/panels/schemes/CPRs/IPP/WHS thinking + anti-leak guardrail), config (jurisdiction pin, cwd=repo), description | the AU producer identity | No | S | P1 | D1-D3, A1 |
| A3 | Six AU mission skills (parameterised copies of the thin routers; AU wording/examples; default jurisdiction arg) + AU mission templates | skills are near-neutral already; single Gulf token (ICV/iktva) swapped for AU evidence wording | No | S | P1 | A2 |
| A4 | Register AU producer lane in `scripts/team-model-lint.ts` (`reviewed_by: claude-code-audit`); keep Gulf pair | audit-lane readiness per profile | No | XS | P1 | A2 |
| A5 | Profile smoke script (AU variant of `vaultry-profile-smoke.sh`) | proves wiring like the Gulf one | No | XS | P1 | A2-A4 |

## B. Configuration & registry work

| ID | Task | Why | Gulf change? | Effort | Priority | Dep |
|---|---|---|---|---|---|---|
| B1 | Jurisdiction scope on source records + mission input; registry slice filter + `--jurisdiction` CLI | answer 6 of the separation plan | No (Gulf rows stamped `gulf`) | S | P0 | D1, D3 |
| B2 | `.data/<jurisdiction>/…` run-label convention + review-queue/monitoring filters | output partitioning | No | S | P1 | D3 |
| B3 | Contracts lint AU rules (AIP⇒AU, IPP⇒AU, Supply-Nation⇒AU; cross-jurisdiction edge = error) mirroring P4 ICV/iktva | leakage tripwires | No (additive rules) | S | P1 | D1 |

## C. Australian deterministic overlays (in-repo data modules, versioned like the Gulf ones)

| ID | Task | Why | Gulf change? | Effort | Priority | Dep |
|---|---|---|---|---|---|---|
| C1 | AU procurement vocabulary set (ATM/RFT/EOI/standing offer/panel/preferred–successful tenderer/head–principal–managing contractor/ECI/alliance/D&C/PPP…) — additive vocab module selected by jurisdiction | semantics audit: lexicon MISSING | No (Gulf vocab untouched) | M | P0 | D1 |
| C2 | AU confusion-bar cases wired to the existing bar mechanism (panel≠award, preferred≠executed, ICN-listing≠award, Supply-Nation≠award, CN≠new-opportunity, variation≠fresh-award) | hard bars from the mission | No | M | P0 | C1 |
| C3 | AU evidence-gap aspects + patterns (ABN/ASIC/licences/workers-comp/PL/PI/WHS-EMS-QMS/Modern-Slavery/AIP-local-content/OFSC/FSC/RIW/financial-capacity/social-procurement/cyber-DISP), same “not found publicly” discipline + externalUse gate | gaps engine is GULF_ONLY | No (aspect set selected by jurisdiction) | M | P0 | D1 |
| C4 | ABN/ACN typed strong keys (validation, normalisation, key-priority above name) + ABR/ASIC source concepts | entity audit: highest-value AU key absent | No (additive key kinds) | M | P0 | D1 |
| C5 | AU capability synonym overlay (+ rail, renewables/transmission, mining-services, defence, FM phrasings) + **activate UNSPSC** `exact_structured_code` tier for AusTender categories (ANZSIC optional later) | taxonomy audit | No (Gulf synonyms untouched; UNSPSC tier currently dead) | M | P1 | D1 |
| C6 | AU cross-border overlay: states/territories + Cth adjacency (interstate expansion, private→public, defence/infra entry) — intra-AU only | crossBorder inexpressible for AU | No (Gulf adjacency untouched) | S | P1 | D1 |
| C7 | AU ranking source profiles (AusTender, state portals, ICN, key buyers) + AU lead-signal mapping onto existing classes | ranking audit | No | M | P1 | E1-E3 |
| C8 | Indigenous procurement overlay per the dedicated audit (claim-class fields, hard rules as QA gates + lint, buyer-side set-aside context) | first-class requirement | No | M | P0 | C3, D3 |
| C9 | Monitoring: 3-4 additive change types (panel_update, supplier_list_change, scheme_change, policy_update) + AU per-source structured-field profiles | monitoring audit | No (additive enum values) | S | P2 | E1-E3 |

## E. Source acquisition (through the existing probe→verify→admit ledger; NO logins, NO bypasses)

| ID | Task | Notes | Effort | Priority | Stop condition |
|---|---|---|---|---|---|
| E1 | Admit AusTender (ATM list + CN search + docs) as `browser_render` with execution profile (rate limits, cache) | live-proven this audit | M | **P0** | listing+detail+pagination verified or honest blocked entry |
| E2 | Admit 3-4 state portals (VIC/QLD/WA/SA candidates; NSW recorded as landing-only + operator-assisted depth) | buy.nsw depth is access-gated — record, don’t bypass | M | P1 | per-portal verify or blocked row |
| E3 | Admit ANZIP + ICN (listing depth verify) + 2-3 utility/transport buyer procurement pages + tier-one contractor newsrooms | infrastructure/buyer families | M | P1 | verified index or reject |
| E4 | Supply Nation public pages + NIAA IPP + state Indigenous policy pages (context sources; directory = operator_assisted) | Indigenous overlay sources | S | P1 | no login-gated scraping, ever |
| E5 | AU project-news/award RSS feeds (2-3) + data-centre owners | trigger coverage | S | P2 | verified feeds only (no guessed endpoints) |

## F. Australian fixtures & Gold Corpus

| ID | Task | Notes | Effort | Priority | Dep |
|---|---|---|---|---|---|
| F1 | Capture AU fixture set (per test-corpus audit §what-it-must-contain) via admission path | provenance-carrying fixtures | M | P0 | E1 (+E2-E4 as available) |
| F2 | AU gold corpus v1 **staged `ratified:false`** (ranking, ABN keys, AUD capture, confusion bars, Indigenous rules, gap phrasing, jurisdiction stamps) + `leads:eval-au` runner | reuse the v6 staging/ratification protocol | M | P0 | C1-C8, F1 |
| F3 | Operator ratification session → AU gold v1 ratified; Gulf corpora untouched | ratification is operator-only | S | P0 gate | F2 |

## G. Live pilot & acceptance

| ID | Task | Notes | Effort | Priority |
|---|---|---|---|---|
| G1 | Run the 9-step acceptance test from the separation plan (bounded pilot, non-decisive by power-gate discipline) | THE operational proof | M | P0 (last) |
| G2 | Pilot report + operator decisions doc (mirror PHASE-report conventions); STOP | no monitoring cadence left running without ratification | S | P0 (last) |

## Sequencing & estimates

`D1→D2→D3` unblock everything (≈1 focused stage). Then B1 + C1-C4 + C8 (the P0 overlay core) → E1 → F1-F3 → G1-G2. C5-C7, C9, E2-E5 widen coverage after the acceptance pilot. **Totals: profile-only ≈ 5 tasks (XS-S), config/registry ≈ 3 (S), overlays ≈ 9 (S-M), shared-core ≈ 6 (XS-M, all additive, two with explicit Gulf-byte-identical stop conditions), sources ≈ 5 (S-M), tests ≈ 3 (M), pilot ≈ 2.** A separate Australian **build phase is required — but it is an overlay phase (roughly one Gulf sub-phase in size), not a Phases 1–8.1 rebuild**: no new engines, no new gates, no new job/graph/QA machinery.
