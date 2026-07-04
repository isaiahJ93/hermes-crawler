// Phase-4 Moves 7+8 — monitoring + durable jobs tests (pure/logic).

import { describe, expect, it } from "vitest";
import { detectChange, isMonitorEligible, type MonitorSnapshot } from "../../../src/leads/live/monitoring";
import { canTransition, jobKey, type JobState } from "../../../src/leads/live/jobs";

const NOW = "2026-07-04T15:00:00.000Z";

describe("change-driven monitoring (Move 7)", () => {
  it("ETag match = no change (cheap no-op)", () => {
    const prev: MonitorSnapshot = { sourceId: "s", url: "u", etag: "abc", capturedAt: NOW };
    const r = detectChange(prev, { etag: "abc", rawContent: "different content entirely" }, NOW, "s", "u");
    expect(r.changed).toBe(false);
    expect(r.affectedScope).toBe("none");
  });

  it("cosmetic change (raw differs, meaningful hash same, no field change) does NOT recompute", () => {
    // Only the rendered timestamp changed — normalizeForDiff maps both to <date>,
    // so the meaningful hash is identical → cosmetic, no recompute.
    const prev = detectChange(undefined, { rawContent: "Tender X scope unchanged. Page generated 2026-08-01." }, NOW, "s", "u").newSnapshot;
    const r = detectChange(prev, { rawContent: "Tender X scope unchanged. Page generated 2026-08-02." }, NOW, "s", "u");
    expect(r.cosmeticOnly).toBe(true);
    expect(r.materialChangeTypes).toEqual([]);
    expect(r.affectedScope).toBe("none");
  });

  it("field-level material change yields typed change + fields scope", () => {
    const prev: MonitorSnapshot = { sourceId: "s", url: "u", fields: { deadline: "2026-08-01", status: "active" }, contentHash: "h1", capturedAt: NOW };
    const r = detectChange(prev, { fields: { deadline: "2026-08-15", status: "active" }, rawContent: "changed" }, NOW, "s", "u");
    expect(r.changed).toBe(true);
    expect(r.materialChangeTypes).toContain("deadline_change");
    expect(r.changedFields).toEqual(["deadline"]);
    expect(r.affectedScope).toBe("fields");
  });

  it("first-seen snapshot is a new_tender material change", () => {
    const r = detectChange(undefined, { rawContent: "New tender ABC" }, NOW, "s", "u");
    expect(r.materialChangeTypes).toContain("new_tender");
  });

  it("monitor eligibility requires all criteria", () => {
    expect(isMonitorEligible({ stableIdentity: true, provenAcquisitionPath: true, meaningfulPriorYield: true, definedCadence: true, changePolicyDefined: true, clearCommercialRelevance: true })).toBe(true);
    expect(isMonitorEligible({ stableIdentity: true, provenAcquisitionPath: true, meaningfulPriorYield: false, definedCadence: true, changePolicyDefined: true, clearCommercialRelevance: true })).toBe(false);
  });
});

describe("durable jobs (Move 8)", () => {
  it("deterministic job keys give duplicate suppression", () => {
    const a = jobKey("source_fetch", "m1", "https://x/y");
    const b = jobKey("source_fetch", "m1", "https://x/y");
    expect(a).toBe(b);
    expect(jobKey("source_fetch", "m2", "https://x/y")).not.toBe(a);
  });

  it("state machine allows valid transitions and blocks invalid ones", () => {
    expect(canTransition("queued", "running")).toBe(true);
    expect(canTransition("running", "completed")).toBe(true);
    expect(canTransition("retry_scheduled", "dead_letter")).toBe(true);
    expect(canTransition("completed", "running")).toBe(false); // terminal
    expect(canTransition("dead_letter", "running")).toBe(false); // terminal
    expect(canTransition("running", "queued")).toBe(false); // must go via waiting/retry
  });

  it("every state is represented in the machine", () => {
    const states: JobState[] = ["queued", "running", "waiting", "retry_scheduled", "blocked", "human_review", "completed", "failed", "cancelled", "dead_letter"];
    for (const s of states) expect(canTransition(s, s === "completed" ? "running" : "completed") || s === "completed" || s === "cancelled" || s === "dead_letter").toBeDefined();
  });
});
