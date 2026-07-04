// Phase-3 Move 8 — research candidates and near-miss queues.
//
// A promising candidate is not discarded because ONE required dimension is
// missing. Each near-miss reason gets AT MOST ONE bounded follow-up action.
// A research candidate is NOT a promoted lead — it is a queued, bounded
// investigation that either recovers the missing dimension or closes out.

export type NearMissReason =
  | "missing_trigger"
  | "missing_direct_capability"
  | "missing_buyer_relationship"
  | "missing_project_relationship"
  | "missing_contact_route"
  | "stale_evidence"
  | "thin_company_site"
  | "blocked_source"
  | "category_ambiguity"
  | "entity_ambiguity"
  | "insufficient_source_authority"
  | "unknown_registration_status";

export interface FollowUpAction {
  reason: NearMissReason;
  action: string; // what to do
  sourceClasses: string[]; // where to look
  budget: { maxFetches: number };
}

// One bounded follow-up per reason class (spec examples encoded).
const FOLLOW_UPS: Record<NearMissReason, Omit<FollowUpAction, "reason">> = {
  missing_trigger: { action: "inspect company/project/ecosystem event sources for a dated trigger", sourceClasses: ["news_publisher", "buyer_website", "project_database"], budget: { maxFetches: 4 } },
  missing_direct_capability: { action: "inspect project pages, service pages and capability PDFs for direct capability evidence", sourceClasses: ["company_website"], budget: { maxFetches: 5 } },
  missing_buyer_relationship: { action: "search public award/registration/client evidence tying the company to target buyers", sourceClasses: ["government_agency", "buyer_website", "search_engine"], budget: { maxFetches: 4 } },
  missing_project_relationship: { action: "inspect project-chain sources for a supported relationship", sourceClasses: ["project_database", "news_publisher"], budget: { maxFetches: 4 } },
  missing_contact_route: { action: "inspect the company contact page (public routes only; no email guessing)", sourceClasses: ["company_website"], budget: { maxFetches: 2 } },
  stale_evidence: { action: "re-fetch the source to refresh lastConfirmedAt", sourceClasses: ["company_website", "buyer_website"], budget: { maxFetches: 2 } },
  thin_company_site: { action: "inspect documents, registers, awards and directory sources for richer evidence", sourceClasses: ["company_directory", "government_agency", "project_database"], budget: { maxFetches: 5 } },
  blocked_source: { action: "record the block; route to HumanReviewQueue (D4); do not backfill from secondaries", sourceClasses: [], budget: { maxFetches: 0 } },
  category_ambiguity: { action: "retrieve source-detail/category codes to disambiguate the mapping", sourceClasses: ["procurement_portal", "buyer_website"], budget: { maxFetches: 3 } },
  entity_ambiguity: { action: "route to HumanReviewQueue for strong-key confirmation (no fuzzy merge)", sourceClasses: [], budget: { maxFetches: 0 } },
  insufficient_source_authority: { action: "follow discovery pointers to an official/authoritative source", sourceClasses: ["government_agency", "buyer_website"], budget: { maxFetches: 3 } },
  unknown_registration_status: { action: "search public registration/vendor evidence (never infer registered status)", sourceClasses: ["government_agency", "buyer_website", "search_engine"], budget: { maxFetches: 3 } },
};

export interface ResearchCandidate {
  companyId: string;
  companyName: string;
  domain?: string;
  reasons: NearMissReason[]; // which dimensions are missing
  followUps: FollowUpAction[]; // one per reason, deduped
  attemptedReasons: NearMissReason[]; // reasons already followed up (no re-loop)
  createdAt: string;
}

/** Build a research candidate with one bounded follow-up per NEW missing
 *  reason (never re-queues a reason already attempted). */
export function buildResearchCandidate(input: {
  companyId: string; companyName: string; domain?: string;
  missingReasons: NearMissReason[]; alreadyAttempted?: NearMissReason[]; now: string;
}): ResearchCandidate {
  const attempted = new Set(input.alreadyAttempted ?? []);
  const fresh = [...new Set(input.missingReasons)].filter((r) => !attempted.has(r));
  return {
    companyId: input.companyId,
    companyName: input.companyName,
    domain: input.domain,
    reasons: [...new Set(input.missingReasons)],
    followUps: fresh.map((reason) => ({ reason, ...FOLLOW_UPS[reason] })),
    attemptedReasons: [...attempted],
    createdAt: input.now,
  };
}

export interface NearMissQueueOptions {
  maxCandidates: number; // branch cap
  maxFollowUpsPerCandidate: number;
}

export const DEFAULT_NEAR_MISS_OPTIONS: NearMissQueueOptions = {
  maxCandidates: 40,
  maxFollowUpsPerCandidate: 3,
};

/** Assemble a bounded near-miss queue: dedupe by company, cap candidates and
 *  per-candidate follow-ups, and stop feeding once diminishing returns are hit
 *  (all remaining candidates only carry already-attempted reasons). */
export function buildNearMissQueue(
  candidates: ResearchCandidate[],
  opts: NearMissQueueOptions = DEFAULT_NEAR_MISS_OPTIONS,
): { queue: ResearchCandidate[]; droppedForCap: number; droppedForExhausted: number } {
  const byCompany = new Map<string, ResearchCandidate>();
  let droppedForExhausted = 0;
  for (const c of candidates) {
    if (c.followUps.length === 0) { droppedForExhausted++; continue; } // nothing fresh to try
    const capped = { ...c, followUps: c.followUps.slice(0, opts.maxFollowUpsPerCandidate) };
    const existing = byCompany.get(c.companyId);
    if (!existing) byCompany.set(c.companyId, capped);
    else {
      // merge follow-ups, dedupe by reason, respect the cap
      const seen = new Set(existing.followUps.map((f) => f.reason));
      for (const f of capped.followUps) if (!seen.has(f.reason) && existing.followUps.length < opts.maxFollowUpsPerCandidate) existing.followUps.push(f);
    }
  }
  const all = [...byCompany.values()];
  const queue = all.slice(0, opts.maxCandidates);
  return { queue, droppedForCap: Math.max(0, all.length - queue.length), droppedForExhausted };
}
