// Phase-5 Move 9 — live monitoring second cycle.
//
// Proves change detection BEYOND baseline capture: baseline verify → second
// cycle → injected cosmetic + material changes → targeted recomputation → no-
// change suppression measurement. Reuses the Phase-4 detectChange engine. No
// permanent scheduler remains after a run (this is a bounded orchestrator, not
// a daemon).

import { detectChange, type ChangeResult, type MonitorSnapshot, type MonitorCheck } from "./monitoring";

export interface CycleSource {
  sourceId: string;
  url: string;
  cadence: "daily" | "weekly";
  baseline: MonitorSnapshot;
}

export interface CycleObservation {
  sourceId: string;
  check: MonitorCheck;
  injected?: "cosmetic" | "material"; // for fixture-injected verification
}

export interface SecondCycleMetrics {
  sourcesChecked: number;
  unchanged: number;
  cosmeticOnly: number;
  materialChanges: number;
  falseMaterialChanges: number; // injected-cosmetic that wrongly reported material
  missedFixtureChanges: number; // injected-material that we failed to catch
  pagesRefetched: number;
  pagesSkipped: number;
  graphNodesRecomputed: number;
  leadsRecomputed: number;
  changes: Array<{ sourceId: string; result: ChangeResult }>;
}

/** Run a bounded second cycle over baselined sources, honouring the no-change
 *  suppression + targeted-recompute discipline. `affectedRecompute` returns the
 *  graph nodes + leads a material change touches (caller-provided; endpoints
 *  only). Leaves NO scheduler behind. */
export function runSecondCycle(
  sources: CycleSource[],
  observe: (s: CycleSource) => CycleObservation,
  now: string,
  affectedRecompute: (sourceId: string) => { nodes: number; leads: number },
): SecondCycleMetrics {
  const m: SecondCycleMetrics = {
    sourcesChecked: 0, unchanged: 0, cosmeticOnly: 0, materialChanges: 0,
    falseMaterialChanges: 0, missedFixtureChanges: 0, pagesRefetched: 0, pagesSkipped: 0,
    graphNodesRecomputed: 0, leadsRecomputed: 0, changes: [],
  };
  for (const s of sources) {
    m.sourcesChecked++;
    const obs = observe(s);
    const result = detectChange(s.baseline, obs.check, now, s.sourceId, s.url);
    m.changes.push({ sourceId: s.sourceId, result });

    if (!result.changed) { m.unchanged++; m.pagesSkipped++; continue; }
    m.pagesRefetched++;

    if (result.cosmeticOnly) {
      m.cosmeticOnly++;
      if (obs.injected === "material") m.missedFixtureChanges++; // should have been material
      continue; // cosmetic → NO commercial recompute
    }
    // Material change.
    if (result.materialChangeTypes.length > 0 || result.affectedScope !== "none") {
      m.materialChanges++;
      if (obs.injected === "cosmetic") m.falseMaterialChanges++; // wrongly flagged
      const rec = affectedRecompute(s.sourceId);
      m.graphNodesRecomputed += rec.nodes;
      m.leadsRecomputed += rec.leads;
    }
  }
  return m; // no scheduler retained
}
