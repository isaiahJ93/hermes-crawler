# Search Discovery Activation v2 (Move 2)
`src/leads/discovery/searchTemplates.ts`. Added query families: procurement_plan,
prequalification, project_name_relationship (11 total). Provider-neutral,
budgeted, cached, deduped (`makeBudgetedSearch`); discovery-only follow-through;
a search-discovered URL enters the registry ONLY via `admitDiscoveredSource`
(authoritative host AND retrieved — a snippet never seeds a source). Live search
stays DISABLED (no sanctioned client configured); fixture-tested. Config: see
docs/SEARCH_DISCOVERY_POLICY.md.
