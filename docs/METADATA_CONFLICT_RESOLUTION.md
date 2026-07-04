# Metadata Conflict Resolution (Move 3)
`src/leads/ranking/metadataEnrichment.ts`. Reconciles conflicting titles across RSS/
sitemap-title/JSON-LD-headline/OG/h1/html-title/url-slug via a confidence order.
MetadataConflict retains ALL values (no silent overwrite); canonical/index title
outranks generic site title; h1 outranks boilerplate; material disagreement between
near-equal-confidence sources → review. Metadata conflict never manufactures
commercial meaning; enriched ranking inputs stay deterministic + auditable.
