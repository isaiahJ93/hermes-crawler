# Super Saiyan Hermes — Bounded Pilot Report (Phase 18)

**Date:** 2026-07-04 · **Branch:** `feature/super-saiyan-lead-intelligence` · **Mission:** `m.pilot.ssh1`
**Caps honoured (ceilings):** ≤250 discovered / ≤75 enriched / ≤20 high-priority / ≤30 angles.
**Never used:** Firecrawl, residential proxy, authenticated LinkedIn, outreach, client creation. Zero Hermes core patches.

## Pilot results (final run, 2026-07-03T15:30Z)

| Stage | Result |
|---|---|
| Source selection | 26 registry sources; 17 probeable, 9 adapter/blocked/login/operator recorded for coverage |
| Opportunity discovery | fresh ADGPG walk: **115 opportunities, lint-clean, 0 silent caps** (113 open tenders) |
| News sweep | all 4 publisher feed probes honestly `no_feed_found` (common paths 404/403 — feeds need per-publisher discoveryUrls; recorded, not faked) |
| Company discovery | 150 operator-provided companies (founder-reviewed phase3a set) |
| Entity resolution | 150 → **104 companies (46 strong-key merges, 0 ambiguous)** |
| Enrichment (live) | 6 attempted (PILOT_ENRICH=6 for session budget; cap 75): 4 ok, 1 unreachable, 1 thin — honest outcomes |
| Lead packages | **5 produced, all passed deterministic QA gates**; bands: {'watch': 3, 'reject': 2} |
| Angles | 13 accepted (validated; unsupported ones rejected by rule) |
| Human review queue | 7 items (3× D4 login portals, LinkedIn lookups) |
| Coverage ledger | {"not_started": 35, "partial": 1, "complete": 5, "unresolved": 5, "blocked": 4, "not_applicable": 0, "human_review_required": 0} |

**No high-priority leads** — correct behaviour, not failure: with news feeds unconfigured there were no
active triggers, and the deterministic capability↔tender matcher found no service-token overlap between
the six enriched suppliers (tank fabrication / industrial services) and the current ADGPG municipal-RFQ
mix. The band rules refused to promote leads without timeliness + fit, exactly as designed.

## The QA loop worked — live, three rounds (Codex-only policy)

Producer = deterministic pipeline; auditor = fresh Codex context (regcomplianceintel), evidence-only
input, no self-approval, no silent rewrites. Verdicts in `.data/teams/pilot-ssh/qa_verdict.lead.cylingas.round{1,2,3}.json`:

1. **Round 1 — NEEDS_MORE_RESEARCH (high):** caught a REAL producer bug — OHSAS 18001 evidenced as a
   certification while `hse_evidence` said not-found (HSE regex matched "OSHAS", wrong letter order);
   plus unscored whyThisLead claims, official-tier wording on self-declared company-site refs,
   API 650/API650 duplicate, companyId inconsistency. → all fixed with regression tests.
2. **Round 2 — NEEDS_MORE_RESEARCH (high, 8→4 findings):** caught the cert dedupe living only inside
   the gap analyser while the package profile still carried both variants; sourceConfidence=1.0 on
   company-controlled-only evidence. → both fixed (package-level dedupe; 0.6 cap without buyer corroboration).
3. **Round 3 — ACCEPT (medium):** two disclosed queued-rework items ruled non-blocking; one residual
   note (FieldEvidence-level cert variants inside provenance — intel-layer, disclosed).

Auditor escalations standing for the operator:
- No rejection escalation required. Accept for human/operator review at stated watch band only.
- Do not use as send-ready or high-priority lead without human confirmation of legal name, contact routing, and at least one independent buyer/project/registration source.

## Deliverable status (spec taxonomy)

**Implemented and proven (tests + live pilot):** Source Registry (seed/persistence/health/CLI);
Research Plan Compiler + planner evals (beats shallow baseline; 0 dup tasks); 15 executable mode
strategies; mission graph with branch guards; commercial graph with provenance-per-edge +
strong-key resolution (46 real merges, 0 fuzzy); adapter-portal discovery; operator-catalogue
ingestion; live company enrichment; trigger engine with decay; evidence-gap analyser (not-found
phrasing + searched coverage); explainable 12-dimension assessment (no fused score; honest bands);
angle engine with fail-closed validation; coverage engine; deterministic QA hard-failure gates +
contradiction scan; three-round live Codex audit loop; leads CLI; frozen eval harness (ALL PASS).

**Implemented but not exercised live:** propose-only Vaultry API client (dry-run proposals written to
`proposals.dryrun.json`; live POST needs the tenderready app running + HERMES_API_KEY — operator step);
kanban mirroring of missions; performance-aware routing consumption by the planner (outcomes are
recorded and queryable; the compiler filters on enabled/geography but does not yet weight by
historicalSuccessRate).

**Blocked (environmental, honest):** Saudi tender discovery (Etimad fingerprint wall + no-Firecrawl
rule); Qatar Monaqasat (geo-fenced); Dubai eSupply / UAE MoF / Bahrain eTendering (login → D4 queue);
Gulf news feeds (publisher feed paths 404/403 — need per-publisher discoveryUrls config).

**Deferred:** live 20-buyer/30-project/50-company/40-trigger gold corpora (operator-ratified labels);
search-discovery provider (needs a sanctioned client); Ashghal adapter; award-PDF winning-bidder
extraction (Arabic table parsing); remaining angle detectors (framework renewal, policy-driven demand,
supply-chain concentration — need their upstream signal feeds); continuous monitoring (Phase 14 —
spec sequences it after registry/graph/leads stabilise).

**Operator decision required:** ratify gold labels (leads-gold-v0.1-seed); configure news feed
discoveryUrls (or approve a search client); HERMES_API_KEY + app URL for live proposals; the standing
Portal Agent decisions (D4); the two auditor escalations above; whether to raise PILOT_ENRICH toward
the 75 cap for a fuller run.

**Extension-only vs core:** everything is extension-level (`src/leads/`, scripts, docs).
**Isolated core patches:** none (see docs/UPSTREAM_PATCH_REGISTER.md). **Upstream contribution
candidates:** none yet.

## Cost / latency / footprint

Pilot runs used the native crawler only (asset-blocking on): ADGPG walk ≈ 30s; 6 site enrichments
≈ 3–4 min total; zero paid API spend; zero proxy bytes. Suite: 264 tests passing (29 leads-specific),
`npm run leads:eval` ALL PASS, `npm run intel:bench` zero-fabrication invariant intact.

## Next improvements (ranked by accepted-leads-per-operator-hour)

1. Configure real feed URLs per news publisher (unlocks triggers → why-now → high bands).
2. Deepen service/sector extraction on company sites (menus/imagery-borne services currently missed;
   fit scores are honest but starved).
3. Buyer-side matching windows beyond token overlap (category codes from ADGPG detail endpoint).
4. Raise PILOT_ENRICH toward the cap once feeds/matching improve; then measure the spec's headline
   metric (evidence-backed high-value leads per operator review hour) against the manual workflow.
