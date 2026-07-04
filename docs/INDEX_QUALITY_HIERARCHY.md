# Index Quality Hierarchy (Move 1)
`src/leads/ranking/indexQuality.ts`. Prefers indexes with useful PRE-FETCH metadata
(the Phase-7 bottleneck). IndexQualityAssessment MEASURES title/teaser/date/category/
canonical/doc-link coverage (not inferred); bands rich/usable/thin/bare/invalid.
Hierarchy: RSS+title+date > news-sitemap+news:title > public JSON > archive/category
+title+teaser > HTML listing > bare sitemap (needs enrichment). orderByQuality picks
richest first; bare sitemaps used only as fallback; needsEnrichment flags thin/bare.
