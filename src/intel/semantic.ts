/**
 * Semantic page / typed-block extraction (Phase 5 WS13). Deterministic and
 * evidence-anchored: every block carries its exact source span, a DOM locator,
 * the extraction method and a confidence. Cards (person/service/project) require
 * STRONG layout or schema evidence — a name next to a description is NOT enough.
 *
 * Input is the crawler's raw page HTML (evidence). No LLM.
 */
import { load, type CheerioAPI } from "cheerio";
import { evidenceHash } from "./provenance";
import type { SemanticPage, TypedBlock, SectionNode } from "./types";

// Cheerio's DOM node type is not consistently exported across versions and the
// `.each` callbacks already hand us correctly-typed elements; the helpers only
// read tag/attr/parent, so `any` at the boundary is safe and avoids version skew.
/* eslint-disable @typescript-eslint/no-explicit-any */
type El = any;

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;
const CERT_RE = /\b(ISO\s?\d{4,5}(?::\d{4})?|OHSAS\s?\d+|IEC\s?\d+|API\s?Q?\d+|ASME|CE\s?mark(?:ing)?|SOC\s?2|ITAR|NADCAP|IATF\s?\d+)\b/gi;
const DOC_EXT = /\.(pdf|docx?|xlsx?|pptx?)(?:$|\?)/i;

let blockSeq = 0;
function nextId(prefix: string): string {
  return `${prefix}-${(blockSeq++).toString(36)}`;
}

function locator($: CheerioAPI, el: El): string {
  const parts: string[] = [];
  let cur: El = el;
  let depth = 0;
  while (cur && depth < 5 && (cur).type === "tag") {
    const $el = $(cur);
    const tag = (cur).name ?? "";
    const id = $el.attr("id");
    if (id) { parts.unshift(`${tag}#${id}`); break; }
    const cls = ($el.attr("class") ?? "").split(/\s+/).filter(Boolean)[0];
    parts.unshift(cls ? `${tag}.${cls}` : tag);
    cur = (cur).parent ?? null;
    depth++;
  }
  return parts.join(">");
}

function collectLinks($: CheerioAPI, el: El, baseUrl: string): string[] {
  const out = new Set<string>();
  $(el).find("a[href]").each((_, a) => {
    const href = $(a).attr("href");
    if (!href) return;
    try {
      const abs = new URL(href, baseUrl).href;
      if (/^https?:/.test(abs)) out.add(abs);
    } catch { /* ignore */ }
  });
  return [...out].slice(0, 100);
}

const CHROME_SELECTORS = "script,style,noscript,template,nav,header,footer,aside,[role=navigation],[role=banner],[role=contentinfo],.nav,.navbar,.menu,.footer,.header,.cookie,.consent,.newsletter";

function block(type: TypedBlock["type"], text: string, extractionMethod: string, confidence: number, opts: Partial<TypedBlock> = {}): TypedBlock {
  return { id: nextId(type), type, text: text.slice(0, 8000), rawEvidence: (opts.rawEvidence ?? text).slice(0, 8000), extractionMethod, confidence, links: opts.links ?? [], domLocator: opts.domLocator, data: opts.data };
}

/** Parse JSON-LD scripts → raw objects (strongest structured evidence). */
function parseJsonLd($: CheerioAPI): unknown[] {
  const out: unknown[] = [];
  $('script[type="application/ld+json"]').each((_, s) => {
    const raw = $(s).contents().text();
    if (!raw.trim()) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) out.push(...parsed);
      else if (parsed && typeof parsed === "object" && "@graph" in parsed && Array.isArray((parsed as { "@graph": unknown[] })["@graph"])) out.push(...(parsed as { "@graph": unknown[] })["@graph"]);
      else out.push(parsed);
    } catch { /* malformed JSON-LD is ignored, not guessed */ }
  });
  return out;
}

/** person/address/contact/certification blocks derived ONLY from strong evidence. */
function typedFromJsonLd(objs: unknown[]): TypedBlock[] {
  const out: TypedBlock[] = [];
  for (const o of objs) {
    if (!o || typeof o !== "object") continue;
    const obj = o as Record<string, unknown>;
    const type = String(obj["@type"] ?? "").toLowerCase();
    if (type === "person" && typeof obj.name === "string") {
      out.push(block("personCard", `${obj.name}${obj.jobTitle ? ` — ${obj.jobTitle}` : ""}`, "jsonld", 0.95, { rawEvidence: JSON.stringify(obj).slice(0, 1000), data: { name: obj.name, role: obj.jobTitle } }));
    }
    if (type === "postaladdress" || (obj.address && typeof obj.address === "object")) {
      const a = (type === "postaladdress" ? obj : obj.address) as Record<string, unknown>;
      const parts = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, a.addressCountry].filter(Boolean).join(", ");
      if (parts) out.push(block("address", parts, "jsonld", 0.95, { rawEvidence: JSON.stringify(a).slice(0, 1000), data: a }));
    }
    if (typeof obj.telephone === "string" || typeof obj.email === "string") {
      const c = [obj.telephone, obj.email].filter(Boolean).join(" ");
      out.push(block("contactBlock", c, "jsonld", 0.95, { data: { phone: obj.telephone, email: obj.email } }));
    }
  }
  return out;
}

export interface SemanticInput {
  html: string;
  sourceUrl: string;
  canonicalUrl?: string;
  pageType?: string;
  language?: string;
  metadata?: Record<string, unknown>;
  crawlTimestamp: string;
  extractionRoute: string;
}

export function extractSemanticPage(input: SemanticInput): SemanticPage {
  const $ = load(input.html);
  const jsonLd = parseJsonLd($);
  const blocks: TypedBlock[] = [...typedFromJsonLd(jsonLd)];

  const title = $("title").first().text().trim() || (input.metadata?.title as string) || undefined;

  // Work on a content clone with chrome removed for the visible-block pass.
  const $$ = load(input.html);
  $$(CHROME_SELECTORS).remove();
  const root = $$("main").length ? $$("main") : $$("body");

  // Headings → section tree.
  const sectionTree: SectionNode[] = [];
  const stack: SectionNode[] = [];
  root.find("h1,h2,h3,h4,h5,h6").each((_, h) => {
    const level = Number(($$(h).prop("tagName") ?? "h6").slice(1));
    const text = $$(h).text().replace(/\s+/g, " ").trim();
    if (!text) return;
    const b = block("headingSection", text, "heuristic:heading", 0.9, { domLocator: locator($$, h) });
    blocks.push(b);
    const node: SectionNode = { heading: text, level, blockIds: [b.id], children: [] };
    while (stack.length && stack[stack.length - 1]!.level >= level) stack.pop();
    if (stack.length) stack[stack.length - 1]!.children.push(node);
    else sectionTree.push(node);
    stack.push(node);
  });

  // Tables (real structured tables only).
  root.find("table").each((_, t) => {
    const rows = $$(t).find("tr").length;
    if (rows < 2) return;
    const text = $$(t).text().replace(/\s+/g, " ").trim();
    if (text.length < 20) return;
    blocks.push(block("table", text, "heuristic:table", 0.85, { rawEvidence: $$.html(t) ?? text, domLocator: locator($$, t), links: collectLinks($$, t, input.sourceUrl), data: { rows } }));
  });

  // Lists.
  root.find("ul,ol").each((_, l) => {
    const items = $$(l).children("li").map((_, li) => $$(li).text().replace(/\s+/g, " ").trim()).get().filter(Boolean);
    if (items.length < 2) return;
    blocks.push(block("list", items.join("\n"), "heuristic:list", 0.75, { domLocator: locator($$, l), links: collectLinks($$, l, input.sourceUrl), data: { items } }));
  });

  // Paragraphs (meaningful prose only — skip micro-fragments).
  root.find("p").each((_, p) => {
    const text = $$(p).text().replace(/\s+/g, " ").trim();
    if (text.length < 25) return;
    blocks.push(block("paragraph", text, "heuristic:paragraph", 0.7, { domLocator: locator($$, p), links: collectLinks($$, p, input.sourceUrl) }));
  });

  // Quotes.
  root.find("blockquote").each((_, q) => {
    const text = $$(q).text().replace(/\s+/g, " ").trim();
    if (text.length > 20) blocks.push(block("quote", text, "heuristic:blockquote", 0.8, { domLocator: locator($$, q) }));
  });

  // Definition lists → keyValueRecord.
  root.find("dl").each((_, dl) => {
    const pairs: Record<string, string> = {};
    const dts = $$(dl).find("dt"), dds = $$(dl).find("dd");
    dts.each((i, dt) => { const k = $$(dt).text().trim(); const v = $$(dds[i]).text().trim(); if (k && v) pairs[k] = v; });
    if (Object.keys(pairs).length) blocks.push(block("keyValueRecord", Object.entries(pairs).map(([k, v]) => `${k}: ${v}`).join("\n"), "heuristic:dl", 0.85, { domLocator: locator($$, dl), data: pairs }));
  });

  // Downloadable documents.
  const seenDocs = new Set<string>();
  root.find("a[href]").each((_, a) => {
    const href = $$(a).attr("href");
    if (!href || !DOC_EXT.test(href)) return;
    try {
      const abs = new URL(href, input.sourceUrl).href;
      if (seenDocs.has(abs)) return;
      seenDocs.add(abs);
      blocks.push(block("downloadableDocument", $$(a).text().trim() || abs, "heuristic:doc-link", 0.9, { links: [abs], data: { url: abs, fileType: (href.match(DOC_EXT)?.[1] ?? "").toLowerCase() } }));
    } catch { /* ignore */ }
  });

  // Contact block (emails/phones) — from the visible text, deduped.
  const bodyText = root.text();
  const emails = [...new Set((bodyText.match(EMAIL_RE) ?? []).map(e => e.toLowerCase()))].filter(e => !/\.(png|jpg|gif|svg|webp)$/i.test(e)).slice(0, 30);
  const phones = [...new Set((bodyText.match(PHONE_RE) ?? []).map(p => p.replace(/\s+/g, " ").trim()))].filter(p => p.replace(/\D/g, "").length >= 8 && p.replace(/\D/g, "").length <= 15).slice(0, 30);
  for (const e of emails) blocks.push(block("contactBlock", e, "regex:email", 0.8, { rawEvidence: e, data: { email: e } }));
  for (const p of phones) blocks.push(block("contactBlock", p, "regex:phone", 0.6, { rawEvidence: p, data: { phone: p } }));

  // Certifications.
  const certs = [...new Set((bodyText.match(CERT_RE) ?? []).map(c => c.replace(/\s+/g, " ").trim()))].slice(0, 30);
  for (const c of certs) blocks.push(block("certification", c, "regex:certification", 0.75, { rawEvidence: c, data: { certification: c } }));

  return {
    title,
    canonicalUrl: input.canonicalUrl,
    sourceUrl: input.sourceUrl,
    pageType: input.pageType ?? "unknown",
    language: input.language,
    sectionTree,
    typedBlocks: blocks.map(b => ({ ...b, rawEvidence: b.rawEvidence, evidenceHash: undefined as never })), // hash lives in FieldEvidence, not the block
    metadata: input.metadata ?? {},
    jsonLd,
    provenance: { crawlTimestamp: input.crawlTimestamp, extractionRoute: input.extractionRoute },
  };
}

/** Convenience: does this block carry a hashable evidence span? (for provenance) */
export function blockEvidenceHash(b: TypedBlock): string {
  return evidenceHash(b.rawEvidence || b.text);
}
