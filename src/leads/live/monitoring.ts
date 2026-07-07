// Phase-4 Move 7 — change-driven monitoring.
//
// Controlled, source-specific, change-driven monitoring. Only sources with a
// stable identity, proven path, meaningful prior yield, defined cadence and
// clear relevance are eligible. Cosmetic changes never notify or recompute; a
// single changed page never triggers a whole-site recrawl; only affected graph
// nodes/leads recompute. No outreach, no client creation, no report release.

import { normalizeForDiff } from "../../changes/normalize";

export type MaterialChangeType =
  | "new_tender" | "amendment" | "deadline_change" | "cancellation" | "award"
  | "project_stage_change" | "consultant_appointment" | "epc_appointment"
  | "registration_opening" | "prequalification_opening" | "framework_renewal"
  | "procurement_plan_change" | "company_expansion" | "office_opening"
  | "capability_change" | "leadership_change" | "certification_change"
  | "new_public_contact_path"
  // Australian overlay change types (additive; emitted only by AU monitoring profiles):
  | "panel_update" | "supplier_list_change" | "scheme_change" | "policy_update";

export interface MonitorEligibility {
  stableIdentity: boolean;
  provenAcquisitionPath: boolean;
  meaningfulPriorYield: boolean;
  definedCadence: boolean;
  changePolicyDefined: boolean;
  clearCommercialRelevance: boolean;
}

export function isMonitorEligible(e: MonitorEligibility): boolean {
  return Object.values(e).every(Boolean);
}

export interface MonitorSnapshot {
  sourceId: string;
  url: string;
  etag?: string;
  lastModified?: string;
  contentHash?: string;
  normalizedHash?: string;
  fields?: Record<string, string>; // structured record fields for field-level diff
  capturedAt: string;
}

export interface MonitorCheck {
  etag?: string;
  lastModified?: string;
  rawContent?: string;
  fields?: Record<string, string>;
}

export interface ChangeResult {
  changed: boolean;
  cosmeticOnly: boolean; // changed bytes but no meaningful/field change
  materialChangeTypes: MaterialChangeType[];
  changedFields: string[];
  changeConfidence: number;
  before?: MonitorSnapshot;
  newSnapshot: MonitorSnapshot;
  affectedScope: "none" | "fields" | "record"; // what to recompute
}

// Field → material change type mapping (structured record diffs).
const FIELD_CHANGE: Record<string, MaterialChangeType> = {
  deadline: "deadline_change", closingDate: "deadline_change",
  status: "cancellation", award: "award", winner: "award",
  stage: "project_stage_change", consultant: "consultant_appointment",
  epc: "epc_appointment", registration: "registration_opening",
  prequalification: "prequalification_opening", category: "procurement_plan_change",
  leadership: "leadership_change", certification: "certification_change",
  contact: "new_public_contact_path", offices: "office_opening",
};

/** Detect change vs a prior snapshot. ETag / Last-Modified short-circuit
 *  no-change; content hash + normalized (meaningful) hash separate cosmetic
 *  from material; field-level diff yields material change types. */
export function detectChange(prev: MonitorSnapshot | undefined, check: MonitorCheck, now: string, sourceId: string, url: string): ChangeResult {
  const rawHash = check.rawContent ? simpleHash(check.rawContent) : undefined;
  const normalized = check.rawContent ? simpleHash(normalizeForDiff(check.rawContent)) : undefined;
  const newSnapshot: MonitorSnapshot = {
    sourceId, url, etag: check.etag, lastModified: check.lastModified,
    contentHash: rawHash, normalizedHash: normalized, fields: check.fields, capturedAt: now,
  };

  if (!prev) {
    return { changed: true, cosmeticOnly: false, materialChangeTypes: ["new_tender"], changedFields: [], changeConfidence: 0.6, newSnapshot, affectedScope: "record" };
  }
  // ETag / Last-Modified: unchanged → cheap no-op.
  if (check.etag && prev.etag && check.etag === prev.etag) {
    return noChange(prev, newSnapshot);
  }
  if (check.lastModified && prev.lastModified && check.lastModified === prev.lastModified) {
    return noChange(prev, newSnapshot);
  }
  // Content hash identical → no change.
  if (rawHash && prev.contentHash && rawHash === prev.contentHash) {
    return noChange(prev, newSnapshot);
  }
  // Field-level diff (structured records) → material change types.
  const changedFields: string[] = [];
  const materialTypes = new Set<MaterialChangeType>();
  if (check.fields && prev.fields) {
    for (const [k, v] of Object.entries(check.fields)) {
      if (prev.fields[k] !== v) {
        changedFields.push(k);
        const t = FIELD_CHANGE[k];
        if (t) materialTypes.add(t);
      }
    }
  }
  // Normalized (meaningful) hash unchanged but raw changed → cosmetic only.
  const cosmeticOnly = Boolean(normalized && prev.normalizedHash && normalized === prev.normalizedHash) && changedFields.length === 0;
  if (cosmeticOnly) {
    return { changed: true, cosmeticOnly: true, materialChangeTypes: [], changedFields: [], changeConfidence: 0, newSnapshot, affectedScope: "none", before: prev };
  }
  return {
    changed: true,
    cosmeticOnly: false,
    materialChangeTypes: [...materialTypes],
    changedFields,
    changeConfidence: changedFields.length > 0 ? 0.8 : 0.5,
    newSnapshot,
    affectedScope: changedFields.length > 0 ? "fields" : "record",
    before: prev,
  };
}

function noChange(prev: MonitorSnapshot, next: MonitorSnapshot): ChangeResult {
  return { changed: false, cosmeticOnly: false, materialChangeTypes: [], changedFields: [], changeConfidence: 0, newSnapshot: next, affectedScope: "none", before: prev };
}

// Small deterministic hash (djb2) — sufficient for change detection here.
function simpleHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16);
}
