# Article Index Endpoints (Move 1)
`src/leads/discovery/articleIndex.ts`. Registers public article-index routes to
avoid SPA-shell failure (the Phase-5 bottleneck: Mubadala/NEOM grids are client-
side). ArticleIndexEndpoint (10 types: rss/atom/news_sitemap/sitemap_index/
json_feed/public_json/public_graphql/archive/category/press-release). A guessed
URL is NEVER persisted valid without verification: 404/403/HTML-shell FAIL
validation; the endpoint must return real article/index records. Classifies
stale/empty/malformed/blocked/login; priority + fallback ordering (feeds beat
archive pages). registerVerifiedEndpoint only accepts a successful validation.
