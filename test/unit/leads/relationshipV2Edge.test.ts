// Phase-6 Moves 4+6 — relationship extraction v2 + edge acceptance tests.

import { describe, expect, it } from "vitest";
import { extractRelationshipsV2 } from "../../../src/leads/discovery/relationshipV2";
import { acceptEdge, canPromote, edgeKey, runAcceptancePipeline, type AcceptanceContext } from "../../../src/leads/graph/edgeAcceptance";
import type { RelationshipEvidenceV2 } from "../../../src/leads/discovery/relationshipV2";

const NOW = "2026-07-04T22:30:00.000Z";
const base = { projectEntityId: "project.dc1", projectName: "DC1", sourceUrl: "https://news/dc1", sourceAuthority: "document_sourced", publicationDate: "2026-06-20", now: NOW };

describe("relationship extraction v2 (Move 4)", () => {
  it("extracts award as a reconstructable edge with sentence + offsets", () => {
    const r = extractRelationshipsV2({ ...base, body: "The main contract was awarded to Alpha Construction LLC for the substation." });
    const e = r.relations.find((x) => x.predicate === "AWARDED_CONTRACT_FOR")!;
    expect(e.role).toBe("main_contractor");
    expect(e.sentence).toContain("Alpha Construction LLC");
    expect(e.evidenceOffsets).toBeDefined();
    expect(e.direct).toBe(true);
  });

  it("HARD: MOU/intent/working-on/mention never become award or participation", () => {
    expect(extractRelationshipsV2({ ...base, body: "Beta Engineering Group signed an MOU with the developer." }).relations.filter((e) => e.predicate === "AWARDED_CONTRACT_FOR")).toHaveLength(0);
    expect(extractRelationshipsV2({ ...base, body: "Gamma Contracting LLC is working on and supporting the project." }).relations.filter((e) => ["AWARDED_CONTRACT_FOR", "EPC_FOR"].includes(e.predicate))).toHaveLength(0);
    expect(extractRelationshipsV2({ ...base, body: "The site is located near Delta Industries LLC facilities." }).relations).toHaveLength(0);
  });

  it("HARD: bidder≠winner, prequalified≠awarded, consultant≠EPC, main≠sub", () => {
    const bid = extractRelationshipsV2({ ...base, body: "Epsilon LLC submitted a bid for the tender." });
    expect(bid.relations.some((e) => e.predicate === "BID_FOR" && e.role === "bidder")).toBe(true);
    expect(bid.relations.some((e) => e.role === "winner")).toBe(false);
    const pq = extractRelationshipsV2({ ...base, body: "Zeta LLC was prequalified for the package." });
    expect(pq.relations.some((e) => e.predicate === "PREQUALIFIED_FOR")).toBe(true);
    expect(pq.relations.some((e) => e.predicate === "AWARDED_CONTRACT_FOR")).toBe(false);
    const roles = extractRelationshipsV2({ ...base, body: "Eta Consultants LLC was appointed as design consultant. Theta Engineering LLC was named as EPC contractor. Iota LLC was subcontracted to deliver works." });
    expect(roles.relations.some((e) => e.role === "consultant")).toBe(true);
    expect(roles.relations.some((e) => e.role === "epc")).toBe(true);
    expect(roles.relations.some((e) => e.role === "subcontractor")).toBe(true);
  });

  it("captures buyer-scope events (tender issued, registration opened)", () => {
    const r = extractRelationshipsV2({ ...base, body: "The authority issued a tender for the new package. It also opened supplier registration." });
    expect(r.relations.some((e) => e.predicate === "ISSUED_TENDER")).toBe(true);
    expect(r.relations.some((e) => e.predicate === "OPENED_REGISTRATION")).toBe(true);
  });
});

describe("edge acceptance pipeline (Move 6)", () => {
  function cand(over: Partial<RelationshipEvidenceV2>): RelationshipEvidenceV2 {
    return { subjectRaw: "Alpha LLC", subjectId: "company.alpha", predicate: "AWARDED_CONTRACT_FOR", objectRaw: "DC1", objectId: "project.dc1", role: "main_contractor", sentence: "awarded to Alpha LLC", sourceUrl: "u", publicationDate: "2026-06-20", extractionMethod: "lexical_rule", direct: true, confidence: 0.8, sourceAuthority: "document_sourced", reviewRequired: false, ...over };
  }
  const ctx: AcceptanceContext = { now: NOW, staleDays: 365 };

  it("accepts a resolved direct claim as accepted_direct (promotable)", () => {
    const e = acceptEdge(cand({}), ctx);
    expect(e.status).toBe("accepted_direct");
    expect(canPromote(e)).toBe(true);
  });

  it("accepted_inferred cannot support promotion", () => {
    const e = acceptEdge(cand({ direct: false }), ctx);
    expect(e.status).toBe("accepted_inferred");
    expect(canPromote(e)).toBe(false);
  });

  it("unresolved identity is recorded but never merged", () => {
    const e = acceptEdge(cand({ subjectId: undefined }), ctx);
    expect(e.status).toBe("unresolved");
  });

  it("contradiction → disputed (kept visible); stale date → stale", () => {
    expect(acceptEdge(cand({}), { ...ctx, contradiction: "a different winner already accepted" }).status).toBe("disputed");
    expect(acceptEdge(cand({ publicationDate: "2024-01-01" }), ctx).status).toBe("stale");
  });

  it("review flag → human_review_required", () => {
    expect(acceptEdge(cand({ reviewRequired: true }), ctx).status).toBe("human_review_required");
  });

  it("pipeline dedups by edge key and reports only affected entities", () => {
    const r = runAcceptancePipeline([cand({}), cand({}), cand({ subjectId: "company.beta", subjectRaw: "Beta LLC" })], () => ctx);
    expect(r.duplicatesSuppressed).toBe(1);
    expect(r.acceptedDirect).toBe(2);
    expect(r.affectedEntities.sort()).toEqual(["company.alpha", "company.beta", "project.dc1"]);
  });

  it("edgeKey is stable across raw/resolved and whitespace", () => {
    expect(edgeKey({ subjectId: "company.alpha", subjectRaw: "Alpha LLC", predicate: "AWARDED_CONTRACT_FOR", objectId: "project.dc1", objectRaw: "DC1" }))
      .toBe(edgeKey({ subjectId: "company.alpha", subjectRaw: "Different Raw", predicate: "AWARDED_CONTRACT_FOR", objectId: "project.dc1", objectRaw: "X" }));
  });
});
