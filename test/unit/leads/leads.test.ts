// Super Saiyan Hermes — unit tests (pure logic; DB-backed store tests live in
// test/integration/leads-store.test.ts).

import { describe, expect, it } from "vitest";
import { seedSources } from "../../../src/leads/registry/seed";
import { validateSources } from "../../../src/leads/registry/types";
import { compileResearchPlan } from "../../../src/leads/plan/compiler";
import { evaluatePlan, shallowBaselinePlan } from "../../../src/leads/plan/evals";
import { MODE_STRATEGIES, RESEARCH_MODES } from "../../../src/leads/plan/modes";
import { admitBranch } from "../../../src/leads/mission/graph";
import {
  activeTriggers, triggersFromEvents, triggersFromOpportunities,
} from "../../../src/leads/engines/triggers";
import { analyseEvidenceGaps } from "../../../src/leads/engines/gaps";
import { assessLead } from "../../../src/leads/engines/assessment";
import { acceptAngles, generateAngles, validateAngle } from "../../../src/leads/engines/angles";
import { CoverageTracker, diminishingReturns } from "../../../src/leads/engines/coverage";
import { leadHardFailures, contradictionScan, auditorCommand } from "../../../src/leads/qa/gates";
import { toProposal } from "../../../src/leads/output/vaultryClient";
import { linkedInPolicy } from "../../../src/leads/discovery/linkedin";
import { disabledSearchProvider } from "../../../src/leads/discovery/search";
import type { CompanyProfile } from "../../../src/intel/types";
import type { OpportunityPackage, SourceRef } from "../../../src/contracts/types";
import type { VaultryLeadPackage } from "../../../src/leads/output/leadPackage";

const NOW = "2026-07-04T02:00:00.000Z";
const REF: SourceRef = {
  sourceUrl: "https://www.adgpg.gov.ae/x",
  retrievalTier: "headless_fetch",
  sourceTier: "portal_sourced",
  fetchedAt: NOW,
};

// ── Phase 1: Source Registry ──────────────────────────────────────────────────

describe("source registry", () => {
  it("seed validates: no duplicate identities, enums, URLs, adapter ids", () => {
    expect(validateSources(seedSources())).toEqual([]);
  });

  it("registers both existing adapters and all 6 non-adapter Gulf priority targets", () => {
    const ids = seedSources().map((s) => s.sourceId);
    expect(ids).toContain("src.adapter.abudhabi_adgpg");
    expect(ids).toContain("src.adapter.bahrain_tenderboard");
    for (const t of ["qatar_monaqasat", "dubai_esupply", "uae_mof_federal_eproc", "saudi_etimad", "ashghal_qatar", "bahrain_etendering"]) {
      expect(ids).toContain(`src.portal.${t}`);
    }
  });

  it("search engines are discovery-only and disabled by default", () => {
    const ddg = seedSources().find((s) => s.sourceId === "src.search.duckduckgo")!;
    expect(ddg.authority).toBe("discovery_only");
    expect(ddg.enabled).toBe(false);
  });

  it("rejects a search engine posing as evidence", () => {
    const bad = seedSources().map((s) =>
      s.sourceId === "src.search.duckduckgo" ? { ...s, authority: "official_primary" as const } : s,
    );
    expect(validateSources(bad).some((i) => i.message.includes("discovery_only"))).toBe(true);
  });
});

// ── Phases 2+3: compiler + modes ─────────────────────────────────────────────

describe("research plan compiler", () => {
  const plan = compileResearchPlan(
    {
      missionId: "m.test",
      objective: "Find high-value Saudi and UAE contractors likely to need Vaultry for data-centre opportunities.",
      depth: "exhaustive",
    },
    seedSources(),
  );

  it("derives geographies and covers all 12 lead dimensions", () => {
    expect(new Set(plan.questions.map((q) => q.leadDimension)).size).toBe(12);
    expect(plan.coverageDimensions.some((d) => d.kind === "geography" && d.target === "AE")).toBe(true);
    expect(plan.coverageDimensions.some((d) => d.kind === "geography" && d.target === "SA")).toBe(true);
  });

  it("beats the shallow baseline on every planner-eval axis", () => {
    const compiled = evaluatePlan(plan);
    const baseline = evaluatePlan(shallowBaselinePlan("m.test", plan.objective));
    expect(compiled.taskCount).toBeGreaterThan(baseline.taskCount);
    expect(compiled.sourceDiversity).toBeGreaterThan(baseline.sourceDiversity);
    expect(compiled.relationshipCoverage).toBeGreaterThan(baseline.relationshipCoverage);
    expect(compiled.leadDimensionCoverage).toBeGreaterThan(baseline.leadDimensionCoverage);
    expect(compiled.duplicatedTaskCount).toBe(0);
    expect(compiled.hasStopConditions).toBe(true);
    expect(compiled.hasRevisionTriggers).toBe(true);
  });

  it("records blocked/login sources for coverage honesty instead of dropping them", () => {
    expect(plan.sourceClasses.some((c) => c.role === "blocked_recorded")).toBe(true);
    expect(plan.humanApprovalsRequired.some((h) => h.includes("D4"))).toBe(true);
  });

  it("dependencies form a coherent DAG ending in operator review", () => {
    const ids = new Set(plan.tasks.map((t) => t.taskId));
    for (const d of plan.dependencies) {
      expect(ids.has(d.taskId)).toBe(true);
      for (const dep of d.dependsOn) expect(ids.has(dep)).toBe(true);
    }
    expect(plan.tasks.at(-1)!.action).toBe("operator_review");
  });

  it("every mode is an executable strategy with real knobs", () => {
    for (const mode of RESEARCH_MODES) {
      const s = MODE_STRATEGIES[mode];
      expect(s.knobs.maxPagesPerSource).toBeGreaterThan(0);
      expect(s.requiredOutputs.length).toBeGreaterThan(0);
      expect(s.stopConditions.length).toBeGreaterThan(0);
    }
    expect(MODE_STRATEGIES.reconnaissance.knobs.mayConcludeCommercially).toBe(false);
    expect(MODE_STRATEGIES.depth.knobs.budgetWeight).toBeGreaterThan(MODE_STRATEGIES.reconnaissance.knobs.budgetWeight);
    // verification touches only official sources
    const secondary = seedSources().find((s) => s.sourceId === "src.news.zawya")!;
    expect(MODE_STRATEGIES.verification.knobs.sourceFilter(secondary)).toBe(false);
  });
});

// ── Phase 4: adaptive graph guards ───────────────────────────────────────────

describe("mission graph branch admission", () => {
  const task = {
    taskId: "t.m.branch", workstreamId: "ws", mode: "depth" as const, title: "x",
    action: "enrich_company" as const, sourceClassIds: [], targets: ["acme.ae"], requiredOutputs: [],
  };
  it("rejects low relevance, deep branches, duplicates, and exhausted budget", () => {
    expect(admitBranch({ parentTaskId: "p", reason: "r", relevanceScore: 0.3, proposedTask: task, branchDepth: 1 }, new Set(), 5).accepted).toBe(false);
    expect(admitBranch({ parentTaskId: "p", reason: "r", relevanceScore: 0.9, proposedTask: task, branchDepth: 9 }, new Set(), 5).accepted).toBe(false);
    const key = "enrich_company::acme.ae";
    expect(admitBranch({ parentTaskId: "p", reason: "r", relevanceScore: 0.9, proposedTask: task, branchDepth: 1 }, new Set([key]), 5).accepted).toBe(false);
    expect(admitBranch({ parentTaskId: "p", reason: "r", relevanceScore: 0.9, proposedTask: task, branchDepth: 1 }, new Set(), 0).accepted).toBe(false);
    expect(admitBranch({ parentTaskId: "p", reason: "r", relevanceScore: 0.9, proposedTask: task, branchDepth: 1 }, new Set(), 5).accepted).toBe(true);
  });
});

// ── Phase 7: triggers + decay ────────────────────────────────────────────────

describe("trigger engine", () => {
  it("open tenders trigger until closing; closed tenders never trigger", () => {
    const mk = (closing: string): OpportunityPackage => ({
      opportunityId: "abudhabi_adgpg:1", buyerId: "buyer.adgpg.x",
      buyer: { name: "X", jurisdiction: "UAE", source: REF }, kind: "tender",
      geography: { country: "AE" }, sourceDocuments: [], confidence: 1,
      humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW,
      changeHistory: [], provenance: [REF],
      deadline: { closingDate: closing, source: REF },
      title: "T",
    });
    expect(triggersFromOpportunities([mk("2026-08-01")], NOW)).toHaveLength(1);
    expect(triggersFromOpportunities([mk("2026-06-01")], NOW)).toHaveLength(0);
  });

  it("news triggers decay and never exceed 0.8 confidence", () => {
    const trig = triggersFromEvents(
      [{
        event: { eventType: "contract_awarded", organisations: ["Acme"], people: [], projects: [], locations: [], summary: "Acme wins", evidenceFields: [], confidence: 0.95, eventDate: "2026-01-01" },
        entityId: "company.acme", provenance: { ...REF, sourceTier: "inferred_from_similar" },
      }],
      NOW,
    );
    expect(trig[0]!.confidence).toBeLessThanOrEqual(0.8);
    // anchored to the event date (Jan 1) + 120d decay = expired by July.
    expect(activeTriggers(trig, NOW)).toHaveLength(0);
  });
});

// ── Phase 8: evidence gaps phrasing ──────────────────────────────────────────

function profileOf(over: Partial<CompanyProfile>): CompanyProfile {
  return {
    companyId: "c1", tradingNames: [], domain: "acme.ae", industries: [], services: [],
    products: [], marketsServed: [], countriesServed: [], offices: [], publicContacts: [],
    socialProfiles: [], leadership: [], certifications: [], policies: [], projectReferences: [],
    clientsMentioned: [], partnersMentioned: [], sectors: [], capabilityDocuments: [],
    recentNews: [], commercialSignals: [], provenance: [], firstSeenAt: NOW, lastSeenAt: NOW,
    confidence: 0.8, ...over,
  } as CompanyProfile;
}

describe("evidence gap analyser", () => {
  it("never phrases absence as fact and always records searched coverage", () => {
    const signals = analyseEvidenceGaps(profileOf({}), ["about", "services"], NOW);
    for (const s of signals) {
      expect(s.searchedCoverage.length).toBeGreaterThan(0);
      expect(s.statement).not.toMatch(/does not (have|hold)|has no|lacks/i);
    }
    const iso = signals.find((s) => s.aspect === "iso_certification")!;
    expect(iso.finding).toBe("not_found_in_reviewed_sources");
    expect(iso.statement).toContain("No current public evidence");
  });

  it("reports evidenced certifications when present", () => {
    const signals = analyseEvidenceGaps(profileOf({ certifications: ["ISO 9001:2015"] }), ["certifications"], NOW);
    expect(signals.find((s) => s.aspect === "iso_certification")!.finding).toBe("publicly_evidenced");
  });
});

// ── Phase 9: assessment ──────────────────────────────────────────────────────

describe("lead assessment", () => {
  it("is explainable, has no fused score, and bands deterministically", () => {
    const assessment = assessLead({
      leadId: "lead.1", companyId: "company.acme",
      profile: profileOf({
        services: ["MEP contracting"], certifications: ["ISO 9001"], projectReferences: ["Substation X"],
        countriesServed: ["United Arab Emirates"], sectors: ["construction"],
        publicContacts: [{ kind: "email", value: "info@acme.ae", evidenceText: "info@acme.ae", sourceUrl: "https://acme.ae/contact", confidence: 0.9 }],
      }),
      missionSectors: ["construction"], missionGeographies: ["AE"],
      matchedBuyerNames: ["ADPIC"], matchedProjectNames: [], openOpportunityCount: 2,
      triggers: [{
        triggerId: "trig.1", entityId: "buyer.x", triggerType: "tender_opening", detectedAt: NOW,
        evidence: [REF], sourceTier: "portal_sourced", confidence: 1, expiresAt: "2026-08-01",
        commercialImplication: "open tender", nextValidationAction: "match",
      }],
      gapSignals: analyseEvidenceGaps(profileOf({ services: ["MEP"] }), ["about"], NOW),
      provenance: [REF], now: NOW,
    });
    expect(assessment.priorityBand).toBe("high");
    expect(assessment.whyNow.length).toBeGreaterThan(0);
    expect((assessment as unknown as Record<string, unknown>).overallScore).toBeUndefined();
    for (const d of [assessment.icpFit, assessment.triggerStrength, assessment.contactability]) {
      expect(d.reason.length).toBeGreaterThan(5);
    }
  });

  it("caps unprofiled companies at reject, never guesses", () => {
    const a = assessLead({
      leadId: "lead.2", companyId: "company.ghost", missionSectors: [], missionGeographies: [],
      matchedBuyerNames: [], matchedProjectNames: [], openOpportunityCount: 0,
      triggers: [], gapSignals: [], provenance: [], now: NOW,
    });
    expect(a.priorityBand).toBe("reject");
    expect(a.icpFit.missingEvidence.length).toBeGreaterThan(0);
  });
});

// ── Phase 10: angles ─────────────────────────────────────────────────────────

describe("opportunity angle engine", () => {
  it("generates evidenced angles and validation kills unsupported ones", () => {
    const pkg: OpportunityPackage = {
      opportunityId: "abudhabi_adgpg:9", buyerId: "buyer.adgpg.dmt",
      buyer: { name: "DMT", jurisdiction: "UAE", source: REF }, kind: "tender",
      geography: { country: "AE" }, sourceDocuments: [], confidence: 1,
      humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW,
      changeHistory: [], provenance: [REF],
      deadline: { closingDate: "2026-08-10", source: REF }, title: "AC maintenance",
    };
    const angles = generateAngles({
      companyId: "company.acme", profile: profileOf({ services: ["HVAC"] }),
      matchedOpportunities: [{ pkg, matchReason: "HVAC ~ AC maintenance" }],
      triggers: [], gapSignals: analyseEvidenceGaps(profileOf({}), ["about"], NOW), now: NOW,
    });
    const { accepted, rejected } = acceptAngles(angles);
    expect(accepted.some((a) => a.angleType === "direct_tender")).toBe(true);
    expect(rejected.every((r) => r.issues.length > 0)).toBe(true);

    const unsupported = { ...accepted[0]!, evidence: [], angleId: "angle.bad" };
    expect(validateAngle(unsupported).some((i) => i.rule === "EVIDENCE")).toBe(true);
  });
});

// ── Phase 11: coverage ───────────────────────────────────────────────────────

describe("coverage engine", () => {
  it("tracks intended vs investigated and detects diminishing returns", () => {
    const c = new CoverageTracker();
    c.init([{ dimensionId: "d1", kind: "geography", target: "AE" }, { dimensionId: "d2", kind: "buyer", target: "ADNOC" }], NOW);
    c.set("d1", "complete", "walked", NOW);
    c.set("d2", "blocked", "login portal (D4)", NOW);
    expect(c.isSettled()).toBe(true);
    expect(c.report().blocked).toBe(1);
    expect(c.report().unknownRemaining).toHaveLength(0);
    expect(diminishingReturns([100, 50, 5, 4])).toBe(true);
    expect(diminishingReturns([100, 80, 60])).toBe(false);
  });
});

// ── Phase 12: QA gates ───────────────────────────────────────────────────────

function leadPackageOf(over: Partial<VaultryLeadPackage>): VaultryLeadPackage {
  const assessment = assessLead({
    leadId: "lead.1", companyId: "company.acme", profile: profileOf({ services: ["MEP"] }),
    missionSectors: [], missionGeographies: [], matchedBuyerNames: [], matchedProjectNames: [],
    openOpportunityCount: 0, triggers: [], gapSignals: [], provenance: [REF], now: NOW,
  });
  return {
    leadId: "lead.1", company: profileOf({ services: ["MEP"] }), companyMergeCount: 0,
    relevantBuyers: [], relevantProjects: [], relevantOpportunities: [],
    triggers: [], evidenceGapSignals: [], opportunityAngles: [],
    assessment, publicContacts: [],
    sourceCoverage: { jobId: "j", targetsPlanned: 1, targetsCovered: 1, sourcesAttempted: [], silentCaps: [], paginationStates: [] },
    conflicts: { jobId: "j", conflicts: [] }, humanReviewItems: [],
    firstSeenAt: NOW, lastConfirmedAt: NOW, version: 1,
    ...over,
  };
}

describe("QA hard failures", () => {
  it("passes a clean package", () => {
    expect(leadHardFailures(leadPackageOf({}))).toEqual([]);
  });

  it("kills private email guessing, absence phrasing, unsupported angles, evidence-free triggers", () => {
    const bad = leadPackageOf({
      publicContacts: [{ kind: "email", value: "john.smith@acme.ae", evidenceText: "", sourceUrl: "", confidence: 0.5 }],
      evidenceGapSignals: [{
        aspect: "iso_certification", finding: "not_found_in_reviewed_sources",
        statement: "Company does not have ISO 45001", evidenceFound: [], searchedCoverage: [],
        uncertainty: "", confidence: 0.5, humanReviewRequired: false, provenance: [], externalUse: "operator_confirmation_required" as const, dateChecked: NOW,
      }],
      opportunityAngles: [{
        angleId: "a1", angleType: "direct_tender", relatedCompanyIds: ["c"], relatedBuyerIds: [], relatedProjectIds: [],
        relatedOpportunityIds: [], observations: [], reasoningType: "direct", commercialRationale: "x".repeat(40),
        estimatedTiming: "2026-08-01", evidence: [], confidence: 0.5, uncertainty: [], disconfirmingEvidence: [],
        nextValidationActions: [], humanReviewRequired: false,
      }],
      triggers: [{
        triggerId: "t1", entityId: "e", triggerType: "contract_award", detectedAt: NOW, evidence: [],
        sourceTier: "portal_sourced", confidence: 1, expiresAt: "2026-08-01", commercialImplication: "x", nextValidationAction: "y",
      }],
    });
    const rules = leadHardFailures(bad).map((f) => f.rule);
    expect(rules).toContain("EMAIL_GUESS");
    expect(rules).toContain("ABSENCE_PHRASING");
    expect(rules).toContain("COVERAGE_HIDDEN");
    expect(rules).toContain("ANGLE_EVIDENCE");
    expect(rules).toContain("TRIGGER_EVIDENCE");
  });

  it("high band demands official provenance and why-now", () => {
    const pkg = leadPackageOf({});
    pkg.assessment.priorityBand = "high";
    pkg.assessment.whyNow = [];
    pkg.assessment.provenance = [{ ...REF, sourceTier: "operator_assumed" }];
    const rules = leadHardFailures(pkg).map((f) => f.rule);
    expect(rules).toContain("HIGH_BAND");
    expect(rules).toContain("WHY_NOW");
  });

  it("contradiction scan finds evidenced+not-found conflicts and stale why-now", () => {
    const pkg = leadPackageOf({
      evidenceGapSignals: [
        { aspect: "iso_certification", finding: "publicly_evidenced", statement: "ISO evidenced", evidenceFound: ["ISO 9001"], searchedCoverage: ["site"], uncertainty: "", confidence: 0.8, humanReviewRequired: false, provenance: [REF], externalUse: "operator_confirmation_required" as const, dateChecked: NOW },
        { aspect: "iso_certification", finding: "not_found_in_reviewed_sources", statement: "No current public evidence of ISO was found", evidenceFound: [], searchedCoverage: ["site"], uncertainty: "", confidence: 0.5, humanReviewRequired: false, provenance: [REF], externalUse: "operator_confirmation_required" as const, dateChecked: NOW },
      ],
    });
    expect(contradictionScan(pkg).some((f) => f.rule === "CONTRADICTION")).toBe(true);
  });

  it("producer cannot self-approve", () => {
    expect(() => auditorCommand({ profile: "x", producerProfileOrModule: "x", packagePath: "p", rubricPath: "r" })).toThrow();
  });
});

// ── Phases 6G/6F + 15: policies and boundary ─────────────────────────────────

describe("policies and propose-only boundary", () => {
  it("linkedin policy accepts only site-published company URLs, else queues a human", () => {
    const withUrl = linkedInPolicy(profileOf({ linkedinCompanyUrl: "https://www.linkedin.com/company/acme" }), NOW);
    expect(withUrl.accepted).toBe(true);
    const without = linkedInPolicy(profileOf({}), NOW);
    expect(without.accepted).toBe(false);
    expect(without.queueItem?.kind).toBe("authenticated_human_confirmation");
  });

  it("search provider is disabled and says so explicitly", async () => {
    const r = await disabledSearchProvider.search("anything", 5);
    expect(r.available).toBe(false);
    expect(r.pointers).toHaveLength(0);
  });

  it("OCDS proposal mapping emits exactly the strict boundary shape", () => {
    const pkg: OpportunityPackage = {
      opportunityId: "abudhabi_adgpg:1337", buyerId: "buyer.adgpg.dmt",
      buyer: { name: "DMT", jurisdiction: "UAE", source: REF }, kind: "tender",
      geography: { country: "AE" }, sourceDocuments: [], confidence: 1,
      humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW,
      changeHistory: [], provenance: [REF],
      deadline: { closingDate: "2026-08-10", source: REF }, title: "AC works", detailUrl: "https://www.adgpg.gov.ae/t/1337",
    };
    const p = toProposal(pkg);
    expect(p.ocid).toBe("hermes-abudhabi_adgpg-1337");
    expect(p.sourcePortal).toBe("abudhabi_adgpg");
    expect(p.deadline).toBe(new Date("2026-08-10").toISOString());
    expect(p.syntheticOrReal).toBe("real");
    // strict boundary: no extra keys beyond the contract
    const allowed = new Set(["ocid", "sourcePortal", "sourceUrl", "title", "description", "buyerName", "buyerType", "status", "statusDetail", "deadline", "valueAmount", "valueCurrency", "syntheticOrReal"]);
    for (const k of Object.keys(p)) expect(allowed.has(k)).toBe(true);
  });
});

// ── Auditor round-1 regressions (live Codex QA findings, 2026-07-04) ─────────

describe("auditor round-1 fixes", () => {
  it("OHSAS 18001 / ISO 45001 count as HSE evidence (letter-order bug)", async () => {
    const { analyseEvidenceGaps: gaps } = await import("../../../src/leads/engines/gaps");
    const signals = gaps(profileOf({ certifications: ["OHSAS 18001"] }), ["certifications"], NOW);
    expect(signals.find((s) => s.aspect === "hse_evidence")!.finding).toBe("publicly_evidenced");
    const iso45 = gaps(profileOf({ certifications: ["ISO 45001:2018"] }), ["certifications"], NOW);
    expect(iso45.find((s) => s.aspect === "hse_evidence")!.finding).toBe("publicly_evidenced");
  });

  it("certification extraction variants dedupe space-insensitively", async () => {
    const { dedupeCertifications } = await import("../../../src/leads/engines/gaps");
    expect(dedupeCertifications(["API 650", "API650", "ISO 9001"])).toEqual(["API 650", "ISO 9001"]);
  });

  it("whyThisLead never carries claims from unscored dimensions", () => {
    const a = assessLead({
      leadId: "lead.3", companyId: "company.thin",
      profile: profileOf({ certifications: ["ISO 9001"] }), // no services, no references
      missionSectors: ["construction"], missionGeographies: ["AE"],
      matchedBuyerNames: [], matchedProjectNames: [], openOpportunityCount: 0,
      triggers: [], gapSignals: [], provenance: [REF], now: NOW,
    });
    expect(a.icpFit.score).toBeLessThan(0.5);
    expect(a.whyThisLead.join(" ")).not.toMatch(/service lines|project references/);
  });
});
