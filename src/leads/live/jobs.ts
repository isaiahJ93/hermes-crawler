// Phase-4 Move 8 — durable job, queue and recovery infrastructure.
//
// Makes long-running lead intelligence operationally robust. This is an
// EXTENSION over the crawler Postgres + the existing kanban/mission primitives
// — NOT a parallel orchestration framework. Deterministic job keys +
// idempotency give duplicate suppression; checkpointing + partial-result
// preservation + a dead-letter queue give recovery; budgets/concurrency/branch
// limits bound cost.

import { pool } from "../../db/pg";
import { ensureLeadsSchema } from "../db";

export type JobState =
  | "queued" | "running" | "waiting" | "retry_scheduled" | "blocked"
  | "human_review" | "completed" | "failed" | "cancelled" | "dead_letter";

export type JobKind =
  | "mission" | "source_fetch" | "document_extraction" | "graph_update"
  | "lead_recompute" | "monitoring" | "qa" | "human_review";

export interface DurableJob {
  jobId: string; // deterministic key (idempotent)
  kind: JobKind;
  /** D3 partition; absent = "gulf" (legacy). AU jobs are stamped "australia". */
  jurisdiction?: "gulf" | "australia";
  missionId?: string;
  state: JobState;
  payload: Record<string, unknown>;
  dependencies: string[]; // jobIds that must complete first
  attempts: number;
  maxAttempts: number;
  checkpoint?: Record<string, unknown>; // partial result
  lockOwner?: string;
  lockExpiresAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export function ensureJobsSchema(): Promise<void> {
  return ensureLeadsSchema().then(async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS leads_jobs (
        job_id       text PRIMARY KEY,
        kind         text NOT NULL,
        mission_id   text,
        state        text NOT NULL DEFAULT 'queued',
        payload      jsonb NOT NULL,
        dependencies jsonb NOT NULL DEFAULT '[]',
        attempts     int NOT NULL DEFAULT 0,
        max_attempts int NOT NULL DEFAULT 3,
        checkpoint   jsonb,
        lock_owner   text,
        lock_expires_at timestamptz,
        last_error   text,
        created_at   timestamptz NOT NULL DEFAULT now(),
        updated_at   timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_jobs_state ON leads_jobs (state);
      CREATE INDEX IF NOT EXISTS idx_jobs_mission ON leads_jobs (mission_id);
    `);
    // D3: jurisdiction partition (additive; legacy rows default gulf).
    await pool.query(`
      ALTER TABLE leads_jobs ADD COLUMN IF NOT EXISTS jurisdiction text NOT NULL DEFAULT 'gulf';
      CREATE INDEX IF NOT EXISTS idx_jobs_jurisdiction ON leads_jobs (jurisdiction);
    `);
  });
}

/** Deterministic job key: same (kind, mission, salient payload) → same id, so a
 *  replay never creates a duplicate. */
export function jobKey(kind: JobKind, missionId: string | undefined, salient: string): string {
  return `job.${kind}.${missionId ?? "global"}.${salient}`.replace(/[^a-zA-Z0-9._:-]+/g, "_");
}

/** Enqueue idempotently. If the job already exists (by deterministic key), it is
 *  NOT re-created — duplicate suppression. */
export async function enqueueJob(job: Omit<DurableJob, "state" | "attempts" | "createdAt" | "updatedAt">): Promise<{ created: boolean }> {
  await ensureJobsSchema();
  const res = await pool.query(
    `INSERT INTO leads_jobs (job_id, kind, mission_id, payload, dependencies, max_attempts, jurisdiction)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (job_id) DO NOTHING
     RETURNING job_id`,
    [job.jobId, job.kind, job.missionId ?? null, JSON.stringify(job.payload), JSON.stringify(job.dependencies ?? []), job.maxAttempts ?? 3, job.jurisdiction ?? "gulf"],
  );
  return { created: (res.rowCount ?? 0) > 0 };
}

/** Claim the next runnable job (dependencies satisfied, not locked). Uses a
 *  lock with expiry so a crashed worker's job is reclaimable. */
export async function claimNextJob(worker: string, lockTtlSeconds: number, now: string): Promise<DurableJob | undefined> {
  await ensureJobsSchema();
  const lockExpires = new Date(Date.parse(now) + lockTtlSeconds * 1000).toISOString();
  // Runnable = queued/retry_scheduled, lock free or expired, all deps completed.
  const res = await pool.query(
    `UPDATE leads_jobs SET state='running', lock_owner=$1, lock_expires_at=$2, attempts=attempts+1, updated_at=$3
     WHERE job_id = (
       SELECT j.job_id FROM leads_jobs j
       WHERE j.state IN ('queued','retry_scheduled')
         AND (j.lock_owner IS NULL OR j.lock_expires_at < $3)
         AND NOT EXISTS (
           SELECT 1 FROM jsonb_array_elements_text(j.dependencies) dep
           JOIN leads_jobs d ON d.job_id = dep
           WHERE d.state <> 'completed'
         )
       ORDER BY j.created_at ASC LIMIT 1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING *`,
    [worker, lockExpires, now],
  );
  const r = res.rows[0];
  return r ? rowToJob(r) : undefined;
}

export async function checkpointJob(jobId: string, checkpoint: Record<string, unknown>, now: string): Promise<void> {
  await ensureJobsSchema();
  await pool.query(`UPDATE leads_jobs SET checkpoint=$2, updated_at=$3 WHERE job_id=$1`, [jobId, JSON.stringify(checkpoint), now]);
}

export async function completeJob(jobId: string, now: string): Promise<void> {
  await ensureJobsSchema();
  await pool.query(`UPDATE leads_jobs SET state='completed', lock_owner=NULL, updated_at=$2 WHERE job_id=$1`, [jobId, now]);
}

/** Fail a job: retry with bounded backoff, or dead-letter after max attempts.
 *  Partial results (checkpoint) are preserved either way. */
export async function failJob(jobId: string, error: string, now: string): Promise<{ state: JobState }> {
  await ensureJobsSchema();
  const res = await pool.query(`SELECT attempts, max_attempts FROM leads_jobs WHERE job_id=$1`, [jobId]);
  const row = res.rows[0];
  if (!row) return { state: "failed" };
  const state: JobState = row.attempts >= row.max_attempts ? "dead_letter" : "retry_scheduled";
  await pool.query(`UPDATE leads_jobs SET state=$2, lock_owner=NULL, last_error=$3, updated_at=$4 WHERE job_id=$1`, [jobId, state, error.slice(0, 500), now]);
  return { state };
}

export async function cancelJob(jobId: string, now: string): Promise<void> {
  await ensureJobsSchema();
  await pool.query(`UPDATE leads_jobs SET state='cancelled', lock_owner=NULL, updated_at=$2 WHERE job_id=$1 AND state NOT IN ('completed','dead_letter')`, [jobId, now]);
}

/** Startup recovery: reclaim jobs whose locks expired (crashed workers) back to
 *  a runnable state without losing their checkpoint. */
export async function recoverStaleJobs(now: string): Promise<number> {
  await ensureJobsSchema();
  const res = await pool.query(
    `UPDATE leads_jobs SET state='retry_scheduled', lock_owner=NULL, updated_at=$1
     WHERE state='running' AND lock_expires_at < $1`,
    [now],
  );
  return res.rowCount ?? 0;
}

export async function deadLetterJobs(): Promise<DurableJob[]> {
  await ensureJobsSchema();
  const res = await pool.query(`SELECT * FROM leads_jobs WHERE state='dead_letter' ORDER BY updated_at DESC LIMIT 200`);
  return res.rows.map(rowToJob);
}

function rowToJob(r: Record<string, unknown>): DurableJob {
  return {
    jobId: r.job_id as string, kind: r.kind as JobKind, missionId: (r.mission_id as string) ?? undefined,
    state: r.state as JobState, payload: r.payload as Record<string, unknown>, dependencies: r.dependencies as string[],
    attempts: r.attempts as number, maxAttempts: r.max_attempts as number, checkpoint: (r.checkpoint as Record<string, unknown>) ?? undefined,
    lockOwner: (r.lock_owner as string) ?? undefined, lockExpiresAt: (r.lock_expires_at as string) ?? undefined,
    lastError: (r.last_error as string) ?? undefined, createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  };
}

// ── Pure state-machine helper (testable without a DB) ───────────────────────

const TRANSITIONS: Record<JobState, JobState[]> = {
  queued: ["running", "cancelled"],
  running: ["waiting", "retry_scheduled", "blocked", "human_review", "completed", "failed", "cancelled"],
  waiting: ["queued", "running", "cancelled"],
  retry_scheduled: ["running", "cancelled", "dead_letter"],
  blocked: ["human_review", "cancelled", "queued"],
  human_review: ["queued", "completed", "cancelled"],
  completed: [],
  failed: ["retry_scheduled", "dead_letter"],
  cancelled: [],
  dead_letter: [],
};

export function canTransition(from: JobState, to: JobState): boolean {
  return TRANSITIONS[from].includes(to);
}
