// Phase-8 Moves 4+5 — enriched ranker v2 + enrichment economics.

import { describe, expect, it } from "vitest";
import { computeEconomics, ENRICHED_RANKER_VERSION, rankEnriched, weakCombosDocumented, type EnrichedRankInput } from "../../../src/leads/ranking/enrichedRanker";
import type { CandidateInput } from "../../../src/leads/ranking/features";
import type { CandidateMetadataEnvelope } from "../../../src/leads/ranking/metadataEnrichment";

const NOW = "2026-07-05T16:00:00.000Z";
function base(over: Partial<CandidateInput> = {}): CandidateInput {
  return { candidateId: "c", candidateType: "article", sourceId: "src.ewec", sourceAuthority: "document_sourced", sourceType: "project_database", url: "https://ewec.ae/news/x", now: NOW, ...over };
}
function env(over: Partial<CandidateMetadataEnvelope> = {}): CandidateMetadataEnvelope {
  return { candidateId: "c", sourceId: "src.ewec", url: "https://ewec.ae/news/x", linkedDocuments: [], acquisitionMethod: "bounded_static_get", bytesRead: 3000, latencyMs: 40, quality: "rich", enrichedAt: NOW, ...over };
}

describe("enriched ranker v2 (Move 4)", () => {
  it("a titleless bare candidate MOVES UP once enrichment supplies an award title", () => {
    // Phase-7: bare URL, no title → collapses to low/medium.
    const bareInput: EnrichedRankInput = { base: base({ url: "https://ewec.ae/sitemap/12345" }), envelope: env({ title: "Main contract awarded to Alpha for the substation project" }) };
    const r = rankEnriched(bareInput);
    expect(r.enrichedScore).toBeGreaterThan(r.phase7Score);
    expect(r.bandMovement).toBe("up");
    expect(r.highValueCombos.length).toBeGreaterThan(0);
    expect(r.rankerVersion).toBe(ENRICHED_RANKER_VERSION);
  });

  it("retains the Phase-7 score alongside the enriched score (fair comparison)", () => {
    const r = rankEnriched({ base: base({ title: "Award" }), envelope: env({ title: "EPC contract awarded" }) });
    expect(typeof r.phase7Score).toBe("number");
    expect(typeof r.enrichedScore).toBe("number");
  });

  it("weak combos (partnership/investment) stay weak — no award-level boost", () => {
    const r = rankEnriched({ base: base(), envelope: env({ title: "Company announces strategic partnership and investment in growth" }) });
    expect(r.highValueCombos).toHaveLength(0);
    expect(weakCombosDocumented()).toContain("company+partnership");
  });

  it("shell / metadata-conflict candidates are penalised", () => {
    const shell = rankEnriched({ base: base(), envelope: env({ quality: "shell", title: undefined }) });
    expect(shell.metadataPenalty).toBeLessThan(0);
    const conflict = rankEnriched({ base: base(), envelope: env({ title: "Award" }), metadataConflict: true });
    expect(conflict.metadataPenalty).toBeLessThan(0);
  });

  it("never overrides a hard reject (careers stays reject even if enriched)", () => {
    const r = rankEnriched({ base: base({ url: "https://ewec.ae/careers/apply", title: "Careers" }), envelope: env({ title: "Careers" }) });
    expect(r.enrichedBand).toBe("reject");
  });
});

describe("metadata enrichment economics (Move 5)", () => {
  it("reports title coverage before/after and medium-band collapse reduction", () => {
    const results = [
      rankEnriched({ base: base({ candidateId: "a", url: "https://ewec.ae/sitemap/1" }), envelope: env({ candidateId: "a", title: "Contract awarded to Alpha project" }) }),
      rankEnriched({ base: base({ candidateId: "b", url: "https://ewec.ae/sitemap/2" }), envelope: env({ candidateId: "b", title: "Our values" }) }),
    ];
    const econ = computeEconomics({
      results,
      envelopes: [env({ candidateId: "a", title: "Contract awarded to Alpha project", publishedAt: "2026-06-01", heading: "Award" }), env({ candidateId: "b", title: "Our values" })],
      titleBeforeCount: 0, totalCandidates: 2,
    });
    expect(econ.titleCoverageBefore).toBe(0);
    expect(econ.titleCoverageAfter).toBeGreaterThan(0);
    expect(econ.candidatesEnriched).toBe(2);
    expect(econ.bandMovementUp).toBeGreaterThanOrEqual(1);
  });

  it("counts full-body fetches avoided (shell/blocked never full-fetched)", () => {
    const econ = computeEconomics({ results: [], envelopes: [env({ quality: "shell" }), env({ quality: "blocked" }), env({ quality: "rich" })], titleBeforeCount: 0, totalCandidates: 3 });
    expect(econ.fullBodyFetchesAvoided).toBe(2);
  });
});
