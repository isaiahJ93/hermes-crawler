// Phase-3 Move 9 — multi-level triggers.
//
// Triggers gain a SCOPE. A non-company trigger (project, buyer ecosystem,
// market) can only influence a company through a SUPPORTED RELATIONSHIP —
// broad market news is never attached to unrelated companies. The output is a
// company-attributed timing signal only when the relationship chain holds.

import type { SourceRef } from "../../contracts/types";
import { addDaysUtc, DECAY_DAYS, type LeadTriggerType } from "./triggers";

export type TriggerScope = "company" | "project" | "buyer_ecosystem" | "market";

export interface ScopedTrigger {
  triggerId: string;
  scope: TriggerScope;
  subjectId: string; // company | project | buyer | market-topic id
  triggerType: LeadTriggerType;
  detectedAt: string;
  eventDate?: string;
  evidence: SourceRef[];
  sourceTier: SourceRef["sourceTier"];
  confidence: number;
  expiresAt: string;
  commercialImplication: string;
}

// A supported relationship linking a non-company trigger subject to a company.
export interface SupportedRelationship {
  companyId: string;
  subjectId: string; // the project/buyer the trigger is about
  scope: Exclude<TriggerScope, "company" | "market">; // project | buyer_ecosystem
  relationshipKind: string; // e.g. "supplies", "subcontracts", "registered_supplier", "epc_for"
  direct: boolean;
  evidence: SourceRef[];
}

export interface CompanyTimingSignal {
  companyId: string;
  fromTriggerId: string;
  scope: TriggerScope;
  triggerType: LeadTriggerType;
  supportedBy: string; // relationship rationale
  evidence: SourceRef[];
  confidence: number;
  expiresAt: string;
  commercialImplication: string;
}

function isExpired(t: ScopedTrigger, now: string): boolean {
  return Date.parse(now) > Date.parse(t.expiresAt);
}

/** Attribute non-company triggers to companies ONLY through a supported
 *  relationship. Market-scope triggers require a project/ecosystem hop AND a
 *  company relationship to that hop — never attached directly to a company. */
export function attributeTriggers(
  triggers: ScopedTrigger[],
  relationships: SupportedRelationship[],
  now: string,
): CompanyTimingSignal[] {
  const out: CompanyTimingSignal[] = [];
  const bySubject = new Map<string, SupportedRelationship[]>();
  for (const r of relationships) {
    if (!bySubject.has(r.subjectId)) bySubject.set(r.subjectId, []);
    bySubject.get(r.subjectId)!.push(r);
  }

  for (const t of triggers) {
    if (isExpired(t, now)) continue;
    if (t.scope === "company") {
      out.push({
        companyId: t.subjectId, fromTriggerId: t.triggerId, scope: "company",
        triggerType: t.triggerType, supportedBy: "company-scope trigger (direct)",
        evidence: t.evidence, confidence: t.confidence, expiresAt: t.expiresAt,
        commercialImplication: t.commercialImplication,
      });
      continue;
    }
    // project / buyer_ecosystem: need a relationship from a company to this subject.
    if (t.scope === "project" || t.scope === "buyer_ecosystem") {
      for (const rel of bySubject.get(t.subjectId) ?? []) {
        // discount for the extra inference hop; require evidenced relationship.
        if (rel.evidence.length === 0) continue;
        out.push({
          companyId: rel.companyId, fromTriggerId: t.triggerId, scope: t.scope,
          triggerType: t.triggerType,
          supportedBy: `${t.scope} trigger on ${t.subjectId} → company ${rel.relationshipKind} (${rel.direct ? "direct" : "inferred"}) relationship`,
          evidence: [...t.evidence, ...rel.evidence],
          confidence: Math.min(t.confidence, rel.direct ? 0.7 : 0.5),
          expiresAt: t.expiresAt,
          commercialImplication: `${t.commercialImplication} (relevant because the company ${rel.relationshipKind} the ${t.scope === "project" ? "project" : "buyer"})`,
        });
      }
      continue;
    }
    // market scope: NEVER attached to a company directly. It informs the
    // ecosystem, and only reaches a company via a project/ecosystem trigger
    // that itself has a supported relationship — so market triggers produce no
    // direct company signal here (by design).
  }
  return out;
}

/** Helper to build a scoped trigger with the shared decay model. */
export function scopedTrigger(input: {
  scope: TriggerScope; subjectId: string; triggerType: LeadTriggerType;
  evidence: SourceRef[]; eventDate?: string; now: string; commercialImplication: string;
}): ScopedTrigger {
  const anchor = input.eventDate ?? input.now;
  const cap = input.evidence[0]?.sourceTier === "portal_sourced" || input.evidence[0]?.sourceTier === "document_sourced" ? 0.9 : 0.8;
  return {
    triggerId: `strig.${input.scope}.${input.subjectId}.${input.triggerType}.${anchor.slice(0, 10)}`,
    scope: input.scope,
    subjectId: input.subjectId,
    triggerType: input.triggerType,
    detectedAt: input.now,
    eventDate: input.eventDate,
    evidence: input.evidence,
    sourceTier: input.evidence[0]?.sourceTier ?? "inferred_from_similar",
    confidence: Math.min(cap, 0.8),
    expiresAt: addDaysUtc(anchor, DECAY_DAYS[input.triggerType]),
    commercialImplication: input.commercialImplication,
  };
}
