// Propose-only Vaultry API client (Phase 15) — targets the tenderready app's
// WS-PLATFORM P7 Hermes boundary EXACTLY (lib/hermes.ts):
//   POST /api/hermes/opportunities, Bearer HERMES_API_KEY, strict OCDS-shaped
//   OpportunityProposal, idempotent upsert on ocid.
//
// This client can do exactly ONE thing: propose. No client creation, no lead
// attachment, no readiness, no requirements, no outreach, no pipeline edits —
// those verbs do not exist here.

import type { OpportunityPackage } from "../../contracts/types";

export interface OpportunityProposalInput {
  ocid: string;
  sourcePortal: string;
  sourceUrl?: string;
  title: string;
  description?: string;
  buyerName?: string;
  buyerType?: string;
  status?: "planned" | "active" | "complete" | "cancelled" | "unsuccessful" | "withdrawn";
  statusDetail?: string;
  deadline?: string; // ISO datetime
  valueAmount?: number;
  valueCurrency?: string;
  syntheticOrReal?: "synthetic" | "real";
}

/** Pure mapping OpportunityPackage → OCDS-shaped proposal (strict boundary:
 *  unknown fields are rejected server-side, so emit exactly the contract). */
export function toProposal(pkg: OpportunityPackage): OpportunityProposalInput {
  const deadline = pkg.deadline?.closingDate;
  const deadlineIso =
    deadline && !Number.isNaN(Date.parse(deadline))
      ? new Date(deadline).toISOString()
      : undefined;
  return {
    ocid: `hermes-${pkg.opportunityId.replace(/[^a-zA-Z0-9_.-]+/g, "-")}`,
    sourcePortal: pkg.opportunityId.split(":")[0] ?? "hermes",
    sourceUrl: pkg.detailUrl ?? pkg.provenance[0]?.sourceUrl,
    title: pkg.title ?? pkg.opportunityId,
    buyerName: pkg.buyer.name,
    buyerType: "government",
    status: pkg.kind === "award" ? "complete" : "active",
    statusDetail: pkg.status,
    ...(deadlineIso ? { deadline: deadlineIso } : {}),
    syntheticOrReal: "real",
  };
}

export interface ProposeResult {
  ocid: string;
  ok: boolean;
  httpStatus?: number;
  error?: string;
}

export interface VaultryClientOptions {
  baseUrl: string; // e.g. http://localhost:3000
  apiKey: string; // HERMES_API_KEY — supplied by the operator, never invented
  dryRun?: boolean; // build+validate but do not send
}

export async function proposeOpportunities(
  packages: OpportunityPackage[],
  opts: VaultryClientOptions,
): Promise<ProposeResult[]> {
  const results: ProposeResult[] = [];
  for (const pkg of packages) {
    const proposal = toProposal(pkg);
    if (opts.dryRun) {
      results.push({ ocid: proposal.ocid, ok: true, httpStatus: 0, error: "dry_run" });
      continue;
    }
    try {
      const res = await fetch(`${opts.baseUrl.replace(/\/$/, "")}/api/hermes/opportunities`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify(proposal),
      });
      results.push({ ocid: proposal.ocid, ok: res.ok, httpStatus: res.status, error: res.ok ? undefined : await res.text().catch(() => String(res.status)) });
    } catch (err) {
      results.push({ ocid: proposal.ocid, ok: false, error: (err as Error).message });
    }
  }
  return results;
}
