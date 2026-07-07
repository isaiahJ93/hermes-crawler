// D1/D2 — AU jurisdiction derivation + FAIL-CLOSED geography scoping.
// The Gulf regression contract: an UNSCOPED mission compiles byte-for-byte as
// before the overlay (same geos, same source classes, same empty-geos
// match-all legacy fallback). A SCOPED mission fails loudly instead of
// silently widening.

import { describe, expect, it } from "vitest";
import {
  JurisdictionScopeError, deriveAustralianGeographies, effectiveJurisdiction,
  entityIdPrefix, jurisdictionOfGeo,
} from "../../../src/leads/jurisdiction";
import { compileResearchPlan, deriveGeographies } from "../../../src/leads/plan/compiler";
import type { ResearchSource } from "../../../src/leads/registry/types";

function src(partial: Partial<ResearchSource> & { sourceId: string }): ResearchSource {
  return {
    name: partial.sourceId,
    sourceType: "news_publisher",
    authority: "reputable_secondary",
    geographies: ["AE"],
    sectors: ["*"],
    entityTypes: ["company"],
    opportunityTypes: [],
    accessMethod: "rss",
    baseUrl: `https://example.test/${partial.sourceId}`,
    loginRequired: false,
    enabled: true,
    knownLimitations: [],
    provenancePolicy: "test",
    ...partial,
  };
}

const GULF_REGISTRY: ResearchSource[] = [
  src({ sourceId: "src.test.gulf_news", geographies: ["AE", "SA"] }),
  src({ sourceId: "src.test.gulf_portal", sourceType: "procurement_portal", authority: "official_primary", geographies: ["AE"], accessMethod: "browser_render" }),
  src({ sourceId: "src.test.global_feed", geographies: ["*"] }),
];
const AU_REGISTRY: ResearchSource[] = [
  src({ sourceId: "src.au.test_portal", jurisdiction: "australia", sourceType: "procurement_portal", authority: "official_primary", geographies: ["AU"], accessMethod: "browser_render" }),
  src({ sourceId: "src.au.test_news", jurisdiction: "australia", geographies: ["AU", "AU-NSW"] }),
];

describe("D1 — Australian geography derivation", () => {
  it("resolves the mission token list to AU codes", () => {
    expect(deriveGeographies("Australian civil suppliers")).toEqual(["AU"]);
    expect(deriveGeographies("Commonwealth procurement readiness")).toEqual(["AU"]);
    expect(deriveGeographies("suppliers across New South Wales and Victoria")).toEqual(["AU-NSW", "AU-VIC"]);
    expect(deriveGeographies("QLD and NSW water packages")).toEqual(["AU-NSW", "AU-QLD"]);
    expect(deriveGeographies("Tasmania and the Northern Territory")).toEqual(["AU-TAS", "AU-NT"]);
    expect(deriveGeographies("ACT procurement panels")).toEqual(["AU-ACT"]);
    expect(deriveGeographies("Perth contractors in WA")).toEqual(["AU-WA"]);
    expect(deriveGeographies("SA Tenders monitoring")).toEqual(["AU-SA"]);
  });

  it("never substring-matches short codes (act/wa/sa/nt confusion bars)", () => {
    expect(deriveAustralianGeographies("the contract act of tendering")).toEqual([]);
    expect(deriveAustralianGeographies("water infrastructure with warranty")).toEqual([]);
    expect(deriveAustralianGeographies("disaster recovery plant")).toEqual([]);
    // lower-case short codes stay unresolved (case-sensitive by design)
    expect(deriveAustralianGeographies("nsw vic qld wa sa tas act nt")).toEqual([]);
  });

  it("Australia never collapses to GLOBAL and never lands in the Gulf", () => {
    expect(jurisdictionOfGeo("AU")).toBe("australia");
    expect(jurisdictionOfGeo("AU-NSW")).toBe("australia");
    expect(jurisdictionOfGeo("AE")).toBe("gulf");
    expect(jurisdictionOfGeo("US")).toBeUndefined();
    expect(effectiveJurisdiction(undefined)).toBe("gulf"); // legacy rows default gulf
    expect(entityIdPrefix("australia")).toBe("au:");
    expect(entityIdPrefix("gulf")).toBe("");
  });

  it("Gulf derivation is unchanged by the overlay", () => {
    expect(deriveGeographies("UAE data-centre MEP suppliers")).toEqual(["AE"]);
    expect(deriveGeographies("Saudi and Qatar EPC prospects")).toEqual(["SA", "QA"]);
    expect(deriveGeographies("generic industrial suppliers")).toEqual([]);
  });
});

describe("D2 — fail-closed jurisdiction scoping", () => {
  const registry = [...GULF_REGISTRY, ...AU_REGISTRY];

  it("a Gulf-era UNSCOPED mission compiles exactly as before (legacy fallback intact)", () => {
    const plan = compileResearchPlan({ missionId: "m.gulf", objective: "UAE data centre suppliers" }, registry);
    const ids = plan.sourceClasses.flatMap((c) => c.sourceIds);
    expect(ids).toContain("src.test.gulf_news");
    expect(ids).toContain("src.test.gulf_portal");
    expect(plan.jurisdiction).toBeUndefined();
    // legacy: EMPTY geos still match-all for unscoped missions (unchanged behaviour)
    const legacy = compileResearchPlan({ missionId: "m.legacy", objective: "generic industrial suppliers" }, registry);
    expect(legacy.sourceClasses.flatMap((c) => c.sourceIds).length).toBeGreaterThan(0);
  });

  it("an Australia-scoped mission selects ONLY Australian sources", () => {
    const plan = compileResearchPlan(
      { missionId: "m.au", objective: "Australian civil suppliers in NSW", jurisdiction: "australia" },
      registry,
    );
    const ids = plan.sourceClasses.flatMap((c) => c.sourceIds);
    expect(ids.sort()).toEqual(["src.au.test_news", "src.au.test_portal"]);
    expect(ids.some((id) => id.includes("gulf") || id.includes("global"))).toBe(false);
    expect(plan.jurisdiction).toBe("australia");
  });

  it("unresolved geography on a scoped mission fails LOUDLY", () => {
    expect(() =>
      compileResearchPlan({ missionId: "m.x", objective: "generic suppliers", jurisdiction: "australia" }, registry),
    ).toThrowError(JurisdictionScopeError);
    try {
      compileResearchPlan({ missionId: "m.x", objective: "generic suppliers", jurisdiction: "australia" }, registry);
    } catch (e) {
      expect((e as JurisdictionScopeError).detail.kind).toBe("unresolved_geography");
    }
  });

  it("foreign geography on a scoped mission fails LOUDLY", () => {
    expect(() =>
      compileResearchPlan({ missionId: "m.x", objective: "UAE suppliers", jurisdiction: "australia" }, registry),
    ).toThrowError(/OUTSIDE the australia jurisdiction/);
    expect(() =>
      compileResearchPlan({ missionId: "m.x", objective: "Australian suppliers", jurisdiction: "gulf" }, registry),
    ).toThrowError(JurisdictionScopeError);
  });

  it("an EMPTY eligible slice fails LOUDLY (never match-all, never widened)", () => {
    expect(() =>
      compileResearchPlan(
        { missionId: "m.x", objective: "Australian suppliers", jurisdiction: "australia" },
        GULF_REGISTRY, // no AU sources admitted
      ),
    ).toThrowError(/NO eligible source/);
  });

  it("a gulf-SCOPED mission compiles the same class set as the legacy path", () => {
    const scoped = compileResearchPlan({ missionId: "m.g", objective: "UAE data centre suppliers", jurisdiction: "gulf" }, registry);
    const legacy = compileResearchPlan({ missionId: "m.g", objective: "UAE data centre suppliers" }, registry);
    expect(scoped.sourceClasses.flatMap((c) => c.sourceIds).sort())
      .toEqual(legacy.sourceClasses.flatMap((c) => c.sourceIds).sort());
  });
});
