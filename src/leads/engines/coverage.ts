// Research Coverage Engine (Phase 11) — first-class typed coverage, not
// narrative. The planner consumes this to trigger or stop deeper research.

export type CoverageState =
  | "not_started"
  | "partial"
  | "complete"
  | "unresolved"
  | "blocked"
  | "not_applicable"
  | "human_review_required";

export interface CoverageEntry {
  dimensionId: string;
  kind: string;
  target: string;
  state: CoverageState;
  detail?: string;
  updatedAt: string;
}

export class CoverageTracker {
  private entries = new Map<string, CoverageEntry>();

  init(dimensions: Array<{ dimensionId: string; kind: string; target: string }>, now: string): void {
    for (const d of dimensions) {
      this.entries.set(d.dimensionId, { ...d, state: "not_started", updatedAt: now });
    }
  }

  set(dimensionId: string, state: CoverageState, detail: string, now: string): void {
    const existing = this.entries.get(dimensionId);
    this.entries.set(dimensionId, {
      dimensionId,
      kind: existing?.kind ?? "ad_hoc",
      target: existing?.target ?? dimensionId,
      state,
      detail,
      updatedAt: now,
    });
  }

  get(dimensionId: string): CoverageEntry | undefined {
    return this.entries.get(dimensionId);
  }

  all(): CoverageEntry[] {
    return [...this.entries.values()];
  }

  summary(): Record<CoverageState, number> {
    const out: Record<CoverageState, number> = {
      not_started: 0, partial: 0, complete: 0, unresolved: 0,
      blocked: 0, not_applicable: 0, human_review_required: 0,
    };
    for (const e of this.entries.values()) out[e.state] += 1;
    return out;
  }

  /** Planner signal: everything is in a terminal state. */
  isSettled(): boolean {
    return this.all().every((e) =>
      ["complete", "blocked", "not_applicable", "human_review_required", "unresolved"].includes(e.state),
    );
  }

  /** Planner signal: dimensions that justify deeper research. */
  incomplete(): CoverageEntry[] {
    return this.all().filter((e) => e.state === "not_started" || e.state === "partial");
  }

  /** What the system intended vs actually investigated — the honest ledger. */
  report(): {
    intended: number;
    investigated: number;
    succeeded: number;
    blocked: number;
    unknownRemaining: string[];
  } {
    const all = this.all();
    return {
      intended: all.length,
      investigated: all.filter((e) => e.state !== "not_started").length,
      succeeded: all.filter((e) => e.state === "complete").length,
      blocked: all.filter((e) => e.state === "blocked").length,
      unknownRemaining: all
        .filter((e) => e.state === "unresolved" || e.state === "partial" || e.state === "not_started")
        .map((e) => `${e.dimensionId}: ${e.state}${e.detail ? ` (${e.detail})` : ""}`),
    };
  }
}

/** Diminishing-returns detector (spec: planner stop condition). */
export function diminishingReturns(batchNewCounts: number[], threshold = 0.1): boolean {
  if (batchNewCounts.length < 3) return false;
  const [a, b, base] = [
    batchNewCounts[batchNewCounts.length - 1]!,
    batchNewCounts[batchNewCounts.length - 2]!,
    Math.max(1, batchNewCounts[0]!),
  ];
  return a / base < threshold && b / base < threshold;
}
