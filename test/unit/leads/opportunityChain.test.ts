// Phase-3 Moves 2+3 — opportunity-first decomposition + project-chain tests.

import { describe, expect, it } from "vitest";
import {
  decomposeOpportunity, opportunityLinkedCandidates, requiredCapabilitiesFor,
} from "../../../src/leads/discovery/opportunityFirst";
import {
  extractChainEdges, traverseProjectChain, DEFAULT_CHAIN_BUDGET,
  type ChainNode, type ProjectChainEdge,
} from "../../../src/leads/discovery/projectChain";
import type { OpportunityPackage, SourceRef } from "../../../src/contracts/types";

const NOW = "2026-07-04T06:00:00.000Z";
const REF: SourceRef = { sourceUrl: "https://www.adgpg.gov.ae/x", retrievalTier: "headless_fetch", sourceTier: "portal_sourced", fetchedAt: NOW };

function pkgOf(title: string, over: Partial<OpportunityPackage> = {}): OpportunityPackage {
  return {
    opportunityId: `abudhabi_adgpg:${title.slice(0, 8).replace(/\W/g, "")}`,
    buyerId: "buyer.adgpg.dmt", buyer: { name: "DMT", jurisdiction: "UAE", source: REF },
    kind: "tender", geography: { country: "AE" }, sourceDocuments: [], confidence: 1,
    humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW, changeHistory: [],
    provenance: [REF], title, deadline: { closingDate: "2026-08-20", source: REF }, ...over,
  };
}

describe("opportunity-first decomposition (Move 2)", () => {
  it("direct package evidence from named scope + disclosed pattern packages", () => {
    const d = decomposeOpportunity(pkgOf("Supply and installation of HVAC chillers for new data centre"));
    const direct = d.workPackages.find((w) => w.basis === "direct_package_evidence")!;
    expect(direct.requiredCapabilities).toContain("cap-tax.hvac");
    const pattern = d.workPackages.find((w) => w.basis === "repeated_project_pattern")!;
    expect(pattern.requiredCapabilities).toContain("cap-tax.data_centre");
    expect(pattern.humanReviewRequired).toBe(true); // inferred packages need confirmation
    expect(pattern.label).toContain("disclosed");
  });

  it("required-capability derivation separates strong from weak-only", () => {
    const d = decomposeOpportunity(pkgOf("Substation electrical works"));
    const { strong } = requiredCapabilitiesFor(d);
    expect(strong).toContain("cap-tax.electrical");
  });

  it("award opportunities disclose downstream subcontract implications (not invented packages)", () => {
    const d = decomposeOpportunity(pkgOf("Award notice for tunnel main contract", { kind: "award" }));
    expect(d.downstreamImplications.join(" ")).toContain("disclosed inference");
  });

  it("opportunity-linked candidates require a DIRECT capability match", () => {
    const d = decomposeOpportunity(pkgOf("Supply and installation of air conditioning units"));
    const candidates = opportunityLinkedCandidates(d, [
      { companyId: "company.hvacco", name: "HVAC Co LLC", domain: "hvacco.ae", directCapabilities: ["cap-tax.hvac"], provenance: REF, source: "register" },
      { companyId: "company.catering", name: "Catering Co", domain: "cat.ae", directCapabilities: ["cap-tax.logistics"], provenance: REF, source: "register" },
    ]);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]!.companyId).toBe("company.hvacco");
    expect(candidates[0]!.matchedCapability).toBe("cap-tax.hvac");
  });
});

describe("project-chain traversal (Move 3)", () => {
  it("extracts direct relationship edges with evidence spans", () => {
    const edges = extractChainEdges({
      fromEntityId: "project.dc1",
      text: "The main contract was awarded to Alpha Construction LLC. Beta Engineering Group was appointed as design consultant.",
      sourceUrl: "https://news.test/dc1",
      now: NOW, date: "2026-06-20",
    });
    expect(edges.some((e) => e.relationship === "main_contracts" && e.toName.includes("Alpha"))).toBe(true);
    expect(edges.some((e) => e.relationship === "consults" && e.toName.includes("Beta"))).toBe(true);
    for (const e of edges) {
      expect(e.direct).toBe(true);
      expect(e.evidenceSpan.length).toBeGreaterThan(0);
      expect(e.date).toBe("2026-06-20");
    }
  });

  it("bounded traversal respects depth, relevance, dedupe and budget", async () => {
    // A tiny synthetic chain: project → EPC → 2 subcontractors.
    const graph: Record<string, ProjectChainEdge[]> = {
      "project.p1": [{ fromEntityId: "project.p1", relationship: "epc_for", toEntityId: "company.epc", toName: "EPC Co LLC", evidenceSpan: "EPC contract to EPC Co", sourceUrl: "u", direct: true, confidence: 0.8, firstSeenAt: NOW, lastConfirmedAt: NOW }],
      "company.epc": [
        { fromEntityId: "company.epc", relationship: "subcontracts", toEntityId: "company.sub1", toName: "Sub One LLC", evidenceSpan: "subcontracted to Sub One", sourceUrl: "u", direct: true, confidence: 0.7, firstSeenAt: NOW, lastConfirmedAt: NOW },
        { fromEntityId: "company.epc", relationship: "subcontracts", toEntityId: "company.sub2", toName: "Sub Two LLC", evidenceSpan: "subcontracted to Sub Two", sourceUrl: "u", direct: true, confidence: 0.3, firstSeenAt: NOW, lastConfirmedAt: NOW }, // low relevance
      ],
    };
    const roots: ChainNode[] = [{ entityId: "project.p1", name: "Project 1", depth: 0, relevance: 1 }];
    const r = await traverseProjectChain(
      roots,
      async (node) => graph[node.entityId] ?? [],
      (edge) => edge.confidence, // relevance = edge confidence
      DEFAULT_CHAIN_BUDGET,
    );
    const names = r.discovered.map((d) => d.name);
    expect(names).toContain("EPC Co LLC");
    expect(names).toContain("Sub One LLC");
    expect(names).not.toContain("Sub Two LLC"); // dropped for relevance (0.3 < 0.6)
    expect(r.droppedForRelevance).toBe(1);
  });

  it("does not exceed the company budget", async () => {
    const wide: ProjectChainEdge[] = Array.from({ length: 20 }, (_, i) => ({
      fromEntityId: "project.big", relationship: "supplies" as const, toEntityId: `company.s${i}`, toName: `Supplier ${i} LLC`,
      evidenceSpan: "x", sourceUrl: "u", direct: true, confidence: 0.9, firstSeenAt: NOW, lastConfirmedAt: NOW,
    }));
    const r = await traverseProjectChain(
      [{ entityId: "project.big", name: "Big", depth: 0, relevance: 1 }],
      async (node) => (node.entityId === "project.big" ? wide : []),
      () => 0.9,
      { ...DEFAULT_CHAIN_BUDGET, maxCompanies: 5 },
    );
    expect(r.discovered.length).toBeLessThanOrEqual(5);
    expect(r.stoppedReason).toBe("budget");
  });
});
