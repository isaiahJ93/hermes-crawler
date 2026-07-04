// Search-engine discovery (Phase 6F) — DISCOVERY ONLY, by construction.
//
// A SearchProvider returns pointers. The pipeline then retrieves the pointed-at
// OFFICIAL page through the crawler, and THAT retrieval becomes the evidence.
// A snippet can never be promoted to final evidence: the only SourceRef this
// module can mint is authority=discovery_only and is rejected by the QA gates
// as sole support for any material claim.
//
// No sanctioned search client is configured in this environment, so the default
// provider is DISABLED and returns an explicit unavailable result — never a
// silent empty success.

export interface SearchPointer {
  url: string;
  title?: string;
  snippet?: string; // low-authority discovery text — NEVER final evidence
  engine: string;
}

export interface SearchResult {
  available: boolean;
  reason?: string;
  pointers: SearchPointer[];
}

export interface SearchProvider {
  name: string;
  search(query: string, limit: number): Promise<SearchResult>;
}

export const disabledSearchProvider: SearchProvider = {
  name: "disabled",
  async search(): Promise<SearchResult> {
    return {
      available: false,
      reason:
        "no sanctioned search client configured (registry src.search.duckduckgo is disabled); " +
        "enable only with an operator-approved client",
      pointers: [],
    };
  },
};

/** The discovery workflow (spec): pointer → retrieve official page → official
 *  page becomes evidence. Returns the URLs to hand to the crawler. */
export function pointersToRetrievalQueue(result: SearchResult): string[] {
  return result.pointers.map((p) => p.url);
}

// ── D2 (ratified 2026-07-04): sanctioned search-discovery interface ──────────
//
// Live search stays DISABLED until the operator configures a client
// (docs/SEARCH_DISCOVERY_POLICY.md has the exact configuration requirement).
// The wrapper below is the sanctioned shape: budget-capped, cached, deduped,
// provenance-preserving (query, rank, url, timestamp). Fixture-testable today
// via `fixtureSearchProvider`; no authenticated scraping, no account
// automation, no CAPTCHA bypass, no paid spend without an explicit budget.

export interface SearchDiscoveryRecord {
  query: string;
  rank: number;
  url: string;
  discoveredAt: string;
  engine: string;
}

export interface BudgetedSearchOptions {
  maxQueriesPerMission: number;
  maxResultsPerQuery: number;
}

/** Wrap any provider with the D2 disciplines: budget cap, per-query cache,
 *  URL dedupe, and discovery-provenance records. */
export function makeBudgetedSearch(
  provider: SearchProvider,
  opts: BudgetedSearchOptions,
  nowFn: () => string,
) {
  const cache = new Map<string, SearchResult>();
  const seenUrls = new Set<string>();
  let spent = 0;
  const log: SearchDiscoveryRecord[] = [];
  return {
    provenanceLog: log,
    async search(query: string): Promise<SearchResult> {
      const cached = cache.get(query);
      if (cached) return cached;
      if (spent >= opts.maxQueriesPerMission) {
        return { available: false, reason: `search budget exhausted (${opts.maxQueriesPerMission} queries)`, pointers: [] };
      }
      spent++;
      const raw = await provider.search(query, opts.maxResultsPerQuery);
      const pointers: SearchPointer[] = [];
      for (const p of raw.pointers) {
        if (seenUrls.has(p.url)) continue; // dedupe across AND within batches
        if (pointers.length >= opts.maxResultsPerQuery) break;
        seenUrls.add(p.url);
        pointers.push(p);
        log.push({ query, rank: pointers.length, url: p.url, discoveredAt: nowFn(), engine: p.engine });
      }
      const result: SearchResult = { ...raw, pointers };
      cache.set(query, result);
      return result;
    },
  };
}

/** Deterministic fixture provider for tests — never used live. */
export function fixtureSearchProvider(fixtures: Record<string, SearchPointer[]>): SearchProvider {
  return {
    name: "fixture",
    async search(query: string): Promise<SearchResult> {
      return { available: true, pointers: fixtures[query] ?? [] };
    },
  };
}
