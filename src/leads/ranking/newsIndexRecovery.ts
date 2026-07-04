// Phase-8.1 Move 1 — news and award index recovery + Move 2 qualification.
//
// Replaces corporate-heavy whole-site sitemaps with commercially relevant public
// index routes. A guessed URL is NEVER admitted without verification; a shell is
// not an index; whole-site sitemaps must not be principal commercial indexes.
// Source-universe qualification uses PRE-REGISTERED criteria fixed before
// inspection.

export type CommercialRouteType =
  | "rss" | "atom" | "news_sitemap" | "media_sitemap" | "project_sitemap"
  | "award_index" | "news_archive" | "category_archive" | "year_archive"
  | "public_json" | "public_cms_api" | "public_graphql" | "document_index";

export interface CommercialIndexRoute {
  routeId: string;
  sourceId: string;
  url: string;
  routeType: CommercialRouteType;
  publicAccess: boolean;
  verified: boolean;
  metadataCoverage: { title: number; teaser: number; publishedAt: number; category: number; canonicalUrl: number; documentLinks: number };
  contentMix: { commercial: number; corporate: number; unknown: number };
  lastVerifiedAt?: string;
  itemCount?: number;
  failureReason?: string;
  discoveryEvidence: string[];
}

// Candidate route paths to probe per source (news/award sub-indexes, NOT the
// whole-site sitemap as a principal index).
export const NEWS_ROUTE_CANDIDATES: Array<{ path: string; type: CommercialRouteType }> = [
  { path: "/en/rss", type: "rss" }, { path: "/rss", type: "rss" }, { path: "/rss.xml", type: "rss" }, { path: "/feed", type: "rss" },
  { path: "/news/rss", type: "rss" }, { path: "/media/rss", type: "rss" }, { path: "/atom.xml", type: "atom" },
  { path: "/news-sitemap.xml", type: "news_sitemap" }, { path: "/sitemap-news.xml", type: "news_sitemap" },
  { path: "/sitemap_news.xml", type: "news_sitemap" }, { path: "/media-sitemap.xml", type: "media_sitemap" },
  { path: "/news/sitemap.xml", type: "news_sitemap" }, { path: "/wp-json/wp/v2/posts", type: "public_cms_api" },
  { path: "/en/media/news", type: "news_archive" }, { path: "/en/news", type: "news_archive" }, { path: "/newsroom", type: "news_archive" },
];

export interface RouteProbe {
  httpStatus?: number;
  body?: string;
  contentType?: string;
  botChallenge?: boolean;
  loginRequired?: boolean;
}

// Whole-site sitemap markers (must NOT be a principal commercial index).
export function isWholeSiteSitemap(url: string): boolean {
  return /\/sitemap(?:_index)?\.xml$/i.test(url) && !/news|media|press|award/i.test(url);
}

export interface RouteItem { url?: string; title?: string; teaser?: string; publishedAt?: string; category?: string; canonicalUrl?: string; documentLinks?: string[] }

/** Verify a candidate route from its probe. Fails on shell/empty/malformed/
 *  login/error; returns coverage + a verified flag. A verified route must return
 *  real records. */
export function verifyRoute(input: { routeId: string; sourceId: string; url: string; routeType: CommercialRouteType; probe: RouteProbe; parse: (body: string) => RouteItem[]; now: string; discoveryEvidence: string[] }): CommercialIndexRoute {
  const base: CommercialIndexRoute = {
    routeId: input.routeId, sourceId: input.sourceId, url: input.url, routeType: input.routeType,
    publicAccess: true, verified: false,
    metadataCoverage: { title: 0, teaser: 0, publishedAt: 0, category: 0, canonicalUrl: 0, documentLinks: 0 },
    contentMix: { commercial: 0, corporate: 0, unknown: 0 }, discoveryEvidence: input.discoveryEvidence,
  };
  const p = input.probe;
  if (p.botChallenge) return { ...base, failureReason: "blocked" };
  if (p.loginRequired) return { ...base, publicAccess: false, failureReason: "login_required" };
  if (!p.httpStatus || p.httpStatus >= 400) return { ...base, failureReason: `http_${p.httpStatus ?? "none"}` };
  const body = p.body ?? "";
  if (!body.trim()) return { ...base, failureReason: "empty" };
  // Shell HTML is not an index.
  if (/<div[^>]+id=["']?(?:root|app|__next)/i.test(body) && !/<item|<entry|<url|"url"|"link"/i.test(body)) return { ...base, failureReason: "html_shell" };
  let items: RouteItem[];
  try { items = input.parse(body); } catch { return { ...base, failureReason: "malformed" }; }
  if (items.length === 0) return { ...base, failureReason: "no_records" };

  const cov = (has: (i: RouteItem) => boolean) => Number((items.filter(has).length / items.length).toFixed(3));
  return {
    ...base, verified: true, lastVerifiedAt: input.now, itemCount: items.length,
    metadataCoverage: {
      title: cov((i) => Boolean(i.title && i.title.trim().length > 3)),
      teaser: cov((i) => Boolean(i.teaser)),
      publishedAt: cov((i) => Boolean(i.publishedAt && !Number.isNaN(Date.parse(i.publishedAt)))),
      category: cov((i) => Boolean(i.category)),
      canonicalUrl: cov((i) => Boolean(i.canonicalUrl)),
      documentLinks: cov((i) => Boolean(i.documentLinks && i.documentLinks.length)),
    },
  };
}

// ── Move 2 — commercial source-universe qualification ───────────────────────

// PRE-REGISTERED qualification criteria (fixed BEFORE inspection).
export const QUALIFICATION_CRITERIA = {
  minCommercialSignalRate: 0.3, // ≥30% of sampled records must be commercial
  maxCorporateNoiseRate: 0.6,
  minTitleCoverage: 0.5,
  minSampledItems: 5,
} as const;

export type ItemClass =
  | "award" | "appointment" | "tender" | "procurement" | "bidder_prequalification"
  | "project_milestone" | "supplier_contractor" | "corporate" | "csr_esg" | "careers"
  | "brand" | "irrelevant" | "unknown";

export interface SourceUniverseQualification {
  routeId: string;
  sourceId: string;
  sampledItems: number;
  classCounts: Record<string, number>;
  commercialSignalRate: number;
  corporateNoiseRate: number;
  titleCoverage: number;
  dateCoverage: number;
  duplicateRate: number;
  qualifiedForPoweredRun: boolean;
  qualificationReason: string;
}

const COMMERCIAL_CLASSES: ItemClass[] = ["award", "appointment", "tender", "procurement", "bidder_prequalification", "project_milestone", "supplier_contractor"];
const CORPORATE_CLASSES: ItemClass[] = ["corporate", "csr_esg", "careers", "brand"];

/** Classify a sampled item by its title/URL. Deterministic. */
export function classifyItem(item: { title?: string; url?: string; category?: string }): ItemClass {
  const text = `${item.title ?? ""} ${item.category ?? ""} ${item.url ?? ""}`.toLowerCase();
  if (/\baward|awarded|contract (?:signed|awarded)\b/.test(text)) return "award";
  if (/\bappointed|appointment\b/.test(text)) return "appointment";
  if (/\btender\b/.test(text)) return "tender";
  if (/\bbidder|prequalif|shortlist\b/.test(text)) return "bidder_prequalification";
  if (/\bprocurement\b/.test(text)) return "procurement";
  if (/\bsupplier|contractor\b/.test(text)) return "supplier_contractor";
  if (/\bmilestone|groundbreak|commenc|financial close|construction\b/.test(text)) return "project_milestone";
  if (/\bcareers?|vacanc|hiring\b/.test(text)) return "careers";
  if (/\bcsr|sustainability|esg|net[- ]?zero\b/.test(text)) return "csr_esg";
  if (/\babout|values|vision|mission|who we are|governance|leadership\b/.test(text)) return "corporate";
  if (/\bpartnership|invest|brand|sponsor|campaign\b/.test(text)) return "brand";
  if (!item.title) return "unknown";
  return "irrelevant";
}

/** Qualify a route's universe using the PRE-REGISTERED criteria. */
export function qualifyUniverse(routeId: string, sourceId: string, items: Array<{ title?: string; url?: string; category?: string; publishedAt?: string }>): SourceUniverseQualification {
  const n = items.length;
  const classCounts: Record<string, number> = {};
  for (const it of items) { const cls = classifyItem(it); classCounts[cls] = (classCounts[cls] ?? 0) + 1; }
  const commercial = COMMERCIAL_CLASSES.reduce((a, c) => a + (classCounts[c] ?? 0), 0);
  const corporate = CORPORATE_CLASSES.reduce((a, c) => a + (classCounts[c] ?? 0), 0);
  const commercialSignalRate = n ? Number((commercial / n).toFixed(3)) : 0;
  const corporateNoiseRate = n ? Number((corporate / n).toFixed(3)) : 0;
  const titleCoverage = n ? Number((items.filter((i) => i.title && i.title.trim().length > 3).length / n).toFixed(3)) : 0;
  const dateCoverage = n ? Number((items.filter((i) => i.publishedAt && !Number.isNaN(Date.parse(i.publishedAt))).length / n).toFixed(3)) : 0;
  const urls = items.map((i) => i.url).filter(Boolean) as string[];
  const duplicateRate = urls.length ? Number((1 - new Set(urls).size / urls.length).toFixed(3)) : 0;

  const c = QUALIFICATION_CRITERIA;
  const reasons: string[] = [];
  let qualified = true;
  if (n < c.minSampledItems) { qualified = false; reasons.push(`sample ${n} < ${c.minSampledItems}`); }
  if (commercialSignalRate < c.minCommercialSignalRate) { qualified = false; reasons.push(`commercial-signal ${commercialSignalRate} < ${c.minCommercialSignalRate}`); }
  if (corporateNoiseRate > c.maxCorporateNoiseRate) { qualified = false; reasons.push(`corporate-noise ${corporateNoiseRate} > ${c.maxCorporateNoiseRate}`); }
  if (titleCoverage < c.minTitleCoverage) { qualified = false; reasons.push(`title-coverage ${titleCoverage} < ${c.minTitleCoverage} (needs enrichment first)`); }
  if (qualified) reasons.push(`commercial ${commercialSignalRate}, corporate ${corporateNoiseRate}, titles ${titleCoverage}`);

  return {
    routeId, sourceId, sampledItems: n, classCounts,
    commercialSignalRate, corporateNoiseRate, titleCoverage, dateCoverage, duplicateRate,
    qualifiedForPoweredRun: qualified, qualificationReason: reasons.join("; "),
  };
}
