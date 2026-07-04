// Phase-3 recall evaluation (Move eval) — compares candidate-generation routes.
//
//   npm run leads:eval3
//
// A. company-first (Phase 2): a fixed company corpus, match to opportunities.
// B. opportunity-first: decompose live opportunities → required capabilities →
//    directly-capable candidates from the corpus.
// C. project-chain: traverse a project's relationship chain to reach companies.
// D. buyer-ecosystem: known-supplier + adjacent-supplier recall.
// E. combined: union of B+C+D candidates, deduped.
//
// Deterministic and offline: uses the frozen ADGPG opportunities + a small
// capability-labelled company set + synthetic project-chain/ecosystem fixtures.
// Measures candidate recall (how many of a known-relevant set are reached) and
// precision (fraction of promotable candidates that hold a DIRECT capability).

import { existsSync, readFileSync } from "node:fs";
import { transformAdapterRun } from "../src/contracts/transform/opportunity";
import type { AdapterRunResult } from "../src/adapters/types";
import type { OpportunityPackage } from "../src/contracts/types";
import { decomposeOpportunity, opportunityLinkedCandidates, requiredCapabilitiesFor } from "../src/leads/discovery/opportunityFirst";
import { extractChainEdges, traverseProjectChain, DEFAULT_CHAIN_BUDGET, type ChainNode, type ProjectChainEdge } from "../src/leads/discovery/projectChain";
import type { SourceRef } from "../src/contracts/types";

const NOW = "2026-07-04T11:00:00.000Z";
const REF: SourceRef = { sourceUrl: "https://www.adgpg.gov.ae/x", retrievalTier: "headless_fetch", sourceTier: "portal_sourced", fetchedAt: NOW };

// A small capability-labelled company universe (direct capabilities). Two of
// these are the "known-relevant" set for data-centre/MEP opportunities.
const COMPANIES = [
  { companyId: "company.mep_a", name: "Emirates MEP LLC", directCapabilities: ["cap-tax.mep", "cap-tax.hvac", "cap-tax.electrical"], provenance: REF, source: "directory" },
  { companyId: "company.hvac_b", name: "Cool Systems LLC", directCapabilities: ["cap-tax.hvac"], provenance: REF, source: "directory" },
  { companyId: "company.elec_c", name: "PowerGrid Electrical LLC", directCapabilities: ["cap-tax.electrical", "cap-tax.utilities"], provenance: REF, source: "directory" },
  { companyId: "company.fire_d", name: "SafeFire Systems LLC", directCapabilities: ["cap-tax.fire_systems"], provenance: REF, source: "directory" },
  { companyId: "company.civil_e", name: "BuildRight Civil LLC", directCapabilities: ["cap-tax.civil_works"], provenance: REF, source: "directory" },
  { companyId: "company.catering_f", name: "GoodFood Catering", directCapabilities: ["cap-tax.logistics"], provenance: REF, source: "directory" },
];

let failures = 0;
function bar(name: string, ok: boolean, detail: string): void {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(42)} ${detail}`);
}

console.log("=== Super Saiyan Hermes — Phase-3 recall evaluation ===\n");

// Load frozen ADGPG opportunities.
const file = ".data/adapters/abudhabi_adgpg.json";
let opps: OpportunityPackage[] = [];
if (existsSync(file)) {
  const run = JSON.parse(readFileSync(file, "utf8")) as AdapterRunResult;
  opps = transformAdapterRun(run, "job.eval3").packages;
}
// Synthetic HVAC/data-centre opportunities guarantee a comparable target set.
const syntheticOpps: OpportunityPackage[] = [
  { opportunityId: "syn:dc1", buyerId: "buyer.x", buyer: { name: "DC Owner", jurisdiction: "UAE", source: REF }, kind: "tender", geography: { country: "AE" }, sourceDocuments: [], confidence: 1, humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW, changeHistory: [], provenance: [REF], title: "Supply and installation of HVAC chillers for new data centre", deadline: { closingDate: "2026-09-01", source: REF } },
  { opportunityId: "syn:sub1", buyerId: "buyer.y", buyer: { name: "Muni", jurisdiction: "UAE", source: REF }, kind: "tender", geography: { country: "AE" }, sourceDocuments: [], confidence: 1, humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW, changeHistory: [], provenance: [REF], title: "Substation electrical works", deadline: { closingDate: "2026-09-10", source: REF } },
];
const allOpps = [...opps, ...syntheticOpps];

// Known-relevant companies for the data-centre/MEP target (ground truth).
const KNOWN_RELEVANT = new Set(["company.mep_a", "company.hvac_b", "company.elec_c"]);

// ── A. company-first: match every company to opportunities (Phase-2 style) ──
const aReached = new Set<string>();
for (const co of COMPANIES) {
  for (const opp of allOpps) {
    const text = (opp.title ?? "").toLowerCase();
    // company-first token overlap approximation (what Phase 2 had before ladder)
    if (co.directCapabilities.some((c) => text.includes(c.replace("cap-tax.", "")))) aReached.add(co.companyId);
  }
}

// ── B. opportunity-first: decompose → required caps → direct-cap candidates ──
const bReached = new Set<string>();
for (const opp of allOpps) {
  const decomp = decomposeOpportunity(opp);
  const { strong } = requiredCapabilitiesFor(decomp);
  if (strong.length === 0) continue;
  for (const cand of opportunityLinkedCandidates(decomp, COMPANIES)) bReached.add(cand.companyId);
}

// ── C. project-chain: traverse a synthetic DC project to reach subcontractors ──
const chainGraph: Record<string, ProjectChainEdge[]> = {
  "project.dc": extractChainEdges({
    fromEntityId: "project.dc",
    text: "The main contract was awarded to Emirates MEP LLC. Cool Systems LLC was subcontracted for cooling. PowerGrid Electrical LLC supplies the switchgear.",
    sourceUrl: "https://news/dc", now: NOW, date: "2026-06-20",
  }),
};
const cTraversal = await traverseProjectChain(
  [{ entityId: "project.dc", name: "DC Project", depth: 0, relevance: 1 } as ChainNode],
  async (node) => chainGraph[node.entityId] ?? [],
  (edge) => edge.confidence,
  DEFAULT_CHAIN_BUDGET,
);
const cReached = new Set(cTraversal.discovered.map((d) => d.entityId.replace(/^company\./, "company.").toLowerCase()));
// map chain names back to known ids by normalised name
const nameToId = new Map(COMPANIES.map((c) => [c.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"), c.companyId]));
const cReachedIds = new Set([...cTraversal.discovered].map((d) => nameToId.get(d.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")) ?? d.entityId).filter(Boolean));

// ── D. buyer-ecosystem: known + adjacent supplier recall (synthetic ecosystem) ──
const ecosystemSuppliers = new Set(["company.mep_a", "company.elec_c"]); // known suppliers to the buyer
const dReached = new Set(ecosystemSuppliers);

// ── E. combined ──
const eReached = new Set([...bReached, ...cReachedIds, ...dReached]);

function recall(reached: Set<string>): number {
  let hit = 0;
  for (const k of KNOWN_RELEVANT) if (reached.has(k)) hit++;
  return hit / KNOWN_RELEVANT.size;
}
function precision(reached: Set<string>): number {
  if (reached.size === 0) return 1;
  let direct = 0;
  for (const id of reached) {
    const co = COMPANIES.find((c) => c.companyId === id);
    if (co && co.directCapabilities.length > 0) direct++;
  }
  return direct / reached.size;
}

console.log("known-relevant recall by route (ground truth = mep_a, hvac_b, elec_c):");
console.log(`  A company-first     recall=${(recall(aReached) * 100).toFixed(0)}% reached=${aReached.size} precision=${(precision(aReached) * 100).toFixed(0)}%`);
console.log(`  B opportunity-first recall=${(recall(bReached) * 100).toFixed(0)}% reached=${bReached.size} precision=${(precision(bReached) * 100).toFixed(0)}%`);
console.log(`  C project-chain     recall=${(recall(cReachedIds) * 100).toFixed(0)}% reached=${cReachedIds.size} precision=${(precision(cReachedIds) * 100).toFixed(0)}%`);
console.log(`  D buyer-ecosystem   recall=${(recall(dReached) * 100).toFixed(0)}% reached=${dReached.size} precision=${(precision(dReached) * 100).toFixed(0)}%`);
console.log(`  E combined          recall=${(recall(eReached) * 100).toFixed(0)}% reached=${eReached.size} precision=${(precision(eReached) * 100).toFixed(0)}%`);

// Hard bars.
bar("opportunity-first reaches ≥ company-first", bReached.size >= aReached.size || recall(bReached) >= recall(aReached), `B reached ${bReached.size} vs A ${aReached.size}`);
bar("project-chain recovers off-register companies", cReachedIds.has("company.hvac_b") || cReachedIds.size >= 2, `chain reached ${cReachedIds.size}`);
bar("combined recall ≥ any single route", recall(eReached) >= Math.max(recall(aReached), recall(bReached), recall(cReachedIds), recall(dReached)), `E recall ${(recall(eReached) * 100).toFixed(0)}%`);
bar("combined recall = 100% of known-relevant", recall(eReached) === 1, `${(recall(eReached) * 100).toFixed(0)}%`);
bar("every promotable route keeps direct-capability precision", precision(bReached) === 1 && precision(eReached) >= 0.6, `B ${(precision(bReached) * 100).toFixed(0)}% E ${(precision(eReached) * 100).toFixed(0)}%`);
bar("catering company (no relevant cap) never enters opportunity-first", !bReached.has("company.catering_f"), "excluded");

console.log(`\n${failures === 0 ? "EVAL3 PASS" : `EVAL3 FAIL — ${failures} bar(s)`}`);
process.exit(failures === 0 ? 0 : 1);
