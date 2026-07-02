# Benchmark & the two-legs standard

Hermes Crawler stands on **two legs from Phase 1**:

1. **Better than Firecrawl SaaS for Hermes** — cheaper, controllable, inspectable,
   tuned for opportunity intelligence.
2. **Competitive-or-better as a general-purpose broad-web crawler** — because
   opportunity intelligence hides in non-obvious places (obscure supplier pages,
   directories, PDFs/DOCX, archived pages, regional gov sites, association/event
   pages, newsletters, partner/project-reference pages, random commercial sites).

Broad-web robustness is a **product requirement**, not a nice-to-have.

## The loop
> As it stands, Hermes Crawler should be better for what we want and at least
> competitive as a general-purpose crawler. If it fails against Firecrawl on
> broad-web extraction, **capture the failure, add it to the corpus, and retire
> that failure mode.**

Mechanics:
1. `bench/corpus.ts` — two legs. **broad** (general-web stress) is fixed here.
   **hermes** (use-case: real supplier/EPC/procurement/tender/directory/PDF domains)
   is **operator-supplied** via `bench/hermes-corpus.json` and **HELD** until the
   real seed list lands (placeholder smoke pages removed).
2. Two arms, identical scoring (`bench/metrics.ts`):
   - `npm run bench [broad|hermes]` — **ours only**, local ceiling-finding.
   - `npm run bench:compare [broad|hermes]` — **ours vs CLOUD Firecrawl** (the paid
     product; fails loud without `FIRECRAWL_API_KEY`). Per page: usable-content
     success (same criterion both arms), quality signal, table fidelity, **cost/page**
     (ours = amortized infra; Firecrawl = credits × $/credit). Emits one comparison
     table + the two-leg summary. **Real-host** — see `docs/REAL_HOST_VERIFICATION.md`.
3. Confirm a loss vs Firecrawl, fix the pipeline, keep the corpus entry as a guard.

## Baseline (this environment, JS path, render up — broad leg, ours-only)
Use-case leg **held**. Broad leg: **9/9 ok, 0 review flags** — JS shell
(render-escalated, real content), pagination, standard tables + Wikipedia
wikitables (both preserved in markdown), redirect chain, cookie-banner page, PDF
text / near-empty (`scanned_ocr_required`), DOCX (`text_extracted`).

**Resolved finding:** the earlier `wikipedia-tables` "no table" miss was a **dead
(404) corpus URL**, not an extraction weakness — see
`docs/FINDINGS_wikipedia_tables.md`. Corpus URL corrected; table now extracts.

## Known quality floor
Extraction is the JS path (Cheerio/Turndown/pdfjs-dist/mammoth). See
`docs/QUALITY_DELTA.md`. The Rust napi port is **deliberately not built** — per
direction, only revisit if benchmark evidence shows the JS path is materially
worse than Firecrawl on extraction quality. This corpus is how we'd get that
evidence.
