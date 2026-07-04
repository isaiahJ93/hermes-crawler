// Phase-6 Move 2 — article body acquisition pipeline + Move 3 relevance v2.
//
// Fetches and normalizes full article bodies from discovered URLs, with content-
// quality validation that REJECTS navigation-only shell pages. Deterministic
// idempotency key + content/meaningful hashing for dedup. Two-stage relevance
// (index high-recall + body high-precision).

import { canonicalise } from "./articleDiscovery";
import { normalizeForDiff } from "../../changes/normalize";

export interface ArticleBody {
  canonicalUrl: string;
  source: string;
  title?: string;
  subtitle?: string;
  publicationDate?: string;
  updateDate?: string;
  author?: string;
  language: string;
  body: string;
  articleType?: string;
  sourceAuthority: string;
  acquisitionMethod: "static_fetch" | "json_ld" | "public_api" | "render";
  contentHash: string;
  meaningfulHash: string;
  firstSeenAt: string;
  lastConfirmedAt: string;
  discoveryPath: string;
}

export type BodyAcquisition =
  | { ok: true; body: ArticleBody }
  | { ok: false; reason: "shell_only" | "too_short" | "paywall" | "empty" | "bad_canonical" | "duplicate" | "unreachable" };

const MIN_MEANINGFUL_CHARS = 400;
const MAX_BOILERPLATE_RATIO = 0.85;

function djb2(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16); }

function detectLanguage(text: string): string {
  const arabic = (text.match(/[؀-ۿ]/g) ?? []).length;
  return arabic > text.length * 0.15 ? "ar" : "en";
}

// Extract the article body from raw HTML/JSON-LD, stripping nav/boilerplate.
function extractBody(raw: { html?: string; jsonLd?: { articleBody?: string; headline?: string; datePublished?: string; author?: string }; articleText?: string }): { body: string; title?: string; date?: string; author?: string; method: ArticleBody["acquisitionMethod"] } {
  if (raw.jsonLd?.articleBody && raw.jsonLd.articleBody.length > MIN_MEANINGFUL_CHARS) {
    return { body: raw.jsonLd.articleBody, title: raw.jsonLd.headline, date: raw.jsonLd.datePublished, author: raw.jsonLd.author, method: "json_ld" };
  }
  if (raw.articleText) return { body: raw.articleText, method: "static_fetch" };
  const html = raw.html ?? "";
  // Prefer <article>…</article>; else strip tags.
  const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ?? html;
  const text = article.replace(/<(script|style|nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const title = html.match(/<h1[^>]*>([^<]+)<\/h1>/i)?.[1]?.trim();
  return { body: text, title, method: "static_fetch" };
}

// Ratio of nav/boilerplate words (very short lines, menu-like) to total.
function boilerplateRatio(html: string): number {
  const navMatches = (html.match(/<(?:nav|header|footer|aside)\b/gi) ?? []).length;
  const totalBlocks = (html.match(/<(?:nav|header|footer|aside|article|main|section)\b/gi) ?? []).length || 1;
  return navMatches / totalBlocks;
}

export interface BodyInput {
  url: string;
  source: string;
  sourceAuthority: string;
  discoveryPath: string;
  now: string;
  raw: { httpStatus?: number; html?: string; articleText?: string; jsonLd?: { articleBody?: string; headline?: string; datePublished?: string; author?: string }; botChallenge?: boolean };
  seenContentHashes?: Set<string>;
}

/** Acquire + validate an article body. Rejects shells, too-short, paywall,
 *  and duplicates. Deterministic content + meaningful hashes for dedup. */
export function acquireArticleBody(input: BodyInput): BodyAcquisition {
  if (input.raw.botChallenge) return { ok: false, reason: "unreachable" };
  if (!input.raw.httpStatus || input.raw.httpStatus >= 400) return { ok: false, reason: "unreachable" };
  const html = input.raw.html ?? "";
  if (/paywall|subscribe to (?:read|continue)|sign in to read/i.test(html) && (input.raw.articleText ?? "").length < MIN_MEANINGFUL_CHARS) {
    return { ok: false, reason: "paywall" };
  }
  const extracted = extractBody(input.raw);
  if (!extracted.body.trim()) return { ok: false, reason: "empty" };
  if (extracted.body.length < MIN_MEANINGFUL_CHARS) return { ok: false, reason: "too_short" };
  if (html && boilerplateRatio(html) > MAX_BOILERPLATE_RATIO && extracted.body.length < MIN_MEANINGFUL_CHARS * 2) {
    return { ok: false, reason: "shell_only" };
  }
  const canonicalUrl = canonicalise(input.url);
  const contentHash = djb2(extracted.body);
  if (input.seenContentHashes?.has(contentHash)) return { ok: false, reason: "duplicate" };
  const meaningfulHash = djb2(normalizeForDiff(extracted.body));

  return {
    ok: true,
    body: {
      canonicalUrl, source: input.source, title: extracted.title,
      publicationDate: extracted.date, author: extracted.author,
      language: detectLanguage(extracted.body), body: extracted.body,
      sourceAuthority: input.sourceAuthority, acquisitionMethod: extracted.method,
      contentHash, meaningfulHash, firstSeenAt: input.now, lastConfirmedAt: input.now,
      discoveryPath: input.discoveryPath,
    },
  };
}

/** Deterministic idempotency key for a body-fetch job. */
export function bodyJobKey(url: string): string {
  return `body.${djb2(canonicalise(url))}`;
}

// ── Move 3 — article relevance classifier v2 (two-stage) ────────────────────

export type ArticleRelevance = "high" | "medium" | "research_candidate" | "irrelevant" | "human_review";

const COMMERCIAL_TERMS = ["award", "awarded", "contract", "tender", "epc", "consultant", "appointed", "prequalif", "subcontract", "supplier", "financing", "financial close", "package", "lot", "bidder", "registration", "procurement", "consortium", "joint venture"];
const REJECT_TERMS = ["csr", "sustainability report", "wellbeing", "employee of", "ramadan", "lifestyle", "sponsorship of", "charity", "awareness campaign"];

/** Stage 1 — index-level relevance (HIGH RECALL): title/URL/teaser signals. */
export function indexRelevance(input: { title?: string; url: string; teaser?: string; category?: string }): { relevant: boolean; reason: string; matched: string[] } {
  const text = `${input.title ?? ""} ${input.teaser ?? ""} ${input.category ?? ""} ${input.url}`.toLowerCase();
  const matched = COMMERCIAL_TERMS.filter((t) => text.includes(t));
  if (matched.length > 0) return { relevant: true, reason: "commercial terms in index metadata", matched };
  // Recall bias: keep project/company-looking articles even without a hard term.
  if (/\bproject|scheme|development|plant|facility|infrastructure\b/.test(text)) return { relevant: true, reason: "project context — kept for body check (recall bias)", matched: [] };
  return { relevant: false, reason: "no commercial or project signal in index metadata", matched: [] };
}

/** Stage 2 — body-level relevance (HIGH PRECISION): named entities + award/
 *  procurement language decide the grade. */
export function bodyRelevance(body: string): { grade: ArticleRelevance; reason: string; signals: string[] } {
  const lower = body.toLowerCase();
  if (REJECT_TERMS.some((t) => lower.includes(t)) && !COMMERCIAL_TERMS.some((t) => lower.includes(t))) {
    return { grade: "irrelevant", reason: "brand/ESG/lifestyle content with no commercial event", signals: [] };
  }
  const signals = COMMERCIAL_TERMS.filter((t) => lower.includes(t));
  const hasCompany = /\b(?:LLC|WLL|PJSC|Contracting|Construction|Engineering|Consultants?)\b/.test(body);
  const hasAward = /\baward|awarded|appointed|won|selected as\b/i.test(body);
  if (hasAward && hasCompany && signals.length >= 2) return { grade: "high", reason: "explicit award/appointment + named company", signals };
  if (signals.length >= 2 && hasCompany) return { grade: "medium", reason: "commercial signals + named company", signals };
  if (signals.length >= 1) return { grade: "research_candidate", reason: "some commercial signal, incomplete", signals };
  return { grade: "irrelevant", reason: "no commercial signal in body", signals: [] };
}
