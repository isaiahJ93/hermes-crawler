// Trigger / "why now" engine (Phase 7). Deterministic detection from typed
// inputs (commercial events, opportunity packages, change records). Every
// trigger carries evidence + decay; an old news item can never remain a
// permanent "why now".

import type { SourceRef } from "../../contracts/types";
import type { OpportunityPackage } from "../../contracts/types";
import type { CommercialEvent } from "../../intel/types";

export type LeadTriggerType =
  | "contract_award" | "new_project" | "project_phase_change" | "new_market_entry"
  | "new_office" | "leadership_hire" | "procurement_hire" | "bid_hire"
  | "partnership" | "acquisition" | "certification_gained" | "certification_expiring"
  | "supplier_registration_opening" | "prequalification_opening" | "tender_opening"
  | "tender_amendment" | "tender_reissue" | "local_content_change" | "regulatory_change"
  | "framework_expiry" | "downstream_package_signal" | "capability_gap_signal";

export interface LeadTrigger {
  triggerId: string;
  entityId: string;
  triggerType: LeadTriggerType;
  detectedAt: string;
  eventDate?: string;
  evidence: SourceRef[];
  sourceTier: SourceRef["sourceTier"];
  confidence: number;
  expiresAt: string; // decay date — after this the trigger no longer counts
  commercialImplication: string;
  nextValidationAction: string;
}

// Decay windows (days) per trigger type — timing signals rot fast, structural
// signals persist longer. Deterministic and documented.
export const DECAY_DAYS: Record<LeadTriggerType, number> = {
  contract_award: 120, new_project: 180, project_phase_change: 90,
  new_market_entry: 180, new_office: 180, leadership_hire: 90,
  procurement_hire: 90, bid_hire: 60, partnership: 120, acquisition: 180,
  certification_gained: 365, certification_expiring: 90,
  supplier_registration_opening: 60, prequalification_opening: 60,
  tender_opening: 45, tender_amendment: 30, tender_reissue: 45,
  local_content_change: 365, regulatory_change: 365, framework_expiry: 120,
  downstream_package_signal: 120, capability_gap_signal: 365,
};

const EVENT_TO_TRIGGER: Partial<Record<CommercialEvent["eventType"], LeadTriggerType>> = {
  contract_awarded: "contract_award",
  tender_announced: "tender_opening",
  project_launched: "new_project",
  facility_opened: "new_office",
  executive_appointed: "leadership_hire",
  partnership_formed: "partnership",
  acquisition_merger: "acquisition",
  certification_change: "certification_gained",
  market_expansion: "new_market_entry",
  regulatory_change: "regulatory_change",
};

export function addDaysUtc(iso: string, days: number): string {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

export function isExpired(trigger: LeadTrigger, now: string): boolean {
  return Date.parse(now) > Date.parse(trigger.expiresAt);
}

/** Triggers from news commercial events (secondary tier; decays from the
 *  event's own date when known, else from detection). */
export function triggersFromEvents(
  events: Array<{ event: CommercialEvent; entityId: string; provenance: SourceRef }>,
  now: string,
): LeadTrigger[] {
  const out: LeadTrigger[] = [];
  for (const { event, entityId, provenance } of events) {
    const type = EVENT_TO_TRIGGER[event.eventType];
    if (!type) continue;
    const anchor = event.eventDate ?? now;
    out.push({
      triggerId: `trig.${entityId}.${type}.${anchor.slice(0, 10)}`,
      entityId,
      triggerType: type,
      detectedAt: now,
      eventDate: event.eventDate,
      evidence: [provenance],
      sourceTier: provenance.sourceTier,
      confidence: Math.min(event.confidence, 0.8), // news alone never exceeds 0.8
      expiresAt: addDaysUtc(anchor, DECAY_DAYS[type]),
      commercialImplication: `${event.eventType.replace(/_/g, " ")} — ${event.summary?.slice(0, 140) ?? "see evidence"}`,
      nextValidationAction: "verify on an official source (buyer/portal/register) before this trigger backs a high-priority lead",
    });
  }
  return out;
}

/** Triggers from live opportunity packages (official tier; anchored to the
 *  package's own dates). */
export function triggersFromOpportunities(packages: OpportunityPackage[], now: string): LeadTrigger[] {
  const out: LeadTrigger[] = [];
  for (const pkg of packages) {
    if (pkg.kind === "tender" && pkg.deadline?.closingDate) {
      const stillOpen = Date.parse(pkg.deadline.closingDate) >= Date.parse(now);
      if (!stillOpen) continue; // an expired closing date is not a "why now"
      out.push({
        triggerId: `trig.${pkg.buyerId}.tender_opening.${pkg.opportunityId}`,
        entityId: pkg.buyerId,
        triggerType: "tender_opening",
        detectedAt: now,
        eventDate: pkg.firstSeenAt,
        evidence: [pkg.deadline.source],
        sourceTier: pkg.deadline.source.sourceTier,
        confidence: pkg.confidence,
        expiresAt: pkg.deadline.closingDate, // a tender trigger dies at closing
        commercialImplication: `open tender "${pkg.title ?? pkg.opportunityId}" closes ${pkg.deadline.closingDate}`,
        nextValidationAction: "match candidate companies to this tender's scope/category",
      });
    }
    if (pkg.kind === "award") {
      out.push({
        triggerId: `trig.${pkg.buyerId}.contract_award.${pkg.opportunityId}`,
        entityId: pkg.buyerId,
        triggerType: "contract_award",
        detectedAt: now,
        eventDate: pkg.firstSeenAt,
        evidence: [pkg.buyer.source],
        sourceTier: pkg.buyer.source.sourceTier,
        confidence: pkg.confidence,
        expiresAt: addDaysUtc(pkg.firstSeenAt, DECAY_DAYS.contract_award),
        commercialImplication: `award published by ${pkg.buyer.name} — downstream packages + evidence pressure on the winner`,
        nextValidationAction: "identify the awarded company (document mode) and its subcontract chain",
      });
    }
    if (pkg.kind === "registration_opening" && pkg.registrationOpening) {
      out.push({
        triggerId: `trig.${pkg.buyerId}.supplier_registration_opening.${pkg.opportunityId}`,
        entityId: pkg.buyerId,
        triggerType: "supplier_registration_opening",
        detectedAt: now,
        evidence: [pkg.registrationOpening.source],
        sourceTier: pkg.registrationOpening.source.sourceTier,
        confidence: pkg.confidence,
        expiresAt: addDaysUtc(now, DECAY_DAYS.supplier_registration_opening),
        commercialImplication: `supplier registration window at ${pkg.buyer.name}`,
        nextValidationAction: "check which candidate companies lack this registration (evidence-gap)",
      });
    }
  }
  return out;
}

export function activeTriggers(triggers: LeadTrigger[], now: string): LeadTrigger[] {
  return triggers.filter((t) => !isExpired(t, now));
}
