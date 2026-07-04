// Phase-8.1 Move 9 — power and sample-size gate + Move 10 label protocol + Move
// 14 yield analysis.
//
// Makes it MECHANICALLY IMPOSSIBLE to describe an underpowered run as decisive.
// Five machine verdicts; no post-hoc target reduction; no completion claim if
// required arms were not executed.

export type PowerVerdict =
  | "adequately_powered" | "underpowered_source_limited" | "underpowered_resource_limited"
  | "invalid_arm_overlap" | "invalid_protocol_deviation";

export interface PowerInput {
  articleFetchesPerArm: Record<string, number>;
  documentsPerArm: Record<string, number>;
  minArticleFetchesPerArm: number; // 100 (frozen)
  minDocumentsPerArm: number; // 50 (frozen)
  requiredArticleArms: string[];
  requiredDocumentArms: string[];
  armOverlapCount: number; // must be 0
  availableArticleUniverse: number; // total qualified article candidates
  availableDocumentUniverse: number; // total valid document candidates
  protocolDeviations: string[];
}

export interface PowerResult {
  verdict: PowerVerdict;
  articleTargetMet: boolean;
  documentTargetMet: boolean;
  perArmArticleShortfall: Record<string, number>;
  perArmDocumentShortfall: Record<string, number>;
  reason: string;
  decisiveClaimAllowed: boolean;
}

/** Compute the power verdict. Order of precedence: protocol deviation → arm
 *  overlap → source-limited → resource-limited → adequately powered. */
export function computePowerVerdict(input: PowerInput): PowerResult {
  const articleShortfall: Record<string, number> = {};
  for (const arm of input.requiredArticleArms) articleShortfall[arm] = Math.max(0, input.minArticleFetchesPerArm - (input.articleFetchesPerArm[arm] ?? 0));
  const docShortfall: Record<string, number> = {};
  for (const arm of input.requiredDocumentArms) docShortfall[arm] = Math.max(0, input.minDocumentsPerArm - (input.documentsPerArm[arm] ?? 0));

  const articleTargetMet = Object.values(articleShortfall).every((s) => s === 0) && input.requiredArticleArms.every((a) => a in input.articleFetchesPerArm);
  const documentTargetMet = input.requiredDocumentArms.length === 0 || Object.values(docShortfall).every((s) => s === 0);

  // Missing arms → protocol deviation (a completion claim is invalid).
  const missingArms = input.requiredArticleArms.filter((a) => !(a in input.articleFetchesPerArm));
  if (input.protocolDeviations.length > 0 || missingArms.length > 0) {
    return { verdict: "invalid_protocol_deviation", articleTargetMet: false, documentTargetMet: false, perArmArticleShortfall: articleShortfall, perArmDocumentShortfall: docShortfall, reason: [...input.protocolDeviations, ...missingArms.map((a) => `arm ${a} not executed`)].join("; "), decisiveClaimAllowed: false };
  }
  if (input.armOverlapCount > 0) {
    return { verdict: "invalid_arm_overlap", articleTargetMet: false, documentTargetMet: false, perArmArticleShortfall: articleShortfall, perArmDocumentShortfall: docShortfall, reason: `${input.armOverlapCount} items overlap across principal arms`, decisiveClaimAllowed: false };
  }
  if (articleTargetMet && documentTargetMet) {
    return { verdict: "adequately_powered", articleTargetMet: true, documentTargetMet: true, perArmArticleShortfall: articleShortfall, perArmDocumentShortfall: docShortfall, reason: "all arms met sample targets", decisiveClaimAllowed: true };
  }
  // Under target: source-limited iff the AVAILABLE universe couldn't supply the target.
  const sourceLimited = input.availableArticleUniverse < input.minArticleFetchesPerArm * input.requiredArticleArms.length || input.availableDocumentUniverse < input.minDocumentsPerArm * input.requiredDocumentArms.length;
  return {
    verdict: sourceLimited ? "underpowered_source_limited" : "underpowered_resource_limited",
    articleTargetMet, documentTargetMet,
    perArmArticleShortfall: articleShortfall, perArmDocumentShortfall: docShortfall,
    reason: sourceLimited ? `qualified universe too small (${input.availableArticleUniverse} articles / ${input.availableDocumentUniverse} docs) to supply the target` : "resources limited the completed sample below target despite an adequate universe",
    decisiveClaimAllowed: false,
  };
}

// ── Move 10 — pre-registered label definitions ──────────────────────────────

export const LABEL_DEFINITIONS = {
  commercially_relevant_body: "body contains an explicit award/appointment/bidder/tender/procurement relationship sentence",
  relationship_candidate: "a subject-predicate-object extracted from a sentence, before acceptance",
  accepted_edge: "a resolved-subject direct relationship passing role+temporal+authority+contradiction checks; metadata never qualifies",
  opportunity_linked_lead: "an opportunity-linked path: direct capability + evidenced direct relationship + current timing + authoritative coverage + no conflict",
  structural_fit_lead: "capability + ecosystem depth without a current evidenced opportunity path",
  high_value_accepted_lead: "an opportunity-linked lead ratified by deterministic validation + fresh audit (+ human ratification if independence unavailable)",
} as const;

export interface LabelRecord {
  itemId: string;
  labelType: keyof typeof LABEL_DEFINITIONS;
  value: boolean;
  reviewerClass: "deterministic" | "human" | "openai_llm";
  arm?: string; // recorded but reviewer is blind where practical
  blindToArm: boolean;
  ratified: boolean;
  disagreement?: string;
}

/** A high-impact label (accepted edge / opportunity lead) requires deterministic
 *  validation + fresh audit; human ratification if no independent auditor. */
export function labelIsCredible(record: LabelRecord, hasIndependentAuditor: boolean): { credible: boolean; reason: string } {
  const highImpact = record.labelType === "accepted_edge" || record.labelType === "opportunity_linked_lead" || record.labelType === "high_value_accepted_lead";
  if (!highImpact) return { credible: true, reason: "standard label" };
  if (record.reviewerClass === "deterministic") return { credible: true, reason: "deterministic validation" };
  if (record.reviewerClass === "openai_llm" && !hasIndependentAuditor && !record.ratified) return { credible: false, reason: "high-impact same-family label needs human ratification (no independent auditor)" };
  return { credible: record.ratified || hasIndependentAuditor, reason: record.ratified ? "human ratified" : "independent auditor" };
}
