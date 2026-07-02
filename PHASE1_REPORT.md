# Phase 1 report — `scrape(url)` vertical slice

**Status: COMPLETE, proven live. Stopping here for review before crawl/map.**

Delivers one thing end-to-end: `scrape(url)` → clean markdown + the Hermes output
object, HTTP-first with a **content-quality-based** Playwright fallback, runnable
standalone (`docker compose up`; proven locally via Redis + render + worker since
Docker isn't installed on this host). No Postgres/RabbitMQ/FDB.

## Your 4 acceptance conditions — met

| # | Condition | How it's met | Evidence |
|---|---|---|---|
| 1 | Escalation is **content-quality-based**, not just HTTP status; escalate on "200-but-empty/JS-shell"; smoke asserts render fires **and** extracts real content | `src/scrape/quality.ts::assessHtmlSufficiency` (empty / JS-shell / thin / requires-JS). Orchestrator escalates on that **or** HTTP≥400. | Smoke test "render fallback FIRES on 200-but-JS-shell…" asserts `rendered:true` + `cleanedText` contains `Einstein` (only present post-JS). `.data/proof/07.json` shows `escalationReason:"thin_content"`, all quotes extracted. |
| 2 | Document JS-path vs Rust-path quality delta | `docs/QUALITY_DELTA.md` | Per-stage table; HTML≈parity, **PDF is a floor**, DOCX deferred. |
| 3 | Confirm no read-through to GCS/web-index cache | `docs/GCS_INDEPENDENCE.md` | Only index touch upstream (`queryOMCESignatures`) is behind `__experimental_omce` (off) and not in the lifted Cheerio path. `grep` over `src/` finds zero cloud refs. |
| 4 | Record exact upstream SHA (not "main") in NOTICE | `src/vendor/firecrawl/NOTICE` | `183d75057529fca1632dc3b507260be1d4bc3de8`. |

Plus the seeding model you set (Hermes supplies URLs/domains; expand via sitemap +
links) is recorded for Phase 2; Phase 1 is single-URL only.

## What was lifted / dropped / replaced

**Lifted (AGPL, quarantined in `src/vendor/firecrawl/`, JS path only):**
- `html-cleanup.ts` ← `removeUnwantedElements.ts` (Cheerio boilerplate strip)
- `extract-metadata.ts` ← `extractMetadata.ts` (Cheerio; OG/DC/article/custom)
- `extract-links.ts` ← `extractLinks.ts` (Cheerio + `<base href>`)
- `html-to-markdown.ts` ← `html-to-markdown.ts` (Turndown + GFM + JS post-process)
- `secure-dispatcher.ts` ← `safeFetch.ts` (undici SSRF-guarding dispatcher + proxy)
- `decode-html-buffer.ts` ← `fetch/index.ts` (charset decode)

**Dropped:** fire-engine, NuQ queue, Postgres/RabbitMQ/FDB, Supabase, GCS cache,
ClickHouse/Sentry/PostHog, auth/billing/teams, dashboard, SDKs, LLM transformers,
search, the whole SaaS wrapper.

**Replaced (first-party, not AGPL-derived):** orchestrator (`scrape/scrapeUrl.ts`),
content-quality gate, BullMQ/Redis queue + worker, HTTP API, output mapper, SSRF
pre-check, local storage, and the render service (re-implemented, not copied).

**Substituted:** PDF text via **`pdfjs-dist`** (Apache-2.0) instead of Firecrawl's
`pdf-parse` — see decision #2 below.

## Two engineering decisions worth flagging

1. **Fixed a real buffer-corruption bug in the fetch path.** `undici`'s streamed
   chunks are views into a reused 64 KB receive buffer; returning them (rather than
   copying) let later async work (DNS, disk I/O) silently corrupt downloaded bytes —
   it surfaced as intermittent `pdf-parse: Illegal character` on valid PDFs.
   `readBodyCapped` now returns an owned, offset-0 copy. This affected any binary
   download, not just PDFs.
2. **Swapped `pdf-parse` → `pdfjs-dist`.** `pdf-parse` bundles a 2016 pdf.js that
   throws non-deterministically under Node 26 (same bytes: sometimes text, sometimes
   crash). `pdfjs-dist` legacy build is the maintained same-lineage engine and is
   deterministic (5/5 on the test PDF). Documented in `QUALITY_DELTA.md`.

## Proven (this run)
- `typecheck` clean; **unit 16/16**; **smoke 5/5** (network + render).
- **Proof across 8 real target-type URLs** (`.data/proof/*.json`):

| Target | status | method | rendered | note |
|---|---|---|---|---|
| Wikipedia (reference) | success | fetch | no | 35k chars, 499 links, 10 docs discovered |
| ISO (cert body) | partial | playwright | yes | escalated `requires_javascript` (bot-challenged) |
| GOV.UK publications | success | fetch | no | 9.3k chars |
| books.toscrape | success | fetch | no | 73 links |
| pdfobject sample.pdf | success | pdf | no | `text_extracted` |
| w3 dummy.pdf | partial | pdf | no | `scanned_ocr_required` (near-empty) |
| quotes.toscrape/js | success | playwright | yes | escalated `thin_content`; all quotes extracted |
| tenders.gov.au | success | playwright | yes | fetch got CloudFront **403**; browser got through (one-off — NOT reliability-proven; do not design around it, revisit with real proxies in P2) |

- **Live HTTP API**: sync `/scrape` ✓, async `/scrape`→`/status/:jobId` via
  BullMQ/Redis worker ✓ (completed, rendered, real content).

## Run
See `README.md`. Local: `redis-server & ; npm run render & ; npm run api`.
Docker: `docker compose up --build`. Prove: `npm run render & ; npm run proof && npm test`.

## Known limitations (Phase 1, by design)
- Extraction is the JS path; Rust parity + OCR are Phase 2 (`QUALITY_DELTA.md`).
- Non-PDF office docs → `unsupported` (raw file kept).
- Render SSRF blocks private-IP literals; full DNS-rebind egress proxy is Phase 2.
- No crawl/map, per-domain rate limiting, change detection yet — next phases.

## Recommended next (await your go-ahead)
Phase 2: crawl/map (WebCrawler + sitemap + link-discovery, seeding within
Hermes-supplied domains), per-domain rate limiting + proxy rotation, the Rust
addon for extraction parity + DOCX, and change detection (`getChanges`/`history`
via `contentHash` + adapted `deriveDiff`).
