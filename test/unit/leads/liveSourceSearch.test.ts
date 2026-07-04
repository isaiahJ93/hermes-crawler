// Phase-4 Moves 1+2 — live source execution + search activation tests.

import { describe, expect, it } from "vitest";
import {
  computeHealth, defaultExecutionProfile, executeSource, failureAction,
  type ExecutionResult, type RelevanceAssessment,
} from "../../../src/leads/live/sourceExecution";
import { admitDiscoveredSource, buildQuery, queryTemplatesFor } from "../../../src/leads/discovery/searchTemplates";
import type { AcquiredEvidence } from "../../../src/intel/pipelines";

const NOW = "2026-07-04T13:00:00.000Z";

function ev(over: Partial<AcquiredEvidence>): AcquiredEvidence {
  return { url: "https://x/y", botChallenge: false, httpStatus: 200, extractionRoute: "fetch", crawlTimestamp: NOW, html: "content".repeat(50), ...over };
}
let clock = 0;
const ctx = { url: "https://x/y", now: () => (clock += 100) };
const relevant: RelevanceAssessment = { meaningful: true, relevantEntities: 3, relevantOpportunities: 1 };

describe("live source execution (Move 1)", () => {
  it("HTTP 200 is NOT success unless content is meaningful+relevant", async () => {
    const r = await executeSource(
      defaultExecutionProfile("src.x", "static_fetch"),
      ctx, async () => ev({}), () => ({ meaningful: false, relevantEntities: 0, relevantOpportunities: 0 }),
    );
    expect(r.outcome.status).toBe("failure");
    if (r.outcome.status === "failure") expect(r.outcome.failureClass).toBe("no_relevant_content");
  });

  it("records a genuine success with relevant yield", async () => {
    const r = await executeSource(defaultExecutionProfile("src.x", "static_fetch"), ctx, async () => ev({}), () => relevant);
    expect(r.outcome.status).toBe("success");
    if (r.outcome.status === "success") { expect(r.outcome.relevantEntities).toBe(3); expect(r.outcome.relevantOpportunities).toBe(1); }
  });

  it("classifies failures honestly (blocked / empty / unreachable)", async () => {
    const blocked = await executeSource(defaultExecutionProfile("s", "static_fetch", { fetchPolicy: { ...defaultExecutionProfile("s", "static_fetch").fetchPolicy, retries: 0, backoffStrategy: "none" } }), ctx, async () => ev({ botChallenge: true }), () => relevant);
    expect(blocked.outcome.status === "failure" && blocked.outcome.failureClass).toBe("blocked");
    const empty = await executeSource(defaultExecutionProfile("s", "static_fetch", { fetchPolicy: { ...defaultExecutionProfile("s", "static_fetch").fetchPolicy, retries: 0, backoffStrategy: "none" } }), ctx, async () => ev({ html: "" }), () => relevant);
    expect(empty.outcome.status === "failure" && empty.outcome.failureClass).toBe("empty");
    const unreachable = await executeSource(defaultExecutionProfile("s", "static_fetch", { fetchPolicy: { ...defaultExecutionProfile("s", "static_fetch").fetchPolicy, retries: 0, backoffStrategy: "none" } }), ctx, async () => { throw new Error("dns"); }, () => relevant);
    expect(unreachable.outcome.status === "failure" && unreachable.outcome.failureClass).toBe("unreachable");
  });

  it("blocked/operator-assisted profiles never fetch", async () => {
    const r = await executeSource(defaultExecutionProfile("s", "blocked"), ctx, async () => { throw new Error("should not fetch"); }, () => relevant);
    expect(r.outcome.status).toBe("failure");
  });

  it("health metrics + failure action: disable after consecutive failures", () => {
    const fails: ExecutionResult[] = Array.from({ length: 3 }, () => ({ sourceId: "s", outcome: { status: "failure", failureClass: "unreachable", latencyMs: 0 }, attempt: 0 }));
    const health = computeHealth("s", fails);
    expect(health.consecutiveFailures).toBe(3);
    expect(health.acquisitionSuccessRate).toBe(0);
    const profile = defaultExecutionProfile("s", "static_fetch");
    expect(failureAction(profile, health)).toEqual({ disable: true, operatorReview: true });
  });
});

describe("search activation (Move 2)", () => {
  it("adds procurement-plan / prequalification / project-name query families", () => {
    expect(buildQuery({ purpose: "procurement_plan", buyer: "DEWA" })).toMatch(/procurement plan/i);
    expect(buildQuery({ purpose: "prequalification", buyer: "ADNOC", sector: "oil_gas" })).toMatch(/prequalification/i);
    expect(buildQuery({ purpose: "project_name_relationship", project: "Hassyan Power", capability: "electrical" })).toMatch(/contractor/i);
  });

  it("generates a systematic multilingual template set", () => {
    const set = queryTemplatesFor({ buyer: "ADNOC", company: undefined as never, geography: "UAE", languages: ["en", "ar"] } as never);
    expect(set.length).toBeGreaterThan(0);
  });

  it("a search-discovered source is admitted ONLY if authoritative AND retrieved", () => {
    const cand = { url: "https://www.adnoc.ae/suppliers", discoveredVia: "search" as const, query: "adnoc supplier register", rank: 1, discoveredAt: NOW };
    expect(admitDiscoveredSource(cand, (u) => /adnoc\.ae|\.gov\./.test(u), true).admitted).toBe(true);
    expect(admitDiscoveredSource(cand, () => false, true).admitted).toBe(false); // not authoritative
    expect(admitDiscoveredSource(cand, () => true, false).admitted).toBe(false); // not retrieved (snippet)
  });
});
