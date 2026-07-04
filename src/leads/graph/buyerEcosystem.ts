// Phase-3 Move 4 — persistent BuyerEcosystem records.
//
// A buyer ecosystem is the durable memory of everything we've evidenced about a
// buyer's procurement world: portals, work groups, category codes, projects,
// consultants, EPCs, suppliers, awards, registration/prequal pathways,
// recurring requirements, and likely future packages. Supplier status is
// DISTINGUISHED (registered / historic contractor / award recipient / project
// participant / likely relevant / unknown) and never inferred as "registered"
// without direct support.

import { pool } from "../../db/pg";
import { ensureLeadsSchema } from "../db";
import type { SourceRef } from "../../contracts/types";

export type SupplierStatus =
  | "registered_supplier"
  | "historic_contractor"
  | "award_recipient"
  | "project_participant"
  | "likely_relevant_supplier"
  | "unknown_status";

export interface EcosystemSupplier {
  companyId: string;
  name: string;
  status: SupplierStatus;
  evidence: SourceRef[]; // required for any status other than unknown/likely
  firstSeenAt: string;
  lastConfirmedAt: string;
}

export interface BuyerEcosystem {
  buyerId: string;
  buyerName?: string;
  procurementPortals: string[];
  workGroups: string[];
  categoryCodes: string[];
  knownProjects: string[];
  knownConsultants: string[];
  knownEPCs: string[];
  knownSuppliers: EcosystemSupplier[];
  historicAwards: string[];
  registrationPathways: string[];
  prequalificationPathways: string[];
  recurringRequirements: string[];
  likelyFuturePackages: string[]; // labelled inference, never asserted
  provenance: SourceRef[];
  firstSeenAt: string;
  lastConfirmedAt: string;
}

// Statuses that MUST carry evidence (a claim about the buyer relationship).
const EVIDENCE_REQUIRED: SupplierStatus[] = [
  "registered_supplier", "historic_contractor", "award_recipient", "project_participant",
];

export interface EcosystemValidationIssue {
  buyerId: string;
  field: string;
  message: string;
}

export function validateEcosystem(eco: BuyerEcosystem): EcosystemValidationIssue[] {
  const issues: EcosystemValidationIssue[] = [];
  for (const s of eco.knownSuppliers) {
    if (EVIDENCE_REQUIRED.includes(s.status) && s.evidence.length === 0) {
      issues.push({ buyerId: eco.buyerId, field: `supplier:${s.companyId}`, message: `status ${s.status} requires evidence` });
    }
    // "registered_supplier" is the strongest claim — never inferred.
    if (s.status === "registered_supplier" && !s.evidence.some((e) => e.sourceTier === "portal_sourced" || e.sourceTier === "document_sourced")) {
      issues.push({ buyerId: eco.buyerId, field: `supplier:${s.companyId}`, message: "registered_supplier requires portal/document-sourced evidence" });
    }
  }
  return issues;
}

export function ensureEcosystemSchema(): Promise<void> {
  return ensureLeadsSchema().then(async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS leads_buyer_ecosystems (
        buyer_id     text PRIMARY KEY,
        record       jsonb NOT NULL,
        updated_at   timestamptz NOT NULL DEFAULT now()
      );
    `);
  });
}

export async function upsertEcosystem(eco: BuyerEcosystem): Promise<void> {
  const issues = validateEcosystem(eco);
  if (issues.length > 0) {
    throw new Error(`ecosystem validation failed:\n${issues.map((i) => `${i.field}: ${i.message}`).join("\n")}`);
  }
  await ensureEcosystemSchema();
  await pool.query(
    `INSERT INTO leads_buyer_ecosystems (buyer_id, record) VALUES ($1,$2)
     ON CONFLICT (buyer_id) DO UPDATE SET record = $2, updated_at = now()`,
    [eco.buyerId, JSON.stringify(eco)],
  );
}

export async function getEcosystem(buyerId: string): Promise<BuyerEcosystem | undefined> {
  await ensureEcosystemSchema();
  const res = await pool.query(`SELECT record FROM leads_buyer_ecosystems WHERE buyer_id = $1`, [buyerId]);
  return res.rows[0]?.record as BuyerEcosystem | undefined;
}

/** Merge new observations into an existing ecosystem (or create it), keeping
 *  supplier status monotonic-upward only with evidence (never downgrade a
 *  registered supplier to unknown, never upgrade without evidence). */
export function mergeEcosystem(existing: BuyerEcosystem | undefined, incoming: Partial<BuyerEcosystem> & { buyerId: string }, now: string): BuyerEcosystem {
  const base: BuyerEcosystem = existing ?? {
    buyerId: incoming.buyerId, buyerName: incoming.buyerName,
    procurementPortals: [], workGroups: [], categoryCodes: [], knownProjects: [],
    knownConsultants: [], knownEPCs: [], knownSuppliers: [], historicAwards: [],
    registrationPathways: [], prequalificationPathways: [], recurringRequirements: [],
    likelyFuturePackages: [], provenance: [], firstSeenAt: now, lastConfirmedAt: now,
  };
  const uni = (a: string[], b?: string[]) => [...new Set([...a, ...(b ?? [])])];
  const merged: BuyerEcosystem = {
    ...base,
    buyerName: incoming.buyerName ?? base.buyerName,
    procurementPortals: uni(base.procurementPortals, incoming.procurementPortals),
    workGroups: uni(base.workGroups, incoming.workGroups),
    categoryCodes: uni(base.categoryCodes, incoming.categoryCodes),
    knownProjects: uni(base.knownProjects, incoming.knownProjects),
    knownConsultants: uni(base.knownConsultants, incoming.knownConsultants),
    knownEPCs: uni(base.knownEPCs, incoming.knownEPCs),
    historicAwards: uni(base.historicAwards, incoming.historicAwards),
    registrationPathways: uni(base.registrationPathways, incoming.registrationPathways),
    prequalificationPathways: uni(base.prequalificationPathways, incoming.prequalificationPathways),
    recurringRequirements: uni(base.recurringRequirements, incoming.recurringRequirements),
    likelyFuturePackages: uni(base.likelyFuturePackages, incoming.likelyFuturePackages),
    provenance: [...base.provenance, ...(incoming.provenance ?? [])],
    lastConfirmedAt: now,
  };
  // Supplier merge by companyId; keep the highest-evidenced status.
  const byId = new Map(base.knownSuppliers.map((s) => [s.companyId, s]));
  for (const s of incoming.knownSuppliers ?? []) {
    const cur = byId.get(s.companyId);
    if (!cur) byId.set(s.companyId, s);
    else {
      // Strength ranking (higher = stronger evidenced claim). Non-evidenced
      // statuses rank 0 so they can never displace an evidenced one.
      const STRENGTH: SupplierStatus[] = [
        "registered_supplier", "historic_contractor", "award_recipient", "project_participant",
      ];
      const rank = (st: SupplierStatus) => {
        const i = STRENGTH.indexOf(st);
        return i === -1 ? 0 : STRENGTH.length - i; // registered=4 ... participant=1 ... likely/unknown=0
      };
      const keep = rank(s.status) > rank(cur.status) && s.evidence.length > 0 ? s : cur;
      byId.set(s.companyId, { ...keep, evidence: [...cur.evidence, ...s.evidence], lastConfirmedAt: now });
    }
  }
  merged.knownSuppliers = [...byId.values()];
  return merged;
}
