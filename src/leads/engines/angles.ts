// Opportunity Angle Engine (Phase 10). Each angle type is a deterministic
// detector over the graph/typed inputs. Every angle carries evidence, a
// reasoning type, uncertainty, disconfirming-evidence slots and validation.
// An unsupported angle FAILS validation — it never reaches the operator.

import type { OpportunityPackage, SourceRef } from "../../contracts/types";
import type { CompanyProfile } from "../../intel/types";
import type { EvidenceGapSignal } from "./gaps";
import type { LeadTrigger } from "./triggers";

export type AngleType =
  | "direct_tender" | "registration_opening" | "prequalification_window"
  | "upcoming_procurement" | "downstream_subcontract_package" | "project_phase_implication"
  | "tender_reissue" | "framework_renewal" | "cross_border_capability_match"
  | "buyer_registration_gap" | "certification_access_gap" | "local_content_opportunity"
  | "underserved_supplier_category" | "competitor_weakness" | "project_pipeline_mismatch"
  | "supply_chain_concentration" | "expansion_readiness_gap" | "awarded_main_contract_downstream"
  | "consultant_epc_appointment_signal" | "policy_driven_demand" | "capability_adjacency";

export interface FindingRef {
  kind: string;
  refId: string;
}

export type AngleReasoningType =
  | "direct" | "relational_inference" | "temporal_inference"
  | "negative_space" | "cross_jurisdiction" | "weak_signal";

export interface OpportunityAngle {
  angleId: string;
  angleType: AngleType;
  relatedCompanyIds: string[];
  relatedBuyerIds: string[];
  relatedProjectIds: string[];
  relatedOpportunityIds: string[];
  observations: FindingRef[];
  reasoningType: AngleReasoningType;
  commercialRationale: string;
  estimatedTiming?: string; // only when sourced (a real deadline/date) — never invented
  evidence: SourceRef[];
  confidence: number;
  uncertainty: string[];
  disconfirmingEvidence: SourceRef[];
  nextValidationActions: string[];
  humanReviewRequired: boolean;
}

export interface AngleValidationIssue {
  angleId: string;
  rule: string;
  message: string;
}

/** Validation — spec failure rules. Fail-closed: invalid angles are dropped
 *  from the accepted set and reported. */
export function validateAngle(a: OpportunityAngle): AngleValidationIssue[] {
  const issues: AngleValidationIssue[] = [];
  if (a.evidence.length === 0) {
    issues.push({ angleId: a.angleId, rule: "EVIDENCE", message: "angle has no evidence" });
  }
  if (a.relatedCompanyIds.length + a.relatedBuyerIds.length + a.relatedProjectIds.length + a.relatedOpportunityIds.length === 0) {
    issues.push({ angleId: a.angleId, rule: "CHAIN", message: "relationship chain is empty/unsupported" });
  }
  if (a.estimatedTiming && !a.evidence.some((e) => e.evidenceText || e.sourceUrl)) {
    issues.push({ angleId: a.angleId, rule: "TIMING", message: "timing present without sourced evidence" });
  }
  if (a.commercialRationale.trim().length < 30) {
    issues.push({ angleId: a.angleId, rule: "RATIONALE", message: "rationale too thin — likely restates the company description" });
  }
  if (a.evidence.every((e) => e.sourceTier === "operator_assumed") && a.reasoningType === "direct") {
    issues.push({ angleId: a.angleId, rule: "SNIPPET", message: "direct angle rests entirely on unverified operator/discovery input" });
  }
  return issues;
}

export interface AngleInputs {
  companyId: string;
  profile?: CompanyProfile;
  matchedOpportunities: Array<{ pkg: OpportunityPackage; matchReason: string }>;
  triggers: LeadTrigger[];
  gapSignals: EvidenceGapSignal[];
  now: string;
}

/** Deterministic angle generation for one company. Detectors only fire when
 *  their evidence exists; nothing is padded to reach an angle count. */
export function generateAngles(input: AngleInputs): OpportunityAngle[] {
  const angles: OpportunityAngle[] = [];
  const cid = input.companyId;

  // direct_tender — an open matched tender.
  for (const { pkg, matchReason } of input.matchedOpportunities.filter((m) => m.pkg.kind === "tender")) {
    angles.push({
      angleId: `angle.${cid}.direct_tender.${pkg.opportunityId}`,
      angleType: "direct_tender",
      relatedCompanyIds: [cid],
      relatedBuyerIds: [pkg.buyerId],
      relatedProjectIds: [],
      relatedOpportunityIds: [pkg.opportunityId],
      observations: [{ kind: "opportunity_match", refId: pkg.opportunityId }],
      reasoningType: "direct",
      commercialRationale: `Open tender "${pkg.title ?? pkg.opportunityId}" at ${pkg.buyer.name} plausibly matches this company's capability (${matchReason}); bidding requires readiness evidence Vaultry organises.`,
      estimatedTiming: pkg.deadline?.closingDate,
      evidence: [pkg.buyer.source, ...(pkg.deadline ? [pkg.deadline.source] : [])],
      confidence: Math.min(0.8, pkg.confidence),
      uncertainty: ["capability match is category-level; detailed scope not verified against the tender documents"],
      disconfirmingEvidence: [],
      nextValidationActions: ["document-mode review of the tender pack scope", "confirm company registration status on the portal (human)"],
      humanReviewRequired: false,
    });
  }

  // registration_opening / prequalification_window from triggers.
  for (const t of input.triggers) {
    if (t.triggerType === "supplier_registration_opening" || t.triggerType === "prequalification_opening") {
      angles.push({
        angleId: `angle.${cid}.${t.triggerType}.${t.triggerId}`,
        angleType: t.triggerType === "supplier_registration_opening" ? "registration_opening" : "prequalification_window",
        relatedCompanyIds: [cid],
        relatedBuyerIds: [t.entityId],
        relatedProjectIds: [],
        relatedOpportunityIds: [],
        observations: [{ kind: "trigger", refId: t.triggerId }],
        reasoningType: "temporal_inference",
        commercialRationale: `${t.commercialImplication} — a registration/prequalification window is the exact moment evidence-readiness gaps become blocking.`,
        estimatedTiming: t.expiresAt,
        evidence: t.evidence,
        confidence: t.confidence * 0.9,
        uncertainty: ["window applicability to this company's category not yet confirmed"],
        disconfirmingEvidence: [],
        nextValidationActions: [t.nextValidationAction],
        humanReviewRequired: t.sourceTier === "inferred_from_similar",
      });
    }
    if (t.triggerType === "contract_award") {
      angles.push({
        angleId: `angle.${cid}.awarded_downstream.${t.triggerId}`,
        angleType: "awarded_main_contract_downstream",
        relatedCompanyIds: [cid],
        relatedBuyerIds: [t.entityId],
        relatedProjectIds: [],
        relatedOpportunityIds: [],
        observations: [{ kind: "trigger", refId: t.triggerId }],
        reasoningType: "relational_inference",
        commercialRationale: `${t.commercialImplication}. Main-contract awards imply downstream subcontract packages this company could pursue — and the winner itself faces new evidence obligations.`,
        evidence: t.evidence,
        confidence: t.confidence * 0.7, // inference discount
        uncertainty: ["downstream packages are implied, not announced; the specific award winner may not be this company"],
        disconfirmingEvidence: [],
        nextValidationActions: ["document-mode extraction of the award record to identify the winner and scope"],
        humanReviewRequired: false,
      });
    }
  }

  // buyer_registration_gap / certification_access_gap / local_content_opportunity
  // from evidence-gap signals (negative space — searched coverage attached).
  for (const g of input.gapSignals.filter((x) => x.finding === "not_found_in_reviewed_sources" || x.finding === "weak")) {
    const map: Partial<Record<typeof g.aspect, AngleType>> = {
      buyer_registration: "buyer_registration_gap",
      iso_certification: "certification_access_gap",
      local_content_positioning: "local_content_opportunity",
      capability_statement: "expansion_readiness_gap",
      hse_evidence: "certification_access_gap",
    };
    const angleType = map[g.aspect];
    if (!angleType) continue;
    angles.push({
      angleId: `angle.${cid}.${angleType}.${g.aspect}`,
      angleType,
      relatedCompanyIds: [cid],
      relatedBuyerIds: [],
      relatedProjectIds: [],
      relatedOpportunityIds: [],
      observations: [{ kind: "evidence_gap", refId: `${cid}:${g.aspect}` }],
      reasoningType: "negative_space",
      // Negative-space wording stays internal & tentative (D5): no "directly
      // addressable" assertion; operator must confirm before external use.
      commercialRationale: `${g.statement} If the company holds real capability, this NOT-FOUND-in-reviewed-sources gap may be a fit for Vaultry's readiness services — operator confirmation required before any external use. Searched coverage: ${g.searchedCoverage[0] ?? "recorded"}.`,
      evidence: g.provenance,
      confidence: g.confidence * 0.8,
      uncertainty: [g.uncertainty || "public absence is weak evidence of actual absence", "not-found ≠ does-not-have"],
      disconfirmingEvidence: [],
      nextValidationActions: ["operator/consultative confirmation of the actual evidence state"],
      // Negative-space angles rest on operator-confirmation-required gaps, so
      // the angle itself carries the human-review flag (auditor consistency).
      humanReviewRequired: true,
    });
  }

  // cross_border_capability_match (cross-jurisdiction).
  if (input.profile && input.profile.countriesServed.length > 1) {
    const siteRef: SourceRef = {
      sourceUrl: `https://${input.profile.domain}`,
      retrievalTier: "headless_fetch",
      sourceTier: "document_sourced",
      fetchedAt: input.now,
    };
    angles.push({
      angleId: `angle.${cid}.cross_border`,
      angleType: "cross_border_capability_match",
      relatedCompanyIds: [cid],
      relatedBuyerIds: [],
      relatedProjectIds: [],
      relatedOpportunityIds: [],
      observations: [{ kind: "profile", refId: input.profile.domain }],
      reasoningType: "cross_jurisdiction",
      commercialRationale: `Company serves ${input.profile.countriesServed.slice(0, 4).join(", ")}; multi-market suppliers face per-jurisdiction registration/evidence stacks (never mixed), which multiplies Vaultry's value.`,
      evidence: [siteRef],
      confidence: 0.5,
      uncertainty: ["market claims are self-declared on the company site"],
      disconfirmingEvidence: [],
      nextValidationActions: ["verify presence in each claimed market via official registers"],
      humanReviewRequired: false,
    });
  }

  return angles;
}

export function acceptAngles(angles: OpportunityAngle[]): { accepted: OpportunityAngle[]; rejected: Array<{ angle: OpportunityAngle; issues: AngleValidationIssue[] }> } {
  const accepted: OpportunityAngle[] = [];
  const rejected: Array<{ angle: OpportunityAngle; issues: AngleValidationIssue[] }> = [];
  for (const a of angles) {
    const issues = validateAngle(a);
    if (issues.length === 0) accepted.push(a);
    else rejected.push({ angle: a, issues });
  }
  return { accepted, rejected };
}
