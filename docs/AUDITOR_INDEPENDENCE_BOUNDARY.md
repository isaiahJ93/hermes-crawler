# Auditor-Independence Boundary (Move 12)
`src/leads/output/auditIndependence.ts`. Makes the audit claim technically accurate.
Classifies each producer stage (deterministic/rules/OpenAI-family/non-OpenAI/human/
mixed) and resolves the honest independenceClaim. **The Hermes lead pipeline producers
(ranking, extraction, edge acceptance, linkage) are ALL deterministic/rules-based, so
the Codex (OpenAI-family) auditor performs a DETERMINISTIC CONSISTENCY CHECK — NOT
model-family-independent auditing.** Same-family LLM-producer + OpenAI-auditor =
'fresh_context_same_family' (needs non-OpenAI or human). If a future stage becomes an
OpenAI LLM producer, the claim collapses + human ratification is required — preventing
a silent GPT-5.5 independence-collapse. Audit mode recorded in every pilot artifact.
