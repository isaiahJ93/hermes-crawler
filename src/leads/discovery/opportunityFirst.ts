// Phase-3 Move 2 — opportunity-first discovery.
//
// Reverses the Phase-2 company-first flow. Instead of enriching a company and
// hunting for a match, we start from a live opportunity, decompose it into
// work packages + required capabilities, and go find directly-capable
// suppliers. Nothing here invents hidden packages: package hypotheses are
// tagged with an evidence basis, and weak ones route to human review.

import type { OpportunityPackage, SourceRef } from "../../contracts/types";
import { matchTaxonomy, type TaxonomyHit } from "../enrich/taxonomy";

export type PackageEvidenceBasis =
  | "direct_package_evidence" // the tender/lot explicitly names the package
  | "structured_category_evidence" // a category/CPV code maps to it
  | "repeated_project_pattern" // this buyer/project type reliably implies it
  | "supported_inference" // reasoned from named scope, explicitly labelled
  | "weak_hypothesis"; // low support → human review, never promotes

export interface WorkPackage {
  packageId: string;
  label: string;
  requiredCapabilities: string[]; // cap-tax ids
  basis: PackageEvidenceBasis;
  evidence: SourceRef[];
  humanReviewRequired: boolean;
}

export interface OpportunityDecomposition {
  opportunityId: string;
  buyerName?: string;
  buyerId: string;
  projectName?: string;
  geography: string;
  sector?: string;
  category?: string;
  status?: string;
  stage?: string;
  deadline?: string;
  registrationRequirement?: string;
  prequalificationRequirement?: string;
  workPackages: WorkPackage[];
  downstreamImplications: string[]; // labelled, evidence-based
  provenance: SourceRef[];
}

// Repeated-pattern package templates keyed by keyword in the tender/title.
// These encode reliable, documented Gulf procurement patterns, not guesses —
// each carries `repeated_project_pattern` basis and is disclosed as inference.
const PATTERN_TEMPLATES: Array<{ match: RegExp; label: string; capabilities: string[] }> = [
  { match: /\bdata\s*(centre|center)\b/i, label: "Data-centre fit-out packages", capabilities: ["cap-tax.data_centre", "cap-tax.mep", "cap-tax.hvac", "cap-tax.electrical", "cap-tax.fire_systems", "cap-tax.controls_bms"] },
  { match: /\bsubstation\b/i, label: "Substation E&M packages", capabilities: ["cap-tax.electrical", "cap-tax.utilities", "cap-tax.controls_bms"] },
  { match: /\b(water|desalination|wastewater|sewage)\b/i, label: "Water infrastructure packages", capabilities: ["cap-tax.water", "cap-tax.mechanical", "cap-tax.controls_bms"] },
  { match: /\b(road|highway|bridge|infrastructure)\b/i, label: "Civil infrastructure packages", capabilities: ["cap-tax.civil_works"] },
  { match: /\b(tunnel)\b/i, label: "Tunnel asset packages", capabilities: ["cap-tax.mep", "cap-tax.controls_bms", "cap-tax.fire_systems"] },
];

/** Decompose one opportunity package into work packages + required capabilities.
 *  Direct capability evidence comes from taxonomy hits on the title/category;
 *  pattern templates add DISCLOSED inferred packages. */
export function decomposeOpportunity(pkg: OpportunityPackage): OpportunityDecomposition {
  const text = [pkg.title ?? "", pkg.category ?? "", pkg.workScope ?? ""].join(" ").trim();
  const now = pkg.lastConfirmedAt;
  const ref: SourceRef = pkg.deadline?.source ?? pkg.buyer.source;
  const workPackages: WorkPackage[] = [];

  // Direct package evidence: taxonomy capabilities named in the tender text.
  const directHits: TaxonomyHit[] = matchTaxonomy(text);
  if (directHits.length > 0) {
    workPackages.push({
      packageId: `wp.${pkg.opportunityId}.direct`,
      label: `Named scope: ${pkg.title ?? pkg.opportunityId}`,
      requiredCapabilities: [...new Set(directHits.map((h) => h.capabilityId))],
      basis: "direct_package_evidence",
      evidence: [ref],
      humanReviewRequired: false,
    });
  }

  // Repeated-project-pattern packages (disclosed inference).
  for (const tpl of PATTERN_TEMPLATES) {
    if (tpl.match.test(text)) {
      workPackages.push({
        packageId: `wp.${pkg.opportunityId}.pattern.${tpl.label.replace(/\W+/g, "_").toLowerCase()}`,
        label: `${tpl.label} (inferred from project type — disclosed)`,
        requiredCapabilities: tpl.capabilities,
        basis: "repeated_project_pattern",
        evidence: [ref],
        // Inferred packages need a human to confirm applicability before any
        // promotion rests solely on them.
        humanReviewRequired: true,
      });
    }
  }

  const downstream: string[] = [];
  if (pkg.kind === "award") {
    downstream.push("main-contract award implies downstream subcontract packages (disclosed inference; identify the winner via document mode before acting)");
  }

  return {
    opportunityId: pkg.opportunityId,
    buyerName: pkg.buyer.name,
    buyerId: pkg.buyerId,
    projectName: pkg.project?.name,
    geography: pkg.geography.country,
    sector: pkg.sector,
    category: pkg.category,
    status: pkg.status,
    stage: pkg.kind,
    deadline: pkg.deadline?.closingDate,
    registrationRequirement: pkg.registrationOpening ? `registration at ${pkg.registrationOpening.portalUrl}` : undefined,
    prequalificationRequirement: pkg.prequalificationEvent?.title,
    workPackages,
    downstreamImplications: downstream,
    provenance: pkg.provenance,
  };
}

/** The set of capabilities a supplier must DIRECTLY hold to be a candidate for
 *  this opportunity (union of well-supported packages; weak hypotheses excluded
 *  from the auto-derived set). */
export function requiredCapabilitiesFor(decomp: OpportunityDecomposition): {
  strong: string[]; // from direct/structured/repeated evidence
  weakOnly: string[]; // only appears in weak hypotheses — human review
} {
  const strong = new Set<string>();
  const weak = new Set<string>();
  for (const wp of decomp.workPackages) {
    const target = wp.basis === "weak_hypothesis" ? weak : strong;
    for (const c of wp.requiredCapabilities) target.add(c);
  }
  for (const c of strong) weak.delete(c);
  return { strong: [...strong], weakOnly: [...weak] };
}

export interface OpportunityLinkedCandidate {
  companyId: string;
  companyName: string;
  domain?: string;
  opportunityId: string;
  matchedCapability: string; // the DIRECT capability that qualifies them
  discoverySource: string; // where the candidate came from (register/document/directory)
  provenance: SourceRef;
}

/** From a decomposition + a pool of directly-capable companies (each already
 *  carrying DIRECT taxonomy capabilities), produce opportunity-linked
 *  candidates. Only a DIRECT capability match qualifies — the Phase-2
 *  precision rule is preserved. */
export function opportunityLinkedCandidates(
  decomp: OpportunityDecomposition,
  companies: Array<{ companyId: string; name: string; domain?: string; directCapabilities: string[]; provenance: SourceRef; source: string }>,
): OpportunityLinkedCandidate[] {
  const { strong } = requiredCapabilitiesFor(decomp);
  const need = new Set(strong);
  const out: OpportunityLinkedCandidate[] = [];
  for (const co of companies) {
    const hit = co.directCapabilities.find((c) => need.has(c));
    if (hit) {
      out.push({
        companyId: co.companyId,
        companyName: co.name,
        domain: co.domain,
        opportunityId: decomp.opportunityId,
        matchedCapability: hit,
        discoverySource: co.source,
        provenance: co.provenance,
      });
    }
  }
  return out;
}
