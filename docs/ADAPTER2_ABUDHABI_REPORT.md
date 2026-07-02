# Adapter #2 — Abu Dhabi ADGPG (abudhabi_adgpg v0.1.0) — Verification Report

**Date:** 2026-07-02 · **Wall class:** `open` · **Path:** `api` · **Render:** no · **Proxy:** no

Abu Dhabi Government Procurement Gate (adgpg.gov.ae). Public JSON API, no auth:
`POST /SCAPI/ADGEs/AlMaqtaa/Tender/List` `{status, offset, limit, …}` → `{TenderCount, TenderList[]}`.
This adapter is the structural contrast to Bahrain (render + jPages + DOM + formatted dates) and the
interface-generalization test for the `SourceAdapter` contract: **passed** — no crawler-core change was
needed for an API-first source; the only shared capability consumed is `rawFetch`'s POST init.

## Checklist results (all live, 2026-07-02)

| Check | Result |
|---|---|
| Walk all records via offset/limit | ✅ 6 pages × limit 20 → **111/111 records**, `stop=exhausted` (not page cap) |
| TenderCount stable across pages | ✅ `TenderCount=111` on every page, `countStable=true` |
| No silent cap | ✅ `collected=111 == TenderCount=111`, `complete=true`; adapter warns loudly if `collected < TenderCount` |
| Reconcile vs human-visible page | ✅ Rendered `/en/For-Suppliers/Public-Tenders` (Playwright): **10/10 visible `doc-number` refs are in the API set**. The page's own config div (`#tender-list-API`) points at the same `Tender/List` endpoint — the human page IS this API. Public view is "Active Tenders", matching the all-`OPEN` result set. |
| Spot-check buyer/reference/status/dates/detail links | ✅ First/middle/last records (1335723, 1330933, 1219464) vs `GET /SCAPI/…/Tender/Details/{id}`: **15/15 field matches**; all 3 detail links HTTP 200 JSON |
| Arabic/English handling | ✅ 24/111 records carry Arabic titles/details, byte-clean UTF-8 (no mojibake); Details returns bilingual `CategoryDescriptionEn`/`CategoryDescriptionAr` |
| Normalized Hermes-ready JSON + provenance/confidence | ✅ `.data/adapters/abudhabi_adgpg.json` — confidence avg 1.00 (min 1.00) on required fields {referenceNumber, title, buyer, closingDate, detailUrl}; provenance carries adapter/version/fetchedAt/httpStatus/rendered=false/proxyMode=none |

Dataset shape: 111 unique TenderIDs and reference numbers; 31 distinct buyers; closing dates
2026-07-02 → 2026-07-27, all native ISO; `BiddingOpenDate` null on all list records (openingDate is
optional, not required-field). Detail endpoint additionally exposes `EstimatedValue`, `EventType`,
`Attachments[]`, and an Oracle Fusion `DiscoveryUrl` deeplink (the actual bidding portal) — available
for a future detail-enrichment pass; not consumed in v0.1.0.

## Incident: F5 ASM rejected every adapter request (root-caused + fixed)

First live run failed `bot_challenge` at offset 0 with an HTTP-200 F5 "Request Rejected / support ID"
page — while the identical request via curl succeeded. Isolated by header bisection against the live
host: **F5 ASM rejects any request carrying an empty `Cookie:` header**, and `http-cookie-agent`'s
undici interceptor (composed into the vendored secure dispatcher for jar support) always sets
`headers.cookie`, even to `""` when the jar is empty. Browsers never send an empty Cookie header, so
it is a high-precision bot signature. Header casing, HTTP version, `Accept-Language: *`, and
`Sec-Fetch-Mode: cors` were all tested and are NOT triggers.

Fix: `stripEmptyCookie` interceptor in `src/vendor/firecrawl/secure-dispatcher.ts`, composed inner to
the cookie interceptor (undici compose: last = outermost), so the header is dropped only when empty;
real jar cookies still flow. Regression test: `test/integration/cookie-header.test.ts` (empty jar →
no Cookie header on the wire; second request → jar cookie sent). This fix is generic and benefits
every fetch — several Gulf portals sit behind F5.

Note for the walled-class ledger: ADGPG's F5 rejects malformed-header clients but does NOT
fingerprint-challenge a clean HTTP client — the source stays `open`, `botChallenge=false`. The
earlier `bot_challenge` classification was our own empty-header artifact, not a wall.

## Decision track (operator-ratified 2026-07-02)

- **Qatar egress: DEFERRED.** Only one geo-fenced platform observed; Ashghal is reachable, so Qatar
  as a country is not fully fenced. Revisit only if **2+ more** Qatar targets return `geo_fenced`.
- **Portal Agent: scope now, build later.** Login-only targets are 37.5% of the priority list — the
  largest coverage unlock available; see `docs/PORTAL_AGENT_SCOPE.md`. This is a Vaultry
  business/compliance decision, not a crawler engineering reflex.

## Suite

85 tests / 23 files green (incl. new cookie-header regression) after the dispatcher fix.
