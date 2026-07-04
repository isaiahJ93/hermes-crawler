// Phase-4 Moves 11+12+13 — proposal handoff, scale eval, gold v2 tests.

import { describe, expect, it } from "vitest";
import {
  buildProposals, handoffEligible, idempotencyKey, postProposal, redactSecrets,
  type ProposalLedgerEntry,
} from "../../../src/leads/output/proposalHandoff";
import { runScaleStage, stateMachineSound } from "../../../src/leads/live/scaleEval";
import { ALL_GOLD_V2, GOLD_V2_VERSION } from "../../../bench/leads/goldV2";
import type { OpportunityPackage, SourceRef } from "../../../src/contracts/types";
import type { VaultryLeadPackage } from "../../../src/leads/output/leadPackage";

const NOW = "2026-07-04T17:00:00.000Z";
const REF: SourceRef = { sourceUrl: "https://www.adgpg.gov.ae/t/1", retrievalTier: "headless_fetch", sourceTier: "portal_sourced", fetchedAt: NOW };

function opp(): OpportunityPackage {
  return { opportunityId: "abudhabi_adgpg:1", buyerId: "buyer.x", buyer: { name: "X", jurisdiction: "UAE", source: REF }, kind: "tender", geography: { country: "AE" }, sourceDocuments: [], confidence: 1, humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW, changeHistory: [], provenance: [REF], title: "HVAC works", deadline: { closingDate: "2026-09-01", source: REF } };
}

describe("proposal handoff (Move 11)", () => {
  it("secrets are redacted before any logging", () => {
    expect(redactSecrets("Authorization: Bearer sk-abcdef123456")).not.toContain("sk-abcdef123456");
    expect(redactSecrets("HERMES_API_KEY=fc-deadbeef1234")).toContain("[redacted]");
  });

  it("dry-run when no baseUrl/apiKey; never posts", async () => {
    const p = buildProposals([opp()])[0]!;
    const entry = await postProposal(p, { now: NOW }, new Map());
    expect(entry.status).toBe("dry_run");
  });

  it("idempotent: a replayed proposal is a duplicate, not a re-post", async () => {
    const p = buildProposals([opp()])[0]!;
    const ledger = new Map<string, ProposalLedgerEntry>([[idempotencyKey(p), { idempotencyKey: idempotencyKey(p), ocid: p.ocid, status: "posted", attempts: 1, at: NOW }]]);
    const entry = await postProposal(p, { baseUrl: "http://localhost:3000", apiKey: "k", now: NOW }, ledger, async () => ({ ok: true, status: 200, text: async () => "" }));
    expect(entry.status).toBe("duplicate");
  });

  it("retry-safe: 5xx retries then errors; 4xx rejects immediately", async () => {
    const p = buildProposals([opp()])[0]!;
    let calls = 0;
    const err = await postProposal(p, { baseUrl: "http://x", apiKey: "k", now: NOW }, new Map(), async () => { calls++; return { ok: false, status: 503, text: async () => "busy" }; });
    expect(err.status).toBe("error");
    expect(calls).toBe(3);
    const rej = await postProposal(p, { baseUrl: "http://x", apiKey: "k", now: NOW }, new Map(), async () => ({ ok: false, status: 400, text: async () => "bad ocid" }));
    expect(rej.status).toBe("rejected");
  });

  it("only QA-clean packages with a proposable opportunity are eligible", () => {
    const base = { relevantOpportunities: [{ entityId: "o1", name: "n", matchReason: "r", evidence: [REF] }], assessment: { priorityBand: "medium" } } as unknown as VaultryLeadPackage;
    expect(handoffEligible(base).eligible).toBe(true);
    const rejected = { relevantOpportunities: [], assessment: { priorityBand: "reject" } } as unknown as VaultryLeadPackage;
    expect(handoffEligible(rejected).eligible).toBe(false);
  });
});

describe("production-scale evaluation (Move 12)", () => {
  it("250 / 1000 / 5000 runs: zero duplicate leads/edges, zero lost work", () => {
    for (const n of [250, 1000, 5000]) {
      const r = runScaleStage(`stage-${n}`, n, { duplicateReplays: 1, restartAt: Math.floor(n / 2), parserFailures: 3 });
      expect(r.duplicateLeadCreations).toBe(0);
      expect(r.duplicateEdgeCreations).toBe(0);
      expect(r.lostCompletedWorkAfterRestart).toBe(0);
      expect(r.unsupportedPromotions).toBe(0);
      expect(r.ok).toBe(true);
    }
  });

  it("state machine is sound: terminal states never resurrect", () => {
    expect(stateMachineSound()).toBe(true);
  });
});

describe("gold corpus v2 (Move 13)", () => {
  it("versioned, ratified, every case carries rationale + evidence", () => {
    expect(GOLD_V2_VERSION).toBe("leads-gold-v2.0");
    for (const g of ALL_GOLD_V2) {
      expect(g.ratified).toBe(true);
      expect(g.rationale.length).toBeGreaterThan(10);
      expect(g.evidence.length).toBeGreaterThan(0);
    }
  });

  it("covers the difficult false-positive categories", () => {
    const cats = new Set(ALL_GOLD_V2.map((g) => g.category));
    expect(cats.has("bidder_vs_winner")).toBe(true);
    expect(cats.has("direct_vs_inferred")).toBe(true);
    expect(cats.has("cross_border_eligibility")).toBe(true);
    expect(cats.has("market_misapplication")).toBe(true);
    expect(cats.has("parent_subsidiary")).toBe(true);
  });
});
