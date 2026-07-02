# GCS / web-index cache independence

**Condition-3 deliverable.** Confirms the lifted scrape path has **no read-through
dependency** on Firecrawl's Google Cloud Storage (GCS) result cache or its
pre-crawled web index. The engine functions do not assume that cache exists.

## What we checked in the upstream engine (@183d750)
Firecrawl's scrape path touches cloud storage/index in these places — all of
which are **outside the code we lifted** or **behind flags we dropped**:

| Upstream touch point | Nature | Status in Hermes P1 |
|---|---|---|
| `engines/index/*`, `data-layer` engine | Read a pre-crawled GCS-backed document index | **Not lifted.** Not in our engine list (fetch/render/pdf only). |
| `transformers/sendDocumentToIndex`, `sendDocumentToSearchIndex` | _Write_ scraped docs to the index | **Not lifted.** We ship a pruned transformer set (deterministic only). |
| `lib/gcs-pdf-cache.ts` (`savePdfResultToCache`) | Cache PDF results to GCS | **Not lifted.** Replaced by local `src/storage.ts`. |
| `removeUnwantedElements.ts` → `queryOMCESignatures` | Read site-specific boilerplate signatures from `services/index` (GCS/index) | **Behind `__experimental_omce`, default OFF — and we lifted only the Cheerio branch, which never calls it.** |
| `extractMetadata` / `extractLinks` / `html-to-markdown` | Call the Rust addon; **no** cloud reads | JS fallback lifted; no cloud path existed. |

The **only** index read reachable from the default HTML cleanup path was the OMCE
signature lookup, and it is gated by `scrapeOptions.__experimental_omce` (default
`false`). We lifted the Cheerio fallback branch of `htmlCleanup`, which contains
no such call at all.

## Evidence in our tree
Static check over `src/` (excluding doc comments) finds **zero** references to
`gcs`, `supabase`, `clickhouse`, `postgres`, `bucket`, `queryOMCE`,
`services/index`, `firecrawl-rs`, or `gcs-pdf-cache`:

```
$ grep -rniE 'gcs|supabase|clickhouse|postgres|bucket|queryOMCE|services/index|firecrawl-rs|gcs-pdf-cache' src/ \
    --include='*.ts' | grep -v '\*'      # (strip comments)
    → (no matches)
```

Vendored modules (`src/vendor/firecrawl/*.ts`) import only:
`cheerio`, `turndown`, `joplin-turndown-plugin-gfm`, `undici`, `tough-cookie`,
`http-cookie-agent`, `ipaddr.js`, node stdlib, and our local `config`.

## Runtime independence
The scrape pipeline runs with **Redis only** (for the job queue) plus the render
service. There is no Postgres, GCS, Supabase, or index service in the process,
the config schema (`src/config.ts`), the docker-compose, or the `.env.example`.
A scrape of a fresh URL never consults any external cache — it fetches, extracts,
and persists locally.
