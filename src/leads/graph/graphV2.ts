// Phase-4 Move 4 — persistent commercial knowledge graph v2.
//
// Extends the Phase-3 graph store with relationship STATUS semantics, version
// history on every mutation, stale marking, conflict preservation, and query
// helpers. Merges go only through the existing strong-key logic; contradictory
// claims are never deleted; dependent lead recomputation is targeted (only
// affected entities), never a full rebuild.

import { pool } from "../../db/pg";
import { ensureLeadsSchema } from "../db";
import type { SourceRef } from "../../contracts/types";
import type { GraphRelation } from "./types";

export type RelationshipStatus =
  | "direct" | "inferred" | "disputed" | "stale" | "superseded" | "unresolved" | "operator_confirmed";

export interface RelationshipVersion {
  version: number;
  previousStatus?: RelationshipStatus;
  status: RelationshipStatus;
  source: string; // sourceUrl or module
  reason: string;
  timestamp: string;
  missionId?: string;
  module: string;
  operatorInvolved: boolean;
}

export interface VersionedEdge {
  fromId: string;
  rel: GraphRelation;
  toId: string;
  status: RelationshipStatus;
  provenance: SourceRef[];
  confidence: number;
  version: number;
  history: RelationshipVersion[];
  firstSeenAt: string;
  lastConfirmedAt: string;
  conflicting: boolean;
}

const STALENESS_DAYS = 120;

export function ensureGraphV2Schema(): Promise<void> {
  return ensureLeadsSchema().then(async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS leads_edges_v2 (
        from_id      text NOT NULL,
        rel          text NOT NULL,
        to_id        text NOT NULL,
        status       text NOT NULL,
        provenance   jsonb NOT NULL,
        confidence   double precision NOT NULL DEFAULT 1.0,
        version      int NOT NULL DEFAULT 1,
        history      jsonb NOT NULL DEFAULT '[]',
        conflicting  boolean NOT NULL DEFAULT false,
        first_seen_at    timestamptz NOT NULL DEFAULT now(),
        last_confirmed_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (from_id, rel, to_id)
      );
      CREATE INDEX IF NOT EXISTS idx_edges_v2_from ON leads_edges_v2 (from_id, rel);
      CREATE INDEX IF NOT EXISTS idx_edges_v2_to   ON leads_edges_v2 (to_id, rel);
      CREATE INDEX IF NOT EXISTS idx_edges_v2_status ON leads_edges_v2 (status);
    `);
  });
}

export interface EdgeMutation {
  fromId: string;
  rel: GraphRelation;
  toId: string;
  status: RelationshipStatus;
  provenance: SourceRef[];
  confidence: number;
  reason: string;
  missionId?: string;
  module: string;
  operatorInvolved?: boolean;
  now: string;
}

/** Apply an edge mutation with full version history. A DIFFERENT status/source
 *  on an existing edge appends a version; a contradictory claim (different
 *  status from a different source) marks the edge conflicting without deleting
 *  the prior claim. Returns the set of entity ids whose dependent leads should
 *  be recomputed (only the two endpoints — never a global rebuild). */
export async function applyEdgeMutation(m: EdgeMutation): Promise<{ affectedEntities: string[]; versioned: boolean; conflicted: boolean }> {
  await ensureGraphV2Schema();
  const existing = await getEdgeV2(m.fromId, m.rel, m.toId);
  const versionEntry: RelationshipVersion = {
    version: (existing?.version ?? 0) + 1,
    previousStatus: existing?.status,
    status: m.status,
    source: m.provenance[0]?.sourceUrl ?? m.module,
    reason: m.reason,
    timestamp: m.now,
    missionId: m.missionId,
    module: m.module,
    operatorInvolved: m.operatorInvolved ?? false,
  };
  let conflicted = false;
  if (existing && existing.status !== m.status && existing.status !== "unresolved") {
    // Contradiction: keep both claims; mark conflicting; operator-confirmed wins.
    conflicted = existing.status !== "operator_confirmed" && m.status !== "operator_confirmed";
  }
  const history = [...(existing?.history ?? []), versionEntry].slice(-50);
  const finalStatus = m.status === "operator_confirmed" ? "operator_confirmed" : existing?.status === "operator_confirmed" ? "operator_confirmed" : m.status;

  await pool.query(
    `INSERT INTO leads_edges_v2 (from_id, rel, to_id, status, provenance, confidence, version, history, conflicting, first_seen_at, last_confirmed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)
     ON CONFLICT (from_id, rel, to_id) DO UPDATE SET
       status = $4, provenance = (SELECT jsonb_agg(DISTINCT p) FROM jsonb_array_elements(leads_edges_v2.provenance || $5) AS p),
       confidence = GREATEST(leads_edges_v2.confidence, $6),
       version = $7, history = $8,
       conflicting = leads_edges_v2.conflicting OR $9,
       last_confirmed_at = $10`,
    [m.fromId, m.rel, m.toId, finalStatus, JSON.stringify(m.provenance), m.confidence, versionEntry.version, JSON.stringify(history), conflicted, m.now],
  );
  return { affectedEntities: [m.fromId, m.toId], versioned: Boolean(existing), conflicted };
}

export async function getEdgeV2(fromId: string, rel: GraphRelation, toId: string): Promise<VersionedEdge | undefined> {
  await ensureGraphV2Schema();
  const res = await pool.query(`SELECT * FROM leads_edges_v2 WHERE from_id=$1 AND rel=$2 AND to_id=$3`, [fromId, rel, toId]);
  const r = res.rows[0];
  if (!r) return undefined;
  return { fromId: r.from_id, rel: r.rel, toId: r.to_id, status: r.status, provenance: r.provenance, confidence: r.confidence, version: r.version, history: r.history, firstSeenAt: r.first_seen_at, lastConfirmedAt: r.last_confirmed_at, conflicting: r.conflicting };
}

/** Mark edges stale that have not been reconfirmed within the staleness window.
 *  Stale edges remain VISIBLE (never deleted) but are not treated as current. */
export async function markStaleEdges(now: string): Promise<number> {
  await ensureGraphV2Schema();
  const cutoff = new Date(Date.parse(now) - STALENESS_DAYS * 86400000).toISOString();
  const res = await pool.query(
    `UPDATE leads_edges_v2 SET status = 'stale'
     WHERE last_confirmed_at < $1 AND status NOT IN ('stale','superseded','operator_confirmed')`,
    [cutoff],
  );
  return res.rowCount ?? 0;
}

// ── Query helpers (spec Move-4 list). Return current, non-stale edges unless
//    a review query explicitly asks for stale/conflict. ─────────────────────

export async function companyBuyers(companyId: string): Promise<VersionedEdge[]> {
  return queryEdges(`from_id=$1 AND rel IN ('WORKED_FOR','REGISTERED_WITH') AND status <> 'stale'`, [companyId]);
}
export async function projectParticipants(projectId: string): Promise<VersionedEdge[]> {
  return queryEdges(`to_id=$1 AND rel IN ('DELIVERED','APPOINTED','AWARDED_TO') AND status <> 'stale'`, [projectId]);
}
export async function awardWinner(awardId: string): Promise<VersionedEdge[]> {
  return queryEdges(`to_id=$1 AND rel='AWARDED_TO'`, [awardId]);
}
export async function capabilityOpportunities(capabilityId: string): Promise<VersionedEdge[]> {
  return queryEdges(`from_id=$1 AND rel='MATCHES' AND status IN ('direct','operator_confirmed')`, [capabilityId]);
}
export async function staleEdgesForReview(): Promise<VersionedEdge[]> {
  return queryEdges(`status='stale'`, []);
}
export async function conflictEdgesForReview(): Promise<VersionedEdge[]> {
  return queryEdges(`conflicting=true`, []);
}

async function queryEdges(where: string, params: unknown[]): Promise<VersionedEdge[]> {
  await ensureGraphV2Schema();
  const res = await pool.query(`SELECT * FROM leads_edges_v2 WHERE ${where} ORDER BY last_confirmed_at DESC LIMIT 500`, params);
  return res.rows.map((r) => ({ fromId: r.from_id, rel: r.rel, toId: r.to_id, status: r.status, provenance: r.provenance, confidence: r.confidence, version: r.version, history: r.history, firstSeenAt: r.first_seen_at, lastConfirmedAt: r.last_confirmed_at, conflicting: r.conflicting }));
}

/** Given an edge mutation's affected entities, return the lead ids that must be
 *  recomputed — the endpoints' own leads only (targeted, not global). Pure so
 *  the caller can test the recompute-scope discipline. */
export function recomputeScope(affectedEntities: string[], leadIndex: Map<string, string[]>): string[] {
  const leads = new Set<string>();
  for (const e of affectedEntities) for (const l of leadIndex.get(e) ?? []) leads.add(l);
  return [...leads];
}
