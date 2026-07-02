# Phase 4 — corpus v1.1.0 baseline (before any code changes)

**Frozen.** Crawler commit `f0d6854` (Phase-3 code; **no Phase-4 optimizations
yet**). Corpus **v1.1.0** — 211 live URLs, 25 buckets, 98.1% random, sha256
`03cc6f2a…`. One system-with-fallback cold run yields all three views: Hermes
native, Hermes system, Firecrawl direct. Fallback allowlisted to 9 public wall
hosts. Artifacts: `docs/phase4-artifacts/`.

## Headline — Hermes native ALREADY leads on the broad public web

| target (Phase-4 success bar) | Hermes native | Firecrawl direct | met? |
|---|---|---|---|
| acquisition ≥ Firecrawl | **90.0%** (190/211) | 87.7% | ✅ |
| system acquisition (native + fallback) | **91.5%** (193/211) | — | ✅ materially above |
| meaningful-content ≥ Firecrawl | ~90% | 87.2% | ✅ |
| extraction fidelity ≥ FC or within 0.005 | **0.953** | 0.953 | ✅ (tied) |
| more Hermes wins than FC wins | **21 wins** | 8 wins | ✅ (170 ties, 10 both-fail, 2 incomp) |
| falseSuccessRate = 0% | **0%** | 0% | ✅ |
| challengeDetectionAccuracy = 100% | **100%** | 100% (9 walls) | ✅ |
| cold p50 ≥ 2× faster than FC | **572 ms** (5.1×) | 2,941 ms | ✅ exceeds |
| marginal cost ≥ 10× lower | **$0.011/1k** (~90×) | $1.00/1k | ✅ exceeds |
| no non-wall bucket < 85% unless target-side | mostly — 4 gaps remain | — | ⚠ partial (see below) |

Structure: native 0.959 vs FC **0.98** (FC slightly ahead). Cleanliness 0.915 vs
0.914 (tied). Fully-loaded cost $0.667/1k (dominated by the assumed fixed-infra
amortization; still far below FC).

**This is the un-optimized baseline.** On a fresh, health-validated 211-URL
general-web corpus, Hermes native beats Firecrawl direct on acquisition, decisive
wins, latency (5×), and cost (~90×), ties on fidelity, and holds 0% fabrication /
100% challenge detection. The Phase-2/3 "near-parity" was largely an artifact of
the small v1.0.0 corpus being dominated by dead URLs + Gulf-specific hard cases.

**Claim discipline:** 170 of 211 URLs are ties — both crawlers handle the bulk of
the public web equally. Hermes's edge is (a) decisive wins concentrated in
non-HTML (JSON/XML/text/redirects), where Firecrawl returns empty, plus (b) cost
and latency. This is a defensible "Hermes native ≥ Firecrawl on the ordinary
public web," **not** a blanket "better at everything."

## Where each crawler wins (root cause of every decisive result)

**Hermes native wins (21)** — concentrated where Firecrawl returns empty:
- `json_xml_text` 75% vs FC **25%** (6 wins): Firecrawl returns empty on JSON/XML/
  text endpoints; Hermes normalizes them.
- `redirects_canonical` 87.5% vs FC **25%** (5 wins): Firecrawl loses redirect/
  bare-endpoint targets Hermes follows.
- `minimal_empty` 50% vs FC **16.7%** (2 wins): Firecrawl empty on minimal pages.
- `vue_nuxt` (3), `news_articles` (2), plus scattered cleanliness/structure edges.

**Firecrawl wins (8)** — the confirmed native weaknesses to target:
- `xlsx_csv` 60% vs FC 100% (2 wins): **Hermes has no XLSX extractor** (mode=none).
- `web_components` 90% vs 100% (1): shadow-DOM SPA (webcomponents.org).
- `infinite_scroll` 75% vs 100% (1): needs scroll interaction (quotes/scroll).
- `multilingual_cjk` 87.5% vs 100% (1): yahoo.co.jp encoding (likely Shift-JIS).
- `angular` / `server_rendered_apps` / `rate_limited` (1 each): render-extraction
  or routing gaps.

## Firecrawl-win / Hermes-weakness matrix (Phase 4B)

18 cases flagged (native non-acquisition, firecrawl_win, or FC-materially-better
tie). **13 native-actionable; 5 target-side/unavailable.** Full table in
`docs/phase4-artifacts/baseline-v1_1/weakness-matrix.md`.

| cause | count | actionable | examples |
|---|---|---|---|
| mime (JSON/XML/text mis-routed to render) | 3 | yes (Phase 4H) | httpbingo/text, joke API, w3schools XML — *both arms failed; Hermes bucket still beats FC* |
| extraction_readability | 3 | yes (Phase 4E) | material.angular.io, crates.io (rendered but empty extraction) |
| document_parser (XLSX unsupported) | 2 | yes (Phase 4F) | filesamples .xlsx — Hermes returns no-content |
| shadow_dom | 1 | yes (Phase 4D) | webcomponents.org (open/closed shadow roots) |
| infinite_scroll_interaction | 1 | yes (Phase 4D) | quotes.toscrape.com/scroll |
| encoding | 1 | yes (Phase 4G) | yahoo.co.jp (Shift-JIS?) |
| redirect_canonical | 1 | yes (Phase 4H) | redirect-to (tiny target; both thin) |
| acquisition_routing | 1 | yes (Phase 4C) | expressjs.com — fetch empty, render did not fire |
| genuinely_unavailable | 5 | no | africau PDF (202), kernel.org/gitlab (env-unreachable), base64/uuid (by-design) |

## No regression / safety

- **Validated Gulf adapters unchanged and perfect** — domain benchmark: ADGPG
  116/116 (recall 1.0, pagination complete), Bahrain PublicTenders 30 (recall 1.0),
  AwardedTenders 124 docs (doc-link recall 1.0), Ashghal pending.
- `falseSuccessRate` **0%**, `challengeDetectionAccuracy` **100%** (9 walls).
- Fallback stayed narrow: **3 URLs** (etimad, g2, yelp), $0.0025 total, $0.013/1k —
  well under the "<5% of public pages" goal (3/211 = 1.4%).
- No secret in any artifact (swept). No Hermes crawler code changed for the baseline.

## STOP-condition assessment (operator decides)

**STOP condition A** ("native beats FC on overall acquisition + majority wins +
most non-wall buckets, with 0% false success + 100% challenge detection") is
**largely satisfied on the baseline already**: acquisition 90>87.7, wins 21>8,
safety perfect, most buckets tie-or-win, 5×/90× latency/cost. The gaps to a
*decisive* claim are the confirmed native weaknesses above (XLSX, infinite scroll,
shadow DOM, CJK encoding, a few render-extraction misses) and the structure axis
(0.959 vs 0.98).

**Recommendation:** the highest-leverage Phase-4C–H work is a small, well-scoped
set — MIME-aware routing (don't render JSON/XML/text), an extraction ensemble
(fix material.angular/crates empties), XLSX/CSV support, deterministic scroll +
shadow-DOM traversal, and Shift-JIS/encoding coverage. These close the 8 FC wins
and lift the sub-85% buckets without touching safety. Estimated to move native
from "already ahead" to "decisively ahead on the ordinary public web" (STOP
condition B territory: remaining FC wins would be deliberate wall/stealth only).

**Per the execution order, stopping here for review before any code changes.**
