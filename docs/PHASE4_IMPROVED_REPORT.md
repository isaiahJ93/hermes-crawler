# Phase 4C–H — focused native-improvement pass + frozen rerun

**Frozen.** Baseline commit `f0d6854`. Improved commit `76be6e9` (WS1–8 + the
text/html-routing fix). Corpus **v1.1.0** sha `03cc6f2a` UNCHANGED. Gold set
**v1.1.0 ratified** (16 refs live-verified, none weakened to favour Hermes).
Scoring, fallback policy, corpus: untouched. Artifacts: `docs/phase4-artifacts/`.

## ⚠ Measurement caveat: Firecrawl credits exhausted (HTTP 402)

Both post-change runs hit **HTTP 402 "Insufficient credits"** on ~210/211
Firecrawl calls — the API credits ran out after the many benchmark runs across
Phases 2–4. **A fresh Firecrawl-direct head-to-head is therefore not possible this
turn.** The Hermes-native results below are fully valid (native never depends on
Firecrawl). Firecrawl-direct comparisons use the **baseline run's** measured
Firecrawl figures (credits were available then; the Firecrawl product is
unchanged). **Recommendation: top up FIRECRAWL_API_KEY credits and run one
confirming head-to-head.**

## Hermes native — before → after (measured, frozen corpus)

| axis | baseline (f0d6854) | improved (76be6e9) | Firecrawl direct (baseline ref) | target |
|---|---|---|---|---|
| native acquisition | 90.0% (190/211) | **94.3% (199/211)** | 87.7% | ≥93% ✅ |
| meaningful-content | ~89% | **93.4%** | 87.2% | ≥FC ✅ |
| extraction fidelity (gold) | 0.953 | 0.950 | 0.953 | ≥FC or within 0.005 ✅ (−0.003) |
| cleanliness | 0.915 | **0.918** | 0.914 | ≥FC ✅ |
| structure | 0.959 | 0.957 | **0.980** | ≥FC ❌ (−0.023) |
| false-success | 0% | **0%** | 0% | 0% ✅ |
| challenge-detection | 100% | **100%** | 100% | 100% ✅ |
| cold p50 latency | 612 ms | **538 ms** | 2,941 ms | ≥3× faster ✅ (5.5×) |
| marginal cost /1k usable | $0.026 | **$0.013** | ~$1.00 | ≥20× lower ✅ (~75×) |

Native acquisition rose **+4.3 pts (90→94.3%)**, clearing the ≥93% bar. Every
axis meets the success bar **except structure** (0.957 vs FC's 0.98).

## Before/after diff — 0 code regressions

+10 native acquisitions, −1 flagged regression that is **environment-unreachable,
not code**:

- **Regression (1): gutenberg.org** — `fetch_and_render_failed`. Re-probed 3× live:
  times out (000) from this environment, identical to gnu.org (a known env-
  unreachable host). It acquired in the baseline when the network path was up.
  **Not a Hermes code regression.** (A 2nd transient, orimi.pdf, recovered on
  re-probe and is not flagged in the clean rerun.)
- **The earlier utf8 bug is FIXED:** WS1 had misrouted an HTML fragment served as
  `text/html` (starting with `<h1>`) to the XML extractor. Fixed — declared
  `text/html` is authoritative markup; only an unambiguous JSON body is recovered
  from it; XML needs a real `<?xml>`/known-root signature. Regression-tested.

**Improvements (10), all the targeted Firecrawl-wins + hard cases:**
material.angular.io, webcomponents.org, quotes/scroll, filesamples .xlsx (×2),
expressjs.com (meta-refresh), joke JSON, yahoo.co.jp, kernel.org, gitlab.
**All 8 baseline Firecrawl wins now acquire natively** — so a working-credits
head-to-head would collapse them (stated as inference from the diff, not a fresh
measurement).

## What was built (8 workstreams)

| WS | fix | evidence |
|---|---|---|
| 1 MIME routing | JSON/XML/CSV/text extracted directly (no render); content-type recovery by signature; provenance rawMime/detectedMime/routingDecision | joke/XML/RSS/CSV native |
| 2/7 ensemble + routing | main-content path unchanged when sufficient; over-stripped SPAs recovered via full-body/density/deep-text candidates (crosses-threshold rule) — no clean-page regression; meta-refresh/Refresh-header following | material.angular, crates, expressjs |
| 3 XLSX/CSV | SheetJS sheets/ranges/cells + typed errors; CSV delimiter/quotes/headers | .xlsx (1222 chars), CSV |
| 4 controlled scroll | bounded deterministic scroll (8 cycles, growth-detect, 10s cap), records cycles | quotes/scroll → 90 quotes |
| 5 shadow DOM | open-root deep-walk + **accessibility-tree fallback** | **archive.org CLOSED shadow DOM now acquires (was honestly-unavailable through Phase 3)** — via standards-compliant aria snapshot, no encapsulation breaking |
| 6 encoding | BOM detection; Shift-JIS/EUC-JP/Big5/GB18030/windows-1256 | 7 fixtures; yahoo.co.jp (was extraction, not encoding) |
| 8 structure | GFM tables/headings preserved; document/non-HTML structure remains the gap | see below |

Weakness matrix dropped from **13 native-actionable (baseline) → 5 (improved)**.

## Remaining gap: structure (0.957 vs FC 0.98)

The structure deficit is concentrated where structure signal is naturally sparse:
documents (pdf 0.833, docx 0.833, xlsx 0.75 — flat text has few headings/links)
and non-HTML (json/xml 0.75). HTML buckets score ~1.0. Closing it needs
document-structure extraction (PDF heading/table detection, richer non-HTML
structure) — a focused WS8 follow-up. It does not affect acquisition or safety.

The 5 remaining native-actionable cases are minor: 2 tiny JSON/XML endpoints
(note.xml 86 chars, robots.txt 30 chars — extracted correctly but honestly below
the 200-char "meaningful" floor), 1 tiny redirect target, 1 routing, 1 rate-limit.

## Safety, cost, fallback, no regression

- **falseSuccessRate 0%, challengeDetectionAccuracy 100%** — unchanged.
- **No Gulf-adapter regression:** domain benchmark ADGPG 116/116, Bahrain
  PublicTenders 30, AwardedTenders 124 docs — all recall 1.0, ADGPG pagination
  complete; Ashghal pending.
- **Fallback:** 0% this run (all Firecrawl calls 402'd — the circuit breaker
  handled provider failure honestly; native carried the load). With credits it was
  1.4% at baseline — well under the <5% goal, and the native improvements would cut
  it further (the 8 FC-wins are now native).
- 168 tests green; typecheck clean; no secret in any artifact.
- No prohibited capability added (no CAPTCHA/fingerprint/stealth/token-forgery).

## STOP-condition assessment (operator decides)

Not fully met yet — **two open items**:
1. **Structure < FC** (0.957 vs 0.98) — the last success-bar axis, needs a focused
   document/non-HTML structure pass.
2. **Fresh Firecrawl head-to-head blocked by credit exhaustion** — the wins-ratio
   and FC-relative bars cannot be freshly measured; needs a credit top-up.

Everything else is met and native is decisively improved (90→94.3%, 0 code
regressions, 5×/75× latency/cost, perfect safety, archive.org closed-shadow now
acquired). **Reporting back per the execution order before further code changes.**
