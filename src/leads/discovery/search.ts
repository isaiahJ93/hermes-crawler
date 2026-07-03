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
