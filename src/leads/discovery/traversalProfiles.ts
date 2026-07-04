// Phase-5 Move 3 — per-source deep traversal profiles + Move 5 attachment graph.
//
// Replaces generic shallow crawling with source-specific depth strategies:
// bounded depth, explicit allow/deny path patterns, relevance gate, and a
// linked-document attachment graph. Skips careers/privacy/investor pages unless
// relevant; dedups shared documents; records the traversal path and rejections;
// no site-wide uncontrolled crawl.

export interface SourceTraversalProfile {
  sourceId: string;
  entrypoints: string[];
  allowedPathPatterns: string[]; // regex source strings
  deniedPathPatterns: string[];
  articleSelectors?: string[];
  documentSelectors?: string[];
  paginationStrategy?: "link_next" | "url_param" | "none";
  maxDepth: number;
  maxPagesPerRun: number;
  maxDocumentsPerRun: number;
  renderRequired: boolean;
  relevanceGate: string; // human description of the gate
  canonicalisationPolicy: string;
  refreshStrategy: string;
}

// Default deny: careers/privacy/investor/legal/cookie pages (unless a profile
// overrides). These consume budget without commercial yield.
export const DEFAULT_DENY = [
  "/careers?/", "/jobs?/", "/privacy", "/cookie", "/terms", "/legal/", "/sitemap\\.xml",
  "/investor-relations/(?!.*award)", "/csr/", "/sustainability/(?!.*project)",
];

export function defaultTraversalProfile(sourceId: string, entrypoints: string[], over: Partial<SourceTraversalProfile> = {}): SourceTraversalProfile {
  return {
    sourceId,
    entrypoints,
    allowedPathPatterns: ["/news", "/media", "/press", "/projects?", "/procurement", "/tenders?", "/awards?", "/suppliers?", "/20\\d\\d/"],
    deniedPathPatterns: DEFAULT_DENY,
    paginationStrategy: "link_next",
    maxDepth: 2,
    maxPagesPerRun: 25,
    maxDocumentsPerRun: 20,
    renderRequired: false,
    relevanceGate: "article/document must mention award/tender/project/consultant/EPC/supplier/registration",
    canonicalisationPolicy: "strip tracking params + AMP; dedup by canonical",
    refreshStrategy: "weekly for indexes; daily for award pages during active procurement",
    ...over,
  };
}

/** Is a URL allowed by a profile (allowed pattern matches AND no deny match)? */
export function pathAllowed(profile: SourceTraversalProfile, url: string): { allowed: boolean; reason: string } {
  let path: string;
  try { path = new URL(url).pathname; } catch { return { allowed: false, reason: "unparseable url" }; }
  for (const deny of profile.deniedPathPatterns) {
    if (new RegExp(deny, "i").test(path)) return { allowed: false, reason: `denied by pattern ${deny}` };
  }
  const allowedHit = profile.allowedPathPatterns.some((p) => new RegExp(p, "i").test(path));
  return allowedHit ? { allowed: true, reason: "allowed pattern matched" } : { allowed: false, reason: "no allowed pattern matched" };
}

// ── Move 5 — linked document crawl + attachment graph ───────────────────────

export type AttachmentPredicate =
  | "LINKS_TO" | "SUPERSEDES" | "AMENDS" | "DESCRIBES" | "LISTS" | "NAMES" | "DEFINES";

export interface DocumentLink {
  url: string;
  anchorText: string;
  fileType: string; // pdf | xlsx | csv | zip | docx | unknown
  fromPage: string;
  sizeHintBytes?: number;
}

const DOC_HREF = /<a[^>]+href=["']([^"']+\.(pdf|xlsx?|csv|docx?|zip))(?:\?[^"']*)?["'][^>]*>([^<]{0,120})<\/a>/gi;
const DOC_KIND_HINT: Array<{ re: RegExp; kind: string }> = [
  { re: /tender|rfp|rfq|eoi/i, kind: "tender_notice" },
  { re: /award|result/i, kind: "award_notice" },
  { re: /bidder|bid result/i, kind: "bidder_list" },
  { re: /prequalif|pq/i, kind: "prequalification" },
  { re: /procurement plan|forward programme/i, kind: "procurement_plan" },
  { re: /categor|cpv|unspsc|work group/i, kind: "category_list" },
  { re: /registration|supplier guide/i, kind: "registration_manual" },
  { re: /amendment|corrigendum|addendum/i, kind: "amendment" },
];

/** Mine document links from a page. Only public links; bounded by the caller. */
export function mineDocumentLinks(html: string, pageUrl: string): DocumentLink[] {
  const out: DocumentLink[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  DOC_HREF.lastIndex = 0;
  while ((m = DOC_HREF.exec(html)) !== null) {
    let url: string;
    try { url = new URL(m[1]!, pageUrl).href; } catch { continue; }
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ url, anchorText: (m[3] ?? "").trim(), fileType: (m[2] ?? "").toLowerCase(), fromPage: pageUrl });
  }
  return out;
}

export interface AttachmentEdge {
  fromId: string;
  predicate: AttachmentPredicate;
  toId: string;
  anchorText?: string;
  contentHash?: string;
  evidence: string;
}

/** Classify a document link into its attachment-graph relation to the page +
 *  the likely document kind (from anchor text). */
export function classifyAttachment(link: DocumentLink): { kind: string; predicate: AttachmentPredicate } {
  const kindHit = DOC_KIND_HINT.find((h) => h.re.test(link.anchorText));
  const kind = kindHit?.kind ?? "document";
  const predicate: AttachmentPredicate =
    kind === "amendment" ? "AMENDS"
    : kind === "award_notice" ? "NAMES"
    : kind === "bidder_list" ? "LISTS"
    : kind === "category_list" ? "DEFINES"
    : "LINKS_TO";
  return { kind, predicate };
}

/** Hash-dedup a set of fetched documents; flag superseded by amendment date. */
export function dedupDocuments(docs: Array<{ id: string; contentHash: string; kind: string; date?: string }>): { canonical: string[]; duplicates: Array<{ id: string; duplicateOf: string }>; superseded: Array<{ id: string; supersededBy: string }> } {
  const byHash = new Map<string, string>();
  const duplicates: Array<{ id: string; duplicateOf: string }> = [];
  const canonical: string[] = [];
  for (const d of docs) {
    const existing = byHash.get(d.contentHash);
    if (existing) duplicates.push({ id: d.id, duplicateOf: existing });
    else { byHash.set(d.contentHash, d.id); canonical.push(d.id); }
  }
  // Supersession: within amendments, an older-dated amendment is superseded by a newer one.
  const amendments = docs.filter((d) => d.kind === "amendment" && d.date && canonical.includes(d.id)).sort((a, b) => Date.parse(a.date!) - Date.parse(b.date!));
  const superseded: Array<{ id: string; supersededBy: string }> = [];
  for (let i = 0; i < amendments.length - 1; i++) superseded.push({ id: amendments[i]!.id, supersededBy: amendments[i + 1]!.id });
  return { canonical, duplicates, superseded };
}

/** Unsafe archives (password-protected) route to human review, never auto-extracted. */
export function archiveSafety(entry: { encrypted?: boolean; sizeBytes: number; maxBytes: number }): { safe: boolean; reason: string } {
  if (entry.encrypted) return { safe: false, reason: "password-protected archive → HumanReviewQueue (never auto-extracted)" };
  if (entry.sizeBytes > entry.maxBytes) return { safe: false, reason: `archive exceeds ${entry.maxBytes} bytes → review` };
  return { safe: true, reason: "within bounds, unencrypted" };
}
