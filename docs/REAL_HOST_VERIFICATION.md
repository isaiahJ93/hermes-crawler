# Real-host verification — decision-grade, one-command

Three checks require a host this sandbox does not provide (no container runtime,
no real egress proxies, no Firecrawl endpoint). They are **built, wired, and
fail-loud** — never simulated. Run them where the host + proxies + Firecrawl key +
the operator's real corpus live.

## One command
```bash
PROXY_SERVER=... PROXY_USERNAME=... PROXY_PASSWORD=... \
FIRECRAWL_API_KEY=fc-... FIRECRAWL_USD_PER_CREDIT=0.00083 \
HERMES_COST_PER_PAGE_USD=0.0004 \
PROXY_PROOF_TARGET="https://a-waf-protected-target.example/" \
npm run realhost
```
Runs, in order: proxy/WAF proof → `docker compose up` shakedown → bench vs cloud
Firecrawl. Bails loudly if any prerequisite (proxies, Firecrawl key, docker,
`bench/hermes-corpus.json`) is missing.

## The three, individually

### 1. Proxy + bot/WAF reliability — `scripts/proxy-proof.ts`
Biggest unretired risk; independent of the benchmark. A single lucky headless
pass (the one-off tenders.gov.au 403 bypass) proves nothing.
```bash
npm run render &   # render up so escalation also routes through the proxy
PROXY_SERVER=... PROXY_USERNAME=... PROXY_PASSWORD=... \
RENDER_SERVICE_URL=http://127.0.0.1:3000 \
npx tsx scripts/proxy-proof.ts "https://target.example/" 20
```
**Pass:** ≥90% non-blocked over ≥20 sequential hits, block rate **not rising**
across the run (i.e. not getting progressively banned).
**Also tune the escalation thresholds here** (they are config-driven, not hardcoded):
observe which status codes / body markers the real WAF returns and set
`PROXY_BLOCK_STATUS_CODES` / `PROXY_BLOCK_MARKERS`; confirm the ladder escalates
`none→datacenter→residential` only when warranted (residential rarely). Configure
`PROXY_DATACENTER_*` / `PROXY_RESIDENTIAL_*`.
**Status here: UNRUN — no real proxies. Proxy-threshold tuning UNRUN.**

### 2. `docker compose up` full-stack shakedown
```bash
docker compose up --build     # redis + postgres + render + api + worker
curl -s localhost:3010/health
curl -s localhost:3010/scrape -H 'content-type: application/json' -d '{"url":"https://example.com"}'
```
**Pass:** all 5 services healthy; `/scrape`, `/crawl`→`/crawl/status`, `/changes`
work inside the compose network; Postgres schema auto-creates.
**Status here: UNRUN — no docker/podman/nerdctl on the host.**

### 3. Head-to-head vs CLOUD Firecrawl — `scripts/bench-compare.ts` (THE number)
Compares Hermes vs the **paid** Firecrawl product (fire-engine + managed proxies)
over `bench/corpus.ts`, same URLs, **identical usable-content criterion**, same
quality + table-fidelity signals, plus **cost/page**.
```bash
npm run render &
FIRECRAWL_API_KEY=fc-... FIRECRAWL_API_URL=https://api.firecrawl.dev \
FIRECRAWL_USD_PER_CREDIT=0.00083 FIRECRAWL_CREDITS_PER_PAGE=1 \
HERMES_COST_PER_PAGE_USD=0.0004 \
RENDER_SERVICE_URL=http://127.0.0.1:3000 \
npm run bench:compare            # or: npm run bench:compare hermes
```
- **Cost model:** ours = `HERMES_COST_PER_PAGE_USD` (amortized infra you set);
  Firecrawl = `creditsUsed × FIRECRAWL_USD_PER_CREDIT`.
- **Fails loudly** without `FIRECRAWL_API_KEY` (verified: exit 1 + message).
- **Pass:** Hermes ≥ Firecrawl on usable-rate + avg quality per leg; losses get
  captured back into `bench/corpus.ts` and retired.
**Status here: UNRUN — no Firecrawl endpoint/key.**

## Decodo residential proxy (low-bandwidth, trial = 100 MB)
Built and sandbox-proven where possible (masking on the broken-auth failure path,
budget guard, not-configured guard). The LIVE paths need the trial creds and hit
the 100 MB cap — keep bytes minimal. **Do NOT run across the benchmark or against
WAF targets yet** (next step, after review).

```bash
# 1) connectivity CLI — one request to ip.decodo.com/json (exit IP, country, bytes, cost)
DECODO_PROXY_HOST=… DECODO_PROXY_PORT=… DECODO_PROXY_USERNAME=… DECODO_PROXY_PASSWORD=… \
DECODO_USD_PER_GB=… npm run decodo:check

# 2) live low-bandwidth smoke (HTTP fetch + Playwright render through Decodo)
npm run render &
DECODO_LIVE=1 DECODO_PROXY_HOST=… DECODO_PROXY_PORT=… DECODO_PROXY_USERNAME=… \
DECODO_PROXY_PASSWORD=… RENDER_SERVICE_URL=http://127.0.0.1:3000 \
npm run test:smoke
```
**Pass:** both return a proxy exit IP + Decodo location metadata; budget counter
increments; nothing leaks creds. **Status here: UNRUN — no Decodo creds.**

## Corpus status
- **Broad leg** (general-web stress) is fixed and runnable locally
  (`npm run bench broad`) for ceiling-finding.
- **Use-case (hermes) leg is HELD** pending the operator's real seed list. Drop it
  at `bench/hermes-corpus.json` (shape in `bench/hermes-corpus.example.json`).
  Until then `bench:compare` warns the use-case number is not decision-grade and a
  `hermes`-only run exits.

## Held (bundle with the docker/multi-worker shakedown)
- **Redis-backed multi-worker rate limiter** — the per-domain limiter is currently
  in-process; multi-worker coordination can only be truly tested with the multi-
  worker stack up, so it's held to run alongside step 2.
