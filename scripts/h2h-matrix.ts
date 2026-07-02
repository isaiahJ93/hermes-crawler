/**
 * Firecrawl-win / Hermes-weakness matrix (Phase 4B). Reads a completed h2h run's
 * rows.json and classifies every case that matters for the campaign into the 12
 * Phase-4B cause types, so the next code-change cycle targets confirmed native
 * weaknesses — not noise.
 *
 *   npm run h2h:matrix -- <run-dir>
 *
 * Cases considered: native non-acquisition; firecrawl_win; and ties where
 * Firecrawl has materially higher fidelity/structure. Pure target-side walls and
 * geo-fenced N/A are labelled as such (not "native weaknesses").
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { RowRecord } from "../bench/h2h/types";

type Cause =
  | "acquisition_routing"
  | "render"
  | "extraction_readability"
  | "document_parser"
  | "encoding"
  | "redirect_canonical"
  | "mime"
  | "infinite_scroll_interaction"
  | "shadow_dom"
  | "rate_limit_network"
  | "target_side_block"
  | "genuinely_unavailable";

const H = (r: RowRecord) => r.hermes.final;
const F = (r: RowRecord) => r.firecrawl.final;
const acq = (r: RowRecord) => (r.hermes.analysis?.acquisitionSuccess ?? H(r).success);
const fcAcq = (r: RowRecord) => (r.firecrawl.analysis?.acquisitionSuccess ?? F(r).success);

/** Heuristic cause classification for a native shortfall on one URL. */
function classify(r: RowRecord): Cause {
  const h = H(r);
  const ec = h.errorClass ?? "";
  const bucket = r.bucket;
  const fcGot = fcAcq(r);

  // Document formats
  if (bucket === "pdf" || bucket === "docx" || bucket === "xlsx_csv" || /document_|pdf_|docx_/.test(ec)) {
    if (/http_error|content_type_mismatch|signature_mismatch/.test(ec)) return fcGot ? "mime" : "genuinely_unavailable";
    if (/empty_document/.test(ec)) return "genuinely_unavailable";
    return "document_parser";
  }
  // Non-HTML endpoints
  if (bucket === "json_xml_text") return "mime";
  // Known / detected walls
  if (h.botChallenge || bucket === "challenge_walls") return "target_side_block";
  // Redirects
  if (bucket === "redirects_canonical") return "redirect_canonical";
  // Rate-limit / network
  if (ec === "fetch_and_render_failed" || /timeout|econn|network|fetch_failed/i.test(ec)) return "rate_limit_network";
  if (h.statusCode === 202 || h.statusCode === 429) return "rate_limit_network";
  // Render / SPA families
  if (bucket === "web_components") return "shadow_dom";
  if (bucket === "infinite_scroll") return "infinite_scroll_interaction";
  if (bucket === "js_shells" || bucket === "react_next" || bucket === "vue_nuxt" || bucket === "angular" || bucket === "spa_framework") {
    // Firecrawl (which always renders) got it but native didn't ⇒ our render/routing gap.
    return h.renderUsed ? "extraction_readability" : "render";
  }
  // Empty content on a page that should have had content
  if (ec === "empty_content") return h.renderUsed ? "extraction_readability" : "acquisition_routing";
  // Encoding-looking issues
  if (bucket === "multilingual_arabic" || bucket === "multilingual_cjk") return fcGot ? "encoding" : "genuinely_unavailable";
  return fcGot ? "acquisition_routing" : "genuinely_unavailable";
}

/** Materiality threshold for "FC fidelity/structure materially better" on a tie. */
const MATERIAL = 0.08;

function main() {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: h2h:matrix <run-dir>"); process.exit(2); }
  const rows = JSON.parse(readFileSync(path.join(dir, "rows.json"), "utf8")) as RowRecord[];

  interface MatrixRow { corpusId: string; url: string; bucket: string; kind: string; cause: Cause; nativeErr?: string; fcAcquired: boolean; hFid?: number; fFid?: number; note: string; }
  const out: MatrixRow[] = [];

  for (const r of rows) {
    const nativeShort = !acq(r) && (r.hermes.analysis?.acquisitionApplicable ?? true);
    const fcWin = r.h2h === "firecrawl_win";
    const hFid = r.hermes.scores?.extractionFidelity;
    const fFid = r.firecrawl.scores?.extractionFidelity;
    const fcBetterTie = r.h2h === "tie" && typeof hFid === "number" && typeof fFid === "number" && fFid - hFid >= MATERIAL;

    if (!nativeShort && !fcWin && !fcBetterTie) continue;
    const kind = nativeShort ? "native_non_acquisition" : fcWin ? "firecrawl_win" : "tie_fc_better";
    const cause = classify(r);
    out.push({
      corpusId: r.corpusId, url: r.url, bucket: r.bucket, kind, cause,
      nativeErr: H(r).errorClass, fcAcquired: fcAcq(r), hFid, fFid,
      note: `native=${acq(r) ? "acq" : (H(r).errorClass ?? "no-content")} mode=${H(r).extractionMode} render=${H(r).renderUsed} http=${H(r).statusCode ?? "?"}; fc=${fcAcq(r) ? "acq" : "fail"}`,
    });
  }

  const byCause: Record<string, number> = {};
  const byKind: Record<string, number> = {};
  for (const m of out) { byCause[m.cause] = (byCause[m.cause] ?? 0) + 1; byKind[m.kind] = (byKind[m.kind] ?? 0) + 1; }

  // Actionable = confirmed native weaknesses (exclude pure target-side/unavailable).
  const nativeActionable = out.filter(m => m.cause !== "target_side_block" && m.cause !== "genuinely_unavailable");

  const L: string[] = [];
  L.push(`# Firecrawl-win / Hermes-weakness matrix (Phase 4B)`);
  L.push(`Source run: \`${path.basename(dir)}\` · cases: ${out.length}`);
  L.push("");
  L.push(`## By cause`);
  L.push(`| cause | count | actionable (native fix) |`);
  L.push(`|---|---|---|`);
  const ACTIONABLE = new Set(["acquisition_routing", "render", "extraction_readability", "document_parser", "encoding", "redirect_canonical", "mime", "infinite_scroll_interaction", "shadow_dom", "rate_limit_network"]);
  for (const [c, n] of Object.entries(byCause).sort((a, b) => b[1] - a[1])) L.push(`| ${c} | ${n} | ${ACTIONABLE.has(c) ? "yes" : "no (target-side/unavailable)"} |`);
  L.push("");
  L.push(`By kind: ${JSON.stringify(byKind)}. Confirmed native-actionable: **${nativeActionable.length}**.`);
  L.push("");
  L.push(`## Cases`);
  L.push(`| bucket | cause | kind | corpusId | note |`);
  L.push(`|---|---|---|---|---|`);
  for (const m of out.sort((a, b) => (a.cause < b.cause ? -1 : 1) || (a.bucket < b.bucket ? -1 : 1))) {
    L.push(`| ${m.bucket} | ${m.cause} | ${m.kind} | ${m.corpusId} | ${m.note} |`);
  }
  L.push("");

  writeFileSync(path.join(dir, "weakness-matrix.md"), L.join("\n"));
  writeFileSync(path.join(dir, "weakness-matrix.json"), JSON.stringify({ byCause, byKind, nativeActionable: nativeActionable.length, cases: out }, null, 2));
  console.log(`cases=${out.length} nativeActionable=${nativeActionable.length}`);
  console.log(`byCause=${JSON.stringify(byCause)}`);
  console.log(`→ ${path.join(dir, "weakness-matrix.md")}`);
}

main();
