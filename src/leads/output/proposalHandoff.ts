// Phase-4 Move 11 — Vaultry live proposal handoff.
//
// Retry-safe, idempotent, secret-safe propose-only posting with a local ledger.
// Builds on the Phase-1 propose-only OCDS client. Hermes PROPOSES only — no
// client creation/matching, no readiness, no evidence approval, no report
// release, no outreach, no pipeline mutation. If the app/key is unavailable,
// dry-run packages are retained and the exact enable steps documented.

import { toProposal, type OpportunityProposalInput } from "./vaultryClient";
import type { OpportunityPackage } from "../../contracts/types";
import type { VaultryLeadPackage } from "./leadPackage";

export interface ProposalLedgerEntry {
  idempotencyKey: string;
  ocid: string;
  status: "dry_run" | "posted" | "duplicate" | "rejected" | "error";
  httpStatus?: number;
  attempts: number;
  at: string;
  errorRedacted?: string;
}

// Deterministic idempotency key from the proposal's stable id — a replay never
// creates a duplicate.
export function idempotencyKey(proposal: OpportunityProposalInput): string {
  return `prop.${proposal.ocid}`;
}

// Redact anything key-shaped from a response/error before it is logged.
export function redactSecrets(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [redacted]")
    .replace(/hermes[_-]?api[_-]?key["'\s:=]+[A-Za-z0-9._\-]+/gi, "HERMES_API_KEY=[redacted]")
    .replace(/\b(sk|fc|key)[-_][A-Za-z0-9]{8,}\b/gi, "[redacted-key]");
}

export interface HandoffOptions {
  baseUrl?: string; // undefined ⇒ dry-run
  apiKey?: string; // undefined ⇒ dry-run; NEVER logged
  now: string;
}

/** Only QA-clean lead packages may be handed off. This gate rejects anything
 *  that failed lint/QA before a proposal is even built. */
export function handoffEligible(pkg: VaultryLeadPackage): { eligible: boolean; reason: string } {
  if (pkg.assessment.priorityBand === "reject") return { eligible: false, reason: "rejected band — not handed off" };
  if (pkg.relevantOpportunities.length === 0) return { eligible: false, reason: "no opportunity to propose (structural-fit leads are proposed as candidates only, not opportunities)" };
  return { eligible: true, reason: "QA-clean with a proposable opportunity" };
}

/** Post a proposal idempotently and retry-safely. Returns a ledger entry; the
 *  fetch is injected so it is testable and so live posting only happens when a
 *  baseUrl + apiKey are supplied (D3). */
export async function postProposal(
  proposal: OpportunityProposalInput,
  opts: HandoffOptions,
  priorLedger: Map<string, ProposalLedgerEntry>,
  doFetch?: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>,
): Promise<ProposalLedgerEntry> {
  const key = idempotencyKey(proposal);
  const existing = priorLedger.get(key);
  if (existing && (existing.status === "posted" || existing.status === "dry_run")) {
    return { ...existing, status: "duplicate" }; // idempotent — no re-post
  }
  if (!opts.baseUrl || !opts.apiKey || !doFetch) {
    return { idempotencyKey: key, ocid: proposal.ocid, status: "dry_run", attempts: 0, at: opts.now };
  }
  let lastErr = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await doFetch(`${opts.baseUrl.replace(/\/$/, "")}/api/hermes/opportunities`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}`, "Idempotency-Key": key },
        body: JSON.stringify(proposal),
      });
      if (res.ok) return { idempotencyKey: key, ocid: proposal.ocid, status: "posted", httpStatus: res.status, attempts: attempt, at: opts.now };
      const body = redactSecrets(await res.text().catch(() => String(res.status)));
      if (res.status >= 400 && res.status < 500) return { idempotencyKey: key, ocid: proposal.ocid, status: "rejected", httpStatus: res.status, attempts: attempt, at: opts.now, errorRedacted: body };
      lastErr = body; // 5xx — retry
    } catch (err) {
      lastErr = redactSecrets((err as Error).message);
    }
  }
  return { idempotencyKey: key, ocid: proposal.ocid, status: "error", attempts: 3, at: opts.now, errorRedacted: lastErr };
}

/** Convenience: build proposals from opportunity packages (the propose-only
 *  boundary shape). */
export function buildProposals(packages: OpportunityPackage[]): OpportunityProposalInput[] {
  return packages.map(toProposal);
}
