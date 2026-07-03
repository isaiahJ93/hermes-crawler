# Phase 5 — Research Intelligence Layer

The crawler no longer treats page markdown as the final product. A new **intelligence
layer** (`src/intel/`) sits ABOVE the crawler, consumes its evidence, and produces
structured, deduplicated, provenance-backed research records. **The crawler core
(`src/scrape`, `src/adapters`), challenge-detection, fallback policy and Portal-Agent
work are UNCHANGED** — verified by an empty diff on those paths.

Everything is **deterministic and evidence-anchored** — no LLM assertion is the sole
basis for any fact. No paid provider is used; nothing calls Firecrawl.

## Architecture boundary

```
acquisition (crawler, unchanged) → returns evidence (HTML / docs / feeds)
        │  AcquiredEvidence contract (dependency-injected `acquire` fn)
        ▼
intelligence layer (src/intel/, new)
  discovery → semantic extraction → entity resolution → records → provenance/history
```

The pipelines take an injected `acquire` function, so the intel layer never imports
crawler internals — the boundary is enforced in code, not just convention.

## What was built (execution steps 1–14)

| step | module | what |
|---|---|---|
| 1 | `types.ts` | all schemas: SemanticPage/TypedBlock, FieldEvidence, NewsArticle, StoryCluster, CommercialEvent, CompanyProfile, LeadRecord, CommercialSignal, ChangeRecord |
| 2 | `provenance.ts` | FieldEvidence + `ProvenanceStore`: conflicting values PRESERVED and ranked by authority/freshness, never silently overwritten; evidence hashing; coverage metric |
| 3 | `semantic.ts` | SemanticPage: section tree + typed blocks (heading/paragraph/table/list/quote/keyValueRecord/contactBlock/address/certification/downloadableDocument/personCard). **Cards require JSON-LD/microdata evidence — never fabricated from name+text** |
| 4 | `news/discovery.ts` | feed/sitemap-first: RSS/Atom/news-sitemap/sitemap-index parsing; URL normalization; variant dedup (feed/AMP/tracking folded) |
| 5 | `news/article.ts` | NewsArticle: canonical resolution (rel=canonical/og:url/JSON-LD/param-norm); timestamp CANDIDATES with confidence (never silently picks an uncertain date); paywall/consent classification (a headline + subscribe prompt is a paywall, not an article) |
| 6 | `entities.ts` | evidence-anchored organisations + 15 commercial-event types with exact spans + money parsing; JSON-LD entity merge |
| 5 | `news/cluster.ts` | two-phase: fold DUPLICATES (same canonical / same-publisher identical body) → cluster SYNDICATION (cross-publisher body overlap). Topic similarity alone never merges |
| 8 | `company/pagetype.ts` | page-type classification (URL/title/heading/JSON-LD scoring) across 20 types |
| 9/10 | `company/profile.ts` | CompanyProfile: legal name ONLY from JSON-LD (never inferred from branding); public role-emails on the company domain (private/off-domain emails excluded); certs, capability docs, leadership, services — all with provenance |
| 12 | `company/resolve.ts` | entity resolution on STRONG keys only (domain/registration/LinkedIn/phone; name+phone). **Never merges on fuzzy name alone**; preserves merge rationale |
| 11 | `fit.ts` | explainable commercial-fit signals — per-signal value + evidence + confidence + gaps; transparent priority band. Missing evidence → gap, never invented |
| 15 | `history.ts` | change history distinguishing genuine data change vs source-page change vs extractor-improvement vs resolution-change; article-update diff ignoring shell/ads/nav noise, flagging corrections + new entities |
| 17 | `pipelines.ts` | three end-to-end pipelines: company research, news monitoring, market/lead discovery |

## Benchmark (frozen gold, offline) — `npm run intel:bench`

| metric | result | success bar |
|---|---|---|
| page-type accuracy | 100% (10/10) | ≥95% ✅ |
| canonical resolution | 100% (4/4) | ≥95% ✅ |
| company field recall | 100% (9/9) | ≥90% ✅ |
| contact precision | 100% (2/2) | ≥98% ✅ (private email excluded) |
| provenance coverage | 100% (6/6) | 100% ✅ |
| **fabricated fields** | **0** | **0 ✅** |
| duplicate recall | 100% (1/1) | ≥95% ✅ |
| syndication recall | 100% (1/1) | ≥90% ✅ |
| wrong topic merges | 0 | — ✅ |

These are on a **small frozen gold set** — they demonstrate the measurement framework
and that the invariants hold, not a large-sample result. 28 intel unit tests + 197
total tests green; typecheck clean.

## Safety / operational posture

- **0 fabricated fields, 0 guessed private emails, 0 fuzzy-name merges** — enforced in
  code and asserted in tests.
- **100% of material fields carry provenance**; conflicting values preserved + ranked.
- No Firecrawl / paid provider used; the layer is pure deterministic extraction.
- Crawler/domain benchmarks unchanged (additive layer, empty diff on crawler core).

## Remaining scope (measurement phase + step 16)

Honestly not yet done, deferred to the next phase:
- **Larger LIVE frozen corpora** per the testing spec: 30 publishers, 50 companies, 20
  entity-resolution cases, 20 syndication cases, 20 change-history cases. The offline
  gold set is a seed; the full corpora need live acquisition runs.
- **WS16 storage/security boundary**: the intelligence DB (retention, audit log,
  versioning, deletion/reprocess) — schemas and the in-memory ProvenanceStore exist;
  durable persistence separate from crawler storage is not built.
- **Optional LLM enrichment** as a SECONDARY signal on top of the deterministic base
  (entity linking, summary) — deliberately not added yet to keep the 0-fabrication
  invariant easy to guarantee.
- Timestamp/update-accuracy and field-recall at scale need the live corpora to measure
  against the ≥95% bars.

**Stopping before product/UI integration (step 15), per the execution order.**
