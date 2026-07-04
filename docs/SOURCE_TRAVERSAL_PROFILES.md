# Source Traversal Profiles (Move 3)
`src/leads/discovery/traversalProfiles.ts`. Per-source depth strategy:
entrypoints, allow/deny path patterns, selectors, pagination, maxDepth (≤3),
page/document caps, render flag, relevance gate, canonicalisation + refresh
policy. Default deny skips careers/privacy/investor/CSR pages. `pathAllowed`
enforces allow-AND-not-deny. No site-wide uncontrolled crawl; traversal
reproducible.
