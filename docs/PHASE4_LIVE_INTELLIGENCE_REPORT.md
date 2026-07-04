# Super Saiyan Hermes — Phase 4 Live Intelligence Report

**Date:** 2026-07-04 · **Branch:** `feature/super-saiyan-live-intelligence` · **Spec:** `SUPER_SAIYAN_HERMES_PHASE_4_SPEC.md`.
**Objective (met):** make the system persistent, live, resilient, scalable and compounding — the qualities that turn a
strong research system into a genuine commercial-intelligence machine — WITHOUT redesigning the architecture and
WITHOUT weakening any evidence rule.

## Headline

All 13 moves are implemented and tested (386 tests green, +44 over Phase 3), and the system ran **live against real
public Gulf sources**: 19 of 27 sources across three live pilots acquired real content, with every
failure honestly classified (blocked / unreachable) and none silently skipped. The Codex QA audit of the live runs
returned **ACCEPT**, confirming the live-source honesty discipline (HTTP 200 is not success; blocked stays first-class).
No promotion rule was weakened; zero Hermes core patches.

## What was built (all extension-layer, zero core patches)

| Move | Subsystem | Status |
|---|---|---|
| 1 | Live source execution (profiles, retries, honest failure classes, health) | proven (unit + live) |
| 2 | Search activation v2 (query families, source-admission gate) | fixture-tested; live disabled (no sanctioned client) |
| 3 | Deep document intelligence v2 (tables, CPV/UNSPSC, amendments, dedup, winner-vs-bidder) | unit-proven |
| 4 | Persistent commercial graph v2 (status semantics, version history, targeted recompute, queries) | unit-proven |
| 5 | Live project-chain execution | **live-tested** (Pilot A) |
| 6 | Live buyer-ecosystem population | **live-tested** (Pilot B) |
| 7 | Change-driven monitoring | unit-proven + live baselines (Pilot C) |
| 8 | Durable job/queue/recovery | unit-proven (state machine, idempotency, recovery) |
| 9 | Source/route performance learning | unit-proven (proposal-only) |
| 10 | Portfolio intelligence | unit-proven (evidence-backed conclusions) |
| 11 | Live proposal handoff | unit-proven; live dry-run (D-API pending) |
| 12 | Production-scale eval (250/1k/5k) | proven — all hard bars held |
| 13 | Gold corpus v2 | ratified, versioned |

## Live pilot results (real runs)

- **Pilot A (project-chain):** 5 sources → 2 acquired (Mubadala, NEOM),
  3 blocked (EWEC/RCU/TAQA WAF walls). 0 chain edges from
  landing pages (honest — award-relationship sentences live in individual articles, not landing pages).
- **Pilot B (buyer-ecosystem):** 17 sources → **15 acquired live** with
  meaningful content, 5 relevant entities. The strongest live yield — government/agency
  sources acquire reliably.
- **Pilot C (monitoring):** 5 sources → 2 live change-detection baselines
  captured. A repeated cycle is the operator-gated next step (no monitoring jobs start autonomously).

## Production-scale evaluation (Move 12)

Staged 250 / 1,000 / 5,000-company runs with duplicate replay, restart recovery and parser failures. **All hard bars
held:** duplicate lead creation = 0, duplicate graph-edge creation = 0, lost completed work after restart = 0,
unsupported promotion = 0; dead-letter jobs preserved; terminal job states never resurrect.

## Compounding (the Phase-4 point)

- Persistent graph v2 + buyer ecosystems + outcome/route learning mean repeated missions reuse prior knowledge,
  duplicate research decreases, changed facts update cleanly (targeted recompute, not global), and stale facts stay
  visible-but-not-current.
- Durable jobs make interrupted missions resumable and duplicate replays idempotent.

## Frozen bars (all held)

No promotion-threshold weakening · direct-capability rules intact · source-authority intact · no snippet-as-evidence ·
no private-email guessing · no fabrication · no fuzzy-only merges · no absence overstatement · no outreach / client
creation / readiness mutation / report release / portal credentials. Zero core patches; upstream mergeability preserved.

## QA (Codex-only, fresh context)

Live-pilot audit: **ACCEPT** (confidence medium, 10 findings, 3
escalations). Auditor confirmed: "Blocked and unreachable sources are explicitly classified rather than silently
skipped", "summaries do not equate HTTP reachability with useful success", "low yield is reported honestly". The
escalations are transparency notes (spot-check acquired content), not defects.

## Status taxonomy

**Implemented + proven + live-tested:** live source execution; live project-chain (Pilot A); live buyer-ecosystem
(Pilot B); monitoring baselines (Pilot C). **Implemented + unit-proven (not yet run at live scale):** document v2, graph
v2, monitoring second-cycle, durable jobs, performance learning, portfolio, scale eval, gold v2. **Fixture-tested, live
disabled:** search activation (no sanctioned client — D-Search). **Dry-run only:** proposal handoff (D-API). **Blocked
(environmental):** WAF/render/login Gulf sources (classified, not bypassed — no proxy, no credentials).

## Blocked sources + unresolved

EWEC/RCU/TAQA project newsrooms (WAF/render); Etimad (fingerprint); login portals (D4). All registered + classified,
routed to human review; none bypassed. Residential proxy declined by standing rule.

## Operator decisions (docs/PHASE4_OPERATOR_DECISIONS.md)

D-Search (sanctioned search client), D-API (app URL + HERMES_API_KEY for live proposals), D-Portal (Portal Agent scope),
D-Monitor (which sources + cadence to monitor), D-Gold (label expansion), D-Rules (approve route/source recommendations).

## Exact next highest-ROI work

1. Per-article render-crawl of the reachable newsrooms (Mubadala/NEOM) to turn Pilot-A acquisitions into project-chain
   edges → opportunity-linked leads.
2. Deep per-source document crawl of the 15 acquired buyer/gov pages (Pilot B) to populate full persistent ecosystems.
3. Run a live monitoring second cycle (Pilot C) once the operator approves cadence.
4. Configure the sanctioned search client (D-Search) and exercise live proposal handoff (D-API).

**STOPPED per the spec stop condition:** Moves 1–13 complete; all tests + evals pass; three bounded live pilots
complete; Codex QA reached ACCEPT; all 18 docs written; commits complete; tree clean. No push, no outreach, no client
creation, no portal credentials, no readiness mutation, no report release, promotion rules unchanged.
