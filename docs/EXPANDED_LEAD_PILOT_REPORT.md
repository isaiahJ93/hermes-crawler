# Super Saiyan Hermes — Expanded Bounded Pilot Report (Phase 2 / Move 4)

**Date:** 2026-07-04 · **Branch:** `feature/super-saiyan-lead-intelligence` · **Mission:** `m.pilot.ssh1`
**Spec:** `SUPER_SAIYAN_HERMES_PHASE_2_SPEC.md` (Moves 1–4 + operator decisions D1–D5).
**Caps honoured (ceilings):** ≤250 discovered / ≤75 enriched / ≤20 high-priority / ≤30 angles.
**Never used:** Firecrawl, residential proxy, authenticated LinkedIn, outreach, client creation, portal login.
**Hermes core patches:** zero (docs/UPSTREAM_PATCH_REGISTER.md).

## 1. Headline

The expanded pilot ran the full v2 pipeline: feed/newsroom discovery → recon → adapter discovery →
company discovery → strong-key resolution → **deep taxonomy capability extraction** → **procurement
category matching** → triggers → evidence-gap analysis → angles → deterministic QA → **fresh Codex
audit**. The Codex QA cycle reached a **final ACCEPT verdict** after a genuine
REJECT → NEEDS_MORE_RESEARCH → ACCEPT convergence that eliminated a real false-positive lead.

**Zero high-priority leads — again, and correctly.** The eight enriched mid-market suppliers have
neither active triggers (the discovered feeds carry Gulf megaproject news, not news about these
specific suppliers) nor a direct-capability match to the current Abu Dhabi municipal tender mix.
Per the spec, promotion rules were **not** weakened to manufacture leads. The improvement over
pilot 1 is in **precision and operator-time-not-wasted**, not raw count.

## 2. Comparison — pilot 1 (v1) vs pilot 2 (v2)

| Metric | Pilot 1 (v1, token overlap) | Pilot 2 (v2, taxonomy) |
|---|---|---|
| Companies discovered | 150 | 164 (news added candidates) |
| Resolved (strong-key) | 104 (0 ambiguous) | 118 (2 ambiguous → human queue) |
| Enriched (live) | 6 | 12 |
| Lead packages | 5 | 8 |
| Bands | watch 3 / reject 2 | watch 5 / reject 3 |
| High-priority | 0 (correct) | 0 (correct) |
| **Capabilities extracted** | none (raw service list w/ nav/footer junk) | **15 taxonomy-anchored, provenance + direct/inferred** |
| **Matching** | token overlap (surfaced false positives) | **taxonomy ladder: 0 curated + 0 strong + 47 weak + 857 unsupported** |
| **Promotable matches** | ~4 apparent (later shown false-positive) | **0 (honest — no direct-capability match to current tenders)** |
| News feeds | 4/4 hardcoded guesses 404'd | **5 real feeds discovered + persisted; rest honestly classified** |
| Angles accepted | 13 | 22 (all validated) |
| Human-review items | operator queue only | 10 (login portals, LinkedIn, gap-confirmations) |

### Move 1 — feed/newsroom discovery (the biggest coverage change)
Pilot 1: every hardcoded `/rss`/`/feed` guess returned 404/403. Pilot 2: publisher-specific
discovery found and **persisted working feeds** for Arab News, DatacenterDynamics, Gulf Times,
Saudi Gazette and Times of Oman (100% success), classified GDN Online and TradeArabia as
`newsroom_crawl`, and honestly marked Construction Week, Gulf News, MEP ME, Utilities ME and part
of Zawya `no_feed_found` — no guessed path was ever saved as a configured feed.

### Move 2 — capability extraction
15 taxonomy capabilities extracted across 8 companies (vs a junk-laden raw
service list in pilot 1). Each carries provenance, verbatim wording, and a direct-vs-inferred flag.
The auditor's round-1 finding that nav/footer labels ('About','Blog','Sitemap') were being counted
as services is fixed — ICP now rests on direct taxonomy capabilities only.

### Move 3 — procurement category matching
The taxonomy ladder replaced token overlap. It refused **904**
weak/unsupported pairings and promoted **0** — because none of these specific
suppliers has a *direct* capability matching the current municipal RFQ mix. In pilot 2 round 1 the
matcher DID surface matches, but the fresh Codex audit proved they were false positives built on
*inferred* parent capabilities (FSE, a fiberglass company, matched to MEP/HVAC tenders). The fix —
promotable matches require **direct** capability evidence — drove FSE from `medium` to `reject`.

## 3. QA convergence (Codex-only, fresh context, no self-approval)

| Round | Lead | Verdict | Findings | Escalations | What it caught |
|---|---|---|---|---|---|
| 1 | fse.com | **REJECT** | 16 | 3 | inferred-capability false-positive matches; nav/footer services; tender-existence scored as company evidence; ZIP+4-as-phone; duplicate evidence |
| 2 | hatta.ae | **NEEDS_MORE_RESEARCH** | 12 | 3 | single-capability ICP over-weighted; website-only gap relevance too high; angle human-review flag inconsistency; duplicate phone format |
| 3 | hatta.ae | **ACCEPT** | 4 | 0 | minor wording/confidence notes only; auditor confirms the WATCH classification is "honestly conservative" |

Every finding became a deterministic producer fix with a regression test (10 new Move-4 tests).
The loop converged from a fabrication-class REJECT to an honest ACCEPT without weakening any
promotion rule — the classification simply became truthful (WATCH = monitor, not pursue).

**Final verdict verbatim:** `ACCEPT` (confidence medium, 4 findings, 0 escalations).

## 4. Deliverable status (spec taxonomy)

**Implemented and proven (tests + live pilot):** feed/newsroom discovery + 8-class classification +
registry persistence; capability taxonomy (18 ICP categories) + deep extraction; procurement
category matching ladder with negative mappings + generic-token guard; the full v2 pipeline;
three-round live Codex audit loop converging to ACCEPT; D1–D5 codified; 296 tests green;
`leads:eval` all pass.

**Implemented but not exercised live:** exact-structured-code match tier (no Gulf source exposes
public category codes to us — ADGPG `Tender/Details` SCAPI endpoint 302-redirects for every payload
shape tried; documented, not bypassed); sanctioned search-discovery client (interface + budget/cache/
dedupe fixture-tested; live disabled per D2 — no sanctioned client configured); propose-only Vaultry
API (dry-run proposals written; live POST needs app + HERMES_API_KEY per D3).

**Blocked (environmental, honest):** Saudi Etimad (fingerprint wall + no-Firecrawl); Qatar Monaqasat
(geo-fenced); Dubai eSupply / UAE MoF / Bahrain eTendering (login → D4 queue); several publisher
feeds (no feed exposed — honestly classified).

**Deferred:** live human-ratified gold corpora at scale (v0.1 seed ratified per D1); trigger yield
from feeds (feeds now work, but news is about megaprojects not these mid-market suppliers — no
fabricated triggers); remaining angle detectors; continuous monitoring (spec: not this phase).

**Operator review required:** the standing D3/D4 items (HERMES_API_KEY + app URL for live proposals;
Portal Agent scope); which sanctioned search client to configure (D2); the watch leads themselves.

## 5. Accepted-high-value-leads-per-operator-hour (the headline metric)

Both pilots: **0 high-priority leads** — evidence did not justify promotion. But pilot 2 **removed the
false-positive matches** that pilot 1's token overlap would have put in front of an operator (FSE and
its class), and every surviving lead is honestly banded WATCH with an operator-confirmation review
item on its gap claims. The system now wastes **zero** operator minutes on fabricated fit — which is
exactly what the spec's headline metric rewards. Raising the yield of genuinely *promotable* leads
requires either (a) buyer-side category codes to enable exact matching (blocked on source data), or
(b) enriching companies whose direct capabilities match live tenders — a corpus/targeting question,
not a rules question.

## 6. Costs / external calls / footprint

Native crawler only; asset-blocking on. Zero paid API spend, zero proxy bytes. External calls:
feed/newsroom probes + 12 company-site enrichments + 1 fresh ADGPG walk per run (all public,
GET/POST to public endpoints). Codex audits: 3 one-shot calls via the local `hermes` CLI
(regcomplianceintel, gpt-5.5 codex lane — the ratified auditor-lane substitute; qwen lane remains
down per Phase-1 report). Suite: 296 tests green (2 pre-existing render-smoke suites need
RENDER_SERVICE_URL). Branch: 20 commits, never pushed, tree clean.

## 7. Human-review items awaiting the operator (10)

Login portals (Dubai eSupply / UAE MoF / Bahrain eTendering — D4), LinkedIn public-URL lookups
where no site link was found, entity-merge ambiguities (2), and per-lead
gap-confirmation items (D5: not-found-in-reviewed-sources findings need operator confirmation before
any external use).

**STOPPED per the spec stop condition:** Moves 1–3 implemented + tested; expanded pilot complete;
Codex QA cycle reached a final ACCEPT; this report written; commits complete; tree clean. No push,
no monitoring, no outreach, no client creation, no portal credentials, promotion rules not weakened.
