// Phase-7 Moves 1+2 — feature model + commercial vocabulary tests.

import { describe, expect, it } from "vitest";
import { POSITIVE_TERMS, NEGATIVE_TERMS, VOCAB_VERSION, scanVocabulary, lexicalSignals } from "../../../src/leads/ranking/vocabulary";
import { computeFeatures, preFetchVocabScore, type CandidateInput } from "../../../src/leads/ranking/features";

const NOW = "2026-07-05T10:00:00.000Z";

describe("commercial relationship vocabulary (Move 2)", () => {
  it("award/appointment/tender score positive; partnership/investment/about score negative", () => {
    expect(scanVocabulary("The main contract was awarded to Alpha LLC").positiveScore).toBeGreaterThan(0);
    expect(scanVocabulary("Company announces strategic partnership to explore growth").negativeScore).toBeLessThan(0);
    expect(scanVocabulary("Our values and vision for the future").negativeScore).toBeLessThan(0);
  });

  it("generic partnership/investment NEVER get award-level weight", () => {
    const partnership = POSITIVE_TERMS.find((t) => /partnership/i.test(t.pattern.source));
    expect(partnership).toBeUndefined(); // partnership is not a positive term
    const invest = NEGATIVE_TERMS.find((t) => t.class === "investment_announcement")!;
    expect(invest.weightProposal).toBeLessThan(0);
    const award = POSITIVE_TERMS.find((t) => t.class === "contract_award")!;
    expect(award.weightProposal).toBeGreaterThan(Math.abs(invest.weightProposal));
  });

  it("partnership WITH contract scope is not penalised (ambiguity respected)", () => {
    // "partnership ... contract" should NOT trigger the negative generic_partnership term.
    const s = scanVocabulary("strategic partnership under a construction contract awarded to");
    expect(s.matches.some((m) => m.class === "generic_partnership")).toBe(false);
    expect(s.positiveScore).toBeGreaterThan(0);
  });

  it("every term carries class/weight/polarity/scope/language/examples; versioned", () => {
    expect(VOCAB_VERSION).toBe("commercial-vocab-v1.0");
    for (const t of [...POSITIVE_TERMS, ...NEGATIVE_TERMS]) {
      expect(t.class.length).toBeGreaterThan(0);
      expect(typeof t.weightProposal).toBe("number");
      expect(["positive", "negative"]).toContain(t.polarity);
      expect(t.examples.length).toBeGreaterThan(0);
    }
  });

  it("supports Arabic high-signal terms", () => {
    expect(scanVocabulary("ترسية المناقصة على شركة الخليج").positiveScore).toBeGreaterThan(0);
  });

  it("lexicalSignals buckets matches into the feature shape", () => {
    const s = lexicalSignals("The EPC contract was awarded and the design consultant was appointed");
    expect(s.epcTerms!.length + s.awardTerms!.length).toBeGreaterThan(0);
    expect(s.consultantTerms!.length).toBeGreaterThan(0);
  });
});

describe("commercial relevance feature model (Move 1)", () => {
  function cand(over: Partial<CandidateInput>): CandidateInput {
    return { candidateId: "c1", candidateType: "article", sourceId: "src.mubadala", sourceAuthority: "developer", sourceType: "project_database", url: "https://x/news/a", now: NOW, ...over };
  }

  it("computes lexical + structure + temporal features from PRE-FETCH text only", () => {
    const f = computeFeatures(cand({ title: "Main contract awarded for substation", url: "https://x/news/award-substation", publishedAt: "2026-06-01" }));
    expect(f.lexicalSignals.awardTerms.length).toBeGreaterThan(0);
    expect(f.structureSignals.likelyPressRelease).toBe(true);
    expect(f.temporalSignals.ageDays).toBeGreaterThan(0);
    expect(preFetchVocabScore(f).positive).toBeGreaterThan(0);
  });

  it("flags corporate/about/careers structure (to be penalised by the ranker)", () => {
    expect(computeFeatures(cand({ url: "https://x/about/values", title: "Our values" })).structureSignals.likelyAboutPage).toBe(true);
    expect(computeFeatures(cand({ url: "https://x/careers/apply", title: "Careers" })).structureSignals.likelyCareersPage).toBe(true);
  });

  it("detects PDF/spreadsheet document structure", () => {
    expect(computeFeatures(cand({ candidateType: "document", url: "https://x/docs/award.pdf", fileName: "award-notice.pdf", mimeType: "application/pdf" })).structureSignals.likelyPdf).toBe(true);
    expect(computeFeatures(cand({ candidateType: "document", url: "https://x/plan.xlsx", fileName: "procurement-plan.xlsx" })).structureSignals.likelySpreadsheet).toBe(true);
  });

  it("records known-entity matches without manufacturing facts", () => {
    const f = computeFeatures(cand({ title: "ADNOC awards contract", knownEntities: { buyerIds: ["buyer.adnoc"] } }));
    expect(f.entitySignals.knownBuyerIds).toContain("buyer.adnoc");
    const none = computeFeatures(cand({ title: "Generic news", knownEntities: { buyerIds: ["buyer.adnoc"] } }));
    expect(none.entitySignals.knownBuyerIds).toHaveLength(0);
  });
});
