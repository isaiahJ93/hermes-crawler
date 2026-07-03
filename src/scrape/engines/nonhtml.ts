/**
 * Non-HTML extraction (Phase 4 WS1): JSON, XML, plain text and CSV are extracted
 * directly — never routed into Playwright merely because their HTML text is thin.
 *
 * Detection uses the declared Content-Type AND a content signature, so a valid
 * JSON/XML/text/CSV body served with the wrong Content-Type is still recovered.
 * Output is a readable normalized text/markdown PLUS structured metadata; the raw
 * MIME, detected MIME and routing decision are recorded for provenance.
 */
import { parseStringPromise } from "xml2js";

export type NonHtmlKind = "json" | "xml" | "csv" | "text";

export interface NonHtmlDetection {
  kind: NonHtmlKind | null;
  detectedMime: string; // e.g. "application/json" (from ctype or signature)
  bySignature: boolean; // true when the declared ctype disagreed and the signature decided
}

export interface NonHtmlExtraction {
  kind: NonHtmlKind;
  markdown: string;
  text: string;
  metadata: Record<string, unknown>;
  note?: string;
}

const CTYPE = {
  json: /application\/(?:[\w.+-]*\+)?json|text\/json/i,
  xml: /(?:application|text)\/(?:[\w.+-]*\+)?xml|application\/(?:rss|atom)/i,
  csv: /text\/csv|application\/csv/i,
  text: /text\/plain/i,
  html: /text\/html|application\/xhtml/i,
};

/** Leading non-whitespace probe of the body. */
function head(bytes: Buffer, n = 512): string {
  return bytes.subarray(0, n).toString("utf8").replace(/^﻿/, "").trimStart();
}

function looksLikeJson(h: string): boolean {
  if (!(h.startsWith("{") || h.startsWith("["))) return false;
  return true;
}
function looksLikeXml(h: string): boolean {
  // Require a genuine XML signature — an <?xml declaration or a KNOWN XML root.
  // A bare HTML tag (<h1>, <p>, …) must NOT be treated as XML (that hijacks HTML
  // fragments served as text/html, e.g. httpbingo/encoding/utf8).
  return h.startsWith("<?xml") || /^<(?:rss|feed|urlset|sitemapindex|note|slideshow|catalog|svg|kml|opml|channel)[\s>]/i.test(h);
}
function looksLikeHtml(h: string): boolean {
  return /^<!doctype html|^<html[\s>]|^<head[\s>]|^<h\d[\s>]|^<p[\s>]|^<div[\s>]|^<body[\s>]|^<ul[\s>]|^<table[\s>]/i.test(h);
}

/**
 * Decide whether this body is a non-HTML structured/text resource. Content-Type
 * is authoritative when clear; otherwise the signature decides (wrong-ctype
 * recovery). URL extension is a weak tiebreaker for csv.
 */
export function detectNonHtml(contentType: string | undefined, bytes: Buffer, url: string): NonHtmlDetection {
  const ct = (contentType ?? "").toLowerCase();
  const h = head(bytes);
  const ext = (url.split("?")[0]?.split(".").pop() ?? "").toLowerCase();

  // Declared HTML is authoritative for markup: an HTML page is HTML even if its
  // body starts with a bare tag (<h1>, <pre>, …). The ONLY recovery permitted from
  // text/html is an UNAMBIGUOUS JSON body (starts with { or [) — a common
  // misconfiguration. XML is never recovered from text/html (bare tags collide
  // with HTML fragments, e.g. httpbingo/encoding/utf8).
  if (CTYPE.html.test(ct)) {
    if (looksLikeJson(h)) return { kind: "json", detectedMime: "application/json", bySignature: true };
    return { kind: null, detectedMime: "text/html", bySignature: false };
  }

  if (CTYPE.json.test(ct)) return { kind: "json", detectedMime: "application/json", bySignature: false };
  if (CTYPE.xml.test(ct)) return { kind: "xml", detectedMime: "application/xml", bySignature: false };
  if (CTYPE.csv.test(ct) || ext === "csv") return { kind: "csv", detectedMime: "text/csv", bySignature: CTYPE.csv.test(ct) ? false : true };

  // Signature-based recovery (wrong or missing Content-Type).
  if (looksLikeJson(h)) return { kind: "json", detectedMime: "application/json", bySignature: !CTYPE.json.test(ct) };
  if (looksLikeXml(h)) return { kind: "xml", detectedMime: "application/xml", bySignature: !CTYPE.xml.test(ct) };
  // Plain text: declared text/plain, or non-markup content that is clearly text.
  if (CTYPE.text.test(ct)) return { kind: "text", detectedMime: "text/plain", bySignature: false };

  return { kind: null, detectedMime: ct || "unknown", bySignature: false };
}

function decode(bytes: Buffer, contentType?: string): string {
  const m = (contentType ?? "").match(/charset\s*=\s*["']?([^;"'\s]+)/i);
  const cs = m?.[1]?.trim();
  if (cs && !/utf-?8/i.test(cs)) {
    try {
      return new TextDecoder(cs).decode(bytes);
    } catch {
      /* fall through to utf-8 */
    }
  }
  return bytes.toString("utf8").replace(/^﻿/, "");
}

/** JSON → readable key/value markdown + structured metadata (keys, type, size). */
function extractJson(raw: string): NonHtmlExtraction {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (e) {
    return { kind: "json", markdown: raw.trim(), text: raw.trim(), metadata: { jsonParseError: e instanceof Error ? e.message : String(e) }, note: "invalid JSON; raw retained" };
  }
  const lines: string[] = [];
  const walk = (v: unknown, path: string, depth: number) => {
    if (depth > 6) return;
    if (Array.isArray(v)) {
      lines.push(`${path || "(root)"}: array[${v.length}]`);
      v.slice(0, 50).forEach((item, i) => walk(item, `${path}[${i}]`, depth + 1));
    } else if (v && typeof v === "object") {
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) walk(val, path ? `${path}.${k}` : k, depth + 1);
    } else {
      lines.push(`${path}: ${String(v)}`);
    }
  };
  walk(value, "", 0);
  const pretty = JSON.stringify(value, null, 2);
  const text = lines.join("\n");
  const topKeys = value && typeof value === "object" && !Array.isArray(value) ? Object.keys(value as object) : undefined;
  return {
    kind: "json",
    markdown: "```json\n" + pretty.slice(0, 200_000) + "\n```\n\n" + text,
    text: `${text}\n\n${pretty}`,
    metadata: { jsonType: Array.isArray(value) ? "array" : typeof value, topLevelKeys: topKeys, fieldCount: lines.length },
  };
}

/** XML → readable indented hierarchy preserving attributes + text. */
async function extractXml(raw: string): Promise<NonHtmlExtraction> {
  let parsed: unknown;
  try {
    parsed = await parseStringPromise(raw, { explicitArray: false, mergeAttrs: false, attrkey: "@", charkey: "#" });
  } catch (e) {
    return { kind: "xml", markdown: raw.trim(), text: raw.trim(), metadata: { xmlParseError: e instanceof Error ? e.message : String(e) }, note: "invalid XML; raw retained" };
  }
  const lines: string[] = [];
  const render = (node: unknown, name: string, depth: number) => {
    const pad = "  ".repeat(depth);
    if (node === null || typeof node !== "object") {
      lines.push(`${pad}${name}: ${String(node ?? "").trim()}`.trimEnd());
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(n => render(n, name, depth));
      return;
    }
    const obj = node as Record<string, unknown>;
    const attrs = obj["@"] as Record<string, unknown> | undefined;
    const attrStr = attrs ? " " + Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ") : "";
    const text = typeof obj["#"] === "string" ? (obj["#"] as string).trim() : "";
    lines.push(`${pad}${name}${attrStr}${text ? `: ${text}` : ""}`.trimEnd());
    for (const [k, v] of Object.entries(obj)) {
      if (k === "@" || k === "#") continue;
      render(v, k, depth + 1);
    }
  };
  const rootName = parsed && typeof parsed === "object" ? Object.keys(parsed as object)[0] ?? "xml" : "xml";
  render((parsed as Record<string, unknown>)[rootName], rootName, 0);
  const text = lines.join("\n");
  return { kind: "xml", markdown: text, text, metadata: { xmlRoot: rootName, nodeCount: lines.length } };
}

/** CSV → delimiter-detected table (headers + rows) → markdown + structured rows. */
function extractCsv(raw: string): NonHtmlExtraction {
  const sample = raw.slice(0, 4000);
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0, "|": 0 };
  for (const ch of sample) if (ch in counts) counts[ch]!++;
  const delim = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0]) || ",";
  const rows = parseCsv(raw, delim);
  if (rows.length === 0) return { kind: "csv", markdown: raw.trim(), text: raw.trim(), metadata: { csvRows: 0 }, note: "no CSV rows parsed" };
  const headers = rows[0]!;
  const body = rows.slice(1);
  const md: string[] = [];
  md.push(`| ${headers.join(" | ")} |`);
  md.push(`| ${headers.map(() => "---").join(" | ")} |`);
  for (const r of body.slice(0, 1000)) md.push(`| ${headers.map((_, i) => (r[i] ?? "").replace(/\|/g, "\\|")).join(" | ")} |`);
  const text = rows.map(r => r.join(delim === "\t" ? "\t" : delim)).join("\n");
  const malformed = body.filter(r => r.length !== headers.length).length;
  return {
    kind: "csv",
    markdown: md.join("\n"),
    text,
    metadata: { csvDelimiter: delim === "\t" ? "tab" : delim, csvHeaders: headers, csvRowCount: body.length, csvMalformedRows: malformed },
    note: malformed ? `${malformed} rows have a column count != header` : undefined,
  };
}

/** Minimal RFC-4180-ish CSV parser (quoted fields, embedded delimiters/newlines). */
function parseCsv(input: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (input[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c === "\r") { /* skip */ }
    else field += c;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(f => f.trim() !== ""));
}

function extractText(raw: string): NonHtmlExtraction {
  const t = raw.replace(/\r\n/g, "\n").trim();
  return { kind: "text", markdown: t, text: t, metadata: { textLength: t.length, lineCount: t.split("\n").length } };
}

export async function extractNonHtml(kind: NonHtmlKind, bytes: Buffer, contentType?: string): Promise<NonHtmlExtraction> {
  const raw = decode(bytes, contentType);
  switch (kind) {
    case "json": return extractJson(raw);
    case "xml": return extractXml(raw);
    case "csv": return extractCsv(raw);
    case "text": return extractText(raw);
  }
}
