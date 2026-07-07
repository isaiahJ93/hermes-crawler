// Vaultry Agent Teams — typed handoff artifacts (M1, report §8).
//
// These are OVERLAYS anchored to existing crawler types (OpportunityRecord,
// FieldEvidence) and the LOCKED WS1 enums — they wrap existing outputs, they do
// not replace existing reasoning. Every fact carries provenance or an explicit
// UNKNOWN; conflicts are preserved, never averaged; there is NO fused score
// anywhere and none may be added.

import type {
  ChangeCause,
  CoverageOutcome,
  HumanReviewKind,
  Jurisdiction,
  OpportunityKind,
  QAVerdictValue,
  RequirementCategory,
  RequirementLayer,
  RetrievalTier,
} from "./enums";
import type {
  RequirementKind,
  SourceTier,
  SupplierClass,
  VerificationStatus,
} from "./ws1-mirror";

/** Provenance for one load-bearing fact. Wraps crawler Provenance + FieldEvidence. */
export interface SourceRef {
  sourceUrl: string;
  sourceDocumentId?: string;
  sourcePage?: number;
  sourceSection?: string;
  sourceLanguage?: string; // e.g. "en", "ar"
  retrievalTier: RetrievalTier;
  sourceTier: SourceTier;
  evidenceText?: string; // exact span (FieldEvidence.evidenceText) when captured
  evidenceHash?: string;
  fetchedAt: string; // ISO 8601
  blockSignature?: string; // REQUIRED when retrievalTier is blocked/authenticated_flow_rejected
  supportRefId?: string; // portal support/reference id when one was issued
}

/** One logged change, incl. re-tier events ({who,when,evidenceRef} discipline). */
export interface ChangeEntry {
  at: string; // ISO 8601
  cause: ChangeCause;
  field: string;
  previousValue?: unknown;
  newValue?: unknown;
  verifiedBy?: string; // who confirmed (re-tier events must carry this)
  evidenceRef?: string;
}

// ── Team 1 artifacts ─────────────────────────────────────────────────────────

export interface OpportunityPackage {
  opportunityId: string; // source-scoped stable id (adapter convention)
  buyerId: string; // 'buyer.<slug>' — provisional slugs allowed, resolution logged
  projectId?: string;
  buyer: { name: string; jurisdiction: Jurisdiction; source: SourceRef };
  project?: { name: string; source: SourceRef };
  kind: OpportunityKind;
  registrationOpening?: { opensAt?: string; portalUrl: string; source: SourceRef };
  prequalificationEvent?: { title: string; deadline?: string; source: SourceRef };
  deadline?: { closingDate: string; openingDate?: string; timezone?: string; source: SourceRef };
  geography: { country: string; emirateOrRegion?: string };
  sector?: string;
  workScope?: string;
  category?: string;
  title?: string;
  referenceNumber?: string;
  status?: string;
  detailUrl?: string;
  sourceDocuments: string[]; // SourceDocumentBundle document ids
  confidence: number; // 0..1 — required-field completeness (adapter convention)
  humanReviewRequired: boolean;
  firstSeenAt: string;
  lastConfirmedAt: string;
  changeHistory: ChangeEntry[];
  provenance: SourceRef[]; // every load-bearing field maps to one of these
}

export interface BundledDocument {
  documentId: string;
  url: string;
  title?: string;
  fileType?: string;
  sizeBytes?: number;
  documentStatus: string; // crawler DocumentStatus taxonomy, or "not_fetched"
  contentHash?: string;
  storedAt?: string;
  source: SourceRef;
}

export interface SourceDocumentBundle {
  bundleId: string;
  opportunityId: string;
  documents: BundledDocument[];
}

export interface CoverageAttempt {
  url: string;
  outcome: CoverageOutcome;
  retrievalTier: RetrievalTier;
  reason?: string;
}

export interface CoverageReport {
  jobId: string;
  targetsPlanned: number;
  targetsCovered: number;
  sourcesAttempted: CoverageAttempt[];
  silentCaps: string[]; // MUST be empty, or each entry a non-empty explanation
  paginationStates: unknown[]; // crawler PaginationState objects, passed through
}

export interface ConflictCandidate {
  value: unknown;
  source: SourceRef;
  confidence: number;
}

export interface Conflict {
  field: string;
  entityId: string;
  candidates: ConflictCandidate[]; // ALL candidates preserved (ResolvedField shape)
  resolution: "unresolved_ranked" | "human_review" | "superseded";
}

export interface ConflictReport {
  jobId: string;
  conflicts: Conflict[];
}

export interface HumanReviewItem {
  queueId: string;
  kind: HumanReviewKind;
  refId: string; // opportunityId | requirementId | mergeGroupId
  checklist: string[]; // precise, minimal — what only a human can confirm
  source?: SourceRef;
  createdAt: string;
  resolution?: { who: string; when: string; evidenceRef: string; outcome: string };
}

// ── Team 2 artifacts ─────────────────────────────────────────────────────────

export interface Requirement {
  requirementId: string;
  opportunityId?: string;
  buyerId: string;
  projectId?: string;
  requirementLayer: RequirementLayer;
  requirementCategory: RequirementCategory;
  // P1: mandatory_gate ⇒ sourceTier ∈ {portal_sourced, document_sourced}
  //     AND retrievalTier ∈ {headless_fetch, browser_retrieval}.
  requirementStrength: RequirementKind;
  applicability: {
    jurisdiction: Jurisdiction; // P4: local-content jurisdiction must match
    sector?: string;
    supplierScope?: SupplierClass[] | string;
  };
  requiredEvidenceType: string; // maps toward CapabilityNature
  requiredCapability?: string; // 'cap.<category>.<name>' — P3 format when present
  threshold?: { description: string; value?: number; unit?: string };
  validityRule?: string;
  deadlineRule?: string;
  mandatoryLanguage?: string; // the modal phrase ("shall submit", "يجب")
  exactSourceWording: string; // verbatim span, or the literal "UNKNOWN"
  sourceLanguage?: string;
  sourceUrl: string;
  sourceDocumentId?: string;
  sourcePage?: number;
  sourceSection?: string;
  sourceTier: SourceTier; // P2: sourced tiers require non-empty sourceUrl
  retrievalTier: RetrievalTier;
  confidence: number;
  verificationStatus: VerificationStatus;
  humanReviewRequired: boolean;
  firstSeenAt: string;
  lastConfirmedAt: string;
  changeHistory: ChangeEntry[];
  notes?: string;
}

export interface RequirementPackage {
  packageId: string;
  jobId: string;
  buyerId: string;
  opportunityId?: string;
  requirements: Requirement[];
  // WS1 BuyerReadiness convention — decomposed tallies only. NO fused score, ever.
  provenanceSummary: Record<SourceTier, number>;
  humanReviewQueue: HumanReviewItem[];
}

export interface RequirementMatrixRow {
  requirementId: string;
  capabilityId?: string;
  layer: RequirementLayer;
  category: RequirementCategory;
  strength: RequirementKind;
  perOpportunity?: Record<string, "applies" | "waived" | "unknown">;
}

export interface RequirementMatrix {
  buyerId: string;
  rows: RequirementMatrixRow[];
}

// ── QA (M4) ──────────────────────────────────────────────────────────────────

export interface QAFinding {
  rule: string;
  path: string; // where in the package
  detail: string;
}

export interface QAVerdict {
  verdict: QAVerdictValue;
  confidence: "high" | "medium" | "low";
  packageRef: string; // file path or artifact id reviewed
  reviewer: string; // profile name
  reviewerModelFamily: string; // must differ from the producer's family
  reviewedAt: string;
  strongPoints: string[];
  findings: QAFinding[];
  reworkInstructions: string[]; // exact instructions when NEEDS_MORE_RESEARCH
  escalations: string[]; // operator-immediate items (e.g. fabrication suspicion)
}
