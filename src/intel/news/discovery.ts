/**
 * News discovery (Phase 5 WS1). Feed-first and sitemap-first: parse RSS/Atom,
 * news sitemaps, sitemap indexes and general sitemaps into DiscoveredItem records,
 * preserving supplied metadata + provenance. Variant dedup avoids crawling the
 * same article through feed / sitemap / AMP / category-page representations.
 *
 * Parsing is deterministic (xml2js). The crawler fetches; this consumes the bytes.
 */
import { parseStringPromise } from "xml2js";
import type { DiscoveredItem, DiscoveryMethod } from "../types";

/** Strip known tracking params + fragments; lower-case host; keep path/order. */
export function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = "";
    const drop = /^(utm_|fbclid|gclid|mc_|ref|ref_src|cmpid|ito|__twitter|igshid|spm|s_kwcid|amp;?)/i;
    const keep: [string, string][] = [];
    u.searchParams.forEach((v, k) => { if (!drop.test(k)) keep.push([k, v]); });
    u.search = "";
    keep.sort((a, b) => a[0].localeCompare(b[0])).forEach(([k, v]) => u.searchParams.append(k, v));
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    // Collapse AMP path variants to their canonical-ish base for dedup keying.
    u.pathname = u.pathname.replace(/\/amp\/?$/i, "/").replace(/\.amp(\.html)?$/i, "$1").replace(/\/+$/, "") || "/";
    return u.toString();
  } catch {
    return raw;
  }
}

/** A dedup key that folds feed/sitemap/AMP/print variants of one article together. */
export function variantKey(item: DiscoveredItem): string {
  const base = normalizeUrl(item.canonicalCandidate ?? item.discoveredUrl);
  return base;
}

const first = (v: unknown): string | undefined => {
  if (Array.isArray(v)) return first(v[0]);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o._ === "string") return o._;
    if (typeof o.$ === "object") return undefined;
  }
  return typeof v === "string" ? v.trim() : undefined;
};

function toIso(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
}

export interface DiscoverInput {
  xml: string;
  sourceUrl: string;
  publisher?: string;
  discoveredAt: string;
}

/** Parse one RSS/Atom/sitemap document into DiscoveredItems (+ nested sitemap URLs). */
export async function discoverFromXml(input: DiscoverInput): Promise<{ items: DiscoveredItem[]; nestedSitemaps: string[] }> {
  let doc: Record<string, unknown>;
  try {
    doc = (await parseStringPromise(input.xml, { explicitArray: true, mergeAttrs: false, xmlns: false })) as Record<string, unknown>;
  } catch {
    return { items: [], nestedSitemaps: [] };
  }
  const items: DiscoveredItem[] = [];
  const nestedSitemaps: string[] = [];
  const mk = (url: string, method: DiscoveryMethod, extra: Partial<DiscoveredItem> = {}): DiscoveredItem => ({
    discoveredUrl: url,
    sourceFeedOrSitemap: input.sourceUrl,
    discoveryMethod: method,
    discoveredAt: input.discoveredAt,
    publisher: input.publisher,
    crawlPriority: extra.crawlPriority ?? 0,
    ...extra,
  });

  // RSS 2.0
  const rss = doc.rss as { channel?: unknown[] } | undefined;
  if (rss?.channel) {
    for (const ch of rss.channel) {
      const c = ch as Record<string, unknown>;
      for (const it of (c.item as unknown[]) ?? []) {
        const i = it as Record<string, unknown>;
        const link = first(i.link);
        if (!link) continue;
        items.push(mk(link, "rss", {
          suppliedTitle: first(i.title),
          suppliedPublishedAt: toIso(first(i.pubDate) ?? first((i as Record<string, unknown>)["dc:date"])),
          suppliedUpdatedAt: toIso(first((i as Record<string, unknown>)["atom:updated"])),
          canonicalCandidate: link,
          crawlPriority: 5,
        }));
      }
    }
  }

  // Atom
  const feed = doc.feed as { entry?: unknown[] } | undefined;
  if (feed?.entry) {
    for (const en of feed.entry) {
      const e = en as Record<string, unknown>;
      const links = (e.link as { $?: { href?: string; rel?: string } }[]) ?? [];
      const alt = links.find(l => !l.$?.rel || l.$?.rel === "alternate")?.$?.href ?? links[0]?.$?.href;
      if (!alt) continue;
      items.push(mk(alt, "atom", {
        suppliedTitle: first(e.title),
        suppliedPublishedAt: toIso(first(e.published)),
        suppliedUpdatedAt: toIso(first(e.updated)),
        canonicalCandidate: alt,
        crawlPriority: 5,
      }));
    }
  }

  // Sitemap index → nested sitemaps
  const sitemapindex = doc.sitemapindex as { sitemap?: unknown[] } | undefined;
  if (sitemapindex?.sitemap) {
    for (const sm of sitemapindex.sitemap) {
      const loc = first((sm as Record<string, unknown>).loc);
      if (loc) nestedSitemaps.push(loc);
    }
  }

  // urlset (general OR news sitemap)
  const urlset = doc.urlset as { url?: unknown[] } | undefined;
  if (urlset?.url) {
    for (const u of urlset.url) {
      const uo = u as Record<string, unknown>;
      const loc = first(uo.loc);
      if (!loc) continue;
      const news = (uo["news:news"] as unknown[])?.[0] as Record<string, unknown> | undefined;
      const isNews = !!news;
      items.push(mk(loc, isNews ? "news_sitemap" : "sitemap", {
        suppliedTitle: news ? first((news["news:title"])) : undefined,
        suppliedPublishedAt: toIso(news ? first(news["news:publication_date"]) : first(uo.lastmod)),
        suppliedUpdatedAt: toIso(first(uo.lastmod)),
        publisher: news ? first(((news["news:publication"] as unknown[])?.[0] as Record<string, unknown>)?.["news:name"]) ?? input.publisher : input.publisher,
        canonicalCandidate: loc,
        crawlPriority: isNews ? 8 : 2,
      }));
    }
  }

  return { items, nestedSitemaps };
}

/**
 * Dedup discovered items across feed/sitemap/AMP/print variants, keeping the
 * highest-priority representation and recording the folded variants.
 */
export function dedupeDiscovered(items: DiscoveredItem[]): { unique: DiscoveredItem[]; foldedCount: number } {
  const byKey = new Map<string, DiscoveredItem>();
  let folded = 0;
  for (const it of items) {
    const k = variantKey(it);
    const existing = byKey.get(k);
    if (!existing) byKey.set(k, it);
    else {
      folded++;
      // Keep the higher-priority variant; merge supplied metadata.
      const keep = it.crawlPriority > existing.crawlPriority ? it : existing;
      const drop = keep === it ? existing : it;
      keep.suppliedTitle ??= drop.suppliedTitle;
      keep.suppliedPublishedAt ??= drop.suppliedPublishedAt;
      keep.suppliedUpdatedAt ??= drop.suppliedUpdatedAt;
      keep.publisher ??= drop.publisher;
      byKey.set(k, keep);
    }
  }
  return { unique: [...byKey.values()], foldedCount: folded };
}
