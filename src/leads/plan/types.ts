// Research Plan Compiler — types (Phase 2, spec-verbatim I/O shapes).

import type { ResearchMode } from "./modes";
import type { SourceAuthority, SourceType } from "../registry/types";

export interface ResearchBudget {
  maxSources?: number;
  maxPagesPerSource?: number;
  maxDiscoveredCompanies?: number;
  maxEnrichedCompanies?: number;
  maxHighPriorityLeads?: number;
  maxActiveAngles?: number;
  maxLlmCalls?: number;
  maxCostUsd?: number;
  maxBranchDepth?: number;
}

export interface ResearchMissionInput {
  missionId: string;
  objective: string;
  /** D2 jurisdiction scope. When set, compilation is FAIL-CLOSED: geography
   *  must resolve inside this jurisdiction, only this jurisdiction's registry
   *  slice is eligible, and an empty slice is an error (never match-all).
   *  Absent = legacy (Gulf-era) behaviour, byte-for-byte unchanged. */
  jurisdiction?: "gulf" | "australia";
  geographies?: string[];
  sectors?: string[];
  buyerTargets?: string[];
  companyCriteria?: Record<string, unknown>;
  opportunityCriteria?: Record<string, unknown>;
  timeWindow?: { from?: string; to?: string };
  depth?: "quick" | "standard" | "deep" | "exhaustive";
  budget?: ResearchBudget;
}

export interface ResearchQuestion {
  questionId: string;
  question: string;
  leadDimension: string; // which of the 12 lead questions it serves
  requiredEvidence: string[];
}

export interface ResearchHypothesis {
  hypothesisId: string;
  statement: string;
  testedBy: string[]; // task ids
  disconfirmedBy?: string;
}

export interface TargetEntity {
  entityType: string; // buyer | project | company | sector | portal | ...
  name: string;
  reason: string;
}

export interface PlannedSourceClass {
  classId: string;
  sourceType: SourceType;
  authority: SourceAuthority;
  sourceIds: string[]; // registry sources in this class (this mission)
  role: "discovery" | "evidence" | "monitoring" | "blocked_recorded";
  notes?: string;
}

export interface ResearchModeSelection {
  mode: ResearchMode;
  reason: string;
  workstreams: string[];
}

export interface Workstream {
  workstreamId: string;
  title: string;
  purpose: string;
  modes: ResearchMode[];
}

export interface PlannedTask {
  taskId: string;
  workstreamId: string;
  mode: ResearchMode;
  title: string;
  action:
    | "run_adapter"
    | "probe_source"
    | "discover_feed"
    | "crawl_site"
    | "extract_documents"
    | "resolve_entities"
    | "enrich_company"
    | "match_relationships"
    | "detect_triggers"
    | "analyse_evidence_gaps"
    | "generate_angles"
    | "assess_leads"
    | "qa_review"
    | "operator_review";
  sourceClassIds: string[];
  targets?: string[];
  requiredOutputs: string[];
  budget?: Partial<ResearchBudget>;
}

export interface TaskDependency {
  taskId: string;
  dependsOn: string[];
}

export interface EvidenceRequirement {
  requirementId: string;
  claimKind: string; // e.g. company_identity | buyer_relationship | trigger | contact
  minimumAuthority: SourceAuthority;
  rule: string;
}

export interface CoverageDimension {
  dimensionId: string;
  kind:
    | "source_class"
    | "geography"
    | "buyer"
    | "company"
    | "project"
    | "opportunity"
    | "document"
    | "time_period"
    | "research_mode"
    | "evidence_requirement"
    | "lead_dimension";
  target: string;
}

export interface StopCondition {
  conditionId: string;
  description: string;
  kind: "cap" | "diminishing_returns" | "coverage_complete" | "budget" | "operator";
  threshold?: number;
}

export interface RevisionTrigger {
  triggerId: string;
  event: string;
  response: string;
}

export interface ResearchPlan {
  missionId: string;
  objective: string;
  /** Present iff the mission was jurisdiction-scoped (D2); stamped through to
   *  graph rows, artifacts and review queues. */
  jurisdiction?: "gulf" | "australia";
  questions: ResearchQuestion[];
  hypotheses: ResearchHypothesis[];
  targetEntities: TargetEntity[];
  sourceClasses: PlannedSourceClass[];
  selectedModes: ResearchModeSelection[];
  workstreams: Workstream[];
  tasks: PlannedTask[];
  dependencies: TaskDependency[];
  evidenceRequirements: EvidenceRequirement[];
  coverageDimensions: CoverageDimension[];
  stopConditions: StopCondition[];
  revisionTriggers: RevisionTrigger[];
  estimatedCost?: number;
  estimatedDuration?: number;
  humanApprovalsRequired: string[];
}
