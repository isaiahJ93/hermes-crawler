// M2 — transform an AdapterRunResult JSON into OpportunityPackage / bundle /
// CoverageReport artifacts and lint them (fail-closed).
//
//   npm run transform:adapter -- .data/adapters/abudhabi_adgpg.json [jobId]

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { lintArtifact } from "../src/contracts/lint";
import { transformAdapterRun } from "../src/contracts/transform/opportunity";
import type { AdapterRunResult } from "../src/adapters/types";

function main(): number {
  const file = process.argv[2];
  if (!file) {
    console.error("usage: transform-adapter <adapter-run.json> [jobId]");
    return 2;
  }
  const run = JSON.parse(readFileSync(file, "utf8")) as AdapterRunResult;
  const jobId = process.argv[3] ?? `job.${run.source}`;
  const { packages, bundles, coverage } = transformAdapterRun(run, jobId);

  const outDir = `.data/teams/${jobId}`;
  mkdirSync(outDir, { recursive: true });

  let failures = 0;
  for (const pkg of packages) {
    const result = lintArtifact("opportunity_package", pkg);
    if (!result.ok) {
      failures++;
      console.log(`FAIL  ${pkg.opportunityId}`);
      for (const e of result.errors) console.log(`      [${e.rule}] ${e.path}: ${e.message}`);
    }
  }
  for (const bundle of bundles) {
    const result = lintArtifact("source_document_bundle", bundle);
    if (!result.ok) {
      failures++;
      console.log(`FAIL  ${bundle.bundleId}`);
      for (const e of result.errors) console.log(`      [${e.rule}] ${e.path}: ${e.message}`);
    }
  }
  const coverageResult = lintArtifact("coverage_report", coverage);
  if (!coverageResult.ok) {
    failures++;
    for (const e of coverageResult.errors) console.log(`      [${e.rule}] ${e.path}: ${e.message}`);
  }

  writeFileSync(`${outDir}/opportunity_package.${run.source}.json`, JSON.stringify(packages, null, 2));
  writeFileSync(`${outDir}/source_document_bundle.${run.source}.json`, JSON.stringify(bundles, null, 2));
  writeFileSync(`${outDir}/coverage_report.${run.source}.json`, JSON.stringify(coverage, null, 2));

  console.log(
    `${failures === 0 ? "PASS" : "FAIL"}  ${run.source}: ${packages.length} opportunity packages, ` +
      `${bundles.length} bundles, coverage ${coverageResult.ok ? "ok" : "FAIL"}, ${failures} lint failure(s) → ${outDir}/`,
  );
  return failures === 0 ? 0 : 1;
}

process.exit(main());
