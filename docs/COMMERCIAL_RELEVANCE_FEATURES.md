# Commercial Relevance Features (Move 1)
`src/leads/ranking/features.ts`. Deterministic CommercialRelevanceFeatures used to
rank article/document candidates BEFORE fetch. Signals from PRE-FETCH text only
(title/teaser/anchor/URL/filename) — never an un-fetched body. Lexical (award/
appointment/procurement/bidder/tender/…), entity (known buyer/project/company/EPC/
consultant/opportunity ids), structure (likely PDF/spreadsheet/award-notice/bid-
result/procurement-plan/corporate/about/careers), temporal (age/window/date-
confidence), prior (duplicate/fetched/prior-relevant/prior-edge-yield). No feature
manufactures a fact; negative signals explicit; every ranked candidate explainable.
