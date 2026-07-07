// Graph persistence (Phase 5). Strong identifiers before fuzzy matching;
// name-similarity alone NEVER merges (reuses src/intel/company/resolve.ts
// discipline); ambiguous merges become HumanReviewQueue items, not merges.

import { pool } from "../../db/pg";
import { ensureLeadsSchema } from "../db";
import { resolveCompanies, type CompanyKeys } from "../../intel/company/resolve";
import type { HumanReviewItem, SourceRef } from "../../contracts/types";
import type { GraphEdge, GraphEntity, GraphEntityType } from "./types";
import { slugify } from "../../contracts/transform/opportunity";
import { JurisdictionScopeError, entityIdPrefix, type LeadsJurisdiction } from "../jurisdiction";

export function entityIdFor(type: GraphEntityType, name: string, strongKey?: string, jurisdiction?: LeadsJurisdiction): string {
  const prefix = type.toLowerCase();
  // D3: NEW Australian ids carry the 'au:' namespace; Gulf/legacy ids are
  // unprefixed and existing rows are never rewritten.
  return `${entityIdPrefix(jurisdiction ?? "gulf")}${prefix}.${slugify(strongKey ?? name)}`;
}

/** D3: the jurisdiction of a graph id is derivable from its namespace prefix. */
export function idJurisdiction(entityId: string): LeadsJurisdiction {
  return entityId.startsWith("au:") ? "australia" : "gulf";
}

export async function upsertEntity(e: GraphEntity): Promise<void> {
  await ensureLeadsSchema();
  const jurisdiction = e.jurisdiction ?? idJurisdiction(e.entityId);
  if (jurisdiction !== idJurisdiction(e.entityId)) {
    throw new JurisdictionScopeError(
      `entity ${e.entityId}: declared jurisdiction '${jurisdiction}' contradicts its id namespace — refuse to write`,
      { missionId: "-", jurisdiction, kind: "cross_jurisdiction_edge" },
    );
  }
  await pool.query(
    `INSERT INTO leads_entities (entity_id, entity_type, name, record, first_seen_at, last_confirmed_at, jurisdiction)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (entity_id) DO UPDATE SET
       record = leads_entities.record || $4,
       last_confirmed_at = GREATEST(leads_entities.last_confirmed_at, EXCLUDED.last_confirmed_at)`,
    [e.entityId, e.entityType, e.name, JSON.stringify(e), e.firstSeenAt, e.lastConfirmedAt, jurisdiction],
  );
}

export async function getEntity(entityId: string): Promise<GraphEntity | undefined> {
  await ensureLeadsSchema();
  const res = await pool.query(`SELECT record FROM leads_entities WHERE entity_id = $1`, [entityId]);
  return res.rows[0]?.record as GraphEntity | undefined;
}

export async function countEntities(entityType?: GraphEntityType): Promise<number> {
  await ensureLeadsSchema();
  const res = entityType
    ? await pool.query(`SELECT count(*)::int AS n FROM leads_entities WHERE entity_type = $1`, [entityType])
    : await pool.query(`SELECT count(*)::int AS n FROM leads_entities`);
  return res.rows[0].n;
}

export async function listEntities(entityType: GraphEntityType, limit = 1000): Promise<GraphEntity[]> {
  await ensureLeadsSchema();
  const res = await pool.query(
    `SELECT record FROM leads_entities WHERE entity_type = $1 ORDER BY entity_id LIMIT $2`,
    [entityType, limit],
  );
  return res.rows.map((r) => r.record as GraphEntity);
}

/** Upsert an edge; a DIFFERENT provenance claiming the same edge re-confirms it;
 *  contradictory edges are separate rows flagged conflicting by callers.
 *  D3 HARD GUARD: both endpoints must live in the SAME jurisdiction — a
 *  cross-jurisdiction edge is refused loudly, never written. Gulf/legacy ids
 *  are all unprefixed (= gulf) so pre-overlay behaviour is unchanged. */
export async function upsertEdge(edge: GraphEdge): Promise<void> {
  const fromJur = idJurisdiction(edge.fromId);
  const toJur = idJurisdiction(edge.toId);
  if (fromJur !== toJur) {
    throw new JurisdictionScopeError(
      `edge ${edge.fromId} -[${edge.rel}]-> ${edge.toId}: endpoints span jurisdictions (${fromJur} vs ${toJur}) — cross-jurisdiction edges are never written`,
      { missionId: "-", jurisdiction: fromJur, kind: "cross_jurisdiction_edge" },
    );
  }
  if (edge.jurisdiction && edge.jurisdiction !== fromJur) {
    throw new JurisdictionScopeError(
      `edge ${edge.fromId} -[${edge.rel}]-> ${edge.toId}: declared jurisdiction '${edge.jurisdiction}' contradicts its endpoints (${fromJur})`,
      { missionId: "-", jurisdiction: fromJur, kind: "cross_jurisdiction_edge" },
    );
  }
  await ensureLeadsSchema();
  await pool.query(
    `INSERT INTO leads_relationships (from_id, rel, to_id, provenance, confidence, conflicting, first_seen_at, last_confirmed_at, jurisdiction)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (from_id, rel, to_id) DO UPDATE SET
       provenance = (
         SELECT jsonb_agg(DISTINCT p) FROM jsonb_array_elements(leads_relationships.provenance || EXCLUDED.provenance) AS p
       ),
       confidence = GREATEST(leads_relationships.confidence, EXCLUDED.confidence),
       conflicting = leads_relationships.conflicting OR EXCLUDED.conflicting,
       last_confirmed_at = GREATEST(leads_relationships.last_confirmed_at, EXCLUDED.last_confirmed_at)`,
    [
      edge.fromId, edge.rel, edge.toId, JSON.stringify(edge.provenance),
      edge.confidence, edge.conflicting ?? false, edge.firstSeenAt, edge.lastConfirmedAt, fromJur,
    ],
  );
}

export async function edgesFrom(fromId: string, rel?: string): Promise<GraphEdge[]> {
  await ensureLeadsSchema();
  const res = rel
    ? await pool.query(`SELECT * FROM leads_relationships WHERE from_id = $1 AND rel = $2`, [fromId, rel])
    : await pool.query(`SELECT * FROM leads_relationships WHERE from_id = $1`, [fromId]);
  return res.rows.map((r) => ({
    fromId: r.from_id, rel: r.rel, toId: r.to_id,
    provenance: r.provenance as SourceRef[],
    confidence: r.confidence, conflicting: r.conflicting,
    firstSeenAt: r.first_seen_at, lastConfirmedAt: r.last_confirmed_at,
  }));
}

export interface CompanyCandidate {
  name: string;
  domain?: string;
  registrationNumber?: string;
  linkedinUrl?: string;
  phone?: string;
  provenance: SourceRef;
}

export interface ResolutionResult {
  companies: GraphEntity[];
  mergedCount: number;
  ambiguous: HumanReviewItem[];
}

/** Resolve candidate companies into graph entities using STRONG KEYS ONLY.
 *  Same-name-different-keys pairs are surfaced to humans, never merged.
 *  D3: pass jurisdiction="australia" to namespace the produced entity AND
 *  document ids into the AU partition (default = gulf/legacy, unchanged). */
export async function resolveAndUpsertCompanies(
  candidates: CompanyCandidate[],
  now: string,
  jurisdiction: LeadsJurisdiction = "gulf",
): Promise<ResolutionResult> {
  const keys: CompanyKeys[] = candidates.map((c, i) => ({
    id: `cand-${i}`,
    legalName: c.name,
    domain: c.domain,
    registrationNumber: c.registrationNumber,
    linkedinCompanyUrl: c.linkedinUrl,
    phones: c.phone ? [c.phone] : undefined,
  }));
  const groups = resolveCompanies(keys);
  const companies: GraphEntity[] = [];
  const ambiguous: HumanReviewItem[] = [];
  let mergedCount = 0;

  // Detect same-normalised-name groups that did NOT merge (no shared strong key)
  // — these are candidate ambiguities for the human queue.
  const byName = new Map<string, string[]>();
  for (const g of groups) {
    const rep = keys.find((k) => k.id === g.memberIds[0])!;
    const norm = (rep.legalName ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (norm) byName.set(norm, [...(byName.get(norm) ?? []), g.memberIds[0]!]);
  }

  for (const g of groups) {
    if (g.memberIds.length > 1) mergedCount += g.memberIds.length - 1;
    const members = g.memberIds.map((id) => candidates[Number(id.replace("cand-", ""))]!);
    const rep = members[0]!;
    const domain = members.map((m) => m.domain).find(Boolean);
    const entity: GraphEntity = {
      entityId: entityIdFor("Company", rep.name, domain, jurisdiction),
      entityType: "Company",
      jurisdiction,
      name: rep.name,
      strongKeys: {
        rootDomain: domain,
        registrationNumber: members.map((m) => m.registrationNumber).find(Boolean),
        linkedinUrl: members.map((m) => m.linkedinUrl).find(Boolean),
        phone: members.map((m) => m.phone).find(Boolean),
      },
      attrs: { mergeRationale: g.rationale ?? "single candidate" },
      firstSeenAt: now,
      lastConfirmedAt: now,
    };
    await upsertEntity(entity);
    for (const m of members) {
      await upsertEdge({
        fromId: entity.entityId, rel: "MENTIONED_IN",
        toId: `${entityIdPrefix(jurisdiction)}document.${slugify(m.provenance.sourceUrl)}`,
        provenance: [m.provenance], confidence: m.provenance.retrievalTier === "blocked" ? 0.3 : 0.9,
        firstSeenAt: now, lastConfirmedAt: now,
      });
    }
    companies.push(entity);
  }

  for (const [norm, reps] of byName) {
    if (reps.length > 1) {
      ambiguous.push({
        queueId: `q.entity_merge.${slugify(norm)}`,
        kind: "entity_merge_ambiguous",
        refId: reps.join("+"),
        checklist: [
          `${reps.length} discovered companies share the normalised name "${norm}" but no strong key (domain/registration/LinkedIn/phone) connects them.`,
          "Human: confirm whether these are the same legal entity; if merging, record the strong key that proves it.",
        ],
        createdAt: now,
      });
    }
  }

  return { companies, mergedCount, ambiguous };
}
