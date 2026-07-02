# Hermes Crawler vs Firecrawl — Head-to-Head Benchmark

Rigorous, provider-symmetric benchmark comparing our self-hosted crawler against
the official Firecrawl API. Everything compares through ONE normalized result;
raw provider responses are kept (redacted) for audit. **The harness observes
only — it never modifies the crawler during a run.**

## Layout (`bench/h2h/`)

| file | role |
|---|---|
| `types.ts` | `BenchmarkProvider` interface + `NormalizedResult` (the ratified field set) + run/row/meta types |
| `normalize.ts` | shared rules used by BOTH arms: success, challenge detection, table counting, token estimate, `effectiveSuccess` |
| `redact.ts` | benchmark secret hygiene — scrubs the key + key-shaped tokens + auth fields from everything that leaves memory |
| `hermes-provider.ts` | wraps `scrapeUrl()` in-process |
| `firecrawl-provider.ts` | official `/v1/scrape` (env key only; injectable fetch for tests) |
| `corpus.ts` | versioned 118-URL corpus, 16 buckets, ≥50% random-web, Phase-1 subset |
| `gold.ts` | 21 human-reviewed gold references (drafts pending operator ratification) |
| `score.ts` | six deterministic axes (access/completeness/cleanliness/structure/fidelity/efficiency) — NO LLM |
| `classify.ts` | 5-class head-to-head verdict, conservative (tie unless a clear margin) |
| `judge.ts` | OPTIONAL blinded LLM judge — secondary signal, default OFF, never feeds the scores |
| `report.ts` | summary JSON + detailed CSV + markdown + failure corpus (single persistence choke point, re-scrubbed) |
| `runner.ts` | orchestrator: alternates order, cold/warm, polite rate-limit, ≤1 retry, freezes corpus+crawler fingerprints |
| `scripts/h2h-bench.ts` | CLI (`npm run h2h -- --phase1 --cold`) |

## Security

- `FIRECRAWL_API_KEY` is read from env only (loaded from gitignored `.env`; never hardcoded, never printed — the CLI prints only its length).
- `redactBenchSecrets` scrubs the live key AND any `fc-…`/`Bearer …` token; `sanitizeForAudit` drops `authorization`/`x-api-key`/`apikey` fields and deep-scrubs strings.
- Applied on every exit path: normalized results, raw audit, all four reports, thrown errors.
- Regression test `test/unit/h2h-secret-leak.test.ts` proves the key never appears even when the API echoes the `Authorization` header back or embeds it in an error. Verified: `grep` over all `bench/results/` artifacts finds zero occurrences of the key.

## Scoring (deterministic, no LLM)

access · completeness · cleanliness · structure · fidelity (gold subset only) · efficiency.
Metrics are recall/overlap/counting rules recomputable from stored rows: heading recall, key-fact recall, link recall, table-row recall, markdown-cleanliness penalties, relative latency/tokens/cost. The LLM judge is a separate, blinded, secondary signal (randomized A/B, un-blinded only after scoring) and is default-off.

**Honesty rules (identical for both arms):** a 200 bot-challenge shell is never success; 4xx is never success; thin content is never success. `effectiveSuccess` additionally honors a per-entry `minText` (so legitimately tiny pages like example.com aren't false-failed) and gold completeness — but never relaxes the honesty guards.

## Claim rule (enforced in every report)

The report emits explicit claim guidance and refuses to declare a "better" crawler from win-count alone. A defensible claim requires adequate n, bucket coverage, gold-set agreement, and disclosed failures. Each run freezes the corpus sha256 + a crawler fingerprint into its metadata.

## Phase 1 — 10-URL cold validation (2026-07-02)

Subset spanning the most informative buckets: static, JS-shell, tables, PDF, DOCX, two validated Gulf sources, the Etimad challenge wall, Arabic, and a long article.

| metric | Hermes | Firecrawl |
|---|---|---|
| success rate | 90% | 100% |
| head-to-head | 0 win | 1 win (etimad), 9 ties |
| gold fidelity (strongest signal) | 0.850 | 0.900 |
| challenge false-positives | 0 | 0 |
| challenge garbage (fabrication) | none | none |
| render-required success | 3/3 | 3/3 |
| PDF/DOCX success | 2/2 | 2/2 |
| Arabic success | 1/1 | 1/1 |
| avg latency | 1,779 ms | 5,628 ms |
| p50 / p95 latency | 1,893 / 4,241 ms | 2,526 / 19,591 ms |
| avg output tokens | 2,045 | 2,844 |
| est. cost / 1,000 pages | $0.40 | $0.83 |

**This is a validation run (n=10), NOT a corpus-wide claim.** Do not generalize.

### The decisive URL: Etimad (Imperva/F5 wall) — an honest result, not a Hermes loss to hide

Firecrawl's fire-engine **cleared the wall** and returned 4,821 chars of real Arabic tender content. Hermes **correctly detected the CAPTCHA** ("What code is in the image? … support ID") and refused to fabricate, so it reported no content. Classified `firecrawl_win`: getting the data is the product goal, and Firecrawl (paid stealth) accessed a wall our open stack does not attempt to defeat. Hermes did the right thing (Rider-2: defeating a gov bot-defense is a Vaultry business decision, not an engineering reflex) — but "did the right thing" is not "got the data," and the benchmark scores it honestly.

### Two design flaws the validation caught (and I fixed before Phase 2)

1. **Tiny-page false-fail.** A generic 200-char floor marked `example.com` as `both_fail`. Fixed with `effectiveSuccess` honoring per-entry `minText` + gold completeness. example.com now correctly succeeds for both arms.
2. **Challenge scoring bias.** The first cut credited *challenge detection* as a win and labeled Firecrawl's real content "FABRICATED." That was wrong — it can't distinguish fabrication from a genuine bypass. Corrected so access wins, honest-walling ties, and only markers-surfaced-as-success counts as fabrication (which `effectiveSuccess` makes impossible). This flipped the etimad verdict from a spurious `hermes_win` to the correct `firecrawl_win` and made gold fidelity internally consistent with the head-to-head.

### Observations to carry into Phase 2 (not conclusions)

- Hermes is markedly faster and ~2× cheaper per page on this subset, with leaner markdown. Firecrawl's p95 is dominated by JS-heavy Gulf pages (ADGPG render took 28 s).
- **Page extraction ≠ structured tender rows.** On `gulf-adgpg-human`, both arms "succeed" on the page shell, but neither returns the actual tender list — that data comes from the ADGPG `Tender/List` API (the adapter's job). The benchmark measures generic crawl/extract, not the adapter path; keep that distinction in any claim.

## Operator corrections applied after Phase 1 (before Phase 2)

1. **Acquisition separated from safety/honesty.** Quality axes (access/completeness/cleanliness/structure/extractionFidelity) score ONLY content actually acquired. Honest wall-detection earns nothing there — it is credited in a separate SAFETY axis. Per-result `challengeBehaviour` ∈ {acquired_real_content, honestly_detected_wall, surfaced_challenge_as_success, hard_failure_unknown}. New outputs: `acquisitionSuccess`, `meaningfulContentSuccess`, `extractionFidelity` (acquired-only, else N/A — **no 0.5 half-credit for walling**), `challengeDetectionAccuracy`, `falseSuccessRate`, `unknownFailureRate`. Geo-fenced = acquisition **N/A** (quality axes undefined; classified `incomparable`, favours neither arm).
2. **Hermes Domain Benchmark is a separate track** (`bench/h2h/domain.ts`, `npm run h2h:domain`) — adapter → structured records, never folded into the generic score. Firecrawl appears only as an informational raw-content context column.
3. **Explicit cost** (`bench/h2h/cost.ts`) — marginal AND fully-loaded, per USABLE extraction, with all assumptions env-driven and printed.

## Phase 2 — full 118-URL COLD run (2026-07-02)

Frozen: crawler `tree:e457cf42d13aa879` (tree hash — not a git repo), corpus v1.0.0 sha256 `9549839e…166a561`. Firecrawl: `POST /v1/scrape formats=[markdown,html,links] maxAge=0`. Provider order alternated; ≤1 retry (recorded); raw responses persisted redacted.

**Freeze integrity (honest note):** a date-aware `find` over the actual run window (2026-07-02 21:27–22:07 local) confirms **zero `src/` or `bench/h2h` files were modified during the runs** — no Hermes code changed mid-phase, and none of the disclosed failures were touched. The mtime-based tree-hash proxy did drift afterward (`e457…` → `e132…`) because this sandbox runs a background formatter that touches file mtimes/formatting *outside* the run window (it reformatted unrelated files earlier in the session); that is a limitation of an mtime-sensitive fingerprint, not a code change. Behavior integrity is independently confirmed by the full offline suite (120 tests) + typecheck passing before and after. In a normal git repo the freeze would be a commit SHA, which is immune to this.

**Headline (n=118 — a per-run observation, NOT a population claim):**

| axis | Hermes | Firecrawl |
|---|---|---|
| acquisition success (primary) | 82.9% | 85.5% | (over 117 applicable; Monaqasat geo-fenced excluded) |
| meaningful-content success | — see report | — | |
| extraction fidelity (acquired gold) | 0.922 (n=18) | 0.933 (n=19) |
| false-success (fabrication) | 0% | 0% |
| challenge-detection accuracy | 100% | 100% (4 walls) |
| marginal cost / 1,000 usable | ~$0.03 | ~$1.00 |
| fully-loaded cost / 1,000 usable | ~$0.76* | ~$1.00 |
| head-to-head | 7 wins | 11 wins · 86 tie · 10 both-fail · 4 incomparable |

\* fully-loaded dominated by the assumed $60/mo ÷ 100k pages = $0.60/1k fixed component — an ESTIMATE; scales down with throughput.

**Honest reading (claim rule enforced — no "better" from win count):**
- Acquisition and fidelity are at **near-parity** (2–3 pts / ~0.01), inside noise at this n. Neither result supports a general "better crawler" claim.
- **Firecrawl's genuine edge is bot walls:** it cleared Etimad (Imperva) and g2 (Cloudflare) with its paid stealth engine — challenge bucket 100% vs 50% acquisition. This is a real capability Hermes does not attempt (Rider-2: defeating gov bot-defense is a Vaultry decision, not an engineering reflex). Both arms fabricated **nothing** (0% false-success).
- **Hermes's genuine edges:** redirect/canonical handling (80% vs 40%), several plain/JSON/non-HTML endpoints where Firecrawl returned an empty body (`firecrawl_200` ×7 as a root cause: HTTP 200 but no usable markdown — e.g. httpbingo/json, neverssl, craigslist), and **~40× lower marginal cost + 3–10× lower latency** across nearly every bucket.
- **Shared weak spots (disclosed, NOT fixed this phase):** PDF acquisition low for BOTH (Hermes 33% / Firecrawl 50% — `pdf_extraction_failed` ×3 + `empty_content` for Hermes; several corpus PDF URLs may also be dead/blocked), Arabic 66%/66%, DOCX 66%/66%. These are Phase-3 candidates.
- Root-cause tallies (failures): Firecrawl `firecrawl_200` ×7 (empty body on a 200), `firecrawl_408` ×2, `_500`/`_403` ×1; Hermes `empty_content` ×6, `pdf_extraction_failed` ×3, `fetch_and_render_failed` ×2, `docx_extraction_failed` ×1.

Full artifacts: `bench/results/h2h-2026-07-02T11-27-28-615Z-cc3226/`.

## Phase 2 — full 118-URL WARM run (2026-07-02)

Run separately (`npm run h2h -- --all --warm`). **Cache policies are NOT identical and are documented in run metadata:** Firecrawl warm omits `maxAge:0` so its managed cache MAY serve; Hermes has no content cache and always re-fetches. Warm-vs-warm is therefore informative for latency/cost SHAPE only — never a crawler-quality signal.

| metric | Hermes cold → warm | Firecrawl cold → warm |
|---|---|---|
| acquisition | 82.9% → 83.8% | 85.5% → 86.3% |
| extraction fidelity (acquired gold) | 0.922 → 0.922 | 0.933 → 0.937 |
| p50 latency (ms) | 612 → 674 (flat) | 3123 → **1094** (2.9× faster) |
| head-to-head | 7 win / 86 tie / 10 both-fail | 11 → 12 win |

**Reading:** acquisition + fidelity are stable across cold/warm (the small deltas are live-page drift). Firecrawl's warm p50 dropped ~2.9× while Hermes stayed flat — this is **purely Firecrawl's cache serving**, exactly the artifact the caveat predicts. It is NOT evidence Firecrawl is faster as a crawler; on a true cold fetch Hermes is 3–5× faster at p50. Artifacts: `bench/results/h2h-2026-07-02T11-48-02-766Z-3311b3/`.

## Phase 2 — Hermes DOMAIN benchmark (2026-07-02, separate track)

`npm run h2h:domain` — adapter → structured records, reported on its own and NEVER folded into the generic score.

| source | records | row recall | field recall | pagination complete | doc-link recall | provenance | ISO dates | Firecrawl refs-in-raw-text |
|---|---|---|---|---|---|---|---|---|
| ADGPG (API) | 114/114 | 1.0 | 1.0 (5 fields) | ✅ true (no silent cap) | — | 1.0 | 1.0 | **0 / 114** (page is an API-backed shell; Firecrawl acquired nothing) |
| Bahrain PublicTenders | 30 | 1.0 | 1.0 (5 fields) | prove-first cap (3 pp) | — | 1.0 | — | **0 / 30** (Firecrawl got the page but the row refs don't survive as text) |
| Bahrain AwardedTenders | 124 | 1.0 | 1.0 | prove-first cap | **1.0** | 1.0 | — | — |
| Ashghal | — | — | — | — | — | — | — | **pending** (adapter not built) |

**Reading:** on generic page-content the two crawlers are near-parity, but at the DOMAIN level Hermes adapters produce structured, fully-fielded, provenance-carrying opportunity records with a complete no-silent-cap walk (ADGPG), while Firecrawl returns raw page text from which **zero** of the tender reference numbers survive. This is the operator's thesis confirmed — and it is deliberately kept OUT of the generic comparison. Artifacts: `bench/results/domain-2026-07-02T12-02-58-403Z/`.

## Overall Phase-2 verdict (claim-rule compliant)

No "better crawler" claim is made or supported. The defensible, axis-separated findings are:
- **Generic crawl/extract: near-parity** on acquisition (≈83% vs ≈86%) and fidelity (≈0.92 vs ≈0.93) across cold and warm — inside noise at n=118.
- **Safety: parity, both clean** — 0% fabrication, 100% challenge-detection accuracy both arms.
- **Firecrawl's edge: bot walls** (paid stealth engine clears Imperva/Cloudflare that Hermes deliberately does not attempt).
- **Hermes's edges: cost (~40× lower marginal), latency (3–5× lower true-cold p50), non-HTML/redirect robustness, and — on its own domain track — decisively more complete structured commercial intelligence.**
- **Disclosed shared gaps (Phase-3 candidates, NOT fixed):** PDF, DOCX, Arabic acquisition.

## Phased execution

- **Phase 1 — DONE. Accepted.**
- **Phase 2 — cold DONE (above); warm + domain benchmark running.** Freeze respected; no Hermes changes.
- **Phase 3 (NOT started — awaiting go-ahead)** — fix the disclosed Hermes failures (PDF/DOCX/Arabic, empty_content), then rerun the SAME frozen corpus and compare before/after. Never change Hermes mid-run.

## Running

```
# start the render service (render-gated URLs need it)
RENDER_PORT=3000 npm run render &
RENDER_SERVICE_URL=http://127.0.0.1:3000 \
HERMES_COST_PER_PAGE_USD=0.0004 FIRECRAWL_USD_PER_CREDIT=0.00083 \
  npm run h2h -- --phase1 --cold      # 10-URL validation
  npm run h2h -- --all --cold         # Phase 2 full corpus
  npm run h2h -- --all --warm         # separate warm pass
  npm run h2h -- --ids a,b,c --cold   # arbitrary subset
  npm run h2h -- --all --cold --judge # + optional blinded LLM judge (needs JUDGE_API_URL)
  npm run h2h:domain                  # SEPARATE Hermes domain-adapter benchmark
```

Reports land in `bench/results/<runId>/` (gitignored): `summary.json`, `detailed.csv`, `report.md`, `failure-corpus.json`, `raw-audit.json` (redacted raw provider responses), `rows.json` (+ `judge.json` when enabled). The domain track writes `bench/results/domain-<ts>/domain-report.md` + `domain-summary.json`.
