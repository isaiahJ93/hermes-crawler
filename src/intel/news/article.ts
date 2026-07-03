/**
 * News article extraction (Phase 5 WS2/3/4). Produces a typed NewsArticle from a
 * crawled page: canonical resolution, timestamp CANDIDATES with confidence (never
 * silently pick an uncertain date), body extraction, and paywall/consent
 * classification. Deterministic + evidence-anchored. Never bypasses paywalls.
 */
import { load } from "cheerio";
import { createHash } from "node:crypto";
import { normalizeUrl } from "./discovery";
import { makeEvidence, evidenceHash } from "../provenance";
import type { NewsArticle, TimestampCandidate, PaywallStatus, FieldEvidence } from "../types";

const hash = (s: string) => createHash("sha256").update(s.replace(/\s+/g, " ").trim()).digest("hex").slice(0, 32);

function jsonLd($: ReturnType<typeof load>): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  $('script[type="application/ld+json"]').each((_, s) => {
    try {
      const p = JSON.parse($(s).contents().text());
      const arr = Array.isArray(p) ? p : (p && typeof p === "object" && Array.isArray((p as { "@graph"?: unknown[] })["@graph"]) ? (p as { "@graph": unknown[] })["@graph"] : [p]);
      for (const o of arr) if (o && typeof o === "object") out.push(o as Record<string, unknown>);
    } catch { /* ignore malformed */ }
  });
  return out;
}

const isArticleType = (t: unknown): boolean => {
  const s = Array.isArray(t) ? t.join(" ") : String(t ?? "");
  return /article|newsarticle|blogposting|report/i.test(s);
};

/** Resolve the canonical URL from rel=canonical, og:url, JSON-LD, then normalize. */
export function resolveCanonical($: ReturnType<typeof load>, ld: Record<string, unknown>[], sourceUrl: string): { canonicalUrl: string; evidence: string } {
  const rel = $('link[rel="canonical"]').attr("href");
  const og = $('meta[property="og:url"]').attr("content");
  const article = ld.find(o => isArticleType(o["@type"]));
  const mainEntity = article?.mainEntityOfPage;
  const ldUrl = typeof mainEntity === "string" ? mainEntity : (mainEntity && typeof mainEntity === "object" ? (mainEntity as { "@id"?: string })["@id"] : undefined) ?? (typeof article?.url === "string" ? article.url : undefined);
  const pick = rel || ldUrl || og;
  let source = rel ? "rel=canonical" : ldUrl ? "jsonld:mainEntityOfPage" : og ? "og:url" : "source_url";
  let abs = sourceUrl;
  try { abs = pick ? new URL(pick, sourceUrl).href : sourceUrl; } catch { source = "source_url"; }
  return { canonicalUrl: normalizeUrl(abs), evidence: `${source}: ${pick ?? sourceUrl}` };
}

/** Gather timestamp candidates from every source, each with a confidence. */
export function timestampCandidates($: ReturnType<typeof load>, ld: Record<string, unknown>[], which: "published" | "updated"): TimestampCandidate[] {
  const out: TimestampCandidate[] = [];
  const push = (value: string | undefined, source: string, confidence: number) => {
    if (!value) return;
    const t = Date.parse(value);
    if (Number.isFinite(t)) out.push({ value: new Date(t).toISOString(), source, confidence });
  };
  const art = ld.find(o => isArticleType(o["@type"]));
  if (which === "published") {
    push(art?.datePublished as string, "jsonld:datePublished", 0.95);
    push($('meta[property="article:published_time"]').attr("content"), "og:article:published_time", 0.9);
    push($("time[datetime][pubdate], time[itemprop=datePublished]").attr("datetime"), "time[pubdate]", 0.8);
    push($("time[datetime]").first().attr("datetime"), "time", 0.6);
  } else {
    push(art?.dateModified as string, "jsonld:dateModified", 0.95);
    push($('meta[property="article:modified_time"]').attr("content"), "og:article:modified_time", 0.9);
    push($("time[itemprop=dateModified]").attr("datetime"), "time[dateModified]", 0.8);
  }
  return out.sort((a, b) => b.confidence - a.confidence);
}

const PAYWALL_MARKERS = /subscribe to (?:read|continue)|subscription required|to continue reading|already a subscriber|create a (?:free )?account to (?:read|continue)|sign in to read|register to (?:read|continue)|this (?:article|content) is for subscribers/i;
const REMOVED_MARKERS = /page not found|article (?:not found|has been removed|no longer available)|410 gone/i;

/** Classify access — never treat a headline + subscribe prompt as a full article. */
export function classifyPaywall($: ReturnType<typeof load>, ld: Record<string, unknown>[], bodyText: string, botChallenge: boolean, httpStatus?: number): PaywallStatus {
  if (botChallenge) return "bot_wall";
  if (httpStatus === 451) return "region_wall";
  if (httpStatus === 404 || httpStatus === 410 || REMOVED_MARKERS.test(bodyText.slice(0, 2000))) return "article_removed";
  const art = ld.find(o => isArticleType(o["@type"]));
  const free = art?.isAccessibleForFree;
  const declaredPaid = free === false || free === "False" || free === "false";
  const marker = PAYWALL_MARKERS.test(bodyText);
  // A paywall SIGNAL classifies as a paywall regardless of length — a headline plus
  // subscribe prompt is a hard paywall, not a successfully acquired article. Only a
  // metered preview (substantial body alongside the prompt) counts as partial.
  if (declaredPaid || marker) return bodyText.trim().length > 600 ? "metered_preview" : "hard_paywall";
  if (/consent|accept all cookies|manage your (?:cookie|privacy)/i.test(bodyText.slice(0, 1500)) && bodyText.trim().length < 400) return "consent_wall";
  if (/create (?:a )?(?:free )?account|register (?:free|now)/i.test(bodyText.slice(0, 1500)) && bodyText.trim().length < 400) return "registration_wall";
  if (bodyText.trim().length < 80) return "empty_shell"; // no signal, no content
  return "fully_public";
}

export interface ArticleInput {
  html: string;
  sourceUrl: string;
  articleBody?: string; // the crawler's already-extracted main content (evidence)
  botChallenge?: boolean;
  httpStatus?: number;
  publisher?: string;
  crawlTimestamp: string;
  extractionRoute: string;
  supplied?: { title?: string; publishedAt?: string; updatedAt?: string; sourceVariant?: string };
}

export function extractNewsArticle(input: ArticleInput): NewsArticle {
  const $ = load(input.html);
  const ld = jsonLd($);
  const art = ld.find(o => isArticleType(o["@type"]));
  const { canonicalUrl, evidence: canonEv } = resolveCanonical($, ld, input.sourceUrl);
  const publisherDomain = (() => { try { return new URL(canonicalUrl).hostname.replace(/^www\./, ""); } catch { return undefined; } })();

  const headline = (art?.headline as string) || $('meta[property="og:title"]').attr("content") || $("h1").first().text().trim() || input.supplied?.title || undefined;
  const subheadline = (art?.description as string) || $('meta[name="description"]').attr("content") || undefined;
  const authors = extractAuthors($, art);
  const publishedCandidates = timestampCandidates($, ld, "published");
  const updatedCandidates = timestampCandidates($, ld, "updated");
  // Fold in feed-supplied timestamps as lower-confidence candidates.
  if (input.supplied?.publishedAt) publishedCandidates.push({ value: input.supplied.publishedAt, source: "feed", confidence: 0.55 });
  const publishedAt = (publishedCandidates[0]?.confidence ?? 0) >= 0.6 ? publishedCandidates[0]!.value : undefined; // don't silently pick uncertain
  const updatedAt = (updatedCandidates[0]?.confidence ?? 0) >= 0.6 ? updatedCandidates[0]!.value : undefined;

  const body = (input.articleBody ?? "").trim();
  const bodyForPaywall = body || load(input.html)("body").text().replace(/\s+/g, " ").trim();
  const paywallStatus = classifyPaywall($, ld, bodyForPaywall, !!input.botChallenge, input.httpStatus);
  const consentStatus = paywallStatus === "consent_wall" ? "consent_wall" : "none";

  const language = $("html").attr("lang")?.split("-")[0] || (art?.inLanguage as string) || undefined;
  const outboundLinks = extractOutbound($, canonicalUrl);
  const images = extractImages($, art, input.sourceUrl);

  const articleId = hash(`${canonicalUrl}`);
  const contentHash = body ? hash(body) : undefined;
  const meaningfulHash = body ? hash(body.replace(/\d{1,2}:\d{2}|\b(19|20)\d{2}\b/g, "").replace(/\s+/g, " ")) : undefined;

  const provenance: FieldEvidence[] = [];
  const ev = (fieldPath: string, value: unknown, evidenceText: string, extractor: string, confidence: number) =>
    provenance.push(makeEvidence({ fieldPath, value, sourceUrl: input.sourceUrl, canonicalUrl, evidenceText, extractor, extractionRoute: input.extractionRoute, crawlTimestamp: input.crawlTimestamp, confidence }));
  if (headline) ev("headline", headline, headline, art?.headline ? "jsonld" : "meta:og", art?.headline ? 0.95 : 0.8);
  ev("canonicalUrl", canonicalUrl, canonEv, canonEv.split(":")[0]!, 0.9);
  if (publishedAt) ev("publishedAt", publishedAt, publishedCandidates[0]!.source, publishedCandidates[0]!.source.split(":")[0]!, publishedCandidates[0]!.confidence);
  for (const a of authors) ev("authors[]", a, a, art?.author ? "jsonld" : "heuristic", 0.7);

  const completeness = paywallStatus === "fully_public" ? Math.min(1, body.length / 1500) : paywallStatus === "metered_preview" ? 0.5 : 0.15;

  return {
    articleId,
    canonicalUrl,
    publisher: input.publisher ?? publisherDomain,
    publisherDomain,
    headline,
    subheadline,
    authors,
    publishedAt,
    updatedAt,
    publishedCandidates,
    updatedCandidates,
    language,
    articleBody: paywallStatus === "hard_paywall" || paywallStatus === "empty_shell" ? undefined : body || undefined,
    sections: [],
    summary: subheadline,
    categories: extractList($, art, "articleSection"),
    tags: extractMetaList($, "article:tag"),
    entities: [],
    locations: [],
    organisations: [],
    people: authors,
    products: [],
    projects: [],
    events: [],
    outboundLinks,
    citedSources: outboundLinks.filter(l => publisherDomain && !l.includes(publisherDomain)),
    images,
    paywallStatus,
    consentStatus,
    extractionConfidence: Math.round(completeness * 100) / 100,
    provenance,
    sourceVariants: [{ url: input.sourceUrl, kind: input.supplied?.sourceVariant ?? "rendered_article_page", usedForContent: true }],
    firstSeenAt: input.crawlTimestamp,
    lastSeenAt: input.crawlTimestamp,
    contentHash,
    meaningfulHash,
    version: 1,
  };
}

function extractAuthors($: ReturnType<typeof load>, art?: Record<string, unknown>): string[] {
  const out = new Set<string>();
  const a = art?.author;
  const names = Array.isArray(a) ? a : a ? [a] : [];
  for (const n of names) { const nm = typeof n === "string" ? n : (n as { name?: string })?.name; if (nm) out.add(nm.trim()); }
  $('meta[name="author"], meta[property="article:author"]').each((_, m) => { const c = $(m).attr("content"); if (c && !/^https?:/.test(c)) out.add(c.trim()); });
  return [...out].slice(0, 10);
}
function extractOutbound($: ReturnType<typeof load>, base: string): string[] {
  const out = new Set<string>();
  $("article a[href], main a[href]").each((_, a) => { const h = $(a).attr("href"); if (!h) return; try { const abs = new URL(h, base).href; if (/^https?:/.test(abs)) out.add(abs); } catch { /* */ } });
  return [...out].slice(0, 100);
}
function extractImages($: ReturnType<typeof load>, art: Record<string, unknown> | undefined, base: string): string[] {
  const out = new Set<string>();
  const og = $('meta[property="og:image"]').attr("content"); if (og) try { out.add(new URL(og, base).href); } catch { /* */ }
  const img = art?.image; const imgs = Array.isArray(img) ? img : img ? [img] : [];
  for (const i of imgs) { const u = typeof i === "string" ? i : (i as { url?: string })?.url; if (u) try { out.add(new URL(u, base).href); } catch { /* */ } }
  return [...out].slice(0, 20);
}
function extractList($: ReturnType<typeof load>, art: Record<string, unknown> | undefined, key: string): string[] {
  const v = art?.[key]; return (Array.isArray(v) ? v : v ? [v] : []).map(x => String(x)).slice(0, 20);
}
function extractMetaList($: ReturnType<typeof load>, prop: string): string[] {
  const out: string[] = []; $(`meta[property="${prop}"]`).each((_, m) => { const c = $(m).attr("content"); if (c) out.push(c.trim()); }); return out.slice(0, 30);
}

export { hash as articleHash, evidenceHash as articleEvidenceHash };
