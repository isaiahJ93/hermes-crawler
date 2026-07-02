# Hermes Crawler — Phase 1 (`scrape(url)` vertical slice)

Self-hosted, HTTP-first web acquisition for Vaultry's **Hermes** commercial
intelligence engine. Lifts Firecrawl's extraction core (AGPL — see
`src/vendor/firecrawl/NOTICE`) behind a lean orchestrator, its own BullMQ/Redis
queue, and a Playwright render service. **No Postgres / RabbitMQ / FoundationDB**
(Firecrawl's NuQ queue is intentionally replaced — see `ARCHITECTURE_MAP.md §6`).

Phase 1 proves ONE thing end-to-end: `scrape(url)` → clean markdown + the Hermes
output object, HTTP-first with a **content-quality-based** Playwright fallback.
Crawl/map, the full PDF pipeline, and change detection come later.

## What it does
- **HTTP-first.** Cheap `undici` fetch by default; escalate to a browser only
  when the fetch result is empty / a JS shell / thin — not just on HTTP errors
  (see `src/scrape/quality.ts`).
- **Clean extraction.** Boilerplate-stripped HTML → Markdown (Turndown), rich
  metadata (OpenGraph/Dublin Core/article), link + document discovery.
- **PDFs.** Text-based PDFs via `pdf-parse`; scanned PDFs are classified
  `scanned_ocr_required` (OCR deferred) — never faked as success.
- **Security.** SSRF pre-check + connect-time private-IP guard, download size
  caps, secrets via env only.
- **Provenance always.** Source URL, final URL, engine, escalation reason,
  content hash — every result, success or failure.

## Run locally (no Docker)
Requires Redis + Playwright Chromium on the host.
```bash
cp .env.example .env
npm install                     # PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 if browsers exist
redis-server &                  # or use an existing instance
npm run render &                # Playwright render service on :3000
npm run api                     # API + inline worker on :3010
```
Scrape (synchronous):
```bash
curl -s localhost:3010/scrape -H 'content-type: application/json' \
  -d '{"url":"https://quotes.toscrape.com/js/"}' | jq
```
Async + status:
```bash
JOB=$(curl -s localhost:3010/scrape -H 'content-type: application/json' \
  -d '{"url":"https://example.com","async":true}' | jq -r .jobId)
curl -s localhost:3010/status/$JOB | jq
```

## Run with Docker
```bash
docker compose up --build      # redis + render + api + worker
```

## Prove it
```bash
npm run render &               # render service must be up
npm run proof                  # scrapes the real target-type URL set → .data/proof/
npm test                       # unit (offline) + smoke (network + render)
```

## API
| Method | Path | Purpose |
|---|---|---|
| `POST` | `/scrape` | `{ url, ...options }` → `ScrapeResult` (200; body carries `status`) |
| `POST` | `/scrape` | `{ url, async:true }` → `{ jobId }` (202) |
| `GET`  | `/status/:jobId` | scrape job state + result |
| `POST` | `/map` | `{ url, ...MapOptions }` → in-scope URLs (sitemap + link discovery) |
| `POST` | `/crawl` | `{ url, ...CrawlOptions }` → `{ jobId }` (async) |
| `GET`  | `/crawl/status/:jobId` | crawl state + stats + pageCount (`?full=1` for pages) |
| `GET`  | `/changes?url=` | stored change record for a source |
| `GET`  | `/history?url=` | content-hash history for a source |
| `GET`  | `/health` | liveness |

`ScrapeResult` shape and options: `src/types.ts`. Crawl/map options:
`src/crawl/crawl.ts`, `src/discovery/map.ts`. See `PHASE2_REPORT.md`.

## Docs
- `ARCHITECTURE_MAP.md` — full Firecrawl recon + extraction plan + module boundary.
- `PHASE1_REPORT.md` / `PHASE2_REPORT.md` — what shipped, proven, and deferred.
- `docs/COST_CONTROLS.md` — cost levers (HTTP-first, asset blocking, proxy ladder, meaningful-diff) + invariants.
- `docs/BENCHMARK.md` — the two-legs standard + corpus + capture→retire loop.
- `docs/QUALITY_DELTA.md` — JS-path vs Rust-path extraction quality.
- `docs/GCS_INDEPENDENCE.md` — proof there's no cloud-cache read-through.
- `docs/REAL_HOST_VERIFICATION.md` — Docker/proxy/Firecrawl items needing a real host.
- `src/vendor/firecrawl/NOTICE` — AGPL attribution + exact upstream SHA.

## System of record
Postgres owns crawl history, content hashes, and change events (`src/db/pg.ts`).
Redis is queue/locks/cache/rate-limiting only — never authoritative state.

## Known limitations
- `.docx` supported (mammoth); legacy `.doc/.xls/.ppt/.odt` → `unsupported` (raw kept); PDF OCR deferred.
- Extraction is the JS path (Turndown/Cheerio/pdfjs-dist/mammoth); Rust parity intentionally not built (see `docs/BENCHMARK.md`).
- Render SSRF blocks private-IP _literals_; full DNS-rebind egress proxy pending.
- Per-domain rate limiter is in-process (single-worker); Redis-backed multi-worker pending.
- `map` uses sitemap + link discovery only (no web-search index self-hosted).
- Docker/proxy-WAF/Firecrawl head-to-head need a real host — see `docs/REAL_HOST_VERIFICATION.md`.
