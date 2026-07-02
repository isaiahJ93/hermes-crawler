# Extraction quality delta — JS path (Phase 1) vs Rust path (deferred, Phase 2)

**Condition-2 deliverable.** This records where Phase-1 output is _representative
of final quality_ vs where it is a _known floor_ we will raise in Phase 2 by
building Firecrawl's native Rust addon (`@mendable/firecrawl-rs`).

Upstream Firecrawl runs a **Rust-primary, JS-fallback** design: each extraction
stage tries the Rust addon first and falls back to Cheerio/Turndown/pdf-parse on
error. **Phase 1 ships the fallback (JS) path only.** So P1 output equals what
Firecrawl itself produces whenever its Rust addon is unavailable/errors — a real,
shipped code path, not a toy.

| Stage | Phase-1 (JS) | Deferred (Rust) | Delta / risk |
|---|---|---|---|
| **HTML cleanup / boilerplate** | Cheerio `htmlCleanup` — same selector lists, `onlyMainContent`, include/exclude, srcset, absolutise | Rust `transformHtml` | **Low-moderate.** Same rules. Rust is faster and slightly more robust on malformed/huge DOMs. Cheerio can differ on broken markup. Also: Rust path supports `__experimental_omce` site-specific boilerplate signatures (needs a cloud index) — **intentionally dropped**, not just deferred. |
| **HTML → markdown** | Turndown + GFM + JS post-process | Rust markdown + `postProcessMarkdown` | **Moderate.** Turndown is solid for headings/lists/links/tables (GFM). Rust output differs on nested tables, complex inline HTML, and whitespace normalization. Our JS `postProcessMarkdown` reimplements only the two documented upstream cleanups (multiline-link escape, skip-to-content removal); the Rust post-processor may do more. |
| **Metadata** | Cheerio `extractMetadata` — title/desc/favicon/lang + full OpenGraph + Dublin Core + article + all custom `<meta>` | Rust `_extractMetadata` | **Low.** Field coverage is essentially at parity; both read the same tags. Rust is faster. Favicon/canonical resolution logic is equivalent. |
| **Link extraction** | Cheerio `extractLinks` + `<base href>` resolution | Rust `extractLinks`/`extractBaseHref` | **Low.** Same resolution semantics; Rust faster on large pages. |
| **PDF text** | `pdfjs-dist` (maintained pdf.js, pure JS) | Rust `processPdf` (+ external MinerU/Fire-PDF OCR) | **HIGH — this is the biggest floor.** Extracts embedded text only. It does **not** preserve layout/tables/reading-order well and does **no OCR**. Scanned/image PDFs → classified `scanned_ocr_required` (never faked). Rust path detects PDF type, confidence-scores, and routes scanned docs to OCR. Expect materially better PDF fidelity in P2. **Deviation from upstream:** Firecrawl's JS fallback is `pdf-parse`, whose bundled 2016 pdf.js throws non-deterministically under Node 26; we substituted the maintained `pdfjs-dist` legacy build (same engine lineage, Apache-2.0, deterministic). |
| **DOCX** | **`mammoth`** (.docx → HTML → our markdown path) | Rust `DocumentConverter` | **Supported (Phase 2).** `.docx` extracts to `text_extracted` via mammoth (BSD-2, pure JS). Legacy `.doc`/`.xls`/`.ppt`/`.odt` remain `unsupported` (raw file retained). mammoth is faithful for headings/lists/tables/paragraphs; complex embedded objects may differ from the Rust converter. |

## Bottom line for Hermes
- **HTML pages (the bulk of the target types): P1 ≈ final quality.** Metadata and
  links are at parity; cleanup and markdown are close, with edge-case differences
  on gnarly DOMs/tables. Safe to treat P1 HTML output as representative.
- **PDFs: P1 is a floor.** Text-based PDFs extract fine; scanned/complex PDFs are
  correctly _flagged_ but not _extracted_. Do not treat P1 PDF coverage as final.
- **DOCX/office: not yet covered.** Flagged `unsupported`, raw file retained.

## Closing the delta in Phase 2
Build `apps/api/native` (`@mendable/firecrawl-rs`) as an isolated workspace
package (Rust + napi-rs), wire it as the _primary_ with the current JS modules as
the fallback (mirroring upstream). Add OCR routing for `scanned_ocr_required`.
That flips every row above to Firecrawl parity without changing our orchestrator.
