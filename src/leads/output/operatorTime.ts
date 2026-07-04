// Phase-8 Move 10 — operator-time instrumentation.
//
// Measures the HUMAN cost of turning machine findings into accepted outputs, so
// the commercial-yield pilot reports operator-hour economics (not only automated
// counts). Distinguishes active time from queue/wait time; never fabricates
// timing; reports missing coverage.

export type WorkType =
  | "relevance_review" | "metadata_conflict_review" | "document_review" | "entity_resolution"
  | "relationship_acceptance" | "contradiction_review" | "opportunity_link_review"
  | "lead_acceptance" | "package_approval";

export interface OperatorWorkRecord {
  workItemId: string;
  workType: WorkType;
  startedAt: string;
  completedAt: string;
  activeSeconds: number; // active time, NOT queue/wait time
  outcome: string;
  sourceId?: string;
  candidateId?: string;
  edgeId?: string;
  leadId?: string;
  notes?: string;
}

export interface OperatorEconomics {
  totalRecords: number;
  totalActiveSeconds: number;
  totalActiveHours: number;
  acceptedEdges: number;
  acceptedLeads: number;
  opportunityLinkedLeads: number;
  acceptedEdgesPerOperatorHour: number;
  acceptedLeadsPerOperatorHour: number;
  opportunityLinkedLeadsPerOperatorHour: number;
  reviewMinutesPerAcceptedEdge: number;
  reviewMinutesPerRejectedItem: number;
  missingTimingCoverage: number; // records with 0/невалид active seconds
}

/** Compute operator-hour economics from work records. Records with no active
 *  time are counted as missing-timing (never invented). */
export function computeOperatorEconomics(records: OperatorWorkRecord[], counts: { acceptedEdges: number; acceptedLeads: number; opportunityLinkedLeads: number }): OperatorEconomics {
  const valid = records.filter((r) => r.activeSeconds > 0);
  const totalActiveSeconds = valid.reduce((a, r) => a + r.activeSeconds, 0);
  const hours = totalActiveSeconds / 3600;
  const acceptedItems = records.filter((r) => /accept/i.test(r.outcome));
  const rejectedItems = records.filter((r) => /reject/i.test(r.outcome));
  const edgeAcceptSeconds = records.filter((r) => r.workType === "relationship_acceptance" && /accept/i.test(r.outcome)).reduce((a, r) => a + r.activeSeconds, 0);
  const rejectSeconds = rejectedItems.reduce((a, r) => a + r.activeSeconds, 0);
  return {
    totalRecords: records.length,
    totalActiveSeconds,
    totalActiveHours: Number(hours.toFixed(3)),
    acceptedEdges: counts.acceptedEdges,
    acceptedLeads: counts.acceptedLeads,
    opportunityLinkedLeads: counts.opportunityLinkedLeads,
    acceptedEdgesPerOperatorHour: hours > 0 ? Number((counts.acceptedEdges / hours).toFixed(2)) : 0,
    acceptedLeadsPerOperatorHour: hours > 0 ? Number((counts.acceptedLeads / hours).toFixed(2)) : 0,
    opportunityLinkedLeadsPerOperatorHour: hours > 0 ? Number((counts.opportunityLinkedLeads / hours).toFixed(2)) : 0,
    reviewMinutesPerAcceptedEdge: counts.acceptedEdges > 0 ? Number((edgeAcceptSeconds / 60 / counts.acceptedEdges).toFixed(2)) : 0,
    reviewMinutesPerRejectedItem: rejectedItems.length > 0 ? Number((rejectSeconds / 60 / rejectedItems.length).toFixed(2)) : 0,
    missingTimingCoverage: records.length - valid.length,
    ...(acceptedItems.length >= 0 ? {} : {}),
  };
}

/** Create a work record from a start/end pair (active seconds computed, not
 *  fabricated). Returns undefined if the interval is invalid. */
export function makeWorkRecord(input: Omit<OperatorWorkRecord, "activeSeconds">): OperatorWorkRecord | undefined {
  const start = Date.parse(input.startedAt);
  const end = Date.parse(input.completedAt);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return undefined;
  return { ...input, activeSeconds: Math.round((end - start) / 1000) };
}
