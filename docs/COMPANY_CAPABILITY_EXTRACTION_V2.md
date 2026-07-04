# Company Capability Extraction v2 (Move 2)

`src/leads/enrich/taxonomy.ts` + `capabilities.ts`.

## Taxonomy
18 ICP capability categories (civil works, MEP + electrical/mechanical/HVAC
children, fire systems, controls/BMS, data-centre, utilities + power/water,
oil & gas, industrial maintenance, fabrication, logistics, specialist technical,
systems integration, environmental). Each carries synonyms/aliases incl. Gulf
trade phrasings; matching is plural-tolerant and requires a SPECIFIC synonym.

## Generic-token guard
The six spec generic words (services, solutions, engineering, construction,
maintenance, supply) plus close variants are in `GENERIC_TOKENS`; `isGenericOnly`
refuses text made only of them. A capability can never come from generic
marketing copy or an image filename.

## Extraction
`extractCapabilities` reads SemanticPage section-tree headings, typed blocks
(service/product cards, lists, downloadable capability documents, project cards,
key-value records), navigation link slugs (only capability/service/sector-ish
paths), and JSON-LD (`knowsAbout`/`makesOffer`/`serviceType`). Each capability
carries: evidence[{kind, verbatim text, sourceUrl, direct}], originalWording,
direct-vs-inferred, confidence (source-quality weighted; +0.1 for ≥2 independent
evidence kinds), provenance (document_sourced — company-controlled, never
official/buyer authority). Child capabilities roll up to parents as INFERRED
evidence at reduced confidence.

Tests: `test/unit/leads/capabilities.test.ts` (9 — menu-borne, service cards +
headings, capability documents, project-derived inference, weak-copy rejection,
multi-capability + parent rollup, multi-kind confidence lift, taxonomy synonym +
generic-word rejection).
