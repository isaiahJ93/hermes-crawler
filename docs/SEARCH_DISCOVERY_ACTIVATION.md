# Search Discovery Activation (Move 6)

`src/leads/discovery/searchTemplates.ts` + `search.ts`. Systematic query
templates across 8 purposes (company_domain, capability_pdf, official_register,
project_relationship, public_award, buyer_category_document,
official_press_release, public_contact_page), parameterised by geography /
capability / buyer / project / sector / source-domain / document-type /
language (EN + AR). Discovery-only: `followThrough` requires a pointer to be
FOLLOWED to an authoritative source and RETRIEVED before `becameEvidence` is
true — a snippet is never evidence. Live search stays DISABLED (D2) until a
sanctioned client is configured; `makeBudgetedSearch` enforces budget/cache/
dedupe/provenance; fixture-tested today. Config steps: see
docs/SEARCH_DISCOVERY_POLICY.md.
