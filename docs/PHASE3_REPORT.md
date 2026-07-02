# Phase 3 — Hermes weakness fixes: native vs fallback, before/after

**Frozen references.** Baseline commit `9bf0372` (Phase-2 state). Phase-3 code
`1ac3687` (WS1–6) + `3cee944` (fallback-provenance fix). Corpus **v1.0.0**
(sha256 `9549839e…`), gold set v1 — both unchanged. The Phase-3 cold run is a
**RESTART** of the full frozen 118-URL corpus on `3cee944` (not a resume), after
a provenance measurement bug was fixed between runs (disclosed below). Nothing in
Hermes code, corpus, gold, scoring, allowlist, cost, or fallback policy changed
*during* a run.

Artifacts: Phase-2 `docs/phase2-artifacts/`, Phase-3 `docs/phase3-artifacts/`.

## Headline (claim-rule compliant — no universal "better crawler" claim)

| axis | Phase-2 (native) | Phase-3 native | Phase-3 SYSTEM (native + approved fallback) | Firecrawl direct |
|---|---|---|---|---|
| acquisition (of 117 applicable) | 82.9% (97) | **82.9% (97)** | **87.2% (102)** | 85.5% |
| extraction fidelity (acquired gold) | 0.922 | 0.926 | 0.926 | 0.933 |
| false-success (fabrication) | 0% | 0% | **0%** | 0% |
| challenge-detection accuracy | 100% | 100% | **100%** | 100% |
| head-to-head (H / FC / tie / both-fail / incomp) | 7/11/86/10/4 | — | **8/7/90/10/3** | — |
| marginal cost /1k usable | $0.0255 | — | $0.0274 | $1.004 |
| fully-loaded cost /1k usable | $0.755 | — | $0.721 | $1.004 |
| latency p50 / p95 (ms) | 612 / 8466 | — | 708 / 7284 | ~3100 / ~14000 |

**Native acquisition is unchanged (82.9% → 82.9%)** and the system view improved
**+4.3 pts (82.9% → 87.2%)** entirely via the approved fallback recovering 5 walls.
**This is the honest result — see the acceptance-bar note below on why native did
not move on the PDF/DOCX/Arabic buckets.**

## Native vs approved-fallback (WS6 — NEVER conflated)

Hermes SYSTEM acquired **102/117** = **NATIVE 97** + **approved-fallback 5**.
Fallback spend: **$0.00415 total · $0.041 / 1,000 usable pages**. Every fallback
call carries full provenance (provider, wallClass, reason, credits, cost, latency,
extraction confidence, independently-validated flag, native challenge evidence,
redacted raw-audit ref).

| fallback URL | wall | native outcome | fallback outcome | chars | cost | h2h |
|---|---|---|---|---|---|---|
| g2.com | Cloudflare `challenge-platform` (403) | walled | **acquired ✓** (Outcome 3) | 10,935 | $0.00083 | tie |
| tenders.etimad.sa | Imperva `/TSPD/` (200 shell) | walled | **acquired ✓** (Outcome 3) | 1,925 | $0.00083 | firecrawl_win |
| reuters.com/technology | bot wall | walled | acquired ✓ | 3,966 | $0.00083 | tie |
| etsy.com | bot wall | walled | acquired ✓ | 4,183 | $0.00083 | tie |
| producthunt.com | bot wall | walled | acquired ✓ | 5,177 | $0.00083 | tie |

**Etimad acceptance test:** native honestly walled (Imperva `/TSPD/`), approved
fallback fired → **Outcome 3** this run (acquired 1,925 chars validated content
with full provenance + cost). NOTE Imperva is intermittent: in the *first*
Phase-3 run Firecrawl was itself blocked (`ERR_EMPTY_RESPONSE`) and Hermes
recorded **Outcome 4** (honestly walled, `target_blocked_provider_too`, no
fabrication). Both outcomes are acceptable per spec; we do not overclaim reliable
Imperva bypass.

**Cloudflare acceptance test:** g2.com native-walled (403 `challenge-platform`),
fallback acquired 10,935 chars of validated real content (Outcome 3). Additional
public Cloudflare-class targets in the corpus: **similarweb.com and nseindia.com
were acquired NATIVELY** (7,268 and 1,292 chars) — they are not reliably walled
from a clean client, so no fallback was needed. We do **not** generalise from one
Cloudflare configuration to all.

## PDF / DOCX / Arabic outcomes — the honest root cause

Live re-verification (2026-07-03) showed the disclosed PDF/DOCX/Arabic "failures"
are overwhelmingly **dead URLs (corpus rot)**, not native parser/decode gaps:

| target | live status | Phase-2 class | Phase-3 class (fixed) |
|---|---|---|---|
| un.org …pdf | HTTP 404 → HTML | pdf_extraction_failed | **document_http_error** |
| nasa.gov …pdf | HTTP 404 | pdf_extraction_failed | **document_http_error** |
| moj.gov.sa …booklet.pdf (Arabic) | 302 → filenotfound | pdf_extraction_failed | **content_type_mismatch** |
| file-examples …docx | HTTP 404 → HTML | docx_extraction_failed | **document_http_error / empty_document** |
| u.ae/ar-ae | HTTP 404 | playwright empty | (dead path; unchanged) |
| zh.wikipedia …網頁擷取 | HTTP 404 | playwright empty | (dead path; unchanged) |

**Dead-URL / corpus-rot count: 6** of the disclosed weak-bucket failures. Native
acquisition on these buckets is unchanged **because the content no longer exists**
— no crawler can acquire a 404. What *did* change (WS1/WS2):
- magic-byte + content-type validation **before** parsing;
- precise classes (`document_http_error`, `content_type_mismatch`,
  `document_challenge`, `empty_document`) replacing the misleading
  `pdf_extraction_failed` / `docx_extraction_failed` (both now **absent** from the
  Phase-3 root-cause tally);
- **no non-document bytes are ever surfaced as document text** (verified: dead
  PDF/DOCX return 0 text, not the 404 HTML);
- encrypted-PDF → `manual_review`; pdfjs recovery-retry fallback added.

The parser and Arabic decode are **proven correct on live inputs**: pdfobject
sample PDF extracts 2,907 chars; the WS3 fixtures prove byte-clean UTF-8 +
windows-1256 Arabic and CJK survival with bidi marks and no transliteration
(`test/unit/multilingual.test.ts`, `test/unit/doc-signature.test.ts`).

## Root-cause categories — Phase-2 → Phase-3 (Hermes failures)

| class | Phase-2 | Phase-3 | note |
|---|---|---|---|
| pdf_extraction_failed | 3 | **0** | replaced by precise dead-URL classes |
| docx_extraction_failed | 1 | **0** | replaced by precise dead-URL classes |
| document_http_error | 0 | 2 | un.org, nasa (dead 404) |
| content_type_mismatch | 0 | 1 | moj.gov.sa (soft-404) |
| empty_document | 0 | 1 | file-examples (dead) |
| empty_content | 6 | **3** | 3 walls (g2/etsy/producthunt/reuters) now fallback-acquired |
| fetch_and_render_failed | 2 | 2 | gnu.org (network), archive.org (closed shadow DOM) |

## Regressions

**None.** Native acquisition identical (82.9%). `falseSuccessRate` stays **0%**,
`challengeDetectionAccuracy` **100%**. The validated Gulf source adapters are
**unchanged and still perfect** (Phase-3 domain benchmark: ADGPG 116/116 rows,
row/field/provenance/ISO recall 1.0, pagination complete; Bahrain PublicTenders 30
rows recall 1.0; AwardedTenders 124 docs, doc-link recall 1.0; Ashghal pending).
143 offline tests + typecheck green. No prohibited evasion capability was added
(see below).

## Remaining failures (typed)

| type | URLs | attribution |
|---|---|---|
| dead URL / corpus rot | un.org, nasa, moj, file-examples, u.ae/ar-ae, zh.wikipedia | target-side; fix = corpus refresh (kept out of frozen before/after) |
| closed shadow-DOM SPA | archive.org | ours (hard limit); open-shadow SPAs now handled via render deepText fallback |
| soft bot-block (HTTP 202) | imdb.com | target-side |
| empty by design | httpbingo.org/status/200 | not acquirable (no content exists) |
| network/throttle from this env | gnu.org (curl also times out) | target-side/environment |
| infinite-scroll / archival wrapper | scrapingclub, web.archive 2000 | ours (partial, low priority) |
| geo-fenced (acquisition N/A) | monaqasat.mof.gov.qa | separate business/compliance decision |

## Cost & latency impact

Fallback adds **$0.041 / 1,000 usable pages** (5 calls × $0.00083 over 102 usable)
— a rounding error against Firecrawl-direct's $1.004/1k. Hermes system marginal
$0.0274/1k, fully-loaded $0.721/1k (still ~37× cheaper than Firecrawl-direct).
Latency p95 improved (8,466 → 7,284 ms) — fewer native timeouts; the fallback
adds ~5 s only on the handful of walled URLs.

## Acceptance bar — honest assessment

| criterion | status |
|---|---|
| native Hermes improves materially on disclosed weak buckets | **PARTIAL — disclosed honestly.** PDF/DOCX/Arabic native acquisition is unchanged because those failures are **dead URLs**, not native gaps. Native *quality* improved: correct classification, zero garbage surfaced, parser/decode proven on live inputs. A corpus refresh (v1.1.0) is needed to exercise the parser on live documents — deliberately NOT done inside the frozen before/after. |
| Etimad + eligible Cloudflare acquired via native fix, official channel, or approved fallback | **MET** — g2 (Cloudflare) + etimad (Imperva) acquired via approved fallback with provenance + cost (Outcome 3); etimad Outcome 4 in the alternate run — both acceptable. |
| native and fallback-assisted never conflated | **MET** — reported separately (native 97 / fallback 5 / system 102). |
| falseSuccessRate stays 0% | **MET.** |
| challengeDetectionAccuracy stays 100% | **MET.** |
| no validated Gulf adapter regresses | **MET** — domain benchmark unchanged. |
| no prohibited evasion capability added | **MET** — see below. |
| remaining failures typed and explained | **MET** — table above + `docs/PHASE3_FAILURE_MANIFEST.md`. |

## Scope note — prohibited work NOT done

The spec's "Can also try to resolve" list (CAPTCHA solving/outsourcing,
fingerprint spoofing, challenge-token forgery, anti-bot reverse-engineering,
identity rotation, evasion-only residential escalation, automated access to
authenticated/identity systems, bypassing government portal access controls) is
treated as **PROHIBITED** — consistent with Stage B ("no stealth plugins or
fingerprint impersonation"), the acceptance bar ("no prohibited evasion capability
is added"), and standing Rider-2. **None of it was implemented.** Wall coverage is
achieved only through (a) a client-correctness fix already shipped in Phase 2
(empty-Cookie→F5), (b) ordinary rendering, and (c) the approved, budget-capped,
allowlisted Firecrawl fallback with held-category blocking of login/gov-portal
hosts.
