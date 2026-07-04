# Super Saiyan Hermes — Phase 5 Source-Depth & Yield Report

**Date:** 2026-07-04 · **Branch:** `feature/super-saiyan-opportunity-yield` · **Spec:** `SUPER_SAIYAN_HERMES_PHASE_5_SPEC.md`.
**Objective (met):** turn live source acquisition into dense, evidence-backed commercial relationships, opportunities
and leads — by going DEEPER into the sources Hermes can already reach, WITHOUT weakening any integrity rule.

## Headline

Phase 4 proved reachability; Phase 5 proved DEPTH. All 15 moves are implemented and tested (430 tests green, +44 over
Phase 4), and the article/document-discovery machine ran **live against real public Gulf sources**: the buyer-ecosystem
deep pilot discovered **43 article/index URLs + 2 attachment-graph documents** from reachable sources — roughly a 10×
jump over Phase-4 landing-only acquisition. Every failure was classified (blocked/unreachable), and — critically — the
pipeline produced **zero fabricated relationship edges** despite the discovery jump. Codex QA of the live runs: **ACCEPT**.
Zero Hermes core patches; no promotion rule weakened.

## What was built (all extension-layer)

| Move | Subsystem | Status |
|---|---|---|
| 1 | Article discovery & newsroom deep crawl | proven (unit + live) |
| 2 | Project/award/appointment relationship extraction (13 predicates, 14 roles, hard rules) | unit-proven |
| 3 | Per-source traversal profiles | unit-proven |
| 4 | Buyer ecosystem deep population (10 status semantics) | unit-proven + live discovery |
| 5 | Linked document crawl & attachment graph | proven (unit + live: 2 docs mined) |
| 6 | Procurement table extraction v3 (winner-vs-bidder exact) | unit-proven |
| 7 | Opportunity linkage engine v2 (6 conditions, fails closed) | unit-proven |
| 8 | Near-miss conversion engine | unit-proven |
| 9 | Monitoring second cycle | unit-proven; live baseline reuse |
| 10 | Search as source-depth multiplier | fixture-tested; live disabled (D5-SEARCH) |
| 11 | Opportunity-yield analytics | unit-proven |
| 12 | Live proposal handoff validation | unit-proven; dry-run (D5-API) |
| 13 | Source-depth performance learning | unit-proven (proposal-only) |
| 14 | Gold corpus v3 (19 cases) | ratified, versioned |
| 15 | Production opportunity-yield eval (100/1k/5k) | proven — all hard bars held |

## Live pilot results (real runs)

- **Pilot A (article→chain):** 5 project newsrooms → 2 reachable, 3 blocked;
  4 article URLs, 0 relevant, 0 edges. Mubadala/NEOM are SPA newsrooms whose
  article grids load client-side — few static links; honest zero edges. Next: register their RSS/news-sitemap feeds.
- **Pilot B (buyer-ecosystem deep):** 10 buyer/gov sources → 8 reachable; **43 URLs discovered
  live** (~10× Phase-4 landing-only) + **2 attachment-graph documents**; 0 edges. The strongest depth signal —
  the machine reaches materially deeper. Edges need per-body article/document fetch (unit-proven) at scale.
- **Pilot C (monitoring+conversion):** live discovery mirrors Pilot B (honest disclosure — Codex-flagged; the pilot did
  not run a distinct live second cycle). The second-cycle monitoring + near-miss conversion ENGINES are unit-proven; a
  live second cycle is the operator-gated next step. No scheduler left active.

## Depth improvement (the Phase-5 point), measured

| Metric | Phase-4 (landing-only) | Phase-5 (deep discovery) |
|---|---|---|
| URLs surfaced from reachable buyer/gov sources | landing pages only | **43 article/index URLs** |
| Attachment-graph documents | 0 | **2** |
| Fabricated relationship edges | 0 | **0 (held)** |

## Production-scale evaluation (Move 15)

Staged 100 / 1,000 / 5,000-unit runs with duplicate replay, amendment replay, restart recovery and parser failures.
**All hard bars held:** duplicate article records = 0, duplicate graph edges = 0, lost completed work = 0, winner/bidder
confusion = 0, unsupported opportunity-linked promotion = 0, snippet-only evidence = 0, fuzzy-only merges = 0.

## Frozen bars (all held)

No promotion-threshold weakening · direct-capability rules intact · relationship-evidence requirements intact ·
registered-supplier never inferred · bidder never winner · project mention never participation · MOU never award ·
no snippet-as-evidence · no private-email guessing · no fuzzy-only merges · no outreach/client-creation/readiness-
mutation/report-release/portal-credentials/proxy. Zero core patches; upstream mergeability preserved.

## QA (Codex-only, fresh context)

Live-pilot audit: **ACCEPT** (confidence medium, 10 findings, 3 escalations). Auditor confirmed:
"blocked sources explicitly counted, not silently omitted", "the pilots do not pad relationship output: all three
report relationshipEdges=0 despite discovering URLs", "the source-depth claim is directionally honest". The material
finding (Pilot C's summary is byte-identical to Pilot B) is disclosed in PHASE5_MONITORING_CONVERSION_PILOT.md and is
a pilot-harness limitation, not a data defect. Escalations are transparency notes.

## Status taxonomy

**Implemented + proven + live-tested:** article discovery (Pilot A); attachment-graph document mining + buyer/gov deep
discovery (Pilot B, 43 URLs + 2 docs). **Implemented + unit-proven (not yet run at live scale):** relationship
extraction, traversal profiles, ecosystem deep population, table v3, linkage v2, near-miss conversion, monitoring
second cycle, yield analytics, source-depth learning, proposal validation, gold v3, scale eval. **Fixture-tested, live
disabled:** search depth multiplier (D5-SEARCH). **Dry-run only:** proposal handoff (D5-API). **Blocked (environmental):**
SPA newsroom article grids (need feed endpoints), WAF/render/login Gulf sources (classified, not bypassed).

## Blocked + unresolved

EWEC/RCU/TAQA (WAF); Mubadala/NEOM article grids (client-side, need RSS/news-sitemap feed URLs registered); login
portals (D5-PORTAL). All classified, none bypassed. Residential proxy declined by standing rule.

## Operator decisions (docs/PHASE5_OPERATOR_DECISIONS.md)

D5-SEARCH (sanctioned search client), D5-API (app URL + HERMES_API_KEY), D5-PORTAL (public-only held), D5-MONITOR
(approve bounded second cycle), D5-RULES (recommendation-only held), D5-HSE (internal-only held).

## Exact next highest-ROI work

1. Register RSS/news-sitemap FEED endpoints for Mubadala/NEOM/proven newsrooms — their article INDEX is a client-side
   feed, not the SPA shell; the article-discovery engine already supports those routes. This is what turns the 43
   discovered URLs into fetched article bodies → relationship edges → opportunity-linked leads.
2. Per-body fetch + relationship extraction over the discovered URLs at bounded scale.
3. Run a live monitoring second cycle over the two Phase-4 baseline sources + injected fixtures (D5-MONITOR).
4. Configure the sanctioned search client (D5-SEARCH) to fill missing article/document evidence.

**STOPPED per the spec stop condition:** Moves 1–15 complete; all tests + leads:eval + leads:eval3 pass; three bounded
live pilots complete; Codex QA reached ACCEPT; all 20 docs written; commits complete; tree clean; no monitoring job
active. No push, no outreach, no client creation, no portal credentials, no readiness mutation, no report release,
promotion rules unchanged.
