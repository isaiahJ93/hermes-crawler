// Phase C — Australian deterministic overlays: vocabulary, confusion bars,
// evidence gaps, ABN/ACN keys, taxonomy + UNSPSC activation, adjacency,
// Indigenous non-inference gates, AEST/AEDT deadlines. Gulf regression: the
// shared modules are only WIDENED (types) — behaviour checks live in the
// untouched existing suites, which must stay green.

import { describe, expect, it } from "vitest";
import { scanAuVocabulary } from "../../../src/leads/au/vocabulary";
import { extractAuRelationships, auEdgeViolatesBars } from "../../../src/leads/au/relationships";
import { analyseAuEvidenceGaps } from "../../../src/leads/au/gaps";
import { abnStrongKey, acnStrongKey, isValidAbn, isValidAcn } from "../../../src/leads/au/entities";
import { matchAuTaxonomy } from "../../../src/leads/au/taxonomy";
import { auInterstateExpansion } from "../../../src/leads/au/crossBorder";
import {
  absencePhrasingViolation, INDIGENOUS_ABSENCE_STATEMENT, textInferenceBar, validateIndigenousClaim,
} from "../../../src/leads/au/indigenous";
import { parseAuDeadline } from "../../../src/leads/au/deadlines";
import { sameCompany } from "../../../src/intel/company/resolve";
import { SOURCE_CATEGORY_MAPPINGS } from "../../../src/leads/match/categories";
import { matchTaxonomy } from "../../../src/leads/enrich/taxonomy";
import type { CompanyProfile } from "../../../src/intel/types";

describe("AU vocabulary", () => {
  it("ranks an AusTender award notice above corporate copy", () => {
    const award = scanAuVocabulary("Approach to market RFT: successful tenderer announced, contract notice CN4056601, award value of AUD 2,500,000");
    const corporate = scanAuVocabulary("Our values and vision: a strategic partnership for sustainability and ESG leadership");
    expect(award.positiveScore).toBeGreaterThan(15);
    expect(corporate.negativeScore).toBeLessThan(0);
    expect(corporate.positiveScore).toBe(0);
  });

  it("panel/standing-offer/variation carry their known ambiguities (never award-grade classes)", () => {
    const m = scanAuVocabulary("Added to the panel under a standing offer arrangement; contract variation published");
    const classes = m.matches.map((x) => x.class);
    expect(classes).toContain("panel_activity");
    expect(classes).toContain("standing_offer");
    expect(classes).toContain("contract_variation");
    expect(classes).not.toContain("contract_award");
  });
});

describe("AU confusion bars (deterministic)", () => {
  const base = {
    projectEntityId: "au:project.test_water_program",
    projectName: "Test Water Program",
    sourceUrl: "https://example.gov.au/notice",
    sourceAuthority: "portal_sourced" as const,
    now: "2026-07-07T00:00:00Z",
  };

  it("panel member ≠ contract winner; preferred tenderer ≠ executed contract", () => {
    const r = extractAuRelationships({ ...base, text: "Acme Civil Pty Ltd was added to the panel. Beta Water Pty Ltd was named preferred tenderer for the program." });
    const acme = r.edges.find((e) => e.subjectName.includes("Acme"));
    const beta = r.edges.find((e) => e.subjectName.includes("Beta"));
    expect(acme?.predicate).toBe("PANEL_MEMBER_OF");
    expect(acme?.role).toBe("panel_member");
    expect(beta?.predicate).toBe("PREFERRED_TENDERER_FOR");
    expect(beta?.role).toBe("preferred_tenderer");
    expect(r.edges.some((e) => ["AWARDED_MAIN_CONTRACT_FOR", "WON_LOT", "EPC_FOR"].includes(e.predicate))).toBe(false);
  });

  it("ICN listing, Supply Nation status and contract variations NEVER become edges", () => {
    const r = extractAuRelationships({ ...base, text: "Gamma Constructions Pty Ltd is listed on ICN Gateway. Delta Services Pty Ltd is Supply Nation certified. A contract variation was published for Epsilon Ltd." });
    expect(r.edges).toHaveLength(0);
    expect(r.rejectedAuBars.length).toBe(3);
  });

  it("a REAL Australian award still extracts (with au: ids) and shared MOU bars hold", () => {
    const r = extractAuRelationships({ ...base, text: "The managing contractor was appointed: Acme Civil Pty Ltd. Zeta Group signed an MOU to explore the project." });
    const award = r.edges.find((e) => e.role === "main_contractor");
    expect(award?.subjectEntityId).toBe("au:company.acme_civil_pty_ltd");
    expect(r.edges.some((e) => e.subjectName.includes("Zeta"))).toBe(false);
  });

  it("the machine-checkable bar: barred roles never ride award predicates", () => {
    expect(auEdgeViolatesBars({ predicate: "AWARDED_MAIN_CONTRACT_FOR", role: "panel_member" })).toBe(true);
    expect(auEdgeViolatesBars({ predicate: "PANEL_MEMBER_OF", role: "panel_member" })).toBe(false);
    expect(auEdgeViolatesBars({ predicate: "AWARDED_MAIN_CONTRACT_FOR", role: "main_contractor" })).toBe(false);
  });
});

describe("AU evidence gaps", () => {
  const profile: CompanyProfile = {
    domain: "acmecivil.com.au",
    certifications: ["ISO 9001", "WHS management system certified to ISO 45001"],
    policies: ["Modern Slavery Statement FY25"],
    commercialSignals: [],
    capabilityDocuments: [],
    projectReferences: [],
    clientsMentioned: [],
    partnersMentioned: [],
  } as unknown as CompanyProfile;

  it("finds evidenced aspects and phrases absences as NOT FOUND (never non-possession)", () => {
    const signals = analyseAuEvidenceGaps(profile, ["home", "capability"], "2026-07-07T00:00:00Z");
    const whs = signals.find((s) => s.aspect === "whs_management")!;
    const slavery = signals.find((s) => s.aspect === "modern_slavery")!;
    const insurance = signals.find((s) => s.aspect === "insurances")!;
    expect(whs.finding).toBe("publicly_evidenced");
    expect(slavery.finding).toBe("publicly_evidenced");
    expect(insurance.finding).toBe("not_found_in_reviewed_sources");
    expect(insurance.statement).toMatch(/No public insurance evidence .* was found across the reviewed sources/);
    expect(insurance.statement).not.toMatch(/does not (have|possess|hold)/i);
    for (const s of signals) {
      expect(s.externalUse).toBe("operator_confirmation_required");
      expect(s.searchedCoverage.length).toBeGreaterThan(0);
    }
  });
});

describe("ABN/ACN strong keys", () => {
  it("validates real check digits and rejects corruption", () => {
    expect(isValidAbn("51 824 753 556")).toBe(true); // well-known valid ABN
    expect(isValidAbn("51824753557")).toBe(false);
    expect(isValidAbn("1234567890")).toBe(false);
    expect(isValidAcn("000 000 019")).toBe(true); // ASIC's published example
    expect(isValidAcn("000000018")).toBe(false);
    expect(abnStrongKey("51 824 753 556")).toEqual({ ok: true, normalised: "51824753556" });
    expect(abnStrongKey("51 824 753 557").ok).toBe(false);
    expect(acnStrongKey("000 000 019")).toEqual({ ok: true, normalised: "000000019" });
  });

  it("ABN merges two records; name-only never merges", () => {
    const a = { id: "a", legalName: "Acme Civil Pty Ltd", abn: "51 824 753 556" };
    const b = { id: "b", legalName: "ACME CIVIL PTY. LTD.", abn: "51824753556" };
    const c = { id: "c", legalName: "Acme Civil Pty Ltd" }; // same name, NO key
    expect(sameCompany(a, b)).toMatchObject({ match: true, key: "abn" });
    expect(sameCompany(a, c).match).toBe(false); // name alone NEVER merges
  });
});

describe("AU taxonomy + UNSPSC activation", () => {
  it("maps Australian phrasings the Gulf corpus does not", () => {
    const hits = matchAuTaxonomy("Track works and signalling for the metro; sewer rehabilitation and pump stations; BESS grid connection");
    const ids = hits.map((h) => h.capabilityId);
    expect(ids).toContain("cap-tax.rail");
    expect(ids).toContain("cap-tax.water");
    expect(ids).toContain("cap-tax.power");
    // The SHARED matcher stays blind to these AU phrasings (Gulf unchanged).
    expect(matchTaxonomy("Track works and signalling; sewer rehabilitation; BESS").map((h) => h.capabilityId)).not.toContain("cap-tax.rail");
  });

  it("AusTender UNSPSC codes activate the exact_structured_code tier", () => {
    expect(SOURCE_CATEGORY_MAPPINGS["src.au.austender_atm:72000000"]).toBe("cap-tax.civil_works");
    expect(SOURCE_CATEGORY_MAPPINGS["src.au.austender_cn:83101500"]).toBe("cap-tax.water");
    // No Gulf key exists in the table (nothing could have changed for Gulf).
    expect(Object.keys(SOURCE_CATEGORY_MAPPINGS).every((k) => k.startsWith("src.au."))).toBe(true);
  });
});

describe("AU adjacency + Indigenous gates + deadlines", () => {
  it("interstate expansion is bounded adjacency, never auto-claimed", () => {
    expect(auInterstateExpansion({ homeMarkets: ["AU-NSW"], targetMarket: "AU-VIC" }).plausible).toBe(true);
    const far = auInterstateExpansion({ homeMarkets: ["AU-TAS"], targetMarket: "AU-NT" });
    expect(far.plausible).toBe(false);
    expect(far.reason).toMatch(/research question/);
  });

  it("Indigenous status is never inferred and absence phrasing is enforced", () => {
    expect(textInferenceBar("The site features Aboriginal artwork in its branding")).toBe("never_infer_from_branding");
    expect(textInferenceBar("Our Reconciliation Action Plan")).toBe("never_infer_from_policy_page");
    const bad = validateIndigenousClaim({
      claimClass: "certified_supply_nation", source: "company site badge", sourceUrl: "https://acme.com.au",
      recordedAt: "2026-07-07", subjectCompanyId: "au:company.acme",
    });
    expect(bad.some((v) => v.rule === "certification_requires_register")).toBe(true);
    const good = validateIndigenousClaim({
      claimClass: "certified_supply_nation", source: "Supply Nation Indigenous Business Direct",
      sourceUrl: "https://supplynation.org.au/business/acme", recordedAt: "2026-07-07",
      registrationDate: "2025-03-01", subjectCompanyId: "au:company.acme",
    });
    expect(good).toHaveLength(0);
    expect(absencePhrasingViolation("The company is not Indigenous-owned")).toBe(true);
    expect(absencePhrasingViolation(INDIGENOUS_ABSENCE_STATEMENT)).toBe(false);
  });

  it("AEST/AEDT closing dates keep their timezone label (never guessed)", () => {
    const d = parseAuDeadline("Close Date & Time: 2:00 pm (ACT Local Time) 21 Jul 2026");
    expect(d.isoLocal).toBe("2026-07-21T14:00");
    expect(d.timezone).toBe("Australia/Sydney");
    expect(d.timezoneLabel).toBe("ACT Local Time");
    const aest = parseAuDeadline("Closes 11:00 am AEST 3 Sep 2026");
    expect(aest.isoLocal).toBe("2026-09-03T11:00");
    expect(aest.timezoneLabel).toBe("AEST");
    const unlabelled = parseAuDeadline("Closes 21 July 2026");
    expect(unlabelled.timezone).toBeUndefined(); // no label → no guess
  });
});
