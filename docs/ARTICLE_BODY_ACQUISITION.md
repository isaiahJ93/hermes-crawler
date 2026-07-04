# Article Body Acquisition (Move 2)
`src/leads/discovery/articleBody.ts`. Fetches + normalizes full article bodies:
acquisition method (static→JSON-LD→public API→render fallback), canonicalise,
body extraction (strips nav/script/footer), metadata, content-quality
validation. REJECTS navigation-only shell pages, too-short bodies (<400 chars),
paywalled content. Content + meaningful hash dedup; deterministic idempotency
key stable across tracking params; EN/AR language detection. Bodies are suitable
for sentence-level relationship extraction.
