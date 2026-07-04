// Phase-8 Move 12 — auditor-independence boundary.
//
// Makes the audit claim technically accurate as the pipeline evolves. If an
// OpenAI-family LLM materially PRODUCES relationship claims / lead conclusions /
// opportunity reasoning, then a Codex (OpenAI-family) auditor is NOT model-
// family-independent. This module classifies each producer stage and resolves
// the honest independence claim — so a future GPT-5.5 producer cannot silently
// collapse the independence claim.

export type ProducerClass = "deterministic" | "rules_based" | "openai_family_llm" | "non_openai_family_llm" | "human" | "mixed";

export type IndependenceClaim =
  | "independent_model_family" | "fresh_context_same_family"
  | "deterministic_consistency_check" | "human_ratification_required";

export interface AuditIndependencePolicy {
  producerClass: ProducerClass;
  allowedAuditorClasses: ProducerClass[];
  independenceClaim: IndependenceClaim;
  requiredDeterministicChecks: string[];
}

// The Hermes lead pipeline producers and their classes (as of Phase 8). Ranking,
// extraction, edge acceptance and linkage are ALL deterministic/rules-based code.
export const PRODUCER_STAGES: Record<string, ProducerClass> = {
  index_quality: "deterministic",
  metadata_enrichment: "rules_based",
  metadata_conflict_resolution: "rules_based",
  commercial_ranking: "deterministic",
  enriched_ranking: "deterministic",
  document_ranking: "deterministic",
  relationship_extraction: "rules_based", // lexical phrase rules
  edge_acceptance: "rules_based",
  project_chain_completion: "deterministic",
  opportunity_linkage: "rules_based",
  monitoring_classification: "deterministic",
};

const DETERMINISTIC_CHECKS = ["schema_validation", "provenance_completeness", "role_consistency", "temporal_validity", "winner_bidder_distinction", "metadata_only_edge_rejection", "denominator_correctness"];

/** Resolve the honest independence claim for a producer class + auditor class.
 *  Same-family LLM auditing an LLM producer is NOT independence. */
export function resolveIndependence(producerClass: ProducerClass, auditorClass: ProducerClass): AuditIndependencePolicy {
  let independenceClaim: IndependenceClaim;
  if (producerClass === "deterministic" || producerClass === "rules_based") {
    // Deterministic output: the auditor validates it against rules/schema. This
    // is a consistency check regardless of the auditor's model family.
    independenceClaim = "deterministic_consistency_check";
  } else if (producerClass === "openai_family_llm" && auditorClass === "openai_family_llm") {
    // Same-family LLM auditing LLM claims: NOT independent.
    independenceClaim = "fresh_context_same_family";
  } else if ((producerClass === "openai_family_llm" && auditorClass === "non_openai_family_llm") || (producerClass === "non_openai_family_llm" && auditorClass === "openai_family_llm")) {
    independenceClaim = "independent_model_family";
  } else {
    independenceClaim = "human_ratification_required";
  }
  return {
    producerClass,
    allowedAuditorClasses: independenceClaim === "fresh_context_same_family" ? ["non_openai_family_llm", "human"] : ["deterministic", "rules_based", "openai_family_llm", "non_openai_family_llm", "human"],
    independenceClaim,
    requiredDeterministicChecks: DETERMINISTIC_CHECKS,
  };
}

export interface PipelineAuditClassification {
  overallProducerClass: ProducerClass;
  auditorClass: ProducerClass;
  independenceClaim: IndependenceClaim;
  perStage: Record<string, ProducerClass>;
  honestAuditModeDescription: string;
  requiresHumanRatification: boolean;
}

/** Classify the whole pipeline's audit relationship. If ANY material producer
 *  stage is an OpenAI-family LLM and the auditor is too, the honest claim is
 *  NOT independence. */
export function classifyPipelineAudit(auditorClass: ProducerClass, stages: Record<string, ProducerClass> = PRODUCER_STAGES): PipelineAuditClassification {
  const classes = Object.values(stages);
  const anyOpenAI = classes.includes("openai_family_llm");
  const overall: ProducerClass = anyOpenAI ? "mixed" : classes.every((c) => c === "deterministic") ? "deterministic" : "rules_based";
  const policy = resolveIndependence(anyOpenAI ? "openai_family_llm" : overall, auditorClass);

  const honestAuditModeDescription = anyOpenAI && auditorClass === "openai_family_llm"
    ? "An OpenAI-family LLM materially produces some claims AND the auditor is OpenAI-family — this is fresh-context SAME-FAMILY review, NOT model-family independence. Deterministic provenance checks + human ratification required for high-impact cases."
    : "All material producers are deterministic/rules-based; the Codex auditor performs a DETERMINISTIC CONSISTENCY CHECK against schema/rules/provenance — it is not (and is not claimed to be) model-family-independent reasoning about LLM output.";

  return {
    overallProducerClass: overall,
    auditorClass,
    independenceClaim: policy.independenceClaim,
    perStage: stages,
    honestAuditModeDescription,
    requiresHumanRatification: policy.independenceClaim === "human_ratification_required" || (anyOpenAI && auditorClass === "openai_family_llm"),
  };
}
