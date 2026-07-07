// Phase-3 Move 1 — lead-type split.
//
// The Phase-2 engine collapsed everything into a single promotion concept
// (opportunity match). A company can be a strong Vaultry prospect WITHOUT a
// current tender match. This module classifies a lead into one of six types
// using four SEPARATE dimensions — no fused opaque score, and a structural-fit
// lead is never dressed up as an active opportunity.

import type { ScoredDimension, LeadAssessment } from "./assessment";

export type LeadType =
  | "opportunity_linked"
  | "structural_vaultry_fit"
  | "triggered_prospect"
  | "research_candidate"
  | "strategic_watch"
  | "reject";

export interface LeadClassification {
  opportunityPriority: ScoredDimension;
  structuralVaultryFit: ScoredDimension;
  commercialTiming: ScoredDimension;
  evidenceMaturityNeed: ScoredDimension;
  confidence: number;
  leadType: LeadType;
  rationale: string[]; // why this type, in plain words
}

export interface StructuralSignals {
  directCapabilityCount: number;
  buyerEcosystemCount: number; // distinct buyer ecosystems the company touches
  /** @deprecated Gulf-era name (D4). Still honoured verbatim so every existing
   *  caller and ratified gold case scores byte-identically. New callers use
   *  homeMarketOperationsEvidenced. */
  gulfOperationsEvidenced: boolean;
  /** D4 generalisation: operations evidenced in the MISSION'S OWN home market
   *  (Gulf missions: the Gulf; Australian missions: Australia). When set it
   *  takes precedence; when absent the deprecated Gulf field applies. */
  homeMarketOperationsEvidenced?: boolean;
  evidenceHeavyIndustry: boolean; // sector known for tender/prequal evidence load
  recurringTenderExposure: boolean;
  publicProjectHistoryCount: number;
  fragmentedPublicEvidence: boolean; // capable but weak/scattered public evidence
  crossBorderExpansion: boolean;
  buyerRegistrationComplexity: boolean;
}

export interface OpportunitySignals {
  promotableMatchCount: number; // curated/strong/exact category matches (direct-cap)
  buyerOrProjectRelationshipEvidenced: boolean;
  currentOrEmergingTiming: boolean; // open tender / registration window / near deadline
}

function dim(score: number, reason: string, evidence: string[] = [], confidence = 0.7, missing: string[] = []): ScoredDimension {
  return { score: Math.max(0, Math.min(1, score)), reason, evidence, confidence, missingEvidence: missing };
}

const EVIDENCE_HEAVY_SECTORS = new Set([
  "oil_gas", "energy", "nuclear", "utilities", "power", "water", "epc",
  "construction", "infrastructure", "data_centre", "industrial",
]);

export function isEvidenceHeavySector(sectors: string[]): boolean {
  return sectors.some((s) => EVIDENCE_HEAVY_SECTORS.has(s));
}

/** Classify a lead into a type from separate opportunity + structural signals.
 *  Promotion rules are UNCHANGED from Phase 2 — this only routes the reason a
 *  lead is worth the operator's time, and refuses to call structural fit an
 *  opportunity. */
export function classifyLead(
  assessment: LeadAssessment,
  opp: OpportunitySignals,
  structural: StructuralSignals,
): LeadClassification {
  // ── opportunityPriority — requires a real, direct-capability match ──────────
  const oppQualified =
    opp.promotableMatchCount > 0 && opp.buyerOrProjectRelationshipEvidenced && opp.currentOrEmergingTiming;
  const opportunityPriority = dim(
    opp.promotableMatchCount === 0
      ? 0.1
      : Math.min(1, 0.4 + opp.promotableMatchCount * 0.2) *
          (opp.buyerOrProjectRelationshipEvidenced ? 1 : 0.6) *
          (opp.currentOrEmergingTiming ? 1 : 0.6),
    oppQualified
      ? `${opp.promotableMatchCount} direct-capability opportunity match(es) with evidenced relationship and current timing`
      : opp.promotableMatchCount > 0
        ? `${opp.promotableMatchCount} capability match(es) but ${!opp.buyerOrProjectRelationshipEvidenced ? "no evidenced buyer/project relationship" : "no current timing"}`
        : "no direct-capability opportunity match",
    [],
    0.75,
    oppQualified ? [] : ["direct-capability match + evidenced relationship + current timing"],
  );

  // ── structuralVaultryFit — may qualify WITHOUT a current opportunity ────────
  const structuralPoints =
    (structural.directCapabilityCount >= 2 ? 0.25 : structural.directCapabilityCount === 1 ? 0.1 : 0) +
    (structural.buyerEcosystemCount >= 2 ? 0.15 : 0) +
    (structural.evidenceHeavyIndustry ? 0.15 : 0) +
    (structural.recurringTenderExposure ? 0.1 : 0) +
    ((structural.homeMarketOperationsEvidenced ?? structural.gulfOperationsEvidenced) ? 0.1 : 0) +
    (structural.publicProjectHistoryCount >= 2 ? 0.1 : 0) +
    (structural.fragmentedPublicEvidence ? 0.1 : 0) +
    (structural.buyerRegistrationComplexity ? 0.05 : 0);
  const structuralVaultryFit = dim(
    structuralPoints,
    structuralPoints >= 0.5
      ? `structural Vaultry fit: ${[
          structural.directCapabilityCount >= 2 ? `${structural.directCapabilityCount} direct capabilities` : null,
          structural.buyerEcosystemCount >= 2 ? `${structural.buyerEcosystemCount} buyer ecosystems` : null,
          structural.evidenceHeavyIndustry ? "evidence-heavy sector" : null,
          structural.fragmentedPublicEvidence ? "capable but fragmented public evidence" : null,
        ].filter(Boolean).join(", ")}`
      : "does not meet the structural Vaultry-fit bar",
    [],
    0.7,
  );

  // ── commercialTiming — active/emerging timing (opportunity OR trigger) ──────
  const commercialTiming = dim(
    assessment.triggerStrength.score >= 0.5 || opp.currentOrEmergingTiming ? Math.max(assessment.triggerStrength.score, opp.currentOrEmergingTiming ? 0.6 : 0) : 0.15,
    assessment.triggerStrength.score >= 0.5
      ? "active trigger(s) supply current timing"
      : opp.currentOrEmergingTiming
        ? "open opportunity supplies current timing"
        : "no active timing signal",
    [],
    0.7,
  );

  // ── evidenceMaturityNeed — Vaultry's own service surface ────────────────────
  const evidenceMaturityNeed = dim(
    assessment.evidenceGapRelevance.score,
    assessment.evidenceGapRelevance.reason,
    [],
    0.65,
  );

  // ── type routing (deterministic, precision-preserving) ──────────────────────
  const rationale: string[] = [];
  let leadType: LeadType;
  if (opportunityPriority.score >= 0.5 && oppQualified) {
    leadType = "opportunity_linked";
    rationale.push("promoted as OPPORTUNITY-LINKED: direct-capability match to a current/emerging opportunity with an evidenced relationship");
  } else if (structuralVaultryFit.score >= 0.5) {
    leadType = "structural_vaultry_fit";
    rationale.push("STRUCTURAL VAULTRY FIT (explicitly NOT a current opportunity): qualifies on capability depth + procurement/ecosystem exposure + evidence need");
    if (opp.currentOrEmergingTiming) rationale.push("note: timing signal present but no direct-capability opportunity match — not opportunity-linked");
  } else if (commercialTiming.score >= 0.5 && assessment.triggerStrength.score >= 0.5) {
    leadType = "triggered_prospect";
    rationale.push("TRIGGERED PROSPECT: an active, supported timing signal exists but neither a qualified opportunity match nor full structural fit yet");
  } else if (
    (assessment.icpFit.score >= 0.3 || structural.directCapabilityCount >= 1) &&
    (assessment.icpFit.missingEvidence.length > 0 || evidenceMaturityNeed.score >= 0.3)
  ) {
    leadType = "research_candidate";
    rationale.push("RESEARCH CANDIDATE: promising but a required dimension is missing — routed to bounded near-miss follow-up, NOT promoted");
  } else if (assessment.icpFit.score >= 0.3 || structuralVaultryFit.score >= 0.3) {
    leadType = "strategic_watch";
    rationale.push("STRATEGIC WATCH: some relevance, insufficient evidence to pursue now — monitor");
  } else {
    leadType = "reject";
    rationale.push("REJECT: insufficient relevance or evidence");
  }

  const confidence = Math.min(
    opportunityPriority.confidence,
    structuralVaultryFit.confidence,
    assessment.sourceConfidence.score > 0 ? 0.75 : 0.4,
  );

  return {
    opportunityPriority,
    structuralVaultryFit,
    commercialTiming,
    evidenceMaturityNeed,
    confidence,
    leadType,
    rationale,
  };
}

/** The promotable types (worth operator time). Research/watch/reject are not
 *  promoted; opportunity/structural/triggered are. */
export const PROMOTABLE_LEAD_TYPES: LeadType[] = [
  "opportunity_linked",
  "structural_vaultry_fit",
  "triggered_prospect",
];
