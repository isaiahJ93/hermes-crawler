# Article Discovery & Newsroom Deep Crawl (Move 1)
`src/leads/discovery/articleDiscovery.ts`. Turns newsroom LANDING pages into
article-level URLs: `<article>` links + JSON-LD NewsArticle/Article, canonicalise
(strip tracking params + AMP), dedup, stale-drop (>365d), relevance classify
(award/tender/consultant/EPC/supplier/registration/financing/permit/milestone/
package…). NOT every article is commercial. Company-controlled vs independent
flag; discovery-path + fromPage provenance; bounded pagination + article caps.
Fixes exactly the Phase-4 gap (landing pages too shallow for edges).
