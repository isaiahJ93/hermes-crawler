# Cost controls — a CORE crawler feature

Cost control is part of the product, not ops. The commercial case (cheaper than
Firecrawl SaaS) lives or dies here. The levers, and how each is guarded:

## The levers (cheapest path by default; escalate only on evidence)
| Lever | Mechanism | Guard |
|---|---|---|
| **HTTP-first** | Cheap `undici` fetch by default; browser only when needed | `assessHtmlSufficiency` gate + smoke escalation tests |
| **Content-quality escalation** | Render only on empty/JS-shell/thin (not blindly) | `test/smoke/scrape.smoke.test.ts` |
| **Asset blocking** | Render service blocks images/media/fonts + ad/analytics/tracker domains by default | **`test/smoke/asset-block.smoke.test.ts` — bytes ON < 0.75× OFF.** Measured **70%** reduction on a media-heavy page. bytesTransferred = the proxy bill. |
| **Proxy escalation ladder** | `none → datacenter → residential`, only on a block signal; residential never default | `src/proxy/ladder.ts`; thresholds config-driven (see below) |
| **Meaningful-diff before reprocess** | SimHash + noise-normalize; boilerplate ≠ `changed` | `test/unit/normalize.test.ts` + **`same` emits NO reprocess event** (`test/integration/changes.test.ts`) |
| **Cleaned-output-only payload** | `rawHtmlPath` is a stored path; raw HTML never inline | **`test/integration/payload-invariants.test.ts`** |
| **Per-page diagnostics** | `bytesTransferred`, fetch/render/proxy mode, retries, sizes → Postgres `page_diagnostics` | `diagnosticsRollup()` for cost rollup |

## Invariants (so cost control can't silently break)
1. **A Hermes payload never contains raw HTML** — only cleaned markdown/text +
   `rawHtmlPath`. Raw lives on disk. (`payload-invariants.test.ts`)
2. **A `same` verdict emits no reprocess event** — no `change_events` row on
   unchanged/boilerplate-only content, so Hermes doesn't re-run LLM work for free.
   (`changes.test.ts`)

## Proxy escalation — thresholds are config-driven, tuned on the real host
The ladder + trigger interface are built and sandbox-tested (default `none`, no-op
without configured proxies). The **thresholds are intentionally not hardcoded**:
- `PROXY_BLOCK_STATUS_CODES` (default `403,429,503`)
- `PROXY_BLOCK_MARKERS` (WAF/challenge body markers)
- `PROXY_ESCALATION_ENABLED`, `PROXY_DATACENTER_*`, `PROXY_RESIDENTIAL_*`

**UNRUN here** (no real proxies / WAF). Tune on the trip:
```
PROXY_SERVER=… PROXY_USERNAME=… PROXY_PASSWORD=… \
PROXY_PROOF_TARGET="https://a-waf-target.example/" \
RENDER_SERVICE_URL=http://127.0.0.1:3000 \
npx tsx scripts/proxy-proof.ts "$PROXY_PROOF_TARGET" 20
```
Watch which status codes / markers a real WAF returns, set `PROXY_BLOCK_*`
accordingly, and confirm escalation `none→datacenter→residential` fires only when
warranted (residential rarely). See `docs/REAL_HOST_VERIFICATION.md`.

## Decodo residential provider (first paid residential rung)
Behind a provider-agnostic `ProxyProvider` interface (`src/proxy/provider.ts`) so
Bright Data / IPRoyal / Oxylabs slot in with no crawler-logic change. Decodo
(`src/proxy/decodo.ts`) works for both HTTP fetch (undici) and Playwright render.
- **Default stays no-proxy.** Decodo is used only on explicit mode
  (`proxyMode: "decodo_residential"`) or policy escalation (ladder reaches it after
  the datacenter placeholder). Residential is never the default.
- **Budget guard (mandatory).** A per-provider running byte counter vs
  `DECODO_BUDGET_MB` (default 100 = the trial), seeded cumulatively from
  `page_diagnostics` so it survives restarts. Checked **before** issuing a request:
  once the ceiling is hit, the crawler returns `proxy_budget_exhausted` and does not
  spend. `DECODO_BUDGET_MB=0` is a kill switch.
- **Low-bandwidth by default on Decodo** — reuses the same asset-block path
  (images/media/fonts/trackers), so paid bandwidth is minimized. The budget guard
  is the hard stop; low-bandwidth reduces the spend rate.
- **Credential masking (env-only creds).** host/port come from config, never from a
  `user:pass@host` URL (which is never built). Proxy creds are scrubbed from any
  error/stack/diagnostic on the **failure path** — asserted with a deliberately
  broken-auth request for both undici fetch and Playwright render
  (`test/smoke/decodo-masking.smoke.test.ts`).
- **Diagnostics.** `page_diagnostics` gains `proxy_provider`, `proxy_host`,
  `proxy_port`, `proxy_country`, `block_reason`, `estimated_proxy_cost_usd`
  (= bytes × `DECODO_USD_PER_GB`) — feeds the benchmark proxy-arm cost/page.
- **Connectivity CLI.** `npm run decodo:check` — one low-bandwidth request to
  `ip.decodo.com/json`; reports exit IP, country, bytes, estimated cost. Fails loud
  if unconfigured or over budget. **UNRUN here (no creds); real-host only.**

## The economic read (benchmark)
`npm run bench:compare` reports, per leg: usable-rate, quality, table fidelity,
**tokens/page** (Hermes LLM cost), **escalation rates** (% render, % proxy, %
residential), avg **bytesTransferred**, and cost/page (ours = amortized infra;
Firecrawl = credits × $/credit). Escalation-rate × volume × recrawl-interval = the
monthly bill — that's what makes the head-to-head answer the *economic* question,
not just quality.
