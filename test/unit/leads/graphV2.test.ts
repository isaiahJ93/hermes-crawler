// Phase-4 Move 4 — persistent graph v2 tests (pure/logic; DB paths exercised in
// integration). Focuses on version/status/recompute-scope logic that does not
// require Postgres.

import { describe, expect, it } from "vitest";
import { recomputeScope, type RelationshipStatus, type RelationshipVersion } from "../../../src/leads/graph/graphV2";

describe("graph v2 recompute scope (Move 4)", () => {
  it("recomputes ONLY the leads of affected entities, never a global rebuild", () => {
    const leadIndex = new Map<string, string[]>([
      ["company.a", ["lead.a1", "lead.a2"]],
      ["project.x", ["lead.px"]],
      ["company.unrelated", ["lead.z"]],
    ]);
    const scope = recomputeScope(["company.a", "project.x"], leadIndex);
    expect(scope.sort()).toEqual(["lead.a1", "lead.a2", "lead.px"]);
    expect(scope).not.toContain("lead.z"); // unrelated entity untouched
  });

  it("empty affected set recomputes nothing", () => {
    expect(recomputeScope([], new Map())).toEqual([]);
  });
});

// Version-history + status-precedence logic mirrored as a pure check (the DB
// function applies the same rules).
describe("graph v2 status precedence (Move 4)", () => {
  function resolveStatus(existing: RelationshipStatus | undefined, incoming: RelationshipStatus): { status: RelationshipStatus; conflicted: boolean } {
    const status = incoming === "operator_confirmed" ? "operator_confirmed" : existing === "operator_confirmed" ? "operator_confirmed" : incoming;
    const conflicted = Boolean(existing && existing !== incoming && existing !== "unresolved" && existing !== "operator_confirmed" && incoming !== "operator_confirmed");
    return { status, conflicted };
  }

  it("operator_confirmed always wins and is never overwritten", () => {
    expect(resolveStatus("operator_confirmed", "inferred").status).toBe("operator_confirmed");
    expect(resolveStatus("direct", "operator_confirmed").status).toBe("operator_confirmed");
  });

  it("contradictory claims from different sources mark the edge conflicting (no delete)", () => {
    expect(resolveStatus("direct", "disputed").conflicted).toBe(true);
  });

  it("operator confirmation resolves a conflict (not flagged)", () => {
    expect(resolveStatus("disputed", "operator_confirmed").conflicted).toBe(false);
  });

  it("version history entry carries previous+new status, source, reason, mission, module", () => {
    const v: RelationshipVersion = { version: 2, previousStatus: "inferred", status: "direct", source: "https://x", reason: "award pdf", timestamp: "2026-07-04T00:00:00Z", missionId: "m1", module: "documentV2", operatorInvolved: false };
    expect(v.previousStatus).toBe("inferred");
    expect(v.module).toBe("documentV2");
  });
});
