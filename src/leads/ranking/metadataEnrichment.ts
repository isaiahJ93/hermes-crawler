// Phase-8 Move 2 — cheap metadata pre-enrichment + Move 3 conflict resolution.
//
// Enriches bare-sitemap URLs BEFORE ranking without paying full body-extraction
// cost: a bounded preflight extracting only title/h1/meta/OG/JSON-LD/date +
// document links + shell/login/paywall signal. Strict byte + time caps, no full-
// body parsing. Metadata CANNOT create a relationship or a lead.

export type EnrichQuality = "rich" | "usable" | "thin" | "shell" | "blocked" | "failed";
export type EnrichMethod = "head" | "range_get" | "bounded_static_get" | "embedded_metadata" | "render_fallback";

export interface CandidateMetadataEnvelope {
  candidateId: string;
  sourceId: string;
  url: string;
  finalUrl?: string;
  canonicalUrl?: string;
  title?: string;
  heading?: string;
  description?: string;
  openGraphTitle?: string;
  openGraphDescription?: string;
  jsonLdHeadline?: string;
  jsonLdType?: string;
  publishedAt?: string;
  category?: string;
  linkedDocuments: Array<{ url: string; anchorText?: string; fileName?: string; likelyType?: string }>;
  acquisitionMethod: EnrichMethod;
  bytesRead: number;
  latencyMs: number;
  contentHash?: string;
  quality: EnrichQuality;
  failureReason?: string;
  enrichedAt: string;
}

const TITLE = /<title[^>]*>([^<]{1,300})<\/title>/i;
const H1 = /<h1[^>]*>([\s\S]{1,300}?)<\/h1>/i;
const META_DESC = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,400})["']/i;
const OG_TITLE = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{1,300})["']/i;
const OG_DESC = /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{1,400})["']/i;
const DOC_LINK = /<a[^>]+href=["']([^"']+\.(pdf|xlsx?|csv|docx?|zip))(?:\?[^"']*)?["'][^>]*>([^<]{0,120})<\/a>/gi;
const SHELL = /<div[^>]+id=["']?(?:root|app|__next)["']?/i;
const LOGIN = /name=["']?(?:password|login)["']?/i;
const PAYWALL = /subscribe to (?:read|continue)|sign in to read/i;

function djb2(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16); }
function clean(s?: string): string | undefined { return s ? s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() || undefined : undefined; }

export interface EnrichInput {
  candidateId: string;
  sourceId: string;
  url: string;
  now: string;
  // The bounded preflight response (HEAD/bounded-GET); html is a CAPPED prefix.
  response?: { httpStatus?: number; finalUrl?: string; htmlPrefix?: string; bytesRead?: number; latencyMs?: number; botChallenge?: boolean };
  method?: EnrichMethod;
  maxBytes?: number;
}

/** Enrich one candidate from a bounded preflight response. Extracts metadata
 *  only — never a full body; never asserts a relationship. */
export function enrichCandidate(input: EnrichInput): CandidateMetadataEnvelope {
  const base: CandidateMetadataEnvelope = {
    candidateId: input.candidateId, sourceId: input.sourceId, url: input.url,
    linkedDocuments: [], acquisitionMethod: input.method ?? "bounded_static_get",
    bytesRead: input.response?.bytesRead ?? 0, latencyMs: input.response?.latencyMs ?? 0,
    quality: "failed", enrichedAt: input.now,
  };
  const r = input.response;
  if (!r || r.botChallenge) return { ...base, quality: "blocked", failureReason: r?.botChallenge ? "bot_challenge" : "no_response" };
  if (!r.httpStatus || r.httpStatus >= 400) return { ...base, quality: "failed", failureReason: `http_${r.httpStatus ?? "none"}` };
  const html = r.htmlPrefix ?? "";
  if (!html.trim()) return { ...base, quality: "failed", failureReason: "empty" };

  // JSON-LD (bounded — first block only).
  let jsonLdHeadline: string | undefined; let jsonLdType: string | undefined; let jsonLdDate: string | undefined;
  const ld = html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]{0,2000}?)<\/script>/i)?.[1];
  if (ld) { try { const p = JSON.parse(ld); const it = Array.isArray(p) ? p[0] : p; jsonLdHeadline = clean(it?.headline); jsonLdType = it?.["@type"]; jsonLdDate = it?.datePublished; } catch { /* ignore */ } }

  const title = clean(html.match(TITLE)?.[1]);
  const heading = clean(html.match(H1)?.[1]);
  const description = clean(html.match(META_DESC)?.[1]);
  const ogTitle = clean(html.match(OG_TITLE)?.[1]);
  const ogDesc = clean(html.match(OG_DESC)?.[1]);

  const linkedDocuments: CandidateMetadataEnvelope["linkedDocuments"] = [];
  let m: RegExpExecArray | null; DOC_LINK.lastIndex = 0;
  while ((m = DOC_LINK.exec(html)) !== null && linkedDocuments.length < 20) {
    try { linkedDocuments.push({ url: new URL(m[1]!, input.url).href, anchorText: clean(m[3]), fileName: m[1]!.split("/").pop(), likelyType: m[2]!.toLowerCase() }); } catch { /* ignore */ }
  }

  const isShell = SHELL.test(html) && !title && !heading;
  const isBlocked = LOGIN.test(html) || PAYWALL.test(html);
  let quality: EnrichQuality;
  if (isBlocked) quality = "blocked";
  else if (isShell) quality = "shell";
  else if (title && (heading || description || jsonLdHeadline)) quality = "rich";
  else if (title || heading || ogTitle || jsonLdHeadline) quality = "usable";
  else quality = "thin";

  return {
    ...base,
    finalUrl: r.finalUrl, title, heading, description,
    openGraphTitle: ogTitle, openGraphDescription: ogDesc,
    jsonLdHeadline, jsonLdType, publishedAt: jsonLdDate,
    linkedDocuments,
    contentHash: djb2(html.slice(0, input.maxBytes ?? 8000)),
    quality, failureReason: quality === "blocked" ? (isBlocked ? "login_or_paywall" : "bot") : quality === "shell" ? "spa_shell" : undefined,
  };
}

// ── Move 3 — metadata confidence + conflict resolution ──────────────────────

export interface MetadataConflict {
  candidateId: string;
  field: string;
  values: Array<{ value: string; source: string; confidence: number }>;
  selectedValue?: string;
  resolutionReason?: string;
  reviewRequired: boolean;
}

// Confidence order for a title-like field (higher wins). Canonical/index title
// generally outranks a generic site <title>; <h1> outranks boilerplate.
const TITLE_CONFIDENCE: Record<string, number> = {
  rss_title: 0.9, sitemap_news_title: 0.9, jsonld_headline: 0.85, og_title: 0.8,
  h1: 0.75, archive_title: 0.7, html_title: 0.5, url_slug: 0.3,
};

/** Resolve a title conflict across metadata sources. Retains all values; never
 *  silently overwrites; unresolved material disagreement → review. */
export function resolveTitle(candidateId: string, values: Array<{ value: string; source: string }>): MetadataConflict {
  const scored = values
    .filter((v) => v.value && v.value.trim())
    .map((v) => ({ value: v.value.trim(), source: v.source, confidence: TITLE_CONFIDENCE[v.source] ?? 0.4 }))
    .sort((a, b) => b.confidence - a.confidence);
  if (scored.length === 0) return { candidateId, field: "title", values: [], reviewRequired: false };
  const top = scored[0]!;
  // Material disagreement: top two are near-equal confidence but very different text.
  const second = scored[1];
  const materialConflict = Boolean(second && Math.abs(top.confidence - second.confidence) < 0.1 && !similar(top.value, second.value));
  return {
    candidateId, field: "title", values: scored,
    selectedValue: top.value,
    resolutionReason: `${top.source} (confidence ${top.confidence})`,
    reviewRequired: materialConflict,
  };
}

function similar(a: string, b: string): boolean {
  const na = a.toLowerCase().replace(/[^a-z0-9]+/g, ""); const nb = b.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return na.includes(nb) || nb.includes(na);
}

/** The best available title from an envelope + index title, with provenance. */
export function bestTitle(envelope: CandidateMetadataEnvelope, indexTitle?: string): { title?: string; conflict: MetadataConflict } {
  const conflict = resolveTitle(envelope.candidateId, [
    ...(indexTitle ? [{ value: indexTitle, source: "rss_title" }] : []),
    ...(envelope.jsonLdHeadline ? [{ value: envelope.jsonLdHeadline, source: "jsonld_headline" }] : []),
    ...(envelope.openGraphTitle ? [{ value: envelope.openGraphTitle, source: "og_title" }] : []),
    ...(envelope.heading ? [{ value: envelope.heading, source: "h1" }] : []),
    ...(envelope.title ? [{ value: envelope.title, source: "html_title" }] : []),
  ]);
  return { title: conflict.selectedValue, conflict };
}
