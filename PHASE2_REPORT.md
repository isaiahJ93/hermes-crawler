# Phase 2 report — gate closure + crawl/map, rate limiting, change detection

**Status: buffer-corruption GATE closed; Phase-2a (crawl/map + per-domain rate
limiting + change detection) COMPLETE and proven. Phase-2b (Rust extraction
parity + DOCX) scoped, not yet built — awaiting go-ahead.**

## Gate — buffer-corruption fix proven dead (your 3 conditions)

1. **Per-chunk copy, before the next `await`.** `readBodyCapped`
   (`src/scrape/engines/fetch.ts`) now copies each chunk into owned memory
   *inside the read loop* via `Buffer.alloc(n).set(view)` — an explicit,
   pool-independent copy — **before** issuing the next `reader.read()`. The old
   end-of-loop `concat`+copy (which would have copied already-corrupted bytes) is
   gone.
2. **Single choke point confirmed.** Every fetched body (HTML *and* documents)
   flows through `rawFetch` → `readBodyCapped`. The only other body read in `src/`
   is `render.ts`'s `fetch()`+`res.json()`, which is the trusted render-service
   response (Playwright-produced), not an undici-streamed page body. Verified by
   grep over `src/`.
3. **Self-validating regression test** (`test/unit/fetch-body.test.ts`): an
   adversarial stream hands out views into one buffer that is overwritten every
   pull. The correct reader stays byte-exact; a deliberately-buggy "hold the view"
   reader is asserted to be **corrupted by the same stream** (so the test bites).
   Plus `test/integration/fetch-concurrency.test.ts`: **96 concurrent real-undici
   fetches** (32 × 3 rounds) of a 3 MB blob, every response byte-exact vs a
   known-good sha256. Both green.

## Phase-2a — what shipped (pure-TS, vendor/first-party split intact)

- **`src/discovery/urlScope.ts`** — URL normalization, dedupe keys, in-scope
  filtering (domain / optional subdomains / include+exclude paths).
- **`src/discovery/robots.ts`** — robots.txt fetch+parse (robots-parser), cached
  per-origin; allow/deny, crawl-delay, sitemap discovery. Fetches via the
  SSRF-guarded `rawFetch`.
- **`src/discovery/sitemap.ts`** — sitemap.xml / sitemap-index parsing (xml2js),
  gzip-aware, bounded recursion (≤25 sitemaps, ≤5000 URLs).
- **`src/discovery/map.ts` → `mapDomain()`** — enumerate in-scope URLs from
  robots-declared + conventional sitemaps **and** shallow seed-page link
  discovery (self-hosted map has no fire-engine/index, per ARCHITECTURE_MAP §3).
- **`src/ratelimit/domainLimiter.ts`** — per-host minimum-interval limiter,
  serialized per host, honouring robots crawl-delay. In-memory (single-process);
  Redis-backed multi-worker limiter is Phase-2b.
- **`src/crawl/crawl.ts` → `crawlDomain()`** — sitemap-seeded BFS bounded to the
  seed domain (your seeding model): robots-checked, rate-limited, deduped,
  depth+page capped, change-tracked. Returns pages + stats.
- **Change detection** — `src/changes/store.ts` (persistent, dedupe-keyed,
  serialized writes) + `src/changes/detect.ts` (`recordAndDiff` →
  `new|same|changed` via `contentHash`; `getChanges`/`getHistory`). Wired into
  crawl; annotates each `ScrapeResult`.

### API additions (`src/api/server.ts`)
| Method | Path | Purpose |
|---|---|---|
| POST | `/map` | `{ url, ...MapOptions }` → discovered in-scope URLs (sync) |
| POST | `/crawl` | `{ url, ...CrawlOptions }` → `{ jobId }` (async on crawl queue) |
| GET | `/crawl/status/:jobId` | crawl state + stats + pageCount (`?full=1` for pages) |
| GET | `/changes?url=` | stored change record for a source |
| GET | `/history?url=` | content-hash history for a source |

Queue: added `hermes-crawl` BullMQ queue + `crawlWorker` (concurrency 2, no
auto-retry of whole crawls).

## Proven
- `typecheck` clean; **40 tests / 10 files green** (unit + integration + smoke).
- New tests: `urlScope` (8), `changes` (3), buffer regression (5) + concurrency
  (1), crawl/map smoke (2).
- **Live proof** (`scripts/proof-crawl.ts` on books.toscrape.com): map found 30
  in-scope URLs (link discovery; site has no sitemap); crawl scraped 8/8 via
  fetch, discovered 144 in-scope links, per-domain throttled; crawl #1 → all
  `new`, crawl #2 → all `same` (change detection working); record persisted.

## Non-blocking items you flagged — handled
- Dead `demo.realworld.io` removed from the probe fixture.
- `tenders.gov.au` render-bypass reworded as a one-off, NOT reliability-proven.
- pdfjs-dist Node edges + `docker compose up` on a Docker host: still open, tracked
  for Phase-2b hardening (Docker isn't installed on this host).

## Phase-2 second pass (2026-07-01) — persistence, meaningful-diff, DOCX, benchmark

Delivered on operator direction (two-legs standard: better-for-Hermes **and**
competitive general-purpose crawler):

- **System of record = Postgres (not a JSON file / not Redis).** `src/db/pg.ts`
  (`crawl_sources`, `change_events`, auto-migrated). The old local JSON change
  store is gone. Redis stays for queue/locks/cache/rate-limiting only. Compose +
  `.env.example` updated. Change-detection integration tests run against Postgres
  (skip loudly if no DB).
- **Meaningful-diff change detection** (`src/changes/normalize.ts`) — not a raw
  content-hash floor: noise normalization (dates/times/counters/footer years/long
  numbers) + a 64-bit **SimHash** with a Hamming threshold. Verdict: normalized-hash
  equal → `same`; SimHash within threshold → `same` (a few tokens / reordered
  lists); else `changed`. **Boilerplate-only-change test asserts `same`** (unit,
  DB-free) + full flow against Postgres. This is what keeps false-positive
  `changed` (→ wasted Hermes reprocessing) down at monitoring volume.
- **DOCX via mammoth** (`src/scrape/engines/docx.ts`) — `.docx` → HTML → our
  markdown path, `documentStatus = text_extracted` (renamed from `pdfStatus`;
  shared taxonomy across formats). Legacy `.doc/.xls/.ppt/.odt` stay `unsupported`
  (raw retained). Proven on a real 1.3 MB .docx.
- **Benchmark corpus + runner** (`bench/corpus.ts`, `scripts/bench.ts`) — two legs
  (hermes-target + broad-web stress), records extraction signals, flags
  failure-mode candidates. Baseline: 12/13 ok; 1 captured (`wikipedia-tables`).
  See `docs/BENCHMARK.md`.
- **47 tests / 12 files green.**

## Deferred / real-host (per direction)
- **Rust napi port: NOT built.** Per direction, only revisit if benchmark evidence
  shows the JS path is materially worse than Firecrawl. cargo/rustc 1.93 is on the
  host if/when justified. (Vendor quarantine + SHA-pinned NOTICE discipline stays.)
- **Redis-backed multi-worker rate limiter** — the per-domain limiter is currently
  in-process; multi-worker coordination via Redis is still pending (was on the
  earlier list, not in the latest 5; flag for confirmation).
- **Real-host verification** (`docs/REAL_HOST_VERIFICATION.md`): `docker compose up`
  shakedown, proxy/WAF reliability proof (`scripts/proxy-proof.ts`), and Firecrawl
  head-to-head — all built and ready, blocked only by this environment (no Docker
  runtime, no real proxies, no Firecrawl endpoint).
