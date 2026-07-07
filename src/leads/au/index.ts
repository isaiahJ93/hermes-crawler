// Australian deterministic overlay — the jurisdiction-selected surface.
//
// Everything here is DATA + deterministic rules layered over the proven shared
// machinery (docs/AUSTRALIAN_HERMES_IMPLEMENTATION_PLAN.md, workstream C).
// Gulf missions never import from this module; Australian missions select it
// by jurisdiction. No engine, gate, job or graph machinery is duplicated.

export { AU_NEGATIVE_TERMS, AU_POSITIVE_TERMS, AU_VOCAB_VERSION, scanAuVocabulary } from "./vocabulary";
export {
  AU_NEVER_AWARD_PREDICATES, AU_NEVER_AWARD_ROLES, auEdgeViolatesBars,
  extractAuRelationships, type AuExtractionResult,
} from "./relationships";
export { analyseAuEvidenceGaps } from "./gaps";
export {
  abnStrongKey, acnStrongKey, isValidAbn, isValidAcn, normaliseAbn, normaliseAcn,
  type AuEntityDistinction,
} from "./entities";
export {
  AU_EXTRA_NODES, AU_SYNONYM_EXTENSIONS, AU_TAXONOMY_VERSION, auTaxonomyOf, matchAuTaxonomy,
} from "./taxonomy";
export { AU_ADJACENT, auInterstateExpansion, type AuMarket, type AuMarketEntrySignal } from "./crossBorder";
export {
  absencePhrasingViolation, INDIGENOUS_ABSENCE_STATEMENT, INDIGENOUS_STATUS_NEVER_IMPLIES,
  textInferenceBar, validateIndigenousClaim,
  type IndigenousClaimClass, type IndigenousProcurementContext, type IndigenousStatusClaim,
} from "./indigenous";
export { parseAuDeadline, type AuDeadline } from "./deadlines";
export { AU_RANKING_PROFILES, auProfileFor, AU_PROFILE_VERSION } from "./rankingProfiles";
