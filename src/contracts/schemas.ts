// JSON Schemas for the Vaultry Agent Teams artifacts (M1, report §8).
//
// Structural layer only — required fields, types, enums. The provenance
// invariants (P1–P5, dual-axis coherence, no-fused-score) are lint rules in
// lint.ts and are always run together with these schemas by lintArtifact().

import {
  CHANGE_CAUSES,
  COVERAGE_OUTCOMES,
  HUMAN_REVIEW_KINDS,
  JURISDICTIONS,
  OPPORTUNITY_KINDS,
  QA_VERDICT_VALUES,
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_LAYERS,
  RETRIEVAL_TIERS,
} from "./enums";
import { REQUIREMENT_KINDS, SOURCE_TIERS, VERIFICATION_STATUSES } from "./ws1-mirror";
import type { SchemaNode } from "./validate";

export const sourceRefSchema: SchemaNode = {
  type: "object",
  required: ["sourceUrl", "retrievalTier", "sourceTier", "fetchedAt"],
  properties: {
    sourceUrl: { type: "string", minLength: 1 },
    sourceDocumentId: { type: "string" },
    sourcePage: { type: "number" },
    sourceSection: { type: "string" },
    sourceLanguage: { type: "string" },
    retrievalTier: { type: "string", enum: RETRIEVAL_TIERS },
    sourceTier: { type: "string", enum: SOURCE_TIERS },
    evidenceText: { type: "string" },
    evidenceHash: { type: "string" },
    fetchedAt: { type: "string", minLength: 4 },
    blockSignature: { type: "string" },
    supportRefId: { type: "string" },
  },
};

export const changeEntrySchema: SchemaNode = {
  type: "object",
  required: ["at", "cause", "field"],
  properties: {
    at: { type: "string", minLength: 4 },
    cause: { type: "string", enum: CHANGE_CAUSES },
    field: { type: "string", minLength: 1 },
    verifiedBy: { type: "string" },
    evidenceRef: { type: "string" },
  },
};

export const humanReviewItemSchema: SchemaNode = {
  type: "object",
  required: ["queueId", "kind", "refId", "checklist", "createdAt"],
  properties: {
    queueId: { type: "string", minLength: 1 },
    kind: { type: "string", enum: HUMAN_REVIEW_KINDS },
    refId: { type: "string", minLength: 1 },
    checklist: { type: "array", minItems: 1, items: { type: "string", minLength: 1 } },
    source: sourceRefSchema,
    createdAt: { type: "string", minLength: 4 },
    resolution: {
      type: "object",
      required: ["who", "when", "evidenceRef", "outcome"],
      properties: {
        who: { type: "string", minLength: 1 },
        when: { type: "string", minLength: 4 },
        evidenceRef: { type: "string", minLength: 1 },
        outcome: { type: "string", minLength: 1 },
      },
    },
  },
};

export const opportunityPackageSchema: SchemaNode = {
  type: "object",
  required: [
    "opportunityId",
    "buyerId",
    "buyer",
    "kind",
    "geography",
    "sourceDocuments",
    "confidence",
    "humanReviewRequired",
    "firstSeenAt",
    "lastConfirmedAt",
    "changeHistory",
    "provenance",
  ],
  properties: {
    opportunityId: { type: "string", minLength: 1 },
    buyerId: { type: "string", minLength: 1 },
    projectId: { type: "string" },
    buyer: {
      type: "object",
      required: ["name", "jurisdiction", "source"],
      properties: {
        name: { type: "string", minLength: 1 },
        jurisdiction: { type: "string", enum: JURISDICTIONS },
        source: sourceRefSchema,
      },
    },
    kind: { type: "string", enum: OPPORTUNITY_KINDS },
    registrationOpening: {
      type: "object",
      required: ["portalUrl", "source"],
      properties: {
        opensAt: { type: "string" },
        portalUrl: { type: "string", minLength: 1 },
        source: sourceRefSchema,
      },
    },
    prequalificationEvent: {
      type: "object",
      required: ["title", "source"],
      properties: {
        title: { type: "string", minLength: 1 },
        deadline: { type: "string" },
        source: sourceRefSchema,
      },
    },
    deadline: {
      type: "object",
      required: ["closingDate", "source"],
      properties: {
        closingDate: { type: "string", minLength: 4 },
        openingDate: { type: "string" },
        source: sourceRefSchema,
      },
    },
    geography: {
      type: "object",
      required: ["country"],
      properties: {
        country: { type: "string", minLength: 2 },
        emirateOrRegion: { type: "string" },
      },
    },
    sector: { type: "string" },
    workScope: { type: "string" },
    category: { type: "string" },
    title: { type: "string" },
    referenceNumber: { type: "string" },
    status: { type: "string" },
    detailUrl: { type: "string" },
    sourceDocuments: { type: "array", items: { type: "string", minLength: 1 } },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    humanReviewRequired: { type: "boolean" },
    firstSeenAt: { type: "string", minLength: 4 },
    lastConfirmedAt: { type: "string", minLength: 4 },
    changeHistory: { type: "array", items: changeEntrySchema },
    provenance: { type: "array", minItems: 1, items: sourceRefSchema },
  },
};

export const sourceDocumentBundleSchema: SchemaNode = {
  type: "object",
  required: ["bundleId", "opportunityId", "documents"],
  properties: {
    bundleId: { type: "string", minLength: 1 },
    opportunityId: { type: "string", minLength: 1 },
    documents: {
      type: "array",
      items: {
        type: "object",
        required: ["documentId", "url", "documentStatus", "source"],
        properties: {
          documentId: { type: "string", minLength: 1 },
          url: { type: "string", minLength: 1 },
          title: { type: "string" },
          fileType: { type: "string" },
          sizeBytes: { type: "number", minimum: 0 },
          documentStatus: { type: "string", minLength: 1 },
          contentHash: { type: "string" },
          storedAt: { type: "string" },
          source: sourceRefSchema,
        },
      },
    },
  },
};

export const coverageReportSchema: SchemaNode = {
  type: "object",
  required: ["jobId", "targetsPlanned", "targetsCovered", "sourcesAttempted", "silentCaps", "paginationStates"],
  properties: {
    jobId: { type: "string", minLength: 1 },
    targetsPlanned: { type: "number", minimum: 0 },
    targetsCovered: { type: "number", minimum: 0 },
    sourcesAttempted: {
      type: "array",
      items: {
        type: "object",
        required: ["url", "outcome", "retrievalTier"],
        properties: {
          url: { type: "string", minLength: 1 },
          outcome: { type: "string", enum: COVERAGE_OUTCOMES },
          retrievalTier: { type: "string", enum: RETRIEVAL_TIERS },
          reason: { type: "string" },
        },
      },
    },
    silentCaps: { type: "array", items: { type: "string", minLength: 1 } },
    paginationStates: { type: "array" },
  },
};

export const conflictReportSchema: SchemaNode = {
  type: "object",
  required: ["jobId", "conflicts"],
  properties: {
    jobId: { type: "string", minLength: 1 },
    conflicts: {
      type: "array",
      items: {
        type: "object",
        required: ["field", "entityId", "candidates", "resolution"],
        properties: {
          field: { type: "string", minLength: 1 },
          entityId: { type: "string", minLength: 1 },
          candidates: {
            type: "array",
            minItems: 2, // one candidate is not a conflict
            items: {
              type: "object",
              required: ["source", "confidence"],
              properties: {
                source: sourceRefSchema,
                confidence: { type: "number", minimum: 0, maximum: 1 },
              },
            },
          },
          resolution: {
            type: "string",
            enum: ["unresolved_ranked", "human_review", "superseded"],
          },
        },
      },
    },
  },
};

export const requirementSchema: SchemaNode = {
  type: "object",
  required: [
    "requirementId",
    "buyerId",
    "requirementLayer",
    "requirementCategory",
    "requirementStrength",
    "applicability",
    "requiredEvidenceType",
    "exactSourceWording",
    "sourceUrl",
    "sourceTier",
    "retrievalTier",
    "confidence",
    "verificationStatus",
    "humanReviewRequired",
    "firstSeenAt",
    "lastConfirmedAt",
    "changeHistory",
  ],
  properties: {
    requirementId: { type: "string", minLength: 1 },
    opportunityId: { type: "string" },
    buyerId: { type: "string", minLength: 1 },
    projectId: { type: "string" },
    requirementLayer: { type: "string", enum: REQUIREMENT_LAYERS },
    requirementCategory: { type: "string", enum: REQUIREMENT_CATEGORIES },
    requirementStrength: { type: "string", enum: REQUIREMENT_KINDS },
    applicability: {
      type: "object",
      required: ["jurisdiction"],
      properties: {
        jurisdiction: { type: "string", enum: JURISDICTIONS },
        sector: { type: "string" },
      },
    },
    requiredEvidenceType: { type: "string", minLength: 1 },
    requiredCapability: { type: "string" },
    threshold: {
      type: "object",
      required: ["description"],
      properties: {
        description: { type: "string", minLength: 1 },
        value: { type: "number" },
        unit: { type: "string" },
      },
    },
    validityRule: { type: "string" },
    deadlineRule: { type: "string" },
    mandatoryLanguage: { type: "string" },
    exactSourceWording: { type: "string", minLength: 1 },
    sourceLanguage: { type: "string" },
    sourceUrl: { type: "string", minLength: 1 },
    sourceDocumentId: { type: "string" },
    sourcePage: { type: "number" },
    sourceSection: { type: "string" },
    sourceTier: { type: "string", enum: SOURCE_TIERS },
    retrievalTier: { type: "string", enum: RETRIEVAL_TIERS },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    verificationStatus: { type: "string", enum: VERIFICATION_STATUSES },
    humanReviewRequired: { type: "boolean" },
    firstSeenAt: { type: "string", minLength: 4 },
    lastConfirmedAt: { type: "string", minLength: 4 },
    changeHistory: { type: "array", items: changeEntrySchema },
    notes: { type: "string" },
  },
};

export const requirementPackageSchema: SchemaNode = {
  type: "object",
  required: ["packageId", "jobId", "buyerId", "requirements", "provenanceSummary", "humanReviewQueue"],
  properties: {
    packageId: { type: "string", minLength: 1 },
    jobId: { type: "string", minLength: 1 },
    buyerId: { type: "string", minLength: 1 },
    opportunityId: { type: "string" },
    requirements: { type: "array", minItems: 1, items: requirementSchema },
    provenanceSummary: {
      type: "object",
      required: [...SOURCE_TIERS],
      properties: Object.fromEntries(
        SOURCE_TIERS.map((t) => [t, { type: "number" as const, minimum: 0 }]),
      ),
    },
    humanReviewQueue: { type: "array", items: humanReviewItemSchema },
  },
};

export const requirementMatrixSchema: SchemaNode = {
  type: "object",
  required: ["buyerId", "rows"],
  properties: {
    buyerId: { type: "string", minLength: 1 },
    rows: {
      type: "array",
      items: {
        type: "object",
        required: ["requirementId", "layer", "category", "strength"],
        properties: {
          requirementId: { type: "string", minLength: 1 },
          capabilityId: { type: "string" },
          layer: { type: "string", enum: REQUIREMENT_LAYERS },
          category: { type: "string", enum: REQUIREMENT_CATEGORIES },
          strength: { type: "string", enum: REQUIREMENT_KINDS },
        },
      },
    },
  },
};

export const qaVerdictSchema: SchemaNode = {
  type: "object",
  required: [
    "verdict",
    "confidence",
    "packageRef",
    "reviewer",
    "reviewerModelFamily",
    "reviewedAt",
    "strongPoints",
    "findings",
    "reworkInstructions",
    "escalations",
  ],
  properties: {
    verdict: { type: "string", enum: QA_VERDICT_VALUES },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    packageRef: { type: "string", minLength: 1 },
    reviewer: { type: "string", minLength: 1 },
    reviewerModelFamily: { type: "string", minLength: 1 },
    reviewedAt: { type: "string", minLength: 4 },
    strongPoints: { type: "array", items: { type: "string" } },
    findings: {
      type: "array",
      items: {
        type: "object",
        required: ["rule", "path", "detail"],
        properties: {
          rule: { type: "string", minLength: 1 },
          path: { type: "string", minLength: 1 },
          detail: { type: "string", minLength: 1 },
        },
      },
    },
    reworkInstructions: { type: "array", items: { type: "string", minLength: 1 } },
    escalations: { type: "array", items: { type: "string", minLength: 1 } },
  },
};

export type ArtifactType =
  | "opportunity_package"
  | "source_document_bundle"
  | "coverage_report"
  | "conflict_report"
  | "requirement"
  | "requirement_package"
  | "requirement_matrix"
  | "human_review_item"
  | "qa_verdict";

export const SCHEMAS: Record<ArtifactType, SchemaNode> = {
  opportunity_package: opportunityPackageSchema,
  source_document_bundle: sourceDocumentBundleSchema,
  coverage_report: coverageReportSchema,
  conflict_report: conflictReportSchema,
  requirement: requirementSchema,
  requirement_package: requirementPackageSchema,
  requirement_matrix: requirementMatrixSchema,
  human_review_item: humanReviewItemSchema,
  qa_verdict: qaVerdictSchema,
};
