// Commercial Intelligence Graph (Phase 5) — entity and relationship vocabulary
// (spec-verbatim), provenance-per-edge, conflicts preserved.

import type { SourceRef } from "../../contracts/types";

export type GraphEntityType =
  | "Company" | "Buyer" | "GovernmentAgency" | "Project" | "Opportunity"
  | "Tender" | "Award" | "Registration" | "Prequalification" | "Portal"
  | "Person" | "Office" | "Service" | "Capability" | "Certification"
  | "Sector" | "Geography" | "Document" | "Article" | "Event"
  | "Requirement" | "ContactRoute" | "Lead" | "OpportunityAngle";

export const GRAPH_ENTITY_TYPES: readonly GraphEntityType[] = [
  "Company", "Buyer", "GovernmentAgency", "Project", "Opportunity", "Tender",
  "Award", "Registration", "Prequalification", "Portal", "Person", "Office",
  "Service", "Capability", "Certification", "Sector", "Geography", "Document",
  "Article", "Event", "Requirement", "ContactRoute", "Lead", "OpportunityAngle",
];

export type GraphRelation =
  | "OPERATES_IN" | "SERVES" | "PROVIDES" | "HOLDS" | "DELIVERED"
  | "WORKED_FOR" | "PARTNERED_WITH" | "REGISTERED_WITH" | "MENTIONED_IN"
  | "MATCHES" | "HAS_CONTACT_ROUTE" | "OWNS" | "PUBLISHES" | "USES"
  | "APPOINTED" | "AWARDED_TO" | "IMPLIES" | "RELATES_TO" | "REQUIRES"
  | "PARENT_OF" | "BRANCH_OF";

export const GRAPH_RELATIONS: readonly GraphRelation[] = [
  "OPERATES_IN", "SERVES", "PROVIDES", "HOLDS", "DELIVERED", "WORKED_FOR",
  "PARTNERED_WITH", "REGISTERED_WITH", "MENTIONED_IN", "MATCHES",
  "HAS_CONTACT_ROUTE", "OWNS", "PUBLISHES", "USES", "APPOINTED", "AWARDED_TO",
  "IMPLIES", "RELATES_TO", "REQUIRES", "PARENT_OF", "BRANCH_OF",
];

export interface GraphEntity {
  entityId: string; // '<type-prefix>.<slug>' — strong-key derived where possible; AU rows carry the 'au:' prefix (D3)
  entityType: GraphEntityType;
  /** D3 partition; absent = "gulf" (legacy rows are Gulf by construction). */
  jurisdiction?: "gulf" | "australia";
  name: string;
  strongKeys?: {
    rootDomain?: string;
    registrationNumber?: string;
    linkedinUrl?: string;
    phone?: string;
  };
  attrs?: Record<string, unknown>;
  firstSeenAt: string;
  lastConfirmedAt: string;
}

export interface GraphEdge {
  fromId: string;
  rel: GraphRelation;
  toId: string;
  /** D3 partition; derived from the endpoint ids and enforced — a cross-
   *  jurisdiction edge is a hard error, never written. */
  jurisdiction?: "gulf" | "australia";
  provenance: SourceRef[]; // every edge carries provenance — no bare assertions
  confidence: number;
  conflicting?: boolean;
  firstSeenAt: string;
  lastConfirmedAt: string;
}
