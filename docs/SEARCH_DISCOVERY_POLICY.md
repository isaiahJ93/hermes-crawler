# Search Discovery Policy (D2, ratified 2026-07-04)

Search is DISCOVERY-ONLY. A snippet is a pointer, never evidence. Every material
result must be followed to the underlying official/authoritative source through
the crawler; the retrieved page becomes the evidence.

Enforced in code (`src/leads/discovery/search.ts`):
- `SearchProvider` interface; the default provider is DISABLED and says so.
- `makeBudgetedSearch(provider, {maxQueriesPerMission, maxResultsPerQuery}, now)`
  adds budget caps, per-query caching, cross-query URL dedupe, and a provenance
  log of {query, rank, url, discoveredAt, engine}.
- Registry rule: `sourceType: "search_engine"` must be `authority: "discovery_only"`
  (validation failure otherwise); QA gate SNIPPET_PRIMARY rejects packages whose
  assessment rests entirely on discovery/operator tiers.

Prohibited (no code paths exist): authenticated scraping, browser-account
automation, CAPTCHA bypass, account rotation, automatic LinkedIn profile
scraping, unbudgeted paid spend.

## Exact configuration requirement to enable live search
1. Operator picks a client (e.g. a self-hosted SearXNG instance or ddgs CLI —
   both exist as UNINSTALLED optional Hermes skills) and installs/configures it.
2. Implement a `SearchProvider` adapter for it (shape identical to
   `fixtureSearchProvider`).
3. Flip registry `src.search.duckduckgo` (or a new source record) to
   `enabled: true` via `npm run leads -- sources enable <id>`.
4. Set mission budgets in the pilot invocation. Until all four steps happen,
   `disabledSearchProvider` answers every call with an explicit unavailable.
