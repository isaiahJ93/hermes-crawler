// Adaptive Mission Graph (Phase 4) — durable mission state over Postgres,
// reusing the plan as the graph definition and logging every mutation.
//
// Guards (spec): no recursive fan-out without a relevance threshold, a mission
// budget, duplicate suppression, and a branch-depth limit.

import { pool } from "../../db/pg";
import { ensureLeadsSchema } from "../db";
import type { PlannedTask, ResearchPlan } from "../plan/types";

export type MissionStatus = "planned" | "running" | "paused" | "review" | "done" | "cancelled";

export interface BranchRequest {
  parentTaskId: string;
  reason: string; // which revision trigger fired
  relevanceScore: number; // 0..1, from a deterministic detector — never invented
  proposedTask: PlannedTask;
  branchDepth: number;
}

export interface BranchDecision {
  accepted: boolean;
  reason: string;
}

const RELEVANCE_THRESHOLD = 0.6;
const MAX_BRANCH_DEPTH = 3;

export async function createMission(plan: ResearchPlan, budget?: unknown): Promise<void> {
  await ensureLeadsSchema();
  await pool.query(
    `INSERT INTO leads_missions (mission_id, objective, plan, budget, jurisdiction) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (mission_id) DO NOTHING`,
    [plan.missionId, plan.objective, JSON.stringify(plan), budget ? JSON.stringify(budget) : null, plan.jurisdiction ?? "gulf"],
  );
  await logEvent(plan.missionId, "mission_created", { taskCount: plan.tasks.length, planVersion: 1, ...(plan.jurisdiction ? { jurisdiction: plan.jurisdiction } : {}) });
}

export async function getMission(missionId: string): Promise<{ plan: ResearchPlan; status: MissionStatus; planVersion: number } | undefined> {
  await ensureLeadsSchema();
  const res = await pool.query(`SELECT plan, status, plan_version FROM leads_missions WHERE mission_id = $1`, [missionId]);
  const row = res.rows[0];
  return row ? { plan: row.plan as ResearchPlan, status: row.status as MissionStatus, planVersion: row.plan_version } : undefined;
}

export async function setMissionStatus(missionId: string, status: MissionStatus): Promise<void> {
  await pool.query(`UPDATE leads_missions SET status = $2, updated_at = now() WHERE mission_id = $1`, [missionId, status]);
  await logEvent(missionId, "status_changed", { status });
}

export async function logEvent(missionId: string, kind: string, detail: Record<string, unknown>): Promise<void> {
  await ensureLeadsSchema();
  await pool.query(`INSERT INTO leads_mission_events (mission_id, kind, detail) VALUES ($1,$2,$3)`, [
    missionId,
    kind,
    JSON.stringify(detail),
  ]);
}

export async function listEvents(missionId: string, limit = 100): Promise<Array<{ kind: string; detail: unknown; at: string }>> {
  const res = await pool.query(
    `SELECT kind, detail, at FROM leads_mission_events WHERE mission_id = $1 ORDER BY at DESC LIMIT $2`,
    [missionId, limit],
  );
  return res.rows;
}

/** Adaptive branch admission — the four spec guards, applied deterministically. */
export function admitBranch(
  req: BranchRequest,
  existingTaskKeys: Set<string>,
  remainingBudgetTasks: number,
): BranchDecision {
  if (req.relevanceScore < RELEVANCE_THRESHOLD) {
    return { accepted: false, reason: `relevance ${req.relevanceScore.toFixed(2)} below threshold ${RELEVANCE_THRESHOLD}` };
  }
  if (req.branchDepth > MAX_BRANCH_DEPTH) {
    return { accepted: false, reason: `branch depth ${req.branchDepth} exceeds limit ${MAX_BRANCH_DEPTH}` };
  }
  const key = `${req.proposedTask.action}:${[...req.proposedTask.sourceClassIds].sort().join(",")}:${(req.proposedTask.targets ?? []).sort().join(",")}`;
  if (existingTaskKeys.has(key)) {
    return { accepted: false, reason: "duplicate suppression: an equivalent task already exists" };
  }
  if (remainingBudgetTasks <= 0) {
    return { accepted: false, reason: "mission task budget exhausted" };
  }
  return { accepted: true, reason: `revision trigger: ${req.reason}` };
}

/** Apply an accepted branch: bump plan version, append task+dependency, log. */
export async function applyBranch(missionId: string, req: BranchRequest): Promise<void> {
  const mission = await getMission(missionId);
  if (!mission) throw new Error(`unknown mission ${missionId}`);
  const plan = mission.plan;
  plan.tasks.push(req.proposedTask);
  plan.dependencies.push({ taskId: req.proposedTask.taskId, dependsOn: [req.parentTaskId] });
  await pool.query(
    `UPDATE leads_missions SET plan = $2, plan_version = plan_version + 1, updated_at = now() WHERE mission_id = $1`,
    [missionId, JSON.stringify(plan)],
  );
  await logEvent(missionId, "graph_revised", {
    reason: req.reason,
    addedTask: req.proposedTask.taskId,
    parent: req.parentTaskId,
    branchDepth: req.branchDepth,
    planVersion: mission.planVersion + 1,
  });
}

export function taskKeys(plan: ResearchPlan): Set<string> {
  return new Set(
    plan.tasks.map((t) => `${t.action}:${[...t.sourceClassIds].sort().join(",")}:${(t.targets ?? []).sort().join(",")}`),
  );
}
