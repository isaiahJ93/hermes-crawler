// Phase-3 Moves 8+9+10 — near-miss, multi-level triggers, cross-border tests.

import { describe, expect, it } from "vitest";
import {
  buildNearMissQueue, buildResearchCandidate, DEFAULT_NEAR_MISS_OPTIONS,
} from "../../../src/leads/engines/nearMiss";
import { attributeTriggers, scopedTrigger, type SupportedRelationship } from "../../../src/leads/engines/multiTrigger";
import { adjacentMarkets, evaluateCrossBorder } from "../../../src/leads/engines/crossBorder";
import type { SourceRef } from "../../../src/contracts/types";

const NOW = "2026-07-04T09:00:00.000Z";
const NEWS: SourceRef = { sourceUrl: "https://news/x", retrievalTier: "headless_fetch", sourceTier: "inferred_from_similar", fetchedAt: NOW };
const PORTAL: SourceRef = { sourceUrl: "https://portal/x", retrievalTier: "browser_retrieval", sourceTier: "portal_sourced", fetchedAt: NOW };

describe("near-miss research queue (Move 8)", () => {
  it("one bounded follow-up per missing reason; never re-queues attempted reasons", () => {
    const c = buildResearchCandidate({
      companyId: "company.x", companyName: "X", domain: "x.ae",
      missingReasons: ["missing_trigger", "missing_contact_route", "missing_trigger"],
      alreadyAttempted: ["missing_contact_route"], now: NOW,
    });
    expect(c.followUps.map((f) => f.reason)).toEqual(["missing_trigger"]); // contact already attempted, trigger deduped
    expect(c.followUps[0]!.budget.maxFetches).toBeGreaterThan(0);
  });

  it("research candidate is NOT promoted; queue caps candidates and drops exhausted ones", () => {
    const many = Array.from({ length: 50 }, (_, i) =>
      buildResearchCandidate({ companyId: `company.${i}`, companyName: `C${i}`, missingReasons: ["missing_direct_capability"], now: NOW }),
    );
    const exhausted = buildResearchCandidate({ companyId: "company.done", companyName: "Done", missingReasons: ["missing_trigger"], alreadyAttempted: ["missing_trigger"], now: NOW });
    const { queue, droppedForCap, droppedForExhausted } = buildNearMissQueue([...many, exhausted], DEFAULT_NEAR_MISS_OPTIONS);
    expect(queue.length).toBe(DEFAULT_NEAR_MISS_OPTIONS.maxCandidates);
    expect(droppedForCap).toBe(50 - DEFAULT_NEAR_MISS_OPTIONS.maxCandidates);
    expect(droppedForExhausted).toBe(1); // the fully-attempted one
  });

  it("blocked_source and entity_ambiguity carry zero-fetch (human queue) follow-ups", () => {
    const c = buildResearchCandidate({ companyId: "c", companyName: "C", missingReasons: ["blocked_source", "entity_ambiguity"], now: NOW });
    expect(c.followUps.every((f) => f.budget.maxFetches === 0)).toBe(true);
  });
});

describe("multi-level triggers (Move 9)", () => {
  it("company-scope trigger attaches directly", () => {
    const t = scopedTrigger({ scope: "company", subjectId: "company.a", triggerType: "contract_award", evidence: [NEWS], eventDate: "2026-06-25", now: NOW, commercialImplication: "won work" });
    const signals = attributeTriggers([t], [], NOW);
    expect(signals).toHaveLength(1);
    expect(signals[0]!.companyId).toBe("company.a");
  });

  it("project-scope trigger reaches a company ONLY via a supported relationship", () => {
    const t = scopedTrigger({ scope: "project", subjectId: "project.dc1", triggerType: "new_project", evidence: [PORTAL], eventDate: "2026-06-30", now: NOW, commercialImplication: "DC1 launched" });
    const rels: SupportedRelationship[] = [
      { companyId: "company.epc", subjectId: "project.dc1", scope: "project", relationshipKind: "epc_for", direct: true, evidence: [PORTAL] },
      { companyId: "company.unrelated", subjectId: "project.other", scope: "project", relationshipKind: "supplies", direct: true, evidence: [PORTAL] },
    ];
    const signals = attributeTriggers([t], rels, NOW);
    expect(signals.map((s) => s.companyId)).toEqual(["company.epc"]);
    expect(signals[0]!.supportedBy).toContain("epc_for");
  });

  it("a relationship with no evidence does not carry a trigger", () => {
    const t = scopedTrigger({ scope: "buyer_ecosystem", subjectId: "buyer.adnoc", triggerType: "supplier_registration_opening", evidence: [PORTAL], now: NOW, commercialImplication: "reg window" });
    const rels: SupportedRelationship[] = [{ companyId: "company.x", subjectId: "buyer.adnoc", scope: "buyer_ecosystem", relationshipKind: "registered_supplier", direct: true, evidence: [] }];
    expect(attributeTriggers([t], rels, NOW)).toHaveLength(0);
  });

  it("market-scope triggers are NEVER attached directly to a company", () => {
    const t = scopedTrigger({ scope: "market", subjectId: "market.local_content", triggerType: "local_content_change", evidence: [PORTAL], now: NOW, commercialImplication: "ICV rules changed" });
    const rels: SupportedRelationship[] = [{ companyId: "company.x", subjectId: "market.local_content", scope: "buyer_ecosystem", relationshipKind: "supplies", direct: true, evidence: [PORTAL] }];
    expect(attributeTriggers([t], rels, NOW)).toHaveLength(0); // market never reaches a company directly
  });
});

describe("cross-border recall (Move 10)", () => {
  it("qualifies an adjacent-market company with direct capability + history, ALWAYS exposing eligibility uncertainty", () => {
    const lead = evaluateCrossBorder({
      companyId: "company.uaemep", companyName: "UAE MEP LLC", homeMarkets: ["AE"],
      directCapabilities: ["cap-tax.mep", "cap-tax.hvac"], projectEvidence: ["DC project X"],
      targetMarket: "SA", targetBuyerEcosystem: "buyer.saudi.x", registrationEvidenced: false,
      provenance: [PORTAL], now: NOW,
    });
    expect(lead.qualifies).toBe(true);
    expect(lead.eligibilityUncertainty).toContain("UNKNOWN");
    expect(lead.registrationPathwayNeeded).toBe(true);
    expect(lead.humanReviewItem.checklist.join(" ").toLowerCase()).toContain("not inferred");
  });

  it("never infers legal eligibility — the review item always warns against it", () => {
    const lead = evaluateCrossBorder({
      companyId: "c", companyName: "C", homeMarkets: ["BH"], directCapabilities: ["cap-tax.electrical"],
      projectEvidence: [], targetMarket: "QA", registrationEvidenced: true, provenance: [PORTAL], now: NOW,
    });
    expect(lead.humanReviewItem.checklist.join(" ").toLowerCase()).toContain("eligibility");
  });

  it("non-adjacent / no-capability companies do not qualify", () => {
    const lead = evaluateCrossBorder({
      companyId: "c", companyName: "C", homeMarkets: ["KW"], directCapabilities: [],
      projectEvidence: [], targetMarket: "OM", registrationEvidenced: false, provenance: [], now: NOW,
    });
    expect(lead.qualifies).toBe(false);
  });

  it("adjacency map is symmetric-ish for core markets", () => {
    expect(adjacentMarkets("AE")).toContain("SA");
    expect(adjacentMarkets("SA")).toContain("AE");
  });
});
