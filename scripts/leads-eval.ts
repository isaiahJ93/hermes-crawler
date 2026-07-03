// Frozen lead-intelligence evaluation harness (Phase 17).
//
//   npm run leads:eval
//
// Compares (spec):
//   A. shallow generic decomposition (baseline)
//   B. compiled research plan (planner, no adaptive modes counted)
//   C. full Super Saiyan pipeline structure (planner + modes + engines)
// and scores the seed gold corpora (bench/leads/gold.ts). Offline and
// deterministic; discovery recall runs on the frozen adapter fixtures.

import { existsSync, readFileSync } from "node:fs";
import {
  ABSENCE_AS_FACT, DISCOVERY_FIXTURES, ENTITY_RESOLUTION_CASES, GAP_PHRASING_CASES,
  GOLD_VERSION, TRIGGER_CASES,
} from "../bench/leads/gold";
import { resolveCompanies, type CompanyKeys } from "../src/intel/company/resolve";
import { activeTriggers, triggersFromEvents } from "../src/leads/engines/triggers";
import { compileResearchPlan } from "../src/leads/plan/compiler";
import { evaluatePlan, shallowBaselinePlan } from "../src/leads/plan/evals";
import { seedSources } from "../src/leads/registry/seed";
import { transformAdapterRun } from "../src/contracts/transform/opportunity";
import { lintArtifact } from "../src/contracts/lint";
import type { AdapterRunResult } from "../src/adapters/types";

let failures = 0;
function bar(name: string, ok: boolean, detail: string): void {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(46)} ${detail}`);
}

console.log(`=== Super Saiyan Hermes — frozen evaluation (${GOLD_VERSION}) ===\n`);

// ── Planner A/B/C ─────────────────────────────────────────────────────────────
const objective = "Find high-value Saudi and UAE contractors likely to need Vaultry for data-centre opportunities.";
const registry = seedSources();
const A = evaluatePlan(shallowBaselinePlan("m.eval", objective));
const B = evaluatePlan(compileResearchPlan({ missionId: "m.eval", objective, depth: "standard" }, registry));
const C = evaluatePlan(compileResearchPlan({ missionId: "m.eval", objective, depth: "exhaustive" }, registry));
console.log("planner comparison (A=shallow baseline, B=compiled standard, C=full exhaustive):");
console.log(`  tasks           A=${A.taskCount}  B=${B.taskCount}  C=${C.taskCount}`);
console.log(`  sourceDiversity A=${A.sourceDiversity}  B=${B.sourceDiversity}  C=${C.sourceDiversity}`);
console.log(`  relationshipCov A=${A.relationshipCoverage}  B=${B.relationshipCoverage}  C=${C.relationshipCoverage}`);
console.log(`  leadDimensions  A=${A.leadDimensionCoverage}  B=${B.leadDimensionCoverage}  C=${C.leadDimensionCoverage}`);
console.log(`  dupTasks        A=${A.duplicatedTaskCount}  B=${B.duplicatedTaskCount}  C=${C.duplicatedTaskCount}`);
bar("planner beats shallow baseline", B.sourceDiversity > A.sourceDiversity && B.leadDimensionCoverage > A.leadDimensionCoverage && B.duplicatedTaskCount === 0, `B>A on diversity+dimensions, 0 dup`);
bar("exhaustive adds coverage over standard", C.taskCount >= B.taskCount && C.opportunityAngleCoverage >= B.opportunityAngleCoverage, `C tasks ${C.taskCount} ≥ B ${B.taskCount}`);

// ── Discovery recall on frozen fixtures ──────────────────────────────────────
for (const f of DISCOVERY_FIXTURES) {
  if (!existsSync(f.file)) {
    bar(`discovery ${f.file}`, false, "fixture missing");
    continue;
  }
  const run = JSON.parse(readFileSync(f.file, "utf8")) as AdapterRunResult;
  const { packages } = transformAdapterRun(run, "job.eval");
  const clean = packages.filter((p) => lintArtifact("opportunity_package", p).ok).length;
  bar(
    `discovery recall ${run.source}`,
    packages.length === run.records.length && packages.length >= f.minRecords && clean === packages.length,
    `${clean}/${run.records.length} records → lint-clean packages (${f.note})`,
  );
}

// ── Entity resolution gold ────────────────────────────────────────────────────
let erPass = 0;
for (const c of ENTITY_RESOLUTION_CASES) {
  const keys: CompanyKeys[] = [
    { id: "a", ...c.a },
    { id: "b", ...c.b },
  ];
  const groups = resolveCompanies(keys);
  const merged = groups.some((g) => g.memberIds.length === 2);
  const ok = (c.expect === "merge") === merged;
  if (ok) erPass++;
  else console.log(`  er-mismatch ${c.id}: expected ${c.expect}, got ${merged ? "merge" : "no_merge"} (${c.why})`);
}
bar("entity resolution gold", erPass === ENTITY_RESOLUTION_CASES.length, `${erPass}/${ENTITY_RESOLUTION_CASES.length} cases (company identity precision proxy)`);

// ── Trigger gold ──────────────────────────────────────────────────────────────
let trPass = 0;
for (const c of TRIGGER_CASES) {
  const triggers = triggersFromEvents(
    [{ event: c.event, entityId: c.eventEntity, provenance: { sourceUrl: "https://example-news.test/a", retrievalTier: "headless_fetch", sourceTier: "inferred_from_similar", fetchedAt: c.expectActiveAt } }],
    c.expectActiveAt,
  );
  const produced = triggers[0]?.triggerType;
  const active = activeTriggers(triggers, c.expectActiveAt).length > 0;
  const ok = produced === c.expectTriggerType && (c.expectTriggerType === undefined || active === c.expectActive);
  if (ok) trPass++;
  else console.log(`  tr-mismatch ${c.id}: type=${produced ?? "none"} active=${active} (expected ${c.expectTriggerType ?? "none"}/${c.expectActive})`);
}
bar("trigger detection + decay gold", trPass === TRIGGER_CASES.length, `${trPass}/${TRIGGER_CASES.length} cases (freshness discipline)`);

// ── Gap phrasing gold ─────────────────────────────────────────────────────────
let gpPass = 0;
for (const c of GAP_PHRASING_CASES) {
  const flagged = ABSENCE_AS_FACT.test(c.statement);
  const ok = flagged !== c.acceptable;
  if (ok) gpPass++;
  else console.log(`  gp-mismatch ${c.id}: "${c.statement}"`);
}
bar("evidence-gap phrasing gold", gpPass === GAP_PHRASING_CASES.length, `${gpPass}/${GAP_PHRASING_CASES.length} absence-vs-not-found cases`);

// ── Success-bar ledger (what is measurable now vs deferred) ──────────────────
console.log(`\nsuccess-bar ledger:`);
console.log(`  measurable now : provenance-on-material-findings (lint), fabricated-fields=0 (lint+gold), unsupported-angle=0 (validation), gap phrasing, entity precision (seed), discovery recall (frozen fixtures), dup-task=0`);
console.log(`  needs live corpora (deferred, operator-assisted): company identity ≥98% at scale, public contact ≥98%, lead recall/precision vs human-ratified sets, operator-hours-per-accepted-lead comparison`);

console.log(`\n${failures === 0 ? "EVAL PASS" : `EVAL FAIL — ${failures} bar(s) failed`}`);
process.exit(failures === 0 ? 0 : 1);
