// Planner evaluations (Phase 2): compiled plan vs a shallow generic baseline.
// Deterministic metrics — used by tests and the frozen evaluation harness.

import type { PlannedTask, ResearchPlan } from "./types";

export interface PlanEvalMetrics {
  taskCount: number;
  duplicatedTaskCount: number;
  sourceDiversity: number; // distinct sourceType×authority classes with an evidence/discovery role
  relationshipCoverage: number; // ecosystem-chain stages addressed
  opportunityAngleCoverage: number; // qualification-stage outputs present
  leadDimensionCoverage: number; // of the 12 lead dimensions with a question
  blockedSourcesRecorded: number; // coverage honesty for blocked/login classes
  hasStopConditions: boolean;
  hasRevisionTriggers: boolean;
}

function duplicates(tasks: PlannedTask[]): number {
  const seen = new Map<string, number>();
  for (const t of tasks) {
    const key = `${t.action}:${[...t.sourceClassIds].sort().join(",")}:${t.mode}:${(t.targets ?? []).slice().sort().join(",")}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return [...seen.values()].filter((n) => n > 1).reduce((a, n) => a + n - 1, 0);
}

export function evaluatePlan(plan: ResearchPlan): PlanEvalMetrics {
  return {
    taskCount: plan.tasks.length,
    duplicatedTaskCount: duplicates(plan.tasks),
    sourceDiversity: new Set(
      plan.sourceClasses.filter((c) => c.role !== "blocked_recorded").map((c) => `${c.sourceType}:${c.authority}`),
    ).size,
    relationshipCoverage: plan.targetEntities.filter((t) => t.entityType === "ecosystem_stage").length,
    opportunityAngleCoverage: plan.tasks.filter((t) =>
      ["generate_angles", "analyse_evidence_gaps", "detect_triggers"].includes(t.action),
    ).length,
    leadDimensionCoverage: new Set(plan.questions.map((q) => q.leadDimension)).size,
    blockedSourcesRecorded: plan.sourceClasses.filter((c) => c.role === "blocked_recorded").length,
    hasStopConditions: plan.stopConditions.length > 0,
    hasRevisionTriggers: plan.revisionTriggers.length > 0,
  };
}

/** The shallow generic decomposition every naive planner produces — the
 *  baseline the compiler must beat. */
export function shallowBaselinePlan(missionId: string, objective: string): ResearchPlan {
  const t = (id: string, title: string, action: PlannedTask["action"]): PlannedTask => ({
    taskId: `t.${missionId}.${id}`,
    workstreamId: `ws.${missionId}.generic`,
    mode: "breadth",
    title,
    action,
    sourceClassIds: [],
    requiredOutputs: ["notes"],
  });
  return {
    missionId,
    objective,
    questions: [
      { questionId: `q.${missionId}.1`, question: `Research: ${objective}`, leadDimension: "identity", requiredEvidence: [] },
    ],
    hypotheses: [],
    targetEntities: [],
    sourceClasses: [],
    selectedModes: [{ mode: "breadth", reason: "default", workstreams: [] }],
    workstreams: [{ workstreamId: `ws.${missionId}.generic`, title: "Generic", purpose: "do the research", modes: ["breadth"] }],
    tasks: [
      t("search", "Search the web for relevant companies", "probe_source"),
      t("list", "Make a list of companies", "resolve_entities"),
      t("summarize", "Summarize findings", "assess_leads"),
      t("report", "Write a report", "operator_review"),
    ],
    dependencies: [],
    evidenceRequirements: [],
    coverageDimensions: [],
    stopConditions: [],
    revisionTriggers: [],
    humanApprovalsRequired: [],
  };
}
