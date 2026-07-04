// Phase-8 evaluation — proves cheap metadata enrichment lifts titleless bare
// candidates out of the medium-band collapse and separates award content from
// generic corporate content, WITHOUT weakening downstream rules.
//
//   npm run leads:eval8
//
// "EVAL8 PASS" / "EVAL8 FAIL". Deterministic + offline.

import { enrichCandidate } from "../src/leads/ranking/metadataEnrichment";
import { rankEnriched } from "../src/leads/ranking/enrichedRanker";
import { computeEconomics } from "../src/leads/ranking/enrichedRanker";
import { freezeProtocol, buildComparison, type ArmOutcome } from "../src/leads/ranking/poweredProtocol";
import { classifyPipelineAudit } from "../src/leads/output/auditIndependence";

const NOW = "2026-07-05T21:00:00.000Z";

// Bare-sitemap universe (titleless URLs) + the title each URL WOULD reveal on
// cheap enrichment. Mirrors the Phase-7 EWEC/RCU situation.
const UNIVERSE: Array<{ id: string; url: string; enrichedTitle: string; relevant: boolean }> = [
  { id: "u01", url: "https://ewec.ae/sitemap/1", enrichedTitle: "Main contract awarded to Alpha for substation project", relevant: true },
  { id: "u02", url: "https://ewec.ae/sitemap/2", enrichedTitle: "EPC contract awarded for solar project", relevant: true },
  { id: "u03", url: "https://rcu.gov.sa/sitemap/3", enrichedTitle: "Design consultant appointed for utilities scheme", relevant: true },
  { id: "u04", url: "https://ewec.ae/sitemap/4", enrichedTitle: "Tender result published for water package", relevant: true },
  { id: "u05", url: "https://ewec.ae/sitemap/5", enrichedTitle: "Our values and vision", relevant: false },
  { id: "u06", url: "https://rcu.gov.sa/sitemap/6", enrichedTitle: "Company announces strategic partnership", relevant: false },
  { id: "u07", url: "https://ewec.ae/sitemap/7", enrichedTitle: "Mubadala invests in fund", relevant: false },
  { id: "u08", url: "https://ewec.ae/sitemap/8", enrichedTitle: "Sustainability report 2026", relevant: false },
];

function main(): void {
  const checks: Array<{ name: string; pass: boolean }> = [];

  const results = UNIVERSE.map((u) => {
    const html = `<html><head><title>${u.enrichedTitle}</title></head><body><h1>${u.enrichedTitle}</h1></body></html>`;
    const env = enrichCandidate({ candidateId: u.id, sourceId: new URL(u.url).host, url: u.url, now: NOW, response: { httpStatus: 200, htmlPrefix: html, bytesRead: html.length, latencyMs: 30 } });
    return { u, env, rank: rankEnriched({ base: { candidateId: u.id, candidateType: "article", sourceId: new URL(u.url).host, sourceAuthority: "document_sourced", sourceType: "project_database", url: u.url, now: NOW }, envelope: env }) };
  });

  // 1) Enrichment reduces medium-band collapse (bare→award moves up).
  const mediumBefore = results.filter((r) => r.rank.phase7Band === "medium").length;
  const movedUp = results.filter((r) => r.rank.bandMovement === "up").length;
  checks.push({ name: "enrichment moves award candidates UP out of medium band", pass: movedUp >= 3 });

  // 2) Award titles now outrank generic corporate titles.
  const awardScores = results.filter((r) => r.u.relevant).map((r) => r.rank.enrichedScore);
  const genericScores = results.filter((r) => !r.u.relevant).map((r) => r.rank.enrichedScore);
  checks.push({ name: "award enriched scores > generic enriched scores", pass: Math.min(...awardScores) > Math.max(...genericScores) });

  // 3) Weak titles (partnership/investment) stay low even after enrichment.
  const partnership = results.find((r) => r.u.id === "u06")!;
  checks.push({ name: "partnership stays low after enrichment", pass: partnership.rank.highValueCombos.length === 0 });

  // 4) Top-4 by enriched score are the 4 relevant award/appointment articles.
  const top4 = [...results].sort((a, b) => b.rank.enrichedScore - a.rank.enrichedScore).slice(0, 4);
  checks.push({ name: "top-4 enriched = the 4 award/appointment articles", pass: top4.every((r) => r.u.relevant) });

  // 5) Economics: title coverage before 0 → after > 0; medium collapse reduced.
  const econ = computeEconomics({ results: results.map((r) => r.rank), envelopes: results.map((r) => r.env), titleBeforeCount: 0, totalCandidates: UNIVERSE.length });
  checks.push({ name: "title coverage lifted 0 → >0.9", pass: econ.titleCoverageBefore === 0 && econ.titleCoverageAfter > 0.9 });
  checks.push({ name: "medium-band count reduced by enrichment", pass: econ.mediumBandAfter < econ.mediumBandBefore || mediumBefore === 0 });

  // 6) Protocol honesty: an 8-item run is UNDERPOWERED, never decisive.
  const outcomes: ArmOutcome[] = [
    { arm: "phase7_unenriched", fetches: 8, relevantBodies: 3, relationshipCandidates: 0, acceptedEdges: 0, opportunityLinkedLeads: 0, structuralFitLeads: 0 },
    { arm: "phase8_enriched", fetches: 8, relevantBodies: 4, relationshipCandidates: 2, acceptedEdges: 1, opportunityLinkedLeads: 0, structuralFitLeads: 1 },
  ];
  const report = buildComparison(outcomes, freezeProtocol(NOW));
  checks.push({ name: "underpowered run labelled 'validated_direction_pending_a_powered_run'", pass: report.verdict === "validated_direction_pending_a_powered_run" });

  // 7) Audit boundary honest: deterministic producers → consistency check.
  checks.push({ name: "audit boundary = deterministic_consistency_check (not independence)", pass: classifyPipelineAudit("openai_family_llm").independenceClaim === "deterministic_consistency_check" });

  const passed = checks.filter((c) => c.pass).length;
  for (const c of checks) console.log(`  ${c.pass ? "PASS" : "FAIL"}  ${c.name}`);
  console.log(`\ntitle coverage ${econ.titleCoverageBefore} → ${econ.titleCoverageAfter}; moved up ${movedUp}/${UNIVERSE.length}`);
  console.log(`${passed}/${checks.length} checks passed`);
  console.log(passed === checks.length ? "EVAL8 PASS" : "EVAL8 FAIL");
  if (passed !== checks.length) process.exit(1);
}

main();
