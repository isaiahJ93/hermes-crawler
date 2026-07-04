// Phase-5 Move 1 — article discovery & newsroom deep crawl.
//
// Turns reachable newsroom LANDING pages into article-level URLs, classifies
// relevance, and (via an injected fetcher) fetches only the relevant ones.
// Bounded pagination + article caps; discovery-path + feed/sitemap provenance
// preserved; canonicalisation + dedup; NOT every article is commercially
// relevant. No uncontrolled site crawl.

export interface ArticleCandidate {
  url: string;
  canonicalUrl: string;
  discoveredVia: "article_link" | "json_ld" | "rss" | "atom" | "news_sitemap" | "category_index" | "archive" | "related";
  fromPage: string;
  title?: string;
  publishedAt?: string;
  companyControlled: boolean; // published by the same org (newsroom) vs independent
}

// Terms that make an article commercially relevant (spec list).
const RELEVANCE_TERMS = [
  "award", "awarded", "contract", "tender", "prequalif", "registration", "consultant",
  "epc", "main contractor", "subcontract", "supplier", "financing", "financial close",
  "permit", "milestone", "groundbreaking", "commission", "package", "lot", "project",
  "developer", "owner", "joint venture", "consortium", "appointed", "selected",
];

const ARTICLE_HREF = /<a[^>]+href=["']([^"']+)["'][^>]*>([^<]{0,120})<\/a>/gi;
const ARTICLE_LINKISH = /\/(news|press|media|article|story|release|announcement|20\d\d)\b/i;
const NEXT_PAGE = /<a[^>]+href=["']([^"']+)["'][^>]*>(?:\s*(?:next|older|»|›|more)\s*)<\/a>/i;

function absolutize(href: string, base: string): string | undefined {
  try { return new URL(href, base).href; } catch { return undefined; }
}

/** Strip tracking params + AMP for a canonical key. */
export function canonicalise(url: string): string {
  try {
    const u = new URL(url);
    for (const p of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref)/i.test(p)) u.searchParams.delete(p);
    u.hash = "";
    return u.href.replace(/\/amp\/?$/, "/").replace(/\?amp=1$/, "");
  } catch { return url; }
}

/** Mine article URLs from a newsroom/index HTML page. */
export function discoverArticlesFromHtml(html: string, pageUrl: string, companyControlled: boolean): ArticleCandidate[] {
  const out: ArticleCandidate[] = [];
  const seen = new Set<string>();
  // JSON-LD NewsArticle / Article.
  for (const block of html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) ?? []) {
    const body = block.replace(/<[^>]+>/g, "");
    try {
      const parsed = JSON.parse(body);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const it of items) {
        if (/Article/i.test(it["@type"] ?? "") && (it.url || it.mainEntityOfPage)) {
          const url = absolutize(it.url ?? it.mainEntityOfPage?.["@id"] ?? it.mainEntityOfPage, pageUrl);
          if (url && !seen.has(url)) { seen.add(url); out.push({ url, canonicalUrl: canonicalise(url), discoveredVia: "json_ld", fromPage: pageUrl, title: it.headline, publishedAt: it.datePublished, companyControlled }); }
        }
      }
    } catch { /* ignore malformed JSON-LD */ }
  }
  // Anchor links that look like articles.
  let m: RegExpExecArray | null;
  ARTICLE_HREF.lastIndex = 0;
  while ((m = ARTICLE_HREF.exec(html)) !== null) {
    const href = m[1]!;
    if (!ARTICLE_LINKISH.test(href)) continue;
    const url = absolutize(href, pageUrl);
    // Dedup by RAW url here so canonical-folding (and its count) happens in
    // discoverArticles — tracking-param variants must both reach that stage.
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push({ url, canonicalUrl: canonicalise(url), discoveredVia: "article_link", fromPage: pageUrl, title: m[2]?.trim() || undefined, companyControlled });
    }
  }
  return out;
}

/** Article relevance: does the title/URL carry commercial signals? A newsroom
 *  is NOT uniformly relevant. */
export function classifyArticleRelevance(candidate: ArticleCandidate): { relevant: boolean; matchedTerms: string[] } {
  const text = `${candidate.title ?? ""} ${candidate.url}`.toLowerCase();
  const matched = RELEVANCE_TERMS.filter((t) => text.includes(t));
  return { relevant: matched.length > 0, matchedTerms: matched };
}

const STALE_DAYS = 365;

export interface ArticleDiscoveryResult {
  candidates: ArticleCandidate[];
  relevant: ArticleCandidate[];
  duplicatesFolded: number;
  staleDropped: number;
  nextPageUrl?: string;
}

/** Discover + dedup + relevance-filter articles from one index page. Bounded. */
export function discoverArticles(html: string, pageUrl: string, opts: { companyControlled: boolean; maxArticles: number; now: string }): ArticleDiscoveryResult {
  const raw = discoverArticlesFromHtml(html, pageUrl, opts.companyControlled);
  const byCanonical = new Map<string, ArticleCandidate>();
  let dup = 0;
  let stale = 0;
  for (const c of raw) {
    if (byCanonical.has(c.canonicalUrl)) { dup++; continue; }
    if (c.publishedAt && !Number.isNaN(Date.parse(c.publishedAt)) && Date.parse(opts.now) - Date.parse(c.publishedAt) > STALE_DAYS * 86400000) { stale++; continue; }
    byCanonical.set(c.canonicalUrl, c);
  }
  const candidates = [...byCanonical.values()].slice(0, opts.maxArticles);
  const relevant = candidates.filter((c) => classifyArticleRelevance(c).relevant);
  const next = html.match(NEXT_PAGE)?.[1];
  return { candidates, relevant, duplicatesFolded: dup, staleDropped: stale, nextPageUrl: next ? absolutize(next, pageUrl) : undefined };
}
