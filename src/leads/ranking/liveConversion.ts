// Phase-8 Move 11 — live edge and lead conversion (classification).
//
// Classifies accepted live edges into the 5 output classes using the frozen
// linkage v3 gate. No forced counts; metadata-only never qualifies; accepted-
// inferred-only paths cannot promote; incomplete paths stay non-opportunity.

import { evaluateLinkageV3, type LinkageV3Input } from "../engines/opportunityLinkageV3";

export type LeadClass = "opportunity_linked" | "structural_vaultry_fit" | "research_candidate" | "strategic_watch" | "reject";

export interface ConversionInput extends LinkageV3Input {
  hasStructuralFit?: boolean; // capability + ecosystem depth without current opportunity
  metadataOnly?: boolean; // the "edge" came only from metadata — must reject
}

export interface ConversionResult {
  companyId: string;
  leadClass: LeadClass;
  reason: string;
  pathStrength: string;
  missingLinks: string[];
}

/** Convert an accepted-edge context into a lead classification. Fails safe. */
export function classifyLead(input: ConversionInput): ConversionResult {
  if (input.metadataOnly) {
    return { companyId: input.companyId, leadClass: "reject", reason: "metadata-only — no evidence-backed edge", pathStrength: "unsupported", missingLinks: ["evidenced_direct_relationship"] };
  }
  const path = evaluateLinkageV3(input);
  if (path.pathStrength === "direct") {
    return { companyId: input.companyId, leadClass: "opportunity_linked", reason: path.whyNow.join("; ") || "all linkage conditions met", pathStrength: "direct", missingLinks: [] };
  }
  if (path.pathStrength === "unsupported") {
    return { companyId: input.companyId, leadClass: input.hasStructuralFit ? "structural_vaultry_fit" : "reject", reason: input.hasStructuralFit ? "structural fit without opportunity path" : "unsupported path", pathStrength: "unsupported", missingLinks: path.missingLinks };
  }
  // strong / research_candidate → structural fit if evidenced, else research candidate.
  if (input.hasStructuralFit) {
    return { companyId: input.companyId, leadClass: "structural_vaultry_fit", reason: "incomplete opportunity path retained as structural fit", pathStrength: path.pathStrength, missingLinks: path.missingLinks };
  }
  return { companyId: input.companyId, leadClass: "research_candidate", reason: "incomplete path — research candidate", pathStrength: path.pathStrength, missingLinks: path.missingLinks };
}

export interface ConversionSummary {
  opportunity_linked: number;
  structural_vaultry_fit: number;
  research_candidate: number;
  strategic_watch: number;
  reject: number;
}

export function summariseConversions(results: ConversionResult[]): ConversionSummary {
  const s: ConversionSummary = { opportunity_linked: 0, structural_vaultry_fit: 0, research_candidate: 0, strategic_watch: 0, reject: 0 };
  for (const r of results) s[r.leadClass]++;
  return s;
}
