// Phase-6 Move 1 — feed, sitemap & public index registration.
//
// Registers the public article-index routes needed to avoid SPA-shell failure
// (the exact Phase-5 bottleneck: Mubadala/NEOM article grids are client-side).
// A guessed feed URL is NEVER persisted as valid without verification: a 404 /
// 403 / HTML-shell response fails validation; the endpoint must return real
// article/index records.

export type ArticleIndexType =
  | "rss" | "atom" | "news_sitemap" | "sitemap_index" | "json_feed"
  | "public_json" | "public_graphql" | "archive_page" | "category_page" | "press_release_index";

export interface ArticleIndexEndpoint {
  sourceId: string;
  endpointUrl: string;
  endpointType: ArticleIndexType;
  authority: string;
  publicAccess: boolean;
  loginRequired: boolean;
  discoveredFrom: string;
  lastVerifiedAt?: string;
  lastSuccessAt?: string;
  itemCountLastRun?: number;
  knownLimitations: string[];
}

export interface IndexItem {
  url: string;
  title?: string;
  publishedAt?: string;
}

export type IndexValidation =
  | { valid: true; itemCount: number; items: IndexItem[]; endpointType: ArticleIndexType }
  | { valid: false; reason: "http_404" | "http_403" | "html_shell" | "empty" | "malformed" | "blocked" | "login_required" };

const RSS_ITEM = /<item\b[\s\S]*?<link>\s*([^<\s]+)\s*<\/link>/gi;
const RSS_ITEM_TITLE = /<title>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/title>/i;
const ATOM_ENTRY = /<entry\b[\s\S]*?<link[^>]+href=["']([^"']+)["']/gi;
const SITEMAP_URL = /<url>\s*<loc>\s*([^<\s]+)\s*<\/loc>(?:[\s\S]*?<news:publication_date>\s*([^<]+)\s*<\/news:publication_date>)?/gi;

/** Validate a candidate index endpoint from its fetched payload. Fails on shell
 *  HTML, empty, error status, or login. Returns the real records on success. */
export function validateIndexPayload(endpointType: ArticleIndexType, payload: { httpStatus?: number; body?: string; contentType?: string; botChallenge?: boolean }): IndexValidation {
  if (payload.botChallenge) return { valid: false, reason: "blocked" };
  if (payload.httpStatus === 404) return { valid: false, reason: "http_404" };
  if (payload.httpStatus === 403) return { valid: false, reason: "http_403" };
  if (payload.httpStatus && payload.httpStatus >= 400) return { valid: false, reason: "blocked" };
  const body = payload.body ?? "";
  if (!body.trim()) return { valid: false, reason: "empty" };
  if (/name=["']?(?:login|password)/i.test(body) && !/<item|<entry|<url/i.test(body)) return { valid: false, reason: "login_required" };

  const items: IndexItem[] = [];
  let m: RegExpExecArray | null;
  if (endpointType === "rss" || endpointType === "json_feed" || endpointType === "public_json") {
    if (endpointType !== "rss") {
      // JSON feed / public JSON: expect a JSON array of items with url/link.
      try {
        const parsed = JSON.parse(body);
        const arr = Array.isArray(parsed) ? parsed : (parsed.items ?? parsed.data ?? []);
        for (const it of Array.isArray(arr) ? arr : []) {
          const url = it.url ?? it.link ?? it.permalink ?? it.canonical_url;
          if (typeof url === "string") items.push({ url, title: it.title ?? it.headline, publishedAt: it.date_published ?? it.published ?? it.date });
        }
      } catch { return { valid: false, reason: "malformed" }; }
    } else {
      RSS_ITEM.lastIndex = 0;
      while ((m = RSS_ITEM.exec(body)) !== null) items.push({ url: m[1]!.trim(), title: m[0]!.match(RSS_ITEM_TITLE)?.[1]?.trim() });
    }
  } else if (endpointType === "atom") {
    ATOM_ENTRY.lastIndex = 0;
    while ((m = ATOM_ENTRY.exec(body)) !== null) items.push({ url: m[1]!.trim() });
  } else if (endpointType === "news_sitemap" || endpointType === "sitemap_index") {
    SITEMAP_URL.lastIndex = 0;
    while ((m = SITEMAP_URL.exec(body)) !== null) items.push({ url: m[1]!.trim(), publishedAt: m[2]?.trim() });
  } else {
    // archive/category/press-release page: must have real article anchors, not a shell.
    const anchors = body.match(/<a[^>]+href=["'][^"']*\/(?:news|press|media|article|20\d\d)[^"']*["']/gi) ?? [];
    for (const a of anchors) { const href = a.match(/href=["']([^"']+)["']/)?.[1]; if (href) items.push({ url: href }); }
  }

  if (items.length === 0) {
    // A page that parsed to zero records but is clearly an HTML app shell.
    if (/<div id=["']?(?:root|app|__next)/i.test(body) && !/<item|<entry|<url/i.test(body)) return { valid: false, reason: "html_shell" };
    return { valid: false, reason: "empty" };
  }
  return { valid: true, itemCount: items.length, items, endpointType };
}

/** Build a verified endpoint record — only callable with a successful
 *  validation (a guessed URL cannot become valid without real records). */
export function registerVerifiedEndpoint(candidate: Omit<ArticleIndexEndpoint, "lastVerifiedAt" | "lastSuccessAt" | "itemCountLastRun">, validation: IndexValidation, now: string): ArticleIndexEndpoint | { rejected: true; reason: string } {
  if (!validation.valid) return { rejected: true, reason: validation.reason };
  return { ...candidate, lastVerifiedAt: now, lastSuccessAt: now, itemCountLastRun: validation.itemCount };
}

/** Order endpoints by priority for fallback (verified + higher item count
 *  first; archive/category pages last). */
export function orderEndpoints(endpoints: ArticleIndexEndpoint[]): ArticleIndexEndpoint[] {
  const rank: Record<ArticleIndexType, number> = { rss: 6, atom: 6, json_feed: 6, news_sitemap: 5, sitemap_index: 4, public_json: 5, public_graphql: 3, archive_page: 2, category_page: 2, press_release_index: 3 };
  return [...endpoints].sort((a, b) => (rank[b.endpointType] - rank[a.endpointType]) || ((b.itemCountLastRun ?? 0) - (a.itemCountLastRun ?? 0)));
}
