// M2 — transform the Gulf Evidence Map v0.1 CSV into RequirementPackage JSON
// artifacts and lint them (fail-closed).
//
//   npm run transform:gulf -- [jobId]
//
// Inputs:  gulf-general.source.csv + .data/teams/reverify-gulf-map.json
// Outputs: .data/teams/<jobId>/requirement_package.<buyer>.json (linted)

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { lintArtifact } from "../src/contracts/lint";
import { transformGulfMap } from "../src/contracts/transform/gulfmap";
import type { ReverifyMap } from "../src/contracts/transform/gulfmap";

const CSV_PATH =
  process.env.GULF_MAP_CSV ??
  "/Users/isaiah/tenderready/lib/evidence-maps/gulf-general.source.csv";
const REVERIFY_PATH = process.env.REVERIFY_OUT ?? ".data/teams/reverify-gulf-map.json";

function main(): number {
  const jobId = process.argv[2] ?? "job.gulf_map_v0_1";
  const csv = readFileSync(CSV_PATH, "utf8");
  const reverify = JSON.parse(readFileSync(REVERIFY_PATH, "utf8")) as ReverifyMap;
  const packages = transformGulfMap(csv, reverify, { jobId, defaultResearchedAt: "2026-06-27" });

  const outDir = `.data/teams/${jobId}`;
  mkdirSync(outDir, { recursive: true });
  let failed = false;
  for (const pkg of packages) {
    const result = lintArtifact("requirement_package", pkg);
    const path = `${outDir}/requirement_package.${pkg.buyerId.replace(/^buyer\./, "")}.json`;
    writeFileSync(path, JSON.stringify(pkg, null, 2));
    const gates = pkg.requirements.filter((r) => r.requirementStrength === "mandatory_gate").length;
    const unknownWording = pkg.requirements.filter((r) => r.exactSourceWording === "UNKNOWN").length;
    console.log(
      `${result.ok ? "PASS" : "FAIL"}  ${path}\n` +
        `      requirements=${pkg.requirements.length} gates=${gates} queue=${pkg.humanReviewQueue.length} ` +
        `wording-UNKNOWN=${unknownWording} provenance=${JSON.stringify(pkg.provenanceSummary)}`,
    );
    if (!result.ok) {
      failed = true;
      for (const e of result.errors) console.log(`      [${e.rule}] ${e.path}: ${e.message}`);
    }
  }
  return failed ? 1 : 0;
}

process.exit(main());
