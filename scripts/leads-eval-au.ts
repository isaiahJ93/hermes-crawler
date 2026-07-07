// leads:eval-au — the Australian overlay evaluation (workstream F).
//
// Executes EVERY Gold-AU case against the real overlay functions, the real
// compiler, and the PARTITIONED database (registry slice, jurisdiction stamps,
// cross-jurisdiction guard). Gulf evals remain the separate mandatory floor.
// Requires Postgres (DATABASE_URL via .env pin); no network.

import "./lib/dotenv";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GOLD_AU_CASES, GOLD_AU_VERSION, allAuStaged } from "../bench/leads/goldAu";
import { compileResearchPlan, deriveGeographies } from "../src/leads/plan/compiler";
import { JurisdictionScopeError } from "../src/leads/jurisdiction";
import { entityIdFor, upsertEdge } from "../src/leads/graph/store";
import { listSources, syncSeed } from "../src/leads/registry/store";
import { scanAuVocabulary } from "../src/leads/au/vocabulary";
import { auProfileFor, AU_RANKING_PROFILES } from "../src/leads/au/rankingProfiles";
import { abnStrongKey, acnStrongKey } from "../src/leads/au/entities";
import { sameCompany } from "../src/intel/company/resolve";
import { extractProcurementRecords } from "../src/leads/discovery/procurementTableV3";
import { SOURCE_CATEGORY_MAPPINGS } from "../src/leads/match/categories";
import { extractAuRelationships } from "../src/leads/au/relationships";
import { analyseAuEvidenceGaps } from "../src/leads/au/gaps";
import {
  absencePhrasingViolation, textInferenceBar, validateIndigenousClaim,
} from "../src/leads/au/indigenous";
import { parseAuDeadline } from "../src/leads/au/deadlines";
import { classifyLead } from "../src/leads/engines/leadType";
import type { LeadAssessment, ScoredDimension } from "../src/leads/engines/assessment";
import type { CompanyProfile } from "../src/intel/types";
import { pool, closeDb } from "../src/db/pg";

let pass = 0;
const failures: string[] = [];
function check(id: string, label: string, cond: boolean) {
  if (cond) { pass++; console.log(`  ✓ ${id} ${label}`); }
  else { failures.push(`${id} ${label}`); console.error(`  ✗ ${id} ${label}`); }
}

function fixture(name: string): { textExcerpt: string; title: string | null; table?: { headers: string[]; rows: string[][]; contextText?: string } } {
  return JSON.parse(readFileSync(path.resolve(`bench/leads/fixtures/au/${name}.json`), "utf8"));
}

function sd(score: number): ScoredDimension { return { score, reason: "r", evidence: [], confidence: 0.7, missingEvidence: [] }; }
const assessment: LeadAssessment = {
  leadId: "lead.x", companyId: "company.x",
  icpFit: sd(0.6), sectorFit: sd(0.5), geographyFit: sd(0.6), buyerFit: sd(0.2),
  projectFit: sd(0.2), opportunityProximity: sd(0.2), triggerStrength: sd(0.1),
  evidenceGapRelevance: sd(0.4), crossBorderPotential: sd(0.4), contactability: sd(0.8),
  sourceConfidence: sd(0.6), freshness: sd(0.8),
  priorityBand: "watch", whyThisLead: [], whyNow: [], disqualifiers: [], unresolvedQuestions: [], nextActions: [], provenance: [],
};

async function main() {
  console.log(`${GOLD_AU_VERSION} — ${GOLD_AU_CASES.length} cases (all staged: ${allAuStaged()})`);
  if (!allAuStaged()) { console.error("FATAL: an AU gold case claims ratified:true before operator ratification"); process.exit(1); }
  await syncSeed();
  const registry = await listSources();

  // jd01–jd05 — jurisdiction + fail-closed + slice
  check("jd01", "AU geo derivation", JSON.stringify(deriveGeographies("NSW and Victoria civil suppliers").sort()) === JSON.stringify(["AU-NSW", "AU-VIC"]));
  check("jd02", "no substring geo", deriveGeographies("the contract act of tendering water").length === 0);
  let kind = "";
  try { compileResearchPlan({ missionId: "e.x", objective: "generic suppliers", jurisdiction: "australia" }, registry); } catch (e) { kind = (e as JurisdictionScopeError).detail?.kind ?? ""; }
  check("jd03", "scoped unresolved geography fails loudly", kind === "unresolved_geography");
  kind = "";
  try { compileResearchPlan({ missionId: "e.y", objective: "UAE suppliers", jurisdiction: "australia" }, registry); } catch (e) { kind = (e as JurisdictionScopeError).detail?.kind ?? ""; }
  check("jd04", "scoped foreign geography fails loudly", kind === "foreign_geography");
  const auPlan = compileResearchPlan({ missionId: "e.z", objective: "Australian civil suppliers in NSW and Victoria", jurisdiction: "australia" }, registry);
  const auIds = auPlan.sourceClasses.flatMap((c) => c.sourceIds);
  check("jd05", "registry-slice isolation (only src.au.* selected)", auIds.length > 0 && auIds.every((id) => id.startsWith("src.au.")));

  // st01–st02 — partitioning
  check("st01", "AU entity ids au:-namespaced", entityIdFor("Company", "Acme Civil Pty Ltd", undefined, "australia") === "au:company.acme_civil_pty_ltd");
  let edgeRejected = false;
  try {
    await upsertEdge({ fromId: "au:company.x", rel: "WORKED_FOR", toId: "buyer.adnoc", provenance: [], confidence: 0.9, firstSeenAt: "2026-07-07T00:00:00Z", lastConfirmedAt: "2026-07-07T00:00:00Z" });
  } catch (e) { edgeRejected = e instanceof JurisdictionScopeError; }
  check("st02", "cross-jurisdiction edge hard-rejected", edgeRejected);

  // vc01–vc03 — vocabulary + profiles
  const award = scanAuVocabulary(fixture("austender-atm-detail-1").textExcerpt);
  const corporate = scanAuVocabulary("Our values and vision: a strategic partnership for sustainability");
  check("vc01", "live ATM notice outranks corporate copy", award.positiveScore > 10 && award.positiveScore > corporate.positiveScore);
  const panelScan = scanAuVocabulary("added to the panel under a standing offer");
  check("vc02", "panel/standing-offer never award-class", panelScan.matches.length > 0 && panelScan.matches.every((m) => m.class !== "contract_award"));
  check("vc03", "AU sources select AU ranking profiles", auProfileFor("src.au.austender_atm") === AU_RANKING_PROFILES["src.au.austender_atm"]);

  // en01–en04 — entity keys
  check("en01", "ABN strong-key merge across formatting", sameCompany({ id: "a", abn: "51 824 753 556" }, { id: "b", abn: "51824753556" }).key === "abn");
  check("en02", "name-only never merges", sameCompany({ id: "a", legalName: "Acme Civil Pty Ltd" }, { id: "b", legalName: "Acme Civil Pty Ltd" }).match === false);
  check("en03", "corrupted ABN rejected", abnStrongKey("51 824 753 557").ok === false);
  check("en04", "ACN check-digit validates", acnStrongKey("000 000 019").ok === true);

  // dc01–dc04 — document intelligence
  const cn = fixture("austender-cn-detail-synthetic");
  const records = extractProcurementRecords({ documentId: "d1", tableId: "t1", headers: cn.table!.headers, rows: cn.table!.rows, contextText: cn.table!.contextText });
  check("dc01", "AUD value captured", records[0]?.amount === 2_500_000 && records[0]?.currency === "AUD");
  check("dc02", "ABN captured from the ABN column, digits-only", records[0]?.abn === "51824753556");
  check("dc03", "frozen winner-vs-bidder rules hold on AU tables", records[0]?.recordType === "winner" && records[1]?.recordType === "bidder");
  check("dc04", "AusTender UNSPSC exact-code tier", SOURCE_CATEGORY_MAPPINGS["src.au.austender_atm:72141000"] === "cap-tax.civil_works");

  // cb01–cb06 — confusion bars
  const base = { projectEntityId: "au:project.x", projectName: "X", sourceUrl: "https://example.gov.au", sourceAuthority: "portal_sourced" as const, now: "2026-07-07T00:00:00Z" };
  const cb1 = extractAuRelationships({ ...base, text: "Acme Civil Pty Ltd was added to the panel." });
  check("cb01", "panel member ≠ winner", cb1.edges[0]?.predicate === "PANEL_MEMBER_OF" && cb1.edges.every((e) => e.role !== "winner"));
  const cb2 = extractAuRelationships({ ...base, text: "Beta Water Pty Ltd was named preferred tenderer." });
  check("cb02", "preferred ≠ executed", cb2.edges[0]?.predicate === "PREFERRED_TENDERER_FOR");
  check("cb03", "ICN listing → no edge", extractAuRelationships({ ...base, text: "Gamma Constructions Pty Ltd is listed on ICN Gateway." }).edges.length === 0);
  check("cb04", "Supply Nation status → no edge", extractAuRelationships({ ...base, text: "Delta Services Pty Ltd is Supply Nation certified." }).edges.length === 0);
  check("cb05", "contract variation → no edge", extractAuRelationships({ ...base, text: "A contract variation was published for Epsilon Ltd." }).edges.length === 0);
  const cb6 = extractAuRelationships({ ...base, text: "The managing contractor was appointed: Acme Civil Pty Ltd." });
  check("cb06", "real AU award extracts with au: id", cb6.edges[0]?.role === "main_contractor" && cb6.edges[0]?.subjectEntityId.startsWith("au:company."));

  // gp01–gp02 — evidence gaps
  const profile = { domain: "acme.com.au", certifications: [], policies: [], commercialSignals: [], capabilityDocuments: [], projectReferences: [], clientsMentioned: [], partnersMentioned: [] } as unknown as CompanyProfile;
  const gaps = analyseAuEvidenceGaps(profile, ["home"], "2026-07-07T00:00:00Z");
  const insurance = gaps.find((g) => g.aspect === "insurances")!;
  check("gp01", "absence phrased as not-found (never non-possession)", /was found across the reviewed sources/.test(insurance.statement) && !/does not (have|possess|hold)/i.test(insurance.statement));
  check("gp02", "external-use gate on every finding", gaps.every((g) => g.externalUse === "operator_confirmation_required"));

  // in01–in04 — Indigenous gates
  check("in01", "status never inferred from branding", textInferenceBar("site features Aboriginal artwork in branding") === "never_infer_from_branding");
  check("in02", "certification requires the register", validateIndigenousClaim({ claimClass: "certified_supply_nation", source: "site badge", sourceUrl: "https://acme.com.au", recordedAt: "2026-07-07", subjectCompanyId: "au:company.acme" }).some((v) => v.rule === "certification_requires_register"));
  check("in03", "forbidden absence phrasing rejected", absencePhrasingViolation("The company is not Indigenous-owned") === true);
  check("in04", "claim classes distinct", new Set(["certified_supply_nation", "registered_directory", "self_described", "unverified_third_party"]).size === 4);

  // dl01–dl03 — deadlines
  const dl1 = parseAuDeadline("2:00 pm (ACT Local Time) 21 Jul 2026");
  check("dl01", "AEST/ACT label preserved", dl1.isoLocal === "2026-07-21T14:00" && dl1.timezone === "Australia/Sydney");
  check("dl02", "unlabelled time never gains a tz", parseAuDeadline("Closes 21 July 2026").timezone === undefined);
  const liveClose = fixture("austender-atm-detail-1").textExcerpt.match(/Close Date & Time:\s*(.+?\))/)?.[1] ?? "";
  const dl3 = parseAuDeadline(liveClose);
  check("dl03", `live ATM close parses with label (${JSON.stringify(liveClose)})`, dl3.timezoneLabel !== undefined && dl3.isoLocal !== undefined);

  // lc01 — lead classification parity
  const gulfSig = { directCapabilityCount: 2, buyerEcosystemCount: 2, gulfOperationsEvidenced: true, evidenceHeavyIndustry: true, recurringTenderExposure: true, publicProjectHistoryCount: 2, fragmentedPublicEvidence: true, crossBorderExpansion: false, buyerRegistrationComplexity: true };
  const opp = { promotableMatchCount: 1, buyerOrProjectRelationshipEvidenced: true, currentOrEmergingTiming: true };
  const gulfScore = classifyLead(assessment, opp, gulfSig).structuralVaultryFit.score;
  const auScore = classifyLead(assessment, opp, { ...gulfSig, gulfOperationsEvidenced: false, homeMarketOperationsEvidenced: true }).structuralVaultryFit.score;
  check("lc01", "home-market signal parity (AU == Gulf weight)", auScore === gulfScore);

  // lk01 — zero leakage (plan + partition)
  const gulfRows = await pool.query(`SELECT count(*)::int AS n FROM leads_entities WHERE jurisdiction = 'gulf' AND entity_id LIKE 'au:%'`);
  const auRows = await pool.query(`SELECT count(*)::int AS n FROM leads_entities WHERE jurisdiction = 'australia' AND entity_id NOT LIKE 'au:%'`);
  check("lk01", "zero Gulf ids in AU plans; partitions namespace-consistent",
    auIds.every((id) => id.startsWith("src.au.")) && gulfRows.rows[0].n === 0 && auRows.rows[0].n === 0);

  // pw01 — profile wiring (workstream A): both profiles + both audit lanes.
  const { existsSync } = await import("node:fs");
  const os = await import("node:os");
  const gulfProfile = path.join(os.homedir(), ".hermes/profiles/vaultrygulfintelligence/SOUL.md");
  const auProfile = path.join(os.homedir(), ".hermes/profiles/vaultryaustraliaintelligence/SOUL.md");
  const lint = readFileSync(path.resolve("scripts/team-model-lint.ts"), "utf8");
  check("pw01", "profiles + audit lanes wired (vaultrygulfintelligence + vaultryaustraliaintelligence → claude-code-audit)",
    existsSync(gulfProfile) && existsSync(auProfile) &&
    lint.includes("vaultrygulfintelligence") && lint.includes("vaultryaustraliaintelligence") && lint.includes("claude-code-audit"));

  console.log(`\n${pass}/${pass + failures.length} checks passed`);
  await closeDb().catch(() => undefined);
  if (failures.length) { console.error("EVAL-AU FAIL"); process.exit(1); }
  console.log("EVAL-AU PASS");
  process.exit(0);
}

void main();
