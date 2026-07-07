# Australian Source Coverage Audit

**Date:** 2026-07-07 · **Registry read live** via `npm run leads -- sources list` (Postgres @ PG14, port 5433 this session) · seed: `src/leads/registry/seed.ts`.

## Registry counts

| Metric | Count |
|---|---|
| Total registered sources | **49** |
| Gulf sources (AE/SA/QA/BH/OM/KW + Gulf-multi news) | **46** |
| Global/generic (`datacenterdynamics` global RSS, `duckduckgo` search — disabled, discovery-only) | 2 |
| Operator-local (`src.operator.tenderready_lead_catalogue`, file://) | 1 |
| **Australian sources** | **0** |
| **Verified Australian sources** | **0** |
| **Meaningful Australian sources** (title-bearing index + documents proven) | **0** |
| **Blocked Australian sources** (recorded) | **0** (none attempted — absence, not blockage) |

By family (Gulf): 8 procurement portals/adapters (2 adapter, 3 blocked/login, 3 operator-assisted) · 12 government agencies · 4 buyer sites · 4 newsrooms · 12 news RSS · 3 directories · 2 trade-show directories · 5 project databases. Verification state is per-source (`knownLimitations`, `lastFailureClass`, reverify probes dated 2026-07-03 via `scripts/reverify-sources.ts` = `reverify:gulf`).

## Source families missing for Australia (vs the mission’s required list)

| Australian family | Status | Notes from live checks |
|---|---|---|
| Commonwealth tenders/contracts (AusTender) | MISSING (viable) | Live-proven usable via render (below) |
| State/territory portals (buy.nsw, Buying for Victoria, QTenders, Tenders WA, SA Tenders, TAS/ACT/NT) | MISSING (NSW depth BLOCKED_BY_SOURCE_ACCESS) | buy.nsw renders a thin shell; supplier hub account-gated |
| Local-government procurement | MISSING | Not probed (aggregators mostly login-gated: VendorPanel etc.) |
| Major infrastructure project portals | MISSING (viable) | ANZIP live-proven fetchable |
| Utilities / energy buyers / transport / water | MISSING | Sydney Water homepage fetches; procurement pages not yet admitted |
| Defence industry | MISSING | Not probed this audit |
| Mining/resources procurement | MISSING | Not probed |
| Construction contractor (tier-one) portals | MISSING (viable) | Monadelphous capability pages fetch cleanly |
| Data-centre owners/contractors | MISSING | `datacenterdynamics` (global RSS) exists but is Gulf-filtered downstream per its registry note |
| ICN project opportunities | MISSING (depth unproven) | Landing fetches; listings behind SPA |
| Indigenous procurement / Supply Nation | MISSING (directory BLOCKED_BY_SOURCE_ACCESS) | Public site fetches; Indigenous Business Direct search is login-gated |
| Public award notices / contract notices | MISSING (viable) | AusTender CN search is the canonical family |
| Supplier registers / prequalification schemes / panels | MISSING | State scheme pages vary; buy.nsw scheme depth gated |
| Project news / award feeds | MISSING | AU trade press (e.g. infrastructure magazine RSS) not registered |
| Public procurement documents | MISSING (viable) | CPR 2025 PDF extracted end-to-end (below) |

## Live checks (8/8 performed, bounded, no credentials, robots-respecting engine)

Tooling: `scripts/probe.ts` (fetch-only) + the same `scrapeUrl` engine with the repo render service (`npm run render`, port-local) for the escalation rung. “Meaningful” = extracted text/title/links from real content, never HTTP 200 alone. No registry writes; no outcome rows recorded.

| # | Requirement | URL | Access | Engine | Meaningful content | Metadata | Documents | Extraction | Registry suitability | Limitation |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Commonwealth | `tenders.gov.au` + `/atm` | fetch **403** (CloudFront) → render **200** | `playwright` | **YES** — “Current ATM List: AusTender”, 7,062 chars | title-bearing; list page | ATM detail links (43) | clean text | **Admittable** as `procurement_portal/official_primary`, accessMethod `browser_render` (same class as ADNOC/TAMM) | WAF blocks plain fetch; render required; pagination/detail depth not exercised this audit |
| 2 | State | `tenders.nsw.gov.au` → buy.nsw | render 200 | `playwright` | **THIN** — 1,056-char landing shell | landing only | none surfaced | shell text | Landing admittable; **listing depth not proven** | Supplier hub/search JS+account-gated (consistent with prior buy.nsw findings); QTenders/Tenders VIC untested alternates |
| 3 | Infrastructure/project | `infrastructurepipeline.org` (ANZIP) | fetch 200 | `fetch` | **YES** — 6,834 chars pipeline content | title-bearing | project pages | clean | **Admittable** `project_database/reputable_secondary` | filter/chart interactions untested |
| 4 | Utility/buyer | `sydneywater.com.au` | fetch 200 | `fetch` | Homepage only (3,516 chars, 149 links) | title-bearing | supplier/tender paths not probed | clean | Candidate; **procurement page admission still required** | homepage ≠ procurement index; deep path needs admission probe |
| 5 | ICN | `gateway.icn.org.au` | fetch 200 | `fetch` | Landing text (2,970 chars) | title-bearing | none on landing | clean | Candidate; **work-package listings unproven** (SPA) | project/supplier search likely needs render + pagination; NEVER treat listing as award |
| 6 | Indigenous/Supply Nation | `supplynation.org.au` | fetch 200 | `fetch` | **YES** for policy/context (3,101 chars) | title-bearing | membership/policy pages | clean | Public pages admittable as policy/context source | **Indigenous Business Direct search is login-gated** → registry-of-record depth = operator-assisted; no scraping behind login |
| 7 | AU company capability | `monadelphous.com.au` + `/what-we-do` | fetch 200 | `fetch` | **YES** — divisions/capabilities/projects | title-bearing | project/contract pages linked | clean | Company-site family works unchanged | company-controlled source ⇒ 0.6 confidence cap applies (SOUL rule) |
| 8 | AU procurement document | Finance CPR page → `Commonwealth-Procurement-Rules-2025.pdf` | fetch 200 both | `fetch` → **`pdf`** | **YES** — 80,397 chars extracted, correct title | PDF metadata title | 22 outlinks incl. related PDFs | **PDF pipeline works on AU documents** | table-heavy AU award CSVs/XLSX not exercised this audit |

### Execution-profile implications

- AusTender belongs in the **browser_render** class with a per-source execution profile (rate-limited, cache-TTL’d) — exactly the machinery already used for Gulf render sources; no engine work needed.
- The Decodo proxy layer already supports `DECODO_COUNTRY=AU` (unit-tested) if geo-fencing ever appears; none was observed in these probes.
- `bench/h2h/corpus.ts:95` already carries `gov-au-tenders … "AusTender; CloudFront-fronted"` as a **wall probe** — the crawler team has previously measured this WAF; it is a benchmark entry, not a registered lead source.

## Honest boundaries

- No pagination, date-window, amendment, or document-attachment behaviour was exercised on AusTender/state portals this audit — admission at listing depth is Phase-E work (implementation plan), each with probe → verify → admit ledger rows.
- Nothing was recorded into `leads_sources`/`leads_source_outcomes`; the registry is byte-identical to pre-audit state.
- Login-gated depth (buy.nsw supplier hub, Indigenous Business Direct, VendorPanel-class aggregators) is recorded as **operator-assisted/blocked** by policy — no credentials, no bypasses, matching the existing Gulf pattern (Etimad/Monaqasat are `blocked`, Dubai eSupply `operator_assisted`).
