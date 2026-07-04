# News & Award Index Recovery (Move 1)
`src/leads/ranking/newsIndexRecovery.ts`. Replaces corporate-heavy whole-site
sitemaps (the Phase-8 problem) with commercially relevant public index routes.
CommercialIndexRoute (13 types RSS/atom/news-sitemap/media-sitemap/project-sitemap/
award-index/news-archive/category/year/public-json/CMS/graphql/document-index).
NEWS_ROUTE_CANDIDATES probe list. verifyRoute: VERIFIED not guessed, shell≠index,
empty/malformed/login/error fail, metadataCoverage measured. isWholeSiteSitemap
EXCLUDES corporate-heavy whole-site sitemaps as principal indexes. Retains discovery
provenance + failed attempts.
