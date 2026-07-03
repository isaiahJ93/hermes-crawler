# Phase 4 Track 3 — managed-wall corpus + baseline (native measured; FC-comparison blocked)

**Separate track** from the ordinary-web benchmark. Frozen: code `9c00f10`; wall
corpus `wall-corpus.ts` v0.1.0 (50 candidates). Probe + native results:
`bench/results/wall-probe-2026-07-03T03-39-28-953Z/`.

Scope: PUBLIC, non-authenticated targets only. No evasion — measures acquisition
of public pages via standards-compliant browser/session/official-route methods.

## Step 5 — wall corpus built (7 vendors confirmed by signature)

The vendor detector (`bench/h2h/wall-detect.ts`) reads the WAF signatures a normal
client already receives (`cf-ray`; Incapsula `x-iinfo`/`incap_ses`/`/TSPD/`; F5
`TS…`/BIG-IP; Akamai `_abck`/`bm_sz`/`akamai-*`; `x-datadome`; PerimeterX `_px`;
`aws-waf-token`). Probing **corrected several of my vendor guesses** (e.g. many
"suspected DataDome/PerimeterX" sites are actually Cloudflare or Akamai) — which is
exactly why the corpus is built from confirmed detections, not assumptions.

| vendor | detected | actively walling a naive client |
|---|---|---|
| Cloudflare | 17 | 7 |
| Akamai | 13 | 2 |
| DataDome | 4 | 2 |
| F5 BIG-IP | 4 | 0 |
| PerimeterX/HUMAN | 2 | 2 |
| AWS WAF | 2 | 0 |
| Imperva/Incapsula | 1 | 1 |
| **7 vendors** | **43 usable targets** | **14 actively walled** |

Plus clean controls (example.com, Wikipedia, MDN, Python docs, GitHub) as
false-positive guards. Intermittent cases (similarweb, imdb, reuters, etsy) included.

## Step 6 — Hermes NATIVE wall acquisition (fallback disabled), by vendor

| vendor | targets | native acquired | honestly detected (challenge, no fabrication) |
|---|---|---|---|
| Cloudflare | 17 | **13** | 3 |
| Akamai | 13 | **11** | 0 |
| F5 BIG-IP | 4 | **4** | 0 |
| PerimeterX | 2 | **2** | 0 |
| AWS WAF | 2 | **2** | 0 |
| DataDome | 4 | **0** | 4 |
| Imperva | 1 | **0** | 1 |

**Key findings:**
- **Standards-compliant browser rendering + session/cookie correctness clears most
  managed vendors** for public pages: Cloudflare 13/17, Akamai 11/13, F5 4/4 (the
  empty-Cookie fix from Phase 2), PerimeterX 2/2, AWS 2/2. Many "walls" only
  challenge naive HTTP clients, not an ordinary browser.
- **DataDome (0/4) and Imperva (0/1) are the hard walls** Hermes does NOT defeat
  natively — and it **honestly detects every one (0 fabrication)**, per Rider-2
  (defeating a managed bot-defense is a business/compliance decision, not an
  engineering reflex).
- **falseSuccessRate remains 0%** on the wall corpus — no fabricated success.

## Step 7 — wall weakness matrix

| vendor | native status | remaining path (not native scope) |
|---|---|---|
| Cloudflare, Akamai, F5, PerimeterX, AWS | mostly acquired natively | — (native suffices for public pages) |
| **DataDome** | honestly walled (4/4) | approved Firecrawl fallback OR official channel — **credit-blocked** |
| **Imperva** | honestly walled (etimad) | approved fallback (cleared it in Phase 3) OR ADGPG-style official API — **credit-blocked** |

The remaining native gaps are exactly the **deliberate stealth-tier walls
(DataDome, Imperva)** the operator anticipated — outside standards-compliant native
scope. Whether Firecrawl-direct beats Hermes-system on these needs the FC-direct +
fallback comparison, which is **blocked by Firecrawl credit exhaustion**.

## ⚠ Blocked: Firecrawl-direct wall comparison

The wall baseline's Hermes-vs-Firecrawl and Hermes-system (native + fallback)
measurements require Firecrawl credits — the fallback IS Firecrawl. Credits are
exhausted (both keys), so:
- **Measured (valid):** Hermes NATIVE per-vendor acquisition + honest detection.
- **Blocked:** Firecrawl-direct wall acquisition, Hermes-system (fallback) wall
  acquisition, and the stable-repeat (≥3-run) comparison.

**Recommendation:** provision a Firecrawl key with a substantial credit balance
(the ordinary-web corpus alone needs ≥450; the wall corpus × ≥3 repeat runs × 2
arms needs several hundred more), then run the full wall head-to-head with repeats.

## Status vs the managed-wall success target

- "Hermes NATIVE beats Firecrawl wherever standards-compliant browser/session/
  official-route methods suffice": **strongly indicated** — Hermes natively acquires
  Cloudflare/Akamai/F5/PerimeterX/AWS public pages; the FC-direct confirmation is
  credit-blocked.
- "Hermes SYSTEM beats Firecrawl on overall + repeated wall acquisition": **not yet
  measurable** (fallback = Firecrawl, credit-blocked).
- "Every remaining Firecrawl advantage identified by vendor/config": **identified —
  DataDome and Imperva** are the stealth-tier walls outside native scope.

**Stopping before any wall-specific code changes (step 8), per the execution
order.** No prohibited capability was added or attempted (no CAPTCHA/token-forgery/
fingerprint-spoofing/stealth-arms-race/identity-rotation).
