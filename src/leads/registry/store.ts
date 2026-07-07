// Source Registry persistence + health (Phase 1). Postgres-backed; the seed is
// code (traceable), the database is the durable, mutable state (enable/disable,
// health fields, outcome history).

import { pool } from "../../db/pg";
import { ensureLeadsSchema } from "../db";
import { seedSources } from "./seed";
import { validateSources, type ResearchSource } from "./types";

export async function syncSeed(): Promise<{ inserted: number; kept: number }> {
  await ensureLeadsSchema();
  const sources = seedSources();
  const issues = validateSources(sources);
  if (issues.length > 0) {
    throw new Error(`seed validation failed:\n${issues.map((i) => `${i.sourceId}.${i.field}: ${i.message}`).join("\n")}`);
  }
  let inserted = 0;
  let kept = 0;
  for (const s of sources) {
    // Seed inserts new sources; existing rows keep their mutable state
    // (enabled, health) and only refresh descriptive fields.
    const res = await pool.query(
      `INSERT INTO leads_sources (source_id, record, jurisdiction) VALUES ($1, $2, $4)
       ON CONFLICT (source_id) DO UPDATE SET record = leads_sources.record || $3, jurisdiction = $4, updated_at = now()
       RETURNING (xmax = 0) AS inserted`,
      [
        s.sourceId,
        JSON.stringify(s),
        // NOTE: discoveryUrls deliberately NOT refreshed on conflict — live
        // feed discovery (saveDiscoveredFeeds) owns that field after seeding;
        // a seed refresh must never clobber discovered working feeds.
        JSON.stringify({
          name: s.name,
          knownLimitations: s.knownLimitations,
          provenancePolicy: s.provenancePolicy,
          ...(s.jurisdiction ? { jurisdiction: s.jurisdiction } : {}),
        }),
        s.jurisdiction ?? "gulf",
      ],
    );
    if (res.rows[0]?.inserted) inserted++;
    else kept++;
  }
  return { inserted, kept };
}

export async function listSources(jurisdiction?: "gulf" | "australia"): Promise<ResearchSource[]> {
  await ensureLeadsSchema();
  const res = jurisdiction
    ? await pool.query(`SELECT record FROM leads_sources WHERE jurisdiction = $1 ORDER BY source_id`, [jurisdiction])
    : await pool.query(`SELECT record FROM leads_sources ORDER BY source_id`);
  return res.rows.map((r) => r.record as ResearchSource);
}

export async function getSource(sourceId: string): Promise<ResearchSource | undefined> {
  await ensureLeadsSchema();
  const res = await pool.query(`SELECT record FROM leads_sources WHERE source_id = $1`, [sourceId]);
  return res.rows[0]?.record as ResearchSource | undefined;
}

export async function setEnabled(sourceId: string, enabled: boolean): Promise<void> {
  await ensureLeadsSchema();
  await pool.query(
    `UPDATE leads_sources SET record = record || $2, updated_at = now() WHERE source_id = $1`,
    [sourceId, JSON.stringify({ enabled })],
  );
}

export interface SourceOutcome {
  sourceId: string;
  missionId?: string;
  outcome: "success" | "blocked" | "failed" | "empty";
  meaningful?: boolean;
  latencyMs?: number;
  costUsd?: number;
  failureClass?: string;
}

/** Record an attempt outcome and roll health fields onto the registry record. */
export async function recordOutcome(o: SourceOutcome): Promise<void> {
  await ensureLeadsSchema();
  await pool.query(
    `INSERT INTO leads_source_outcomes (source_id, mission_id, outcome, meaningful, latency_ms, cost_usd, failure_class, jurisdiction)
     VALUES ($1,$2,$3,$4,$5,$6,$7, coalesce((SELECT jurisdiction FROM leads_sources WHERE source_id = $1), 'gulf'))`,
    [o.sourceId, o.missionId ?? null, o.outcome, o.meaningful ?? null, o.latencyMs ?? null, o.costUsd ?? null, o.failureClass ?? null],
  );
  const stats = await pool.query(
    `SELECT
       count(*)::int AS attempts,
       count(*) FILTER (WHERE outcome = 'success')::int AS successes,
       count(*) FILTER (WHERE meaningful)::int AS meaningful,
       avg(latency_ms) FILTER (WHERE latency_ms IS NOT NULL) AS avg_latency,
       avg(cost_usd) FILTER (WHERE cost_usd IS NOT NULL) AS avg_cost
     FROM leads_source_outcomes WHERE source_id = $1`,
    [o.sourceId],
  );
  const s = stats.rows[0];
  const patch: Record<string, unknown> = {
    lastAttemptAt: new Date().toISOString(),
    historicalSuccessRate: s.attempts > 0 ? s.successes / s.attempts : undefined,
    historicalMeaningfulRate: s.attempts > 0 ? s.meaningful / s.attempts : undefined,
    historicalLatencyMs: s.avg_latency !== null ? Math.round(Number(s.avg_latency)) : undefined,
    historicalCost: s.avg_cost !== null ? Number(s.avg_cost) : undefined,
  };
  if (o.outcome === "success") patch.lastSuccessfulAt = new Date().toISOString();
  if (o.failureClass) patch.lastFailureClass = o.failureClass;
  await pool.query(
    `UPDATE leads_sources SET record = record || $2, updated_at = now() WHERE source_id = $1`,
    [o.sourceId, JSON.stringify(patch)],
  );
}

export interface SourceHealthRow {
  sourceId: string;
  enabled: boolean;
  accessMethod: string;
  attempts: number;
  successRate?: number;
  meaningfulRate?: number;
  lastFailureClass?: string;
  lastSuccessfulAt?: string;
}

export async function health(): Promise<SourceHealthRow[]> {
  await ensureLeadsSchema();
  const res = await pool.query(`
    SELECT s.source_id, s.record,
           coalesce(o.attempts, 0)::int AS attempts
    FROM leads_sources s
    LEFT JOIN (SELECT source_id, count(*) AS attempts FROM leads_source_outcomes GROUP BY source_id) o
      ON o.source_id = s.source_id
    ORDER BY s.source_id
  `);
  return res.rows.map((r) => {
    const rec = r.record as ResearchSource;
    return {
      sourceId: rec.sourceId,
      enabled: rec.enabled,
      accessMethod: rec.accessMethod,
      attempts: r.attempts,
      successRate: rec.historicalSuccessRate,
      meaningfulRate: rec.historicalMeaningfulRate,
      lastFailureClass: rec.lastFailureClass,
      lastSuccessfulAt: rec.lastSuccessfulAt,
    };
  });
}

/** Move 1: persist discovered working feed URLs (+ discovery provenance) onto
 *  the source record. Only WORKING urls are saved — a 404'd guess is never a
 *  configured feed. */
export async function saveDiscoveredFeeds(
  sourceId: string,
  working: Array<{ url: string; class: string; discoveredVia: string; probedAt: string; language?: string; cadenceGuess?: string }>,
  outcome: string,
): Promise<void> {
  await ensureLeadsSchema();
  const existing = await getSource(sourceId);
  const urls = new Set([...(existing?.discoveryUrls ?? [])]);
  for (const w of working) urls.add(w.url);
  await pool.query(
    `UPDATE leads_sources SET record = record || $2, updated_at = now() WHERE source_id = $1`,
    [
      sourceId,
      JSON.stringify({
        discoveryUrls: [...urls],
        feedDiscovery: { outcome, working, lastRunAt: working[0]?.probedAt ?? new Date().toISOString() },
      }),
    ],
  );
}
