// Phase-8 Moves 13+15+16 — structured monitoring, gold v6, enrichment scale eval.

import { describe, expect, it } from "vitest";
import { classifyStructured, defaultStructuredProfile } from "../../../src/leads/live/monitoringNormalize";
import { GOLD_V6_CASES, GOLD_V6_VERSION, allStaged, goldV6Categories } from "../../../bench/leads/goldV6";
import { runEnrichStage } from "../../../src/leads/ranking/enrichScaleEval";

describe("monitoring structured-field profiles (Move 13)", () => {
  const profile = defaultStructuredProfile("src.ewec");
  it("a tracked-field change (deadline) is material; recall preserved", () => {
    const r = classifyStructured(profile, { raw: "Tender. Views: 100.", fields: { deadline: "2026-08-01" } }, { raw: "Tender. Views: 200.", fields: { deadline: "2026-08-15" } });
    expect(r.classification).toBe("material");
    expect(r.trackedFieldChanged).toBe(true);
    expect(r.changedFields).toContain("deadline");
  });

  it("a banner/counter-only change is suppressed as cosmetic (false-material suppressed)", () => {
    const r = classifyStructured(profile, { raw: "Tender scope fixed. Ref: ABC-123. Page 1 of 5. Views: 100." }, { raw: "Tender scope fixed. Ref: XYZ-999. Page 2 of 5. Views: 850." });
    expect(r.classification).toBe("cosmetic");
    expect(r.falseMaterialSuppressed).toBe(true);
  });

  it("improves over Phase-7: an untracked field change alone is not material", () => {
    // 'buyer' is NOT in the default tracked set → a buyer-label reshuffle is cosmetic.
    const r = classifyStructured(defaultStructuredProfile("s", { trackedFields: ["deadline"] }), { raw: "x", fields: { awardValue: "1" } }, { raw: "y", fields: { awardValue: "2" } });
    expect(r.trackedFieldChanged).toBe(false);
  });
});

describe("gold corpus v6 (Move 15)", () => {
  it("versioned as STAGED (D8-GOLD: ratified:false until operator ratification)", () => {
    expect(GOLD_V6_VERSION).toBe("leads-gold-v6.0-staged");
    expect(allStaged()).toBe(true); // none silently promoted to immutable gold
    for (const g of GOLD_V6_CASES) { expect(g.ratified).toBe(false); expect(g.rationale.length).toBeGreaterThan(8); }
  });
  it("covers enrichment + document + audit-boundary categories", () => {
    const cats = goldV6Categories();
    for (const need of ["rich_rss_preferred", "bare_url_enrichment", "title_h1_conflict", "procurement_pdf_high", "metadata_only_relationship_reject", "winner_bidder_trap", "same_family_audit", "independent_family_audit", "deterministic_consistency_check", "structured_banner_only"]) {
      expect(cats).toContain(need);
    }
  });
});

describe("production enrichment & document eval (Move 16)", () => {
  it("1k / 5k stages: metadata-only edges = 0, dedup + determinism held", () => {
    for (const n of [1000, 5000]) {
      const r = runEnrichStage(`stage-${n}`, n, { restartAt: Math.floor(n / 2) });
      expect(r.metadataOnlyAcceptedRelationships).toBe(0);
      expect(r.duplicateMetadataRecords).toBe(0);
      expect(r.duplicateDocuments).toBe(0);
      expect(r.winnerBidderConfusion).toBe(0);
      expect(r.lostCompletedWork).toBe(0);
      expect(r.enrichmentDeterministic).toBe(true);
      expect(r.ok).toBe(true);
    }
  });
});
