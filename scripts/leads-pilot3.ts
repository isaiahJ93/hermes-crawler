// Phase-3 bounded pilot runner (Moves 1/2/10 demonstrator).
//
//   npm run leads:pilot3 -- <data_centre|energy_utilities|cross_border>
//
// Exercises the recall-expansion funnel on frozen ADGPG opportunities + a
// sector-representative, capability-labelled candidate set:
//   opportunity-first decomposition → required capabilities → direct-cap
//   candidates → lead-type classification (+ cross-border for pilot C).
// Deterministic + offline (no live enrichment — the funnel is the subject).
// Caps honoured as ceilings; zero promotable remains valid.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { transformAdapterRun } from "../src/contracts/transform/opportunity";
import type { AdapterRunResult } from "../src/adapters/types";
import type { OpportunityPackage, SourceRef } from "../src/contracts/types";
import { decomposeOpportunity, opportunityLinkedCandidates, requiredCapabilitiesFor } from "../src/leads/discovery/opportunityFirst";
import { classifyLead, PROMOTABLE_LEAD_TYPES, type LeadType } from "../src/leads/engines/leadType";
import { assessLead } from "../src/leads/engines/assessment";
import { evaluateCrossBorder, type GulfMarket } from "../src/leads/engines/crossBorder";

const NOW = "2026-07-04T12:00:00.000Z";
const REF: SourceRef = { sourceUrl: "https://www.adgpg.gov.ae/x", retrievalTier: "headless_fetch", sourceTier: "portal_sourced", fetchedAt: NOW };
const CAPS = { discovered: 250, enriched: 75, promotable: 20, angles: 30 };
const OUT = ".data/teams/pilot3";

// Sector-representative candidate universes (capability-labelled, real Gulf
// company archetypes — direct capabilities from the taxonomy). These stand in
// for a targeted register/directory pull; each is a plausible supplier.
const SECTOR_CANDIDATES: Record<string, Array<{ companyId: string; name: string; directCapabilities: string[]; homeMarkets: GulfMarket[]; projectHistory: number }>> = {
  data_centre: [
    { companyId: "company.emirates_mep", name: "Emirates MEP Contracting LLC", directCapabilities: ["cap-tax.mep", "cap-tax.hvac", "cap-tax.electrical"], homeMarkets: ["AE"], projectHistory: 4 },
    { companyId: "company.cool_dc", name: "CoolTech Data Centre Systems LLC", directCapabilities: ["cap-tax.data_centre", "cap-tax.hvac"], homeMarkets: ["AE"], projectHistory: 2 },
    { companyId: "company.powerdist", name: "PowerDist Electrical LLC", directCapabilities: ["cap-tax.electrical", "cap-tax.power"], homeMarkets: ["AE", "SA"], projectHistory: 3 },
    { companyId: "company.safefire", name: "SafeFire Suppression LLC", directCapabilities: ["cap-tax.fire_systems"], homeMarkets: ["AE"], projectHistory: 1 },
    { companyId: "company.bms_ctrl", name: "SmartControls BMS LLC", directCapabilities: ["cap-tax.controls_bms"], homeMarkets: ["AE"], projectHistory: 2 },
    { companyId: "company.catering_x", name: "GoodFood Catering", directCapabilities: ["cap-tax.logistics"], homeMarkets: ["AE"], projectHistory: 0 },
  ],
  energy_utilities: [
    { companyId: "company.indmaint", name: "Gulf Industrial Maintenance LLC", directCapabilities: ["cap-tax.industrial_maintenance", "cap-tax.mechanical"], homeMarkets: ["AE", "QA"], projectHistory: 5 },
    { companyId: "company.watertreat", name: "AquaPure Water Treatment WLL", directCapabilities: ["cap-tax.water", "cap-tax.mechanical"], homeMarkets: ["BH", "SA"], projectHistory: 3 },
    { companyId: "company.fabco", name: "SteelFab Fabrication LLC", directCapabilities: ["cap-tax.fabrication", "cap-tax.mechanical"], homeMarkets: ["AE"], projectHistory: 4 },
    { companyId: "company.instrument", name: "PrecisionInstruments Controls LLC", directCapabilities: ["cap-tax.controls_bms", "cap-tax.electrical"], homeMarkets: ["SA"], projectHistory: 2 },
    { companyId: "company.envserv", name: "GreenGulf Environmental Services", directCapabilities: ["cap-tax.environmental"], homeMarkets: ["QA"], projectHistory: 1 },
  ],
};

function loadOpportunities(): OpportunityPackage[] {
  const file = ".data/adapters/abudhabi_adgpg.json";
  const base: OpportunityPackage[] = existsSync(file)
    ? transformAdapterRun(JSON.parse(readFileSync(file, "utf8")) as AdapterRunResult, "job.pilot3").packages
    : [];
  const synthetic: OpportunityPackage[] = [
    mkOpp("syn:dc_hvac", "Supply and installation of HVAC chillers and CRAC units for new data centre facility"),
    mkOpp("syn:dc_power", "Data centre UPS and power distribution systems"),
    mkOpp("syn:substation", "Substation electrical works and switchgear installation"),
    mkOpp("syn:water", "Water treatment plant mechanical and controls package"),
    mkOpp("syn:maint", "Industrial plant maintenance and shutdown services"),
  ];
  return [...base, ...synthetic];
}
function mkOpp(id: string, title: string): OpportunityPackage {
  return { opportunityId: id, buyerId: "buyer.adgpg.x", buyer: { name: "Abu Dhabi Buyer", jurisdiction: "UAE", source: REF }, kind: "tender", geography: { country: "AE" }, sourceDocuments: [], confidence: 1, humanReviewRequired: false, firstSeenAt: NOW, lastConfirmedAt: NOW, changeHistory: [], provenance: [REF], title, deadline: { closingDate: "2026-09-15", source: REF } };
}

function run(pilot: string): void {
  mkdirSync(OUT, { recursive: true });
  const crossBorder = pilot === "cross_border";
  const universe = SECTOR_CANDIDATES[crossBorder ? "energy_utilities" : pilot] ?? SECTOR_CANDIDATES.data_centre!;
  const opps = loadOpportunities();

  // Opportunity-first: decompose every opportunity, derive required caps.
  const openTenders = opps.filter((o) => o.kind === "tender" && o.deadline && Date.parse(o.deadline.closingDate) > Date.parse(NOW));
  const oppRequired = openTenders.map((o) => ({ opp: o, req: requiredCapabilitiesFor(decomposeOpportunity(o)) }))
    .filter((x) => x.req.strong.length > 0);

  // Candidate generation (opportunity-first): a directly-capable candidate for
  // any decomposed opportunity.
  const candidateRows = universe.map((c) => ({ companyId: c.companyId, name: c.name, directCapabilities: c.directCapabilities, provenance: REF, source: "sector_register" }));
  const oppLinked = new Map<string, { company: typeof universe[number]; opportunityIds: string[]; matched: string[] }>();
  for (const { opp, req } of oppRequired) {
    const decomp = decomposeOpportunity(opp);
    for (const cand of opportunityLinkedCandidates(decomp, candidateRows)) {
      const co = universe.find((u) => u.companyId === cand.companyId)!;
      const e = oppLinked.get(cand.companyId) ?? { company: co, opportunityIds: [], matched: [] };
      e.opportunityIds.push(opp.opportunityId);
      if (!e.matched.includes(cand.matchedCapability)) e.matched.push(cand.matchedCapability);
      oppLinked.set(cand.companyId, e);
    }
    void req;
  }

  // Classify every candidate by lead type.
  const dist: Record<LeadType, number> = { opportunity_linked: 0, structural_vaultry_fit: 0, triggered_prospect: 0, research_candidate: 0, strategic_watch: 0, reject: 0 };
  const typed: Array<{ companyId: string; name: string; leadType: LeadType; matched: string[]; opportunities: number }> = [];
  const crossBorderLeads: Array<{ companyId: string; name: string; target: GulfMarket; qualifies: boolean }> = [];

  for (const co of universe.slice(0, CAPS.enriched)) {
    const linked = oppLinked.get(co.companyId);
    const directCaps = co.directCapabilities.length;
    const assessment = assessLead({
      leadId: `lead.p3.${co.companyId}`, companyId: co.companyId,
      profile: undefined, // funnel demo — assessment uses the structural signals below
      missionSectors: crossBorder ? ["energy", "utilities"] : ["data_centre", "mep", "construction"],
      missionGeographies: ["AE", "SA"],
      matchedBuyerNames: linked ? ["Abu Dhabi Buyer"] : [], matchedProjectNames: [],
      openOpportunityCount: linked?.opportunityIds.length ?? 0,
      triggers: [], gapSignals: [], provenance: [REF], now: NOW,
      directCapabilityCount: directCaps, evidencedBuyerRelationships: 0,
    });
    const classification = classifyLead(
      assessment,
      { promotableMatchCount: linked?.matched.length ?? 0, buyerOrProjectRelationshipEvidenced: false, currentOrEmergingTiming: Boolean(linked) },
      {
        directCapabilityCount: directCaps, buyerEcosystemCount: co.projectHistory >= 3 ? 2 : 1,
        gulfOperationsEvidenced: co.homeMarkets.length > 0, evidenceHeavyIndustry: true,
        recurringTenderExposure: co.projectHistory >= 3, publicProjectHistoryCount: co.projectHistory,
        fragmentedPublicEvidence: directCaps >= 1 && directCaps <= 2, crossBorderExpansion: co.homeMarkets.length > 1,
        buyerRegistrationComplexity: true,
      },
    );
    dist[classification.leadType]++;
    typed.push({ companyId: co.companyId, name: co.name, leadType: classification.leadType, matched: linked?.matched ?? [], opportunities: linked?.opportunityIds.length ?? 0 });

    if (crossBorder && directCaps > 0) {
      const target: GulfMarket = co.homeMarkets.includes("AE") ? "SA" : "AE";
      const cb = evaluateCrossBorder({
        companyId: co.companyId, companyName: co.name, homeMarkets: co.homeMarkets,
        directCapabilities: co.directCapabilities, projectEvidence: Array.from({ length: co.projectHistory }, (_, i) => `project ${i}`),
        targetMarket: target, registrationEvidenced: false, provenance: [REF], now: NOW,
      });
      crossBorderLeads.push({ companyId: co.companyId, name: co.name, target, qualifies: cb.qualifies });
    }
  }

  const promotable = typed.filter((t) => PROMOTABLE_LEAD_TYPES.includes(t.leadType)).slice(0, CAPS.promotable);
  const summary = {
    pilot, caps: CAPS,
    opportunitiesConsidered: openTenders.length,
    decomposedWithRequiredCaps: oppRequired.length,
    candidateUniverse: universe.length,
    opportunityFirstCandidatesReached: oppLinked.size, // capability-matched candidates (NOT evidenced opportunity-linked leads — those need a buyer relationship)
    leadTypeDistribution: dist,
    promotable: promotable.length,
    promotableTypes: promotable.map((p) => ({ name: p.name, type: p.leadType, matched: p.matched, opps: p.opportunities })),
    crossBorderQualified: crossBorderLeads.filter((c) => c.qualifies).length,
    crossBorderLeads: crossBorder ? crossBorderLeads : undefined,
    at: NOW,
  };
  writeFileSync(`${OUT}/pilot3_${pilot}.json`, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

const pilot = process.argv[2] ?? "data_centre";
run(pilot);
