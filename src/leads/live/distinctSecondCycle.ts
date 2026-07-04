// Phase-6 Move 10 — distinct live monitoring second cycle.
//
// Extends the Phase-5 second-cycle engine with transport-level blocked/
// unreachable classification and trigger creation/expiry, and enforces that the
// run is a GENUINELY DISTINCT second fetch (not a replay of a prior pilot's
// output). Leaves NO scheduler active.

import { detectChange, type MonitorSnapshot, type MonitorCheck, type MaterialChangeType } from "./monitoring";

export type CycleClass = "unchanged" | "cosmetic" | "material" | "blocked" | "unreachable";

export interface DistinctObservation {
  sourceId: string;
  url: string;
  // A distinct live fetch carries its own fetch identity + transport metadata.
  fetchId: string;
  transport: { httpStatus?: number; etag?: string; lastModified?: string; botChallenge?: boolean };
  check?: MonitorCheck;
  injected?: "cosmetic" | "material";
}

export interface TriggerDelta { created: string[]; expired: string[]; }

export interface DistinctCycleResult {
  sourceId: string;
  cycleClass: CycleClass;
  materialChangeTypes: MaterialChangeType[];
  distinctFromBaseline: boolean; // fetchId differs from the baseline's
  recomputed: { nodes: number; leads: number };
  triggers: TriggerDelta;
}

export interface DistinctCycleMetrics {
  sourcesChecked: number;
  unchanged: number;
  cosmetic: number;
  material: number;
  blocked: number;
  unreachable: number;
  falseMaterial: number;
  missedFixtures: number;
  nodesRecomputed: number;
  leadsRecomputed: number;
  triggersCreated: number;
  triggersExpired: number;
  allDistinct: boolean; // every observation was a distinct second fetch
  results: DistinctCycleResult[];
}

// Material change types that create/expire a company/project timing trigger.
const TRIGGER_ON: MaterialChangeType[] = ["award", "new_tender", "registration_opening", "prequalification_opening", "consultant_appointment", "epc_appointment"];
const EXPIRE_ON: MaterialChangeType[] = ["cancellation", "deadline_change"];

/** Run a distinct second cycle. Each source must present a fetchId different
 *  from its baseline snapshot's fetchId — otherwise the observation is a replay
 *  and `distinctFromBaseline` is false (surfaced in metrics.allDistinct). */
export function runDistinctSecondCycle(
  sources: Array<{ sourceId: string; url: string; baseline: MonitorSnapshot; baselineFetchId: string }>,
  observe: (s: { sourceId: string; url: string }) => DistinctObservation,
  now: string,
  recomputeFor: (sourceId: string) => { nodes: number; leads: number },
): DistinctCycleMetrics {
  const results: DistinctCycleResult[] = [];
  const m: DistinctCycleMetrics = {
    sourcesChecked: 0, unchanged: 0, cosmetic: 0, material: 0, blocked: 0, unreachable: 0,
    falseMaterial: 0, missedFixtures: 0, nodesRecomputed: 0, leadsRecomputed: 0,
    triggersCreated: 0, triggersExpired: 0, allDistinct: true, results,
  };

  for (const s of sources) {
    m.sourcesChecked++;
    const obs = observe(s);
    const distinct = obs.fetchId !== s.baselineFetchId;
    if (!distinct) m.allDistinct = false;

    // Transport-level classification first.
    if (obs.transport.botChallenge) { push("blocked"); continue; }
    if (!obs.transport.httpStatus || obs.transport.httpStatus >= 400) { push("unreachable"); continue; }

    const change = detectChange(s.baseline, { ...obs.check, etag: obs.transport.etag, lastModified: obs.transport.lastModified }, now, s.sourceId, s.url);
    if (!change.changed) { push("unchanged"); continue; }
    if (change.cosmeticOnly) {
      if (obs.injected === "material") m.missedFixtures++;
      push("cosmetic"); continue;
    }
    // Material.
    if (obs.injected === "cosmetic") m.falseMaterial++;
    const rec = recomputeFor(s.sourceId);
    const created = change.materialChangeTypes.filter((t) => TRIGGER_ON.includes(t)).map((t) => `${s.sourceId}:${t}`);
    const expired = change.materialChangeTypes.filter((t) => EXPIRE_ON.includes(t)).map((t) => `${s.sourceId}:${t}`);
    m.nodesRecomputed += rec.nodes; m.leadsRecomputed += rec.leads;
    m.triggersCreated += created.length; m.triggersExpired += expired.length;
    results.push({ sourceId: s.sourceId, cycleClass: "material", materialChangeTypes: change.materialChangeTypes, distinctFromBaseline: distinct, recomputed: rec, triggers: { created, expired } });
    m.material++;

    function push(cls: CycleClass): void {
      if (cls === "unchanged") m.unchanged++; else if (cls === "cosmetic") m.cosmetic++; else if (cls === "blocked") m.blocked++; else if (cls === "unreachable") m.unreachable++;
      results.push({ sourceId: s.sourceId, cycleClass: cls, materialChangeTypes: [], distinctFromBaseline: distinct, recomputed: { nodes: 0, leads: 0 }, triggers: { created: [], expired: [] } });
    }
  }
  return m; // no scheduler retained
}
