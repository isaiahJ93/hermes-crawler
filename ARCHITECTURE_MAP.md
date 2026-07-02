# Firecrawl → Hermes Crawler — ARCHITECTURE_MAP.md

**Status:** Phase 0 recon. Read-only. **No code moved or modified.**
**Source:** `github.com/firecrawl/firecrawl` @ `183d750` (2026-06-30), shallow clone at
`~/hermes-crawler/reference/firecrawl` (80 MB).
**Goal:** Lift the reusable scrape/crawl/extract core out of the Firecrawl monorepo into a lean,
self-hosted Node/TS service that feeds Hermes. Not stripping the SaaS in place — *lifting the core*.

All paths below are repo-relative to `apps/` unless noted. This document ends with a
**proposed module boundary + extraction plan + open decisions**. Do not move code until the
boundary is approved.

---

## 0. Executive summary (the decisions that matter)

1. **Lift the engine, replace the queue.** The single-URL scrape core (`scrapeURL()`) is a
   near-pure function callable with thin stubs. The *queue* around it (Firecrawl's custom "NuQ")
   is Postgres+RabbitMQ-backed and welded to team/billing logic — **we do not lift it.** We wrap
   the lifted engine in our own minimal **BullMQ/Redis** worker.

2. **Phase-1 minimal stack = Node service + Redis + Playwright service.** No Postgres, no
   RabbitMQ, no FoundationDB. Full upstream Firecrawl needs all of those; our lifted core does not,
   because we bypass NuQ.

3. **Phase-1 is pure-JS. Rust is a Phase-2 quality upgrade.** The pervasive native dependency
   `@mendable/firecrawl-rs` (`apps/api/native`, a napi-rs Rust addon) powers HTML-transform,
   markdown post-processing, metadata, link extraction, PDF and DOCX — but **every consumer has a
   JS fallback** (Cheerio / Turndown / pdf-parse). We ship Phase 1 without the Rust build, then
   add it for parity.

4. **License: treat everything lifted from `apps/api` + `playwright-service-ts` as AGPL-3.0.**
   The root `LICENSE` is AGPL-3.0. The `"license":"ISC"` in those `package.json`s is boilerplate
   with no LICENSE file / SPDX headers behind it — do **not** rely on it. Only the SDKs are truly
   MIT. Isolate lifted AGPL code under a clearly-marked directory with preserved NOTICE/attribution.

5. **`fetch` is always available; browser render is opt-in and last-resort.** Engine quality
   scores are `fetch=5`, `playwright=20`, `fire-engine=50` (fire-engine is closed-source/absent).
   Self-hosted degrades cleanly to **fetch → playwright → pdf/document**. This matches the
   HTTP-first hard rule for free.

---

## 1. Monorepo layout

| Path | What it is | Entry point | License | Verdict |
|---|---|---|---|---|
| `apps/api` | The API + worker + **the entire scrape/crawl/extract engine** | `src/index.ts` (API), `src/harness.ts` (boots API+workers), `src/services/worker/nuq-worker.ts` (worker) | **AGPL-3.0** (root; pkg says ISC — ignore) | **LIFT core, DROP wrapper** |
| `apps/playwright-service-ts` | Browser render microservice (Express, singleton Chromium) | `api.ts` (single 581-line file) | **AGPL-3.0** (root; pkg says ISC) | **LIFT (light refactor)** |
| `apps/go-html-to-md-service` | Optional Go HTTP service: HTML→markdown | `main.go` / `handler.go` | No pkg/LICENSE (root AGPL) | Optional; JS Turndown fallback exists |
| `apps/api/native` (`@mendable/firecrawl-rs`) | Rust napi addon: html-transform, md post-proc, metadata, links, pdf, docx | `Cargo.toml` + `build.rs` (napi) | **AGPL** (explicit) | Phase-2 lift for parity |
| `apps/api/sharedLibs/go-html-to-md` | Prebuilt Go shared lib loaded via koffi FFI | `libhtml-to-markdown.{dylib,so,dll}` | root AGPL | Optional; JS fallback exists |
| `apps/nuq-postgres` | Postgres image + `nuq.sql` schema for NuQ queue | `nuq.sql` | root AGPL | **DROP** (we replace the queue) |
| `apps/redis` | Redis config for compose | — | root AGPL | Reuse concept (own compose) |
| `apps/ui/ingestion-ui` | SaaS dashboard (React) | — | root AGPL | **DROP** |
| `apps/{js,python,go,ruby,php,java,elixir,dot-net,rust}-sdk` | Client SDKs | — | **MIT** (real LICENSE files on js/python/ruby/elixir) | **DROP** (rebuild our own thin client if needed) |
| `apps/test-site`, `apps/test-suite` | Fixtures + E2E harness | — | root AGPL | Mine for test fixtures |

Root also has `docker-compose.yaml`, `SELF_HOST.md`, `CLAUDE.md`, `AGENTS.md`, `examples/`.

---

## 2. Scrape path (single URL) — end to end

**Critical spine** (this is what we lift):

```
HTTP /v{1,2}/scrape
  controllers/v1/scrape.ts :: scrapeController()            [DROP: auth, credit reserve, team concurrency]
  controllers/v2/scrape.ts :: scrapeController()
    → services/worker/scrape-worker.ts :: processJobInternal() → processJob()   [DROP: billing/logScrape]
      → main/runWebScraper.ts :: startWebScraperPipeline() → runWebScraper()     [retry loop; KEEP shape]
        → scraper/scrapeURL/index.ts :: scrapeURL()          ★ CORE (line 1054)
          ├─ buildMetaObject()        (line 327)  builds Meta{ url, options, internalOptions,
          │                                        abort, costTracking, teamId, logger }
          ├─ robots check (shouldCheckRobots)     [lib/robots-txt.ts]
          ├─ scrapeURLLoop() (643) → buildFallbackList() → waterfall over engines
          │    scrapeURLLoopIter() (502) → scrapeURLWithEngine()
          └─ executeTransformers()    [transformers/index.ts]  → Document
```

**Engine abstraction** — `scraper/scrapeURL/engines/index.ts`
- Registry + `buildFallbackList()` (line 577) + `scrapeURLWithEngine()` dispatcher.
- Engines: `x-twitter`, `wikipedia`, `index`/`index;documents`, `data-layer`, `fire-engine;*`,
  **`playwright`**, **`fetch`** (always available), **`pdf`**, **`document`**.
- Selection = feature-flag support score + quality score, waterfall with
  `SCRAPEURL_ENGINE_WATERFALL_DELAY_MS`, first success wins, auto-escalates proxy on 401/403/429.
- **Self-hosted degradation:** fire-engine/index/data-layer/x-twitter/wikipedia are gated on
  external keys/URLs → absent → list collapses to **fetch → playwright → pdf → document**. Verified.

**HTTP fetch engine (our default):** `scraper/scrapeURL/engines/fetch/index.ts` — uses `undici`.

**HTML cleanup:** `scraper/scrapeURL/lib/removeUnwantedElements.ts :: htmlTransform()` (line 69)
- Rust `transformHtml()` primary; **Cheerio fallback** (line 113). Honors `onlyMainContent`,
  `includeTags`, `excludeTags`; strips script/style/nav/footer/ads/modals.

**HTML → markdown:** `lib/html-to-markdown.ts :: parseMarkdown()` (line 54) — three tiers:
1. Go microservice if `HTML_TO_MARKDOWN_SERVICE_URL` (→ `apps/go-html-to-md-service`)
2. Go shared lib via koffi if `USE_GO_MARKDOWN_PARSER` (`sharedLibs/go-html-to-md`)
3. **Turndown JS (always available)** — Phase-1 default
   (all tiers then call `postProcessMarkdown()` in the Rust lib; has JS-safe path)

**Metadata:** `scraper/scrapeURL/lib/extractMetadata.ts :: extractMetadata()` (line 32) — Rust
primary, **Cheerio fallback**. Rich: title, description, canonical, OG/DC/article tags, favicon,
language, statusCode, contentType.

**Links / images:** `scraper/scrapeURL/lib/extractLinks.ts` (Rust + Cheerio), `extractImages.ts`.

**Output type `Document`:** `controllers/v1/types.ts` (line ~987), `controllers/v2/types.ts` (~1206).
Fields we care about: `title, description, url, markdown, html, rawHtml, links, images, metadata{…},
changeTracking{…}`. (Also many SaaS/LLM fields — `extract, json, summary, branding, product, menu,
actions` — which we ignore.)

**Transformers** — `scraper/scrapeURL/transformers/index.ts :: executeTransformers()`.
- **KEEP (deterministic, core):** `deriveMetadataFromRawHTML`, `deriveHTMLFromRawHTML`,
  `deriveMarkdownFromHTML`, `deriveLinksFromHTML`, `deriveImagesFromHTML`, `removeBase64Images`,
  `deriveDiff` (change tracking — see §  Change detection).
- **DROP (LLM/SaaS):** `extractSmartScrape`, `performDeterministicJson`, `performQuery`,
  `performSummary`, `performCleanContent`, `performLLMExtract`, `performAttributes`, `fetchAudio`,
  `fetchProduct`, `fetchMenu`, `fetchVideo`, `performRedactPII`, `brandingTransformer`,
  `sendDocumentToIndex`, `sendDocumentToSearchIndex`.
- **Pruning `executeTransformers` is the single most important refactor in the lift** — it's where
  scrape logic touches GCS, LLMs, and the search index. Replace with a trimmed transformer list.

---

## 3. Crawl / map path (Phase 2 — mapped, not lifted yet)

**Crawl orchestration**
- Controllers: `controllers/v1/crawl.ts`, `controllers/v2/crawl.ts` (kickoff).
- **`scraper/WebScraper/crawler.ts :: WebCrawler`** (class, line 48) — the recursive crawler.
  `filterLinks()` (157), `getRobotsTxt()` (455), `importRobotsTxt()` (505), `tryGetSitemap()` (531),
  `extractLinksFromHTML()` (728). `SITEMAP_LIMIT=25`.
- Kickoff/orchestration in `services/worker/scrape-worker.ts`: `processKickoffJob()` (993),
  `processKickoffSitemapJob()` (1170), `kickoffGetIndexLinks()` (900).
- State reconstruction: `lib/crawl-redis.ts :: crawlToCrawler()` (560), `StoredCrawl` type (12).

**Sitemap:** `scraper/WebScraper/sitemap.ts :: getLinksFromSitemap()` (28) — .xml/.xml.gz, recursive
index; Rust `processSitemap()` → `parseSitemapXml()` → xml2js fallback. (alt: `scraper/crawler/sitemap.ts`)

**robots.txt:** `lib/robots-txt.ts` — `fetchRobotsTxt()` (22, 24h cache), `createRobotsChecker()` (126),
`isUrlAllowedByRobots()` (140). Toggle `ignoreRobotsTxt`. Uses `robots-parser`.

**Link extraction:** `scraper/scrapeURL/lib/extractLinks.ts` (Rust native + Cheerio fallback,
resolves `<base href>` + relative URLs).

**URL normalize / dedup:** `lib/canonical-url.ts :: normalizeUrl()`, `lib/url-utils.ts`,
`lib/validateUrl.ts` (`isSameDomain`, `isSameSubdomain`). Dedup = in-memory `WebCrawler.visited:Set`
+ Redis `sitemap:{crawlId}:links` (SADD).

**Map endpoint:** `controllers/v{1,2}/map.ts`, `lib/map-utils.ts :: getMapResults()` (82).
- ⚠️ **Caveat:** map's fast path leans on **fire-engine search** (`search/fireEngine.ts`) + a
  **pre-crawled index** (`services/index.ts`, GCS-backed) — **both absent self-hosted.** Self-hosted
  map degrades to **sitemap + HTML link discovery**. We will rebuild `map` on that basis, not lift
  `map-utils.ts` wholesale.

**Crawl state:** Redis (`lib/crawl-redis.ts`), keys `crawl:{id}`, `:jobs`, `:jobs_done`,
`:robots_blocked`, `:sitemaps`, `active_crawls`, `crawls_by_team_id:{teamId}`. Reusable if we keep
Redis, but coupled to the NuQ job model — we reimplement a lean version driven by our own BullMQ.

---

## 4. PDF / document path

**Content-type detection:** `scraper/scrapeURL/index.ts` (lines 230–248) — URL extension
(`.pdf` → `pdf` feature pri 100; `.docx/.odt/.rtf/.xlsx/.xls` → `document` pri 100) + response
Content-Type + magic bytes (`engines/utils/specialtyHandler.ts`).

**PDF engine:** `scraper/scrapeURL/engines/pdf/index.ts :: scrapePDF()`. Fallback chain:
1. Rust native (`@mendable/firecrawl-rs` `processPdf`/`detectPdf`) — flag `PDF_RUST_EXTRACT_ENABLE`,
   150 ms/page cap, confidence >0.95, classifies TextBased/Mixed/Scanned/ImageBased.
2. MinerU routing (`MINERU_PERCENT`) — **external**
3. Fire-PDF API (`engines/pdf/firePDF.ts`, `FIRE_PDF_*`) — **external paid**
4. RunPod MinerU (`engines/pdf/runpodMU.ts`, `RUNPOD_MU_*`) — **external paid OCR**
5. **`engines/pdf/pdfParse.ts`** (`pdf-parse` npm) — pure-JS, always available → **our default**

**DOCX/office:** `scraper/scrapeURL/engines/document/index.ts :: scrapeDocument()` → Rust
`DocumentConverter.convertBufferToHtml()`. **No JS fallback** — so DOCX needs the Rust lib (Phase 2)
or a substitute (e.g. `mammoth`).

**Download mechanics:** `scraper/scrapeURL/engines/utils/downloadFile.ts` — `fetchFileToBuffer()`
(84) and `downloadFile()` (131, temp file + `createSizeLimiter()`), Content-Length preflight, temp
cleanup in `finally`. Size guards: PDF download **50 MB**, Fire-PDF 30 MB, RunPod 19 MB.

**OCR is NOT built in.** Scanned PDFs are detected (Rust `Scanned`/`ImageBased`) and routed to
external OCR only. `fast` mode → throws `PDFOCRRequiredError`; `auto` → falls through.

**Failure taxonomy** (`scraper/scrapeURL/error.ts`) maps almost 1:1 to our required PDF status enum:

| Firecrawl error | Our `pdfStatus` |
|---|---|
| success (Rust/pdf-parse text) | `text_extracted` |
| maxPages cap / partial | `partial` |
| `PDFOCRRequiredError` (Scanned/ImageBased) | `scanned_ocr_required` |
| size limit exceeded | `too_large` |
| `UnsupportedFileError` | `unsupported` |
| `PDFAntibotError` / `PDFInsufficientTimeError` / other | `failed` |
| (our addition) | `manual_review` |

**Coupling:** GCS result cache (`lib/gcs-pdf-cache.ts`) → replace with local FS/Redis; `pages_processed`
billing metadata → drop.

---

## 5. Browser / render service — `apps/playwright-service-ts`

Single file `api.ts` (581 lines), **Express v5**, license = root AGPL (pkg says ISC).

- **Endpoints:** `GET /health` → `{status,maxConcurrentPages,activePages}`; `POST /scrape`.
- **Request:** `{url, wait_after_load?, timeout=15000, headers?, check_selector?, skip_tls_verification?}`.
  **Response:** `{content, pageStatusCode, contentType?, pageError?}`.
- **Browser lifecycle:** **singleton** Chromium (`chromium.launch`, headless, hardened args), lazy
  init; **new BrowserContext + Page per request**, closed in `finally`.
- **Concurrency:** in-process **Semaphore** = `MAX_CONCURRENT_PAGES` (default 10), FIFO waiters.
- **Asset blocking:** `BLOCK_MEDIA` (route-abort images/av) + hardcoded `AD_SERVING_DOMAINS` blocklist.
- **SSRF:** local proxy-chain server on `127.0.0.1` blocks private IPs unless `ALLOW_LOCAL_WEBHOOKS=true`.
- **Waits:** `waitUntil:'load'` (not networkidle) + `wait_after_load` + optional `check_selector`.
- **Shutdown:** SIGINT closes browser. No zombie reaping / memory-cap eviction (relies on container).
- **Proxy:** `PROXY_SERVER/USERNAME/PASSWORD` → good, we bring our own proxies.

**API-side adapter:** `scraper/scrapeURL/engines/playwright/index.ts :: scrapeURLWithPlaywright(meta)`
— `robustFetch` POST to `PLAYWRIGHT_MICROSERVICE_URL`, zod-validated response. **No embedded browser
in apps/api** — the render boundary is already a clean HTTP seam. If the env is unset, the playwright
engine is simply absent from the fallback list (no crash).

**Lift verdict:** take almost as-is. Additions for Hermes: request-level timeout hardening, a
configurable ad/block list, optional memory-based context recycling, and (later) a small browser
pool if a singleton bottlenecks throughput.

---

## 6. Queue / worker layer — **do not lift; replace**

**Reality (heavier than the brief assumed):**
- Scrape/crawl jobs run on **NuQ**, Firecrawl's *custom* queue: `services/worker/nuq.ts`, router
  `services/worker/nuq-router.ts`, workers `nuq-worker.ts` / `nuq-worker-runner.ts` /
  `nuq-fdb-worker.ts`, plus prefetch + reconciler workers.
- **Backends:** Postgres by default (`apps/nuq-postgres/nuq.sql` — queue tables, backlog tables,
  cron lock-reapers, `pg_notify`), **FoundationDB** optional (`NUQ_BACKEND=fdb`), **RabbitMQ** for
  completion notifications (optional; falls back to `pg_notify`).
- **BullMQ/Redis** is used only for *extract / billing / precrawl*, **not** scrape/crawl.
  ⚠️ Naming trap: `queue-jobs.ts :: _addScrapeJobToBullMQ()` actually routes into **NuQ**, not BullMQ.
- Retries = stall counter in `nuq.sql` (reset if `stalls<9`, else `failed`; no exp backoff). DLQ =
  `failed` rows with 6 h TTL. Concurrency = per-team Redis ZSET (`lib/concurrency-limit.ts`) + backlog.
- **Minimal stack to run a NuQ scrape job = Postgres + Redis** (RabbitMQ/FDB optional). `api` container
  hard-waits on redis + rabbitmq + playwright at boot (`docker-compose.yaml`).

**Why replace, not lift:** NuQ drags Postgres + the whole nuq schema + team-keyed concurrency +
billing hooks. It buys us nothing Hermes needs. **We wrap the lifted `scrapeURL()` in our own BullMQ
worker on Redis.** We keep the *good ideas* (lock renewal, stall-based retry, backlog cap, rate limit,
`MAX_CPU`/`MAX_RAM` worker guards) and reimplement them lean. Redis-only for Phase 1.

---

## 7. Product wrapper to DROP

| Concern | Paths | Note |
|---|---|---|
| Auth / API keys / keyless tier | `controllers/auth.ts`, `lib/withAuth.ts`, `lib/keyless.ts`, `lib/permissions.ts` | `USE_DB_AUTHENTICATION=false` already bypasses |
| Billing / credits | `services/billing/*`, `lib/scrape-billing.ts`, `lib/browser-billing.ts`, `lib/keyless-credit-projection.ts`, `services/autumn/*`, `controllers/*/credit-usage*.ts` | `internalOptions.bypassBilling` exists |
| Teams / users / subs | `db/schema/public.ts`, `services/subscription/*`, `services/autumn/*` | multi-tenant — not needed |
| Supabase/Postgres persistence | `db/connection.ts`, `db/schema/*`, `db/rpc.ts` | replace with adapters / drop |
| Telemetry | `lib/clickhouse-client.ts`, `services/posthog.ts`, `services/sentry.ts`, `lib/tracking.ts`, `lib/cclog.ts`, `services/cclog-worker.ts`, `lib/otel-tracer.ts` | all fire-and-forget; safe to stub |
| Dashboard | `apps/ui/ingestion-ui/*` | drop entirely |
| Webhooks / notifications | `services/webhook/*`, `services/notification/*`, `services/alerts/slack.ts`, `services/monitoring/*` | Hermes ingestion replaces these |
| Search / deep-research | `search/*` (except sitemap bits), `controllers/*/search.ts`, `deep-research.ts` | **DROP for Hermes** — Hermes supplies targets; also drags fire-engine/SearXNG |
| LLM extract stack | `@ai-sdk/*`, `ai`, `langsmith`, the LLM transformers | **DROP** — no LLM/business logic in the crawler |
| SDKs | `apps/*-sdk` | MIT; drop, rebuild thin internal client if needed |

---

## 8. External deps + env vars (core vs SaaS)

**Core-crawler npm deps (KEEP):** `undici`, `cheerio`, `turndown` + `joplin-turndown-plugin-gfm`,
`pdf-parse`, `xml2js`, `robots-parser`, `tough-cookie`, `tldts`, `he`/`escape-html`, `koffi` (only if
using Go md lib), `@mendable/firecrawl-rs` (Phase 2), `bullmq` + `ioredis` (our queue), `prom-client`,
`express`. Browser deps live in the playwright service.

**SaaS-only npm deps (DROP):** `@clickhouse/client`, `@sentry/node`+`@sentry/cli`, `stripe`, `resend`,
`autumn-js`, `pg`+`drizzle-orm` (only needed by NuQ/tenant DB), `@ai-sdk/*`, `ai`, `langsmith`,
`@bull-board/*` (optional admin UI).

**Env — the truth vs the agent's "hard crash" column:** upstream `SELF_HOST.md` marks only
`PORT`, `HOST`, `USE_DB_AUTHENTICATION=false` as required. Redis/Postgres/Playwright are "required"
only because you're running **full Firecrawl through NuQ**. For **our lifted `scrapeURL` core**: none
are intrinsically required (Redis only for *our* queue; Playwright optional → degrades to fetch).

| Env | Class | Behavior if missing |
|---|---|---|
| `PORT`, `HOST` | CORE | our service won't start |
| `REDIS_URL` | CORE (our queue) | our worker can't connect |
| `PLAYWRIGHT_MICROSERVICE_URL` | CORE-OPTIONAL | no browser render; fetch-only (no crash) |
| `PROXY_SERVER/USERNAME/PASSWORD` | OPTIONAL | direct requests |
| `BLOCK_MEDIA`, `MAX_CONCURRENT_PAGES` | OPTIONAL | render tuning |
| `MAX_CPU`, `MAX_RAM` | OPTIONAL | worker load-shedding (keep) |
| `LLAMAPARSE_API_KEY`, `FIRE_PDF_*`, `RUNPOD_MU_*`, `MINERU_*` | DROP/defer | external OCR — stub |
| `OPENAI_API_KEY`/`OLLAMA_*`/`@ai-sdk` | DROP | LLM extract — not in crawler |
| `POSTGRES_*`, `NUQ_*`, `FDB_*`, `NUQ_RABBITMQ_URL` | DROP | NuQ queue — replaced |
| `SUPABASE_*`, `STRIPE_*`, `AUTUMN_SECRET_KEY`, `POSTHOG_*`, `SENTRY_*`, `CLICKHOUSE_*`, `RESEND_*`, `SLACK_*` | DROP | SaaS — stubbed |

---

## 9. Fragile / risky spots (read before touching code)

1. **`@mendable/firecrawl-rs` is a `workspace:*` napi-rs Rust addon**, not a published package. It's
   the highest-value and highest-friction lift (needs Rust toolchain + platform builds). **DOCX has
   no JS fallback** — it hard-depends on this lib. Mitigation: Phase 1 JS-only (defer DOCX or use
   `mammoth`); Phase 2 build the addon as an isolated workspace package.
2. **License field mismatch.** `apps/api`/`playwright` `package.json` say ISC but root is AGPL with no
   per-package LICENSE/SPDX. Treat as AGPL. This is a provenance landmine if we ever network-expose.
3. **Queue naming trap:** `_addScrapeJobToBullMQ()` routes into NuQ, not BullMQ. Don't be fooled into
   thinking there's a lift-ready BullMQ scrape queue — there isn't.
4. **`map` depends on absent infra** (fire-engine search + GCS index). Must be rebuilt on sitemap +
   link discovery, not lifted.
5. **`executeTransformers()` is the coupling hotspot** — deterministic extraction is interleaved with
   GCS/LLM/search-index transformers. Requires careful pruning, not wholesale copy.
6. **`scrapeURL` control flow is exception-driven** (`AddFeatureError`/`RemoveFeatureError`/
   `PDFAntibotError` re-drive the retry loop). Preserve this; don't naively linearize it.
7. **`Meta` threads `teamId` + `costTracking`** through everything (incl. sentinel `teamId` values
   `"sitemap"`/`"robots-txt"` that change behavior). We stub these but must audit every `teamId ===`
   / `costTracking` branch so a stub doesn't silently change behavior.
8. **Go markdown via koffi FFI** loads a platform-specific `.dylib/.so/.dll`. Fine on our servers,
   annoying across dev machines. Default to Turndown; make Go md opt-in.
9. **Global singletons in `config.ts`** read env at import time. Lifting individual modules can trip
   eager env reads / side effects — expect to add a small config shim.
10. **SSRF coverage is uneven.** The *playwright service* guards SSRF; the *fetch engine* (undici)
    path needs its own SSRF/again-download-size guard on Hermes-supplied URLs. **Security TODO for the
    lift**, not something to inherit for free.

---

## 10. Proposed target module boundary

**Target service:** standalone Node/TS repo `hermes-crawler/` (separate from this reference clone),
AGPL-lifted code quarantined under `src/vendor/firecrawl/` with preserved NOTICE + this map as the
provenance record.

### Extract (lift) — the minimal engine set
```
scraper/scrapeURL/index.ts                     # scrapeURL, scrapeURLLoop, iter  ★
scraper/scrapeURL/engines/index.ts             # buildFallbackList, dispatcher
scraper/scrapeURL/engines/fetch/**             # HTTP engine (undici)
scraper/scrapeURL/engines/playwright/**        # render adapter (HTTP → service)
scraper/scrapeURL/engines/pdf/{index,pdfParse}.ts   # keep pdf-parse; stub external OCR
scraper/scrapeURL/engines/document/**          # Phase 2 (needs Rust) — or substitute
scraper/scrapeURL/engines/utils/{downloadFile,specialtyHandler}.ts
scraper/scrapeURL/lib/{removeUnwantedElements,extractMetadata,extractLinks,extractImages}.ts
scraper/scrapeURL/transformers/**              # PRUNE to deterministic set
scraper/scrapeURL/error.ts                     # error taxonomy → status enum
lib/html-to-markdown.ts (+client)              # Turndown tier
lib/{canonical-url,url-utils,validateUrl,robots-txt}.ts
scraper/WebScraper/{crawler,sitemap}.ts        # Phase 2 crawl
apps/playwright-service-ts/**                  # render service, light refactor
```

### Replace (do not lift)
| Firecrawl | Replace with |
|---|---|
| NuQ (`services/worker/nuq*`, `apps/nuq-postgres`) | **our BullMQ/Redis worker** |
| `lib/concurrency-limit.ts` (team ZSET) | simple per-domain + global concurrency on Redis |
| `lib/crawl-redis.ts` (team-coupled) | lean crawl state keyed by our jobId |
| `lib/gcs-pdf-cache.ts`, index/data-layer engines | local FS / Redis cache |
| `map-utils.ts` fast path | sitemap + link-discovery map |
| auth / billing / telemetry / webhooks | **thin no-op adapters** (see below) |

### Adapters (thin seams to decouple the AGPL core from the wrapper)
- **`logger`** — replace pino/Sentry sinks with a plain structured logger (no external ship).
- **`costTracking` stub** — satisfies the `CostTracking` interface, records nothing.
- **`identity` stub** — supplies `teamId="internal"`; preserves sentinel values where behavior depends.
- **`storage`** — `rawHtmlPath` + doc cache to local FS (later S3/MinIO), replacing GCS.
- **`billing`/`telemetry`/`index` no-ops** — satisfy call sites, do nothing.
- **`queue`** — BullMQ producer/consumer wrapping `scrapeURL()`; owns retries/rate-limit/DLQ.

### Reuse vs replace summary
- **Reuse ~as-is:** playwright service, fetch engine, HTML cleanup, metadata/links extraction,
  Turndown markdown, pdf-parse, error taxonomy, robots/sitemap/url-normalize libs, WebCrawler class.
- **Reuse pruned:** `executeTransformers` (deterministic subset), `scrapeURL` (stubbed Meta).
- **Replace:** entire queue/worker/persistence/auth/billing/telemetry stack + map fast path.

---

## Extraction plan (phased)

- **Phase 0 (this doc):** recon + boundary. **← awaiting your approval.**
- **Phase 1 (first vertical slice):** `scrape(url)` → clean markdown + the Hermes output object,
  **HTTP-first with Playwright fallback**, `docker compose up` (crawler + Redis + our worker +
  playwright service; **no Postgres**). Pure-JS (Turndown/Cheerio/pdf-parse). Prove on 3–5 real
  target URLs + 2 awkward JS pages. Smoke tests. Then review.
- **Phase 2:** crawl/map (WebCrawler + sitemap + link-discovery map), DOCX (build Rust addon or
  substitute), Rust extraction for parity, PDF hardening, per-domain rate limiting + proxy rotation.
- **Phase 3:** change detection (`getChanges`/`history`) via `contentHash` + adapted `deriveDiff`,
  scheduled recrawls, provenance store.

### Hermes output-object mapping (target `scrape()` result)
| Hermes field | Source |
|---|---|
| `sourceUrl` | request URL / `metadata.sourceURL` |
| `canonicalUrl` | `metadata.canonical` (fallback `ogUrl`) |
| `title` | `Document.title` / `metadata.title` |
| `cleanedMarkdown` | `Document.markdown` (Turndown tier) |
| `cleanedText` | derived (strip markdown) — **new** |
| `rawHtmlPath` | persist `Document.rawHtml` via storage adapter |
| `extractedLinks` | `Document.links` |
| `discoveredDocuments` | links filtered by doc ext (pdf/docx/…) — **new** |
| `contentHash` | sha256 of cleanedMarkdown (+rawHtml) — **new** |
| `extractionMethod` | winning engine id (fetch/playwright/pdf/document) |
| `rendered` | `engine === "playwright"` |
| `crawlTimestamp` | now |
| `status` | mapped from scrape result / `error.ts` |
| `error` | classified from `error.ts` |
| `provenance` | {sourceUrl, engine, statusCode, proxyUsed, timestamp} |
| `metadata` | `Document.metadata` |
| `pdfStatus` | enum from §4 table |

---

## License register (AGPL handling)

- **Lifted AGPL-3.0** (root license governs; ignore ISC `package.json` fields):
  everything under `apps/api/src/**` we extract, `apps/playwright-service-ts/**`, `apps/api/native/**`,
  `apps/api/sharedLibs/**`, `apps/go-html-to-md-service/**`.
- **MIT:** SDKs (not lifted).
- **Handling:** quarantine lifted AGPL under `src/vendor/firecrawl/`; keep upstream `LICENSE` +
  a `NOTICE` naming the source commit `183d750`; annotate each lifted module with origin path; this
  `ARCHITECTURE_MAP.md` is the provenance record. Internal-use-only today; if ever network-exposed to
  external users, AGPL §13 (network use) triggers a source offer — architecture already keeps AGPL code
  isolated so that obligation is scoped, not viral across the whole Hermes stack. (Not legal advice.)

---

## STOP — open decisions for your approval (before any code moves)

1. **Boundary sign-off:** approve the "lift engine + replace queue" boundary in §6/§10?
2. **Rust in Phase 1?** I recommend **no** (JS-only: Turndown/Cheerio/pdf-parse), Rust in Phase 2 for
   parity + DOCX. OK?
3. **Queue choice:** BullMQ/Redis for our worker (vs plain Redis lists / other)? I recommend BullMQ.
4. **Repo shape:** new standalone repo `hermes-crawler/` with AGPL code under `src/vendor/firecrawl/`
   — or lifted-and-refactored in place (loses clean provenance)? I recommend the quarantined vendor dir.
5. **DOCX in Phase 1?** Recommend defer to Phase 2 (needs Rust or `mammoth`).
6. **Search/map:** confirm Hermes supplies target URLs/domains, so we **drop web-search** and build
   `map` on sitemap + link discovery only?

On approval I'll execute Phase 1 (the `scrape(url)` vertical slice) with smoke tests, and nothing before it.
```
