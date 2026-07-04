// Phase-8.1 evaluation — proves the DISTINCTNESS + POWER-GATE machinery that
// fixes the three Phase-8 execution problems (wrong universe, non-distinct
// pilots, underpowered run mislabelled).
//
//   npm run leads:eval8_1
//
// "EVAL8_1 PASS" / "EVAL8_1 FAIL". Deterministic + offline.

import { qualifyUniverse, isWholeSiteSitemap } from "../src/leads/ranking/newsIndexRecovery";
import { allocateArms, type AllocationCandidate } from "../src/leads/ranking/armAllocation";
import { computePowerVerdict } from "../src/leads/ranking/powerGate";
import { assertDocumentPilotDistinct, assertPilotsDistinct, freezeDocumentUniverse } from "../src/leads/ranking/distinctExecution";

const NOW = "2026-07-06T00:00:00.000Z";

function main(): void {
  const checks: Array<{ name: string; pass: boolean }> = [];

  // 1) Whole-site sitemaps are excluded; news routes preferred.
  checks.push({ name: "whole-site sitemap flagged for exclusion", pass: isWholeSiteSitemap("https://ewec.ae/sitemap.xml") && !isWholeSiteSitemap("https://ewec.ae/news-sitemap.xml") });

  // 2) A corporate-heavy universe fails qualification; a commercial one passes.
  const corporate = qualifyUniverse("r", "s", [{ title: "Who we are", url: "u1" }, { title: "Values", url: "u2" }, { title: "Vision", url: "u3" }, { title: "Careers", url: "u4" }, { title: "Sustainability", url: "u5" }]);
  const commercial = qualifyUniverse("r", "s", [{ title: "Contract awarded to Alpha", url: "u1", publishedAt: "2026-06-01" }, { title: "EPC contract awarded", url: "u2", publishedAt: "2026-06-02" }, { title: "Tender result", url: "u3", publishedAt: "2026-06-03" }, { title: "Consultant appointed", url: "u4", publishedAt: "2026-06-04" }, { title: "Our values", url: "u5", publishedAt: "2026-06-05" }]);
  checks.push({ name: "corporate universe fails qualification", pass: !corporate.qualifiedForPoweredRun });
  checks.push({ name: "commercial universe passes qualification", pass: commercial.qualifiedForPoweredRun });

  // 3) Arm allocation has ZERO cross-arm overlap (Phase-8 fix).
  const candidates: AllocationCandidate[] = Array.from({ length: 60 }, (_, i) => ({ candidateId: `c${i}`, sourceId: `s${i % 3}`, phase6Order: i, phase7Score: 100 - i, enrichedScore: (i * 7) % 100, enrichedProfileScore: (i * 13) % 100 }));
  const alloc = allocateArms(candidates, 10);
  checks.push({ name: "5 distinct arms with ZERO item overlap", pass: alloc.valid && alloc.overlapRate === 0 });

  // 4) Document pilot distinctness enforced (fails if it ran the article path).
  const goodDoc = assertDocumentPilotDistinct({ pilotMode: "document_yield", executionId: "e.doc", artifactSchema: "doc", documentCandidateCount: 20, documentFetchJobs: 15, documentExtractionJobs: 15, articleEnrichmentJobs: 0, ledgerId: "l" });
  const badDoc = assertDocumentPilotDistinct({ pilotMode: "document_yield", executionId: "e.doc", artifactSchema: "doc", documentCandidateCount: 0, documentFetchJobs: 0, documentExtractionJobs: 0, articleEnrichmentJobs: 60, ledgerId: "l" });
  checks.push({ name: "document pilot distinctness: good passes, article-path fails", pass: goodDoc.ok && !badDoc.ok });

  // 5) Identical pilot artifacts are rejected (Phase-8 bug).
  checks.push({ name: "byte-identical pilot artifacts rejected", pass: !assertPilotsDistinct({ executionId: "e1", artifactHash: "h", schema: "s" }, { executionId: "e1", artifactHash: "h", schema: "s" }).ok });

  // 6) Power gate: an underpowered run can NEVER be decisive.
  const underpowered = computePowerVerdict({ articleFetchesPerArm: { A: 11, B: 11, C: 11, D: 11, E: 11 }, documentsPerArm: {}, minArticleFetchesPerArm: 100, minDocumentsPerArm: 50, requiredArticleArms: ["A", "B", "C", "D", "E"], requiredDocumentArms: [], armOverlapCount: 0, availableArticleUniverse: 40, availableDocumentUniverse: 0, protocolDeviations: [] });
  checks.push({ name: "underpowered run: decisive claim NOT allowed", pass: underpowered.decisiveClaimAllowed === false && underpowered.verdict === "underpowered_source_limited" });
  const powered = computePowerVerdict({ articleFetchesPerArm: { A: 120, B: 120, C: 120, D: 120, E: 120 }, documentsPerArm: { F: 60 }, minArticleFetchesPerArm: 100, minDocumentsPerArm: 50, requiredArticleArms: ["A", "B", "C", "D", "E"], requiredDocumentArms: ["F"], armOverlapCount: 0, availableArticleUniverse: 1000, availableDocumentUniverse: 200, protocolDeviations: [] });
  checks.push({ name: "adequately-powered run: decisive claim allowed", pass: powered.verdict === "adequately_powered" && powered.decisiveClaimAllowed });

  // 7) Source-limited document universe reported honestly.
  const docU = freezeDocumentUniverse([{ sourceId: "s", url: "https://x/a.pdf", anchorText: "Award", sourceAuthority: "portal_sourced" }], NOW);
  checks.push({ name: "source-limited document universe reported honestly", pass: docU.sourceLimited && docU.note.includes("source-limited") });

  const passed = checks.filter((c) => c.pass).length;
  for (const c of checks) console.log(`  ${c.pass ? "PASS" : "FAIL"}  ${c.name}`);
  console.log(`\n${passed}/${checks.length} checks passed`);
  console.log(passed === checks.length ? "EVAL8_1 PASS" : "EVAL8_1 FAIL");
  if (passed !== checks.length) process.exit(1);
}

main();
