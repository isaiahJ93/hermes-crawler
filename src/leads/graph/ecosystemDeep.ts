// Phase-5 Move 4 — buyer ecosystem deep population.
//
// Turns acquired buyer/government sources into full persistent ecosystems with
// the 10 non-collapsible status semantics + completeness metrics. Extends the
// Phase-3 BuyerEcosystem; registration status is NEVER inferred from
// participation.

import type { SourceRef } from "../../contracts/types";
import type { BuyerEcosystem } from "./buyerEcosystem";

// Phase-5 status semantics (superset of Phase-3; never collapsed).
export type DeepSupplierStatus =
  | "registered_supplier" | "public_award_recipient" | "historic_contractor"
  | "public_bidder" | "prequalified_party" | "project_participant"
  | "consultant" | "epc" | "likely_relevant_supplier" | "unknown_status";

export interface DeepSupplier {
  companyId: string;
  name: string;
  status: DeepSupplierStatus;
  evidence: SourceRef[];
  firstSeenAt: string;
  lastConfirmedAt: string;
}

export interface DeepBuyerEcosystem extends Omit<BuyerEcosystem, "knownSuppliers"> {
  legalIdentity?: string;
  parentAuthority?: string;
  supplierOnboarding?: string;
  cpvUnspscMappings: string[];
  localContentRequirements: string[];
  recurringDocumentRequirements: string[];
  contactRoutes: string[];
  guidanceDocuments: string[];
  suppliers: DeepSupplier[];
}

// Only these statuses assert a buyer-side claim and require evidence.
const EVIDENCE_REQUIRED: DeepSupplierStatus[] = [
  "registered_supplier", "public_award_recipient", "historic_contractor",
  "public_bidder", "prequalified_party", "project_participant",
];

export interface DeepValidationIssue { buyerId: string; field: string; message: string; }

export function validateDeepEcosystem(eco: DeepBuyerEcosystem): DeepValidationIssue[] {
  const issues: DeepValidationIssue[] = [];
  for (const s of eco.suppliers) {
    if (EVIDENCE_REQUIRED.includes(s.status) && s.evidence.length === 0) {
      issues.push({ buyerId: eco.buyerId, field: `supplier:${s.companyId}`, message: `status ${s.status} requires evidence` });
    }
    if (s.status === "registered_supplier" && !s.evidence.some((e) => e.sourceTier === "portal_sourced" || e.sourceTier === "document_sourced")) {
      issues.push({ buyerId: eco.buyerId, field: `supplier:${s.companyId}`, message: "registered_supplier requires portal/document evidence — never inferred from participation" });
    }
  }
  return issues;
}

export interface EcosystemCompleteness {
  registrationCoverage: number; // 0..1 — has a registration pathway?
  categoryCoverage: number;
  tenderCoverage: number;
  awardCoverage: number;
  participantCoverage: number;
  projectCoverage: number;
  requirementCoverage: number;
  documentCoverage: number;
  contactCoverage: number;
  freshness: number; // 0..1 by recency of lastConfirmedAt
  conflictRate: number;
  overall: number; // mean of the coverage dims (NOT a promotion score — a completeness gauge)
}

const FRESH_DAYS = 120;

/** Compute completeness metrics (a coverage gauge, not a promotion score). */
export function ecosystemCompleteness(eco: DeepBuyerEcosystem, now: string): EcosystemCompleteness {
  const has = (n: number) => (n > 0 ? 1 : 0);
  const registrationCoverage = has(eco.registrationPathways.length);
  const categoryCoverage = has(eco.categoryCodes.length + eco.cpvUnspscMappings.length);
  const tenderCoverage = has(eco.likelyFuturePackages.length);
  const awardCoverage = has(eco.historicAwards.length);
  const participantCoverage = has(eco.suppliers.filter((s) => s.status !== "unknown_status").length);
  const projectCoverage = has(eco.knownProjects.length);
  const requirementCoverage = has(eco.recurringRequirements.length + eco.recurringDocumentRequirements.length);
  const documentCoverage = has(eco.guidanceDocuments.length);
  const contactCoverage = has(eco.contactRoutes.length);
  const fresh = eco.suppliers.length === 0 ? 0 : eco.suppliers.filter((s) => Date.parse(now) - Date.parse(s.lastConfirmedAt) < FRESH_DAYS * 86400000).length / eco.suppliers.length;
  const conflictRate = 0; // populated by graph-v2 conflict edges elsewhere
  const dims = [registrationCoverage, categoryCoverage, tenderCoverage, awardCoverage, participantCoverage, projectCoverage, requirementCoverage, documentCoverage, contactCoverage];
  return {
    registrationCoverage, categoryCoverage, tenderCoverage, awardCoverage, participantCoverage,
    projectCoverage, requirementCoverage, documentCoverage, contactCoverage,
    freshness: fresh, conflictRate,
    overall: dims.reduce((a, b) => a + b, 0) / dims.length,
  };
}

/** Merge a status update, keeping the strongest EVIDENCED status; never
 *  upgrades on zero evidence, never downgrades an evidenced status. */
export function mergeSupplierStatus(existing: DeepSupplier | undefined, incoming: DeepSupplier): DeepSupplier {
  if (!existing) return incoming;
  const STRENGTH: DeepSupplierStatus[] = ["registered_supplier", "public_award_recipient", "historic_contractor", "prequalified_party", "public_bidder", "project_participant", "consultant", "epc"];
  const rank = (st: DeepSupplierStatus) => { const i = STRENGTH.indexOf(st); return i === -1 ? 0 : STRENGTH.length - i; };
  const keep = rank(incoming.status) > rank(existing.status) && incoming.evidence.length > 0 ? incoming : existing;
  return { ...keep, evidence: [...existing.evidence, ...incoming.evidence], lastConfirmedAt: incoming.lastConfirmedAt };
}
