// Phase-8.1 Moves 5+6+8 — frozen doc universe + distinct execution enforcement.

import { describe, expect, it } from "vitest";
import {
  assertDocumentPilotDistinct, assertPilotsDistinct, assertPoweredArmsPresent,
  DOCUMENT_TARGET, executionId, freezeDocumentUniverse, type PilotExecutionRecord,
} from "../../../src/leads/ranking/distinctExecution";

const NOW = "2026-07-05T23:30:00.000Z";

describe("frozen procurement-document universe (Move 5)", () => {
  it("freezes candidates, dedups mirrors, reports source-limited honestly", () => {
    const u = freezeDocumentUniverse([
      { sourceId: "s", url: "https://x/award.pdf", anchorText: "Award notice", sourceAuthority: "portal_sourced" },
      { sourceId: "s", url: "https://x/award.pdf", anchorText: "Award notice (mirror)", sourceAuthority: "portal_sourced" },
      { sourceId: "s", url: "https://x/bidders.pdf", anchorText: "Bidder list", sourceAuthority: "portal_sourced" },
    ], NOW);
    expect(u.count).toBe(2); // mirror deduped
    expect(u.sourceLimited).toBe(true); // 2 < 100 target
    expect(u.note).toMatch(/source-limited/);
    expect(u.candidates[0]!.predictedClass).toContain("award_notice");
  });

  it("target is 100 documents", () => { expect(DOCUMENT_TARGET).toBe(100); });
});

describe("distinct document execution path (Move 6)", () => {
  function rec(over: Partial<PilotExecutionRecord>): PilotExecutionRecord {
    return { pilotMode: "document_yield", executionId: "exec.document_yield.r1", artifactSchema: "doc", documentCandidateCount: 10, documentFetchJobs: 8, documentExtractionJobs: 8, articleEnrichmentJobs: 0, ledgerId: "l.doc", ...over };
  }
  it("passes when the document pilot actually did document work", () => {
    expect(assertDocumentPilotDistinct(rec({})).ok).toBe(true);
  });
  it("FAILS if the document pilot ran the article-enrichment path (the Phase-8 bug)", () => {
    const r = assertDocumentPilotDistinct(rec({ documentFetchJobs: 0, articleEnrichmentJobs: 60 }));
    expect(r.ok).toBe(false);
    expect(r.failures.some((f) => /article-enrichment/.test(f))).toBe(true);
    expect(r.failures.some((f) => /no document-fetch/.test(f))).toBe(true);
  });
  it("FAILS if no document candidates / extractions", () => {
    expect(assertDocumentPilotDistinct(rec({ documentCandidateCount: 0 })).ok).toBe(false);
    expect(assertDocumentPilotDistinct(rec({ documentExtractionJobs: 0 })).ok).toBe(false);
  });
});

describe("pilot-handler distinctness (Move 8)", () => {
  it("execution ids are distinct per mode", () => {
    expect(executionId("document_yield", "r1")).not.toBe(executionId("powered_commercial_proof", "r1"));
  });
  it("FAILS on shared execution id or byte-identical artifacts (the Phase-8 bug)", () => {
    const same = assertPilotsDistinct({ executionId: "e1", artifactHash: "h", schema: "s" }, { executionId: "e1", artifactHash: "h", schema: "s" });
    expect(same.ok).toBe(false);
    expect(same.failures.some((f) => /shared execution id/.test(f))).toBe(true);
    expect(same.failures.some((f) => /byte-identical/.test(f))).toBe(true);
    expect(assertPilotsDistinct({ executionId: "e1", artifactHash: "h1", schema: "s" }, { executionId: "e2", artifactHash: "h2", schema: "s" }).ok).toBe(true);
  });
  it("powered pilot must execute all required arms", () => {
    expect(assertPoweredArmsPresent(["A", "B", "C", "D", "E", "F"], ["A", "B", "C", "D", "E", "F"]).ok).toBe(true);
    const missing = assertPoweredArmsPresent(["A", "B"], ["A", "B", "C", "D", "E", "F"]);
    expect(missing.ok).toBe(false);
    expect(missing.failures.length).toBe(4);
  });
});
