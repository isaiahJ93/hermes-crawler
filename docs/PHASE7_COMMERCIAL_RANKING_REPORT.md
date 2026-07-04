# Super Saiyan Hermes — Phase 7 Commercial Ranking Report

**Date:** 2026-07-05 · **Branch:** `feature/super-saiyan-commercial-ranking` · **Spec:** `SUPER_SAIYAN_HERMES_PHASE_7_SPEC.md`.
**Objective:** prove Hermes can PRIORITISE the most commercially valuable live content and turn it into evidence-backed
relationships, opportunity paths and leads — measured against Phase-6 unranked sampling, WITHOUT weakening any rule.
**Central requirement:** prove ranking lift before adding architecture.

## Headline

All 16 moves are implemented and tested (521 tests green, +42; leads:eval/eval3/eval6/eval7 all pass), and the live
pilots answer the decisive question honestly. The deterministic ranker delivered a **real, measurable lift on the
primary "relevant bodies per fetch budget" metric — 61.1% relevant vs Phase-6's 40% (+21 points)** — but produced
**0 accepted edges vs Phase-6's 1**, and the band distribution names the cause exactly: the EWEC/RCU sitemaps expose
BARE URLs with no titles, so 596 of 706 candidates collapse to the "medium" band and the ranker cannot see award
signals. This is a legitimate honest failure mode (the spec forbids forcing numbers), and Codex QA returned
**ACCEPT (high confidence)** precisely because the negative edge-lift is reported truthfully with a correct root cause.
Zero Hermes core patches; ranking changed fetch ORDER only, never evidence acceptance.

## What was built (all extension-layer)

| Move | Subsystem | Status |
|---|---|---|
| 1 | Commercial relevance feature model | proven (unit) |
| 2 | Commercial relationship vocabulary v1 (22 positive + 13 negative classes) | proven |
| 3 | Deterministic ranking engine v1 (6 bands, 8 visible components) | proven + eval7 |
| 4 | Source-specific ranking profiles | proven |
| 5 | Fetch-budget allocation (70/20/10, source-diversity floor) | proven + eval7 |
| 6 | Pre-fetch ranking evaluation (5 strategies) | proven (leads:eval7) |
| 7 | Ranked article fetch | live-tested (Pilots A/B) |
| 8 | Ranked document fetch | unit-proven |
| 9 | Live relationship edge yield (comparative) | live-tested |
| 10 | Opportunity conversion (reuse linkage v3) | unit-proven |
| 11 | Ranking calibration (proposal-only) | unit-proven |
| 12 | Monitoring field normalisation | **live-tested** (Pilot C) |
| 13 | Search recovery (reuse) | fixture-tested; live disabled |
| 14 | Live Vaultry handoff (reuse) | dry-run |
| 15 | Gold corpus v5 (21 cases) | ratified, versioned |
| 16 | Production ranking eval | proven — all hard bars held |

## The decisive measurement (Pilot A/B, live)

| Metric | Phase-6 unranked | Phase-7 ranked | Verdict |
|---|---|---|---|
| Relevant-body rate | 0.400 | **0.611 (+21pts)** | ranking WINS |
| Accepted edges / 100 bodies | 10 (1 edge / 10 bodies) | 0 | ranking loses — honest failure mode |
| Corporate top-band dominance | — | 0 (no top band formed) | held |

**Root cause (Codex-confirmed):** 596/706 candidates → "medium" band because the sitemaps have no titles; the ranker
falls back to path signals and ranks media-*listing* pages high. Only Mubadala's RSS carries titles. The relevance lift
is real; the edge lift needs richer pre-fetch metadata.

## Monitoring normalisation (Pilot C, live) — the Phase-6 Pilot-C fix

15 sources, raw material 9 → normalized **8** (false-material reduction of 1), and the injected real deadline change
was **still detected** (recall preserved). Direction validated; the biggest gains are on structured tender/award pages
with field snapshots (unit-proven), while heavy-dynamic landing pages remain partly material.

## Production evaluation (Move 16) + eval7

1k/5k ranking stages: ranking deterministic; 0 unsupported accepted edges, 0 duplicate edges/bodies, 0 winner/bidder
confusion, 0 lost work; corporate pages do NOT dominate the top band. leads:eval7 proves the ranker ≥ Phase-6 order +
random on a labelled set with 0 corporate top-band FPs.

## Frozen bars (all held)

Ranking controls fetch ORDER only — evidence acceptance + promotion thresholds untouched · no direct-capability/
relationship-evidence weakening · generic partnership/investment never award-weight · registered-supplier never
inferred · bidder never winner · MOU never award · mention never participation · no snippet-as-evidence · no fuzzy
merges · no outreach/client/readiness/report/credentials/proxy. Zero core patches; upstream mergeability preserved.

## QA (Codex-only, fresh context)

Live-pilot audit: **ACCEPT** (confidence high, 10 findings, 2
escalations). Auditor: "Ranking lift honesty PASS — truthfully shows liftPer100=-10 while relevant-rate improves";
"No forced edges/leads PASS — legitimate because the spec explicitly allows zero"; "Award/appointment under-ranking
PASS AS HONEST FAILURE MODE"; "Corporate-page top-band dominance PASS"; "Monitoring normalisation preserved material-
change recall." Escalations are improvement directions (enrich sitemap metadata before ranking), not defects.

## Status taxonomy

**Implemented + proven + live-tested:** ranked article fetch + comparative edge yield (Pilots A/B), monitoring
normalisation (Pilot C). **Unit-proven + eval7:** feature model, vocabulary, ranker, profiles, budget, calibration,
document ranking, opportunity conversion, scale eval, gold v5. **Fixture-tested, live disabled:** search recovery
(D7-SEARCH). **Dry-run only:** proposal handoff (D7-API). **Blocked (environmental):** bare sitemaps lack titles;
NEOM still without a public feed.

## Exact next highest-ROI work

1. **Prefer title-bearing feeds** (RSS / news-sitemap with `news:title`) over bare `sitemap.xml` when building the
   candidate universe — the single change that would let the ranker's award-signal features fire (proven to lift
   relevance already; titles unlock edge yield).
2. A cheap title/`<h1>`-only pre-enrichment pass for bare-sitemap URLs before ranking.
3. Rank + fetch the linked award/bidder DOCUMENTS from the verified sitemaps (document ranking is built, not yet
   exercised live at scale) — procurement PDFs carry the densest relationships.
4. Obtain NEOM's public feed URL (D7-SEARCH / operator).

**STOPPED per the spec stop condition:** Moves 1–16 complete; all tests + leads:eval + leads:eval3 + leads:eval6 +
leads:eval7 pass; three bounded live pilots complete; Codex QA reached ACCEPT (high); all 21 docs written; commits
complete; tree clean; no monitoring job active. No push, no outreach, no client creation, no portal credentials, no
readiness mutation, no report release, promotion rules unchanged.
