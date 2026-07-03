// VaultryLeadPackage (Phase 15) — the typed unit of value this system emits.
// Hermes proposes; operators decide.

import type {
  ConflictReport,
  CoverageReport,
  HumanReviewItem,
  SourceRef,
} from "../../contracts/types";
import type { CompanyProfile, PublicContact } from "../../intel/types";
import type { EvidenceGapSignal } from "../engines/gaps";
import type { LeadAssessment } from "../engines/assessment";
import type { LeadTrigger } from "../engines/triggers";
import type { OpportunityAngle } from "../engines/angles";

export interface EntityMatch {
  entityId: string;
  name: string;
  matchReason: string;
  evidence: SourceRef[];
}

export interface VaultryLeadPackage {
  leadId: string;
  company: CompanyProfile;
  companyMergeCount: number; // entity-resolution merges applied (0 = none)
  relevantBuyers: EntityMatch[];
  relevantProjects: EntityMatch[];
  relevantOpportunities: EntityMatch[];
  triggers: LeadTrigger[];
  evidenceGapSignals: EvidenceGapSignal[];
  opportunityAngles: OpportunityAngle[];
  assessment: LeadAssessment;
  publicContacts: PublicContact[];
  sourceCoverage: CoverageReport;
  conflicts: ConflictReport;
  humanReviewItems: HumanReviewItem[];
  firstSeenAt: string;
  lastConfirmedAt: string;
  version: number;
}
