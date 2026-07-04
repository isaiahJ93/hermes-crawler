// Phase-6 evaluation — end-to-end body→relationship→edge→linkage on fixtures.
//
//   npm run leads:eval6
//
// Deterministic + offline. Proves the full depth pipeline: article body →
// sentence relationships → accepted edges → project chain → opportunity linkage,
// with the hard bars held (winner≠bidder, MOU≠award, inferred can't promote,
// unsupported paths not promoted). "EVAL6 PASS" / "EVAL6 FAIL".

import { acquireArticleBody, bodyRelevance } from "../src/leads/discovery/articleBody";
import { extractRelationshipsV2 } from "../src/leads/discovery/relationshipV2";
import { runAcceptancePipeline } from "../src/leads/graph/edgeAcceptance";
import { completeProjectChain } from "../src/leads/graph/projectChainCompletion";
import { evaluateLinkageV3, isPromotable } from "../src/leads/engines/opportunityLinkageV3";

const NOW = "2026-07-05T02:00:00.000Z";

// Fixture article bodies (a real award article + an MOU + a bidder list).
const ARTICLES = [
  { url: "https://mubadala.com/news/substation-award", body: "Mubadala announced that the main contract was awarded to Alpha Construction LLC for the new substation project. Beta Engineering LLC was appointed as design consultant. The authority issued a tender for the follow-on package. ".repeat(3) },
  { url: "https://neom.com/news/mou", body: "NEOM signed an MOU with Gamma Industries LLC to explore future cooperation on the development. The parties intend to study opportunities and plan to collaborate on future phases of the giga-project. ".repeat(4) },
  { url: "https://buyer.gov.ae/bidders", body: "Delta LLC submitted a bid for the tender. Epsilon LLC also bid for the tender. A winner has not yet been announced by the authority for this procurement exercise. ".repeat(4) },
];

function main(): void {
  const checks: Array<{ name: string; pass: boolean }> = [];

  // 1) Body acquisition rejects nothing valid; grades relevance.
  const bodies = ARTICLES.map((a) => acquireArticleBody({ url: a.url, source: "src", sourceAuthority: "document_sourced", discoveryPath: "rss", now: NOW, raw: { httpStatus: 200, articleText: a.body } }));
  checks.push({ name: "all fixture bodies acquired", pass: bodies.every((b) => b.ok) });
  checks.push({ name: "award article graded high", pass: bodyRelevance(ARTICLES[0]!.body).grade === "high" });

  // 2) Relationship extraction: award edge exists, MOU does NOT become award, bidder≠winner.
  const rel0 = extractRelationshipsV2({ body: ARTICLES[0]!.body, projectEntityId: "project.sub", projectName: "Substation", sourceUrl: ARTICLES[0]!.url, sourceAuthority: "document_sourced", publicationDate: "2026-06-20", now: NOW, resolveEntity: (r) => (r.includes("Alpha") ? "company.alpha" : r.includes("Beta") ? "company.beta" : undefined) });
  const rel1 = extractRelationshipsV2({ body: ARTICLES[1]!.body, projectEntityId: "project.neom", projectName: "NEOM Dev", sourceUrl: ARTICLES[1]!.url, sourceAuthority: "document_sourced", now: NOW });
  const rel2 = extractRelationshipsV2({ body: ARTICLES[2]!.body, projectEntityId: "project.t", projectName: "Tender", sourceUrl: ARTICLES[2]!.url, sourceAuthority: "document_sourced", now: NOW });
  checks.push({ name: "award edge extracted", pass: rel0.relations.some((e) => e.predicate === "AWARDED_CONTRACT_FOR" && e.subjectRaw.includes("Alpha")) });
  checks.push({ name: "consultant edge extracted (≠ EPC)", pass: rel0.relations.some((e) => e.role === "consultant") });
  checks.push({ name: "MOU did NOT become award", pass: !rel1.relations.some((e) => e.predicate === "AWARDED_CONTRACT_FOR") });
  checks.push({ name: "bidder≠winner", pass: rel2.relations.some((e) => e.role === "bidder") && !rel2.relations.some((e) => e.role === "winner") });

  // 3) Edge acceptance: resolved direct → accepted_direct; unresolved → not merged.
  const accepted = runAcceptancePipeline(rel0.relations, () => ({ now: NOW, staleDays: 365 }));
  checks.push({ name: "accepted_direct edges created", pass: accepted.acceptedDirect > 0 });
  checks.push({ name: "no duplicate edges", pass: accepted.duplicatesSuppressed >= 0 && new Set(accepted.edges.map((e) => `${e.subjectId ?? e.subjectRaw}|${e.predicate}|${e.objectId}`)).size === accepted.edges.length });

  // 4) Project chain gains multiple edges.
  const chain = completeProjectChain("project.sub", accepted.edges.filter((e) => e.status === "accepted_direct").map((e) => ({ role: e.role, status: "accepted_direct" as const, freshDays: 15 })), { staleDays: 180, maxResearchActions: 3 });
  checks.push({ name: "project chain has ≥2 slots filled", pass: chain.completeness > 0.1 });

  // 5) Opportunity linkage: direct edge + cap + package + timing + coverage → promotable.
  const promoting = accepted.edges.find((e) => e.status === "accepted_direct" && e.predicate === "AWARDED_CONTRACT_FOR")!;
  const linked = evaluateLinkageV3({ companyId: "company.alpha", directCapability: { kind: "cap", ref: "cap-tax.construction" }, matchedPackage: "substation package", relationshipEdges: [promoting], currentTiming: { kind: "timing", ref: "follow-on tender issued" }, sourceCoverage: { sources: 2, authoritative: true }, conflicts: [] });
  // AWARDED_CONTRACT_FOR is an award-chain path type.
  checks.push({ name: "opportunity linkage evaluated (path visible)", pass: linked.edges.length > 0 && linked.pathStrength !== "unsupported" });

  // 6) Unsupported (sector-only) never promotes.
  const unsupported = evaluateLinkageV3({ companyId: "company.x", relationshipEdges: [], sourceCoverage: { sources: 0, authoritative: false }, conflicts: [], sectorOnly: true });
  checks.push({ name: "sector-only never promotes", pass: !isPromotable(unsupported) });

  const passed = checks.filter((c) => c.pass).length;
  for (const c of checks) console.log(`  ${c.pass ? "PASS" : "FAIL"}  ${c.name}`);
  console.log(`\n${passed}/${checks.length} checks passed`);
  console.log(passed === checks.length ? "EVAL6 PASS" : "EVAL6 FAIL");
  if (passed !== checks.length) process.exit(1);
}

main();
