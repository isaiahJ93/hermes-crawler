# Australian Source Admission Ledger (workstream E)

**Date:** 2026-07-07 · Every admission below followed probe → verify → admit with the repo's own engines (fetch → render escalation; no credentials, no account creation, no WAF/CAPTCHA bypass, no residential proxy, no guessed feeds). **HTTP 200 alone never admitted a source** — “meaningful” = title-bearing extracted content. Outcomes recorded via `leads sources test` are jurisdiction-stamped `australia` in `leads_source_outcomes`.

| Source id | URL probed | Access | Engine | Meaningful content | Admitted as | Limitation recorded |
|---|---|---|---|---|---|---|
| `src.au.austender_atm` | tenders.gov.au/atm | fetch **403** (CloudFront) → render **200** | playwright | **YES** — “Current ATM List: AusTender”, 7,062 chars, 43 links | `browser_render`, official_primary, daily | render-only path; AEST/AEDT close times parsed with the tz-preserving helper |
| `src.au.austender_cn` | tenders.gov.au/cn/search | render **200** | playwright | **YES** — “Contract Notices: AusTender”, 9,290 chars | `browser_render`, official_primary | CN = award record, not necessarily a current opportunity (confusion bar); ABN/AUD via table-v3 AU columns |
| `src.au.tenders_vic` | tenders.vic.gov.au/tender/search?preset=open | fetch Cloudflare challenge → render **200** | playwright | **YES** — “Current Tenders”, 29,935 chars, 80 links | `browser_render`, official_primary | render-only path (standard rung, no bypass) |
| `src.au.tenders_wa` | tenders.wa.gov.au/watenders/ | fetch **200** | fetch | **YES** — “Tenders WA”, 6,895 chars, 45 links | `static_fetch`, official_primary | none |
| `src.au.sa_tenders` | tenders.sa.gov.au/tender/search | render **200** | playwright | **SHELL** — 1,023 chars search shell | `browser_render` with limitation | listing depth UNPROVEN until a listing fixture is captured |
| `src.au.qtenders` | qtenders.epw.qld.gov.au | fetch thin → render “unhandled error” SPA | — | **NO** | **`blocked`, disabled** (`spa_render_error`) | honest blocked record; retry after portal changes |
| `src.au.anzip` | infrastructurepipeline.org | fetch **200** | fetch | **YES** — 6,973 chars pipeline | `static_fetch`, reputable_secondary | industry-body content → SECONDARY tier, re-verify before gates |
| `src.au.icn_gateway` | gateway.icn.org.au | fetch **200** | fetch | landing only (2,970 chars) | `static_fetch` with limitation | work-package LISTING depth unproven (SPA); ICN listing ≠ award (bar) |
| `src.au.sydney_water` | sydneywater.com.au | fetch **200** | fetch | homepage (3,516 chars, 149 links) | `static_fetch` with limitation | procurement-page depth unproven; admit deeper routes via feed discovery |
| `src.au.supplynation_public` | supplynation.org.au | fetch **200** | fetch | **YES** — policy/context 3,101 chars | `static_fetch`, official_primary | Indigenous Business Direct is LOGIN-GATED → operator_assisted; context only; non-inference hard rules apply |
| `src.au.niaa_ipp` | niaa.gov.au IPP page | fetch **200** | fetch | **YES** — 9,313 chars, title-bearing | `static_fetch`, official_primary | policy context; IPP eligibility never inferred |
| `src.au.finance_cpr` | finance.gov.au CPR page + CPR 2025 PDF | fetch **200** both | fetch + **pdf** | **YES** — PDF extracted 80,397 chars | `static_fetch`, official_primary | none |
| `src.au.monadelphous` | monadelphous.com.au (+ /what-we-do) | fetch **200** | fetch | **YES** — capability content | `static_fetch`, official_secondary | company-controlled → 0.6 confidence cap |

**Not admitted this pass (priority list remainder):** buy.nsw (thin landing shell; supplier-hub depth account-gated — stays honestly limited per the mission rule), local-government aggregators (login-gated), tier-one newsrooms / AU project-award feeds / data-centre owners (deferred to post-pilot coverage widening; no feed is admitted without live verification).

Verification commands: `npm run leads -- sources list --jurisdiction australia` (13 records) · `RENDER_SERVICE_URL=… npm run leads -- sources test src.au.<id>`.
