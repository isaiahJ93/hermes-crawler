// Move 3 — explainable procurement-category matching.
//
// Chain: company capability → canonical taxonomy → buyer category / tender
// text → opportunity match. Replaces the pilot-1 token-overlap matcher.
//
// Match-strength ladder (spec):
//   exact_structured_code  — source-provided category/CPV/UNSPSC code mapped
//                            via SOURCE_CATEGORY_MAPPINGS (dormant until a
//                            source supplies codes; ADGPG detail endpoint shape
//                            unconfirmed — see docs/PROCUREMENT_CATEGORY_MATCHING.md)
//   curated_taxonomy       — tender text hits the SAME taxonomy capability the
//                            company evidenced (both sides through the taxonomy)
//   strong_semantic        — tender text hits a parent/child of an evidenced
//                            capability (adjacent in the taxonomy tree)
//   weak_text              — only non-taxonomy token overlap (NEVER promotes)
//   unsupported            — nothing connects
//
// Generic tokens (services/solutions/engineering/construction/maintenance/
// supply) can never produce a match by themselves — enforced in the taxonomy.
// Negative mappings disqualify categorically-incompatible pairings even when
// a stray synonym fires.

import type { OpportunityPackage } from "../../contracts/types";
import type { ExtractedCapability } from "../enrich/capabilities";
import { matchTaxonomy, taxonomyOf, type TaxonomyHit } from "../enrich/taxonomy";

export type MatchStrength =
  | "exact_structured_code"
  | "curated_taxonomy"
  | "strong_semantic"
  | "weak_text"
  | "unsupported";

// Strengths allowed to feed lead promotion / angle generation.
export const PROMOTABLE_STRENGTHS: MatchStrength[] = ["exact_structured_code", "curated_taxonomy", "strong_semantic"];

export interface CategoryMatch {
  opportunityId: string;
  companyCapabilityId?: string; // cap-tax.<slug> on the company side
  opportunityCategoryHit?: string; // taxonomy id / code hit on the tender side
  strength: MatchStrength;
  mappingPath: string; // human-readable chain
  sourceEvidence: string[]; // where each side of the match comes from
  uncertainty: string[];
  disqualifiers: string[];
  humanReviewRequired: boolean; // ambiguous mappings route to humans
}

// Source-provided structured code → taxonomy. Populated per source as codes
// become available; keys are `<source>:<code>` (normalised lowercase).
export const SOURCE_CATEGORY_MAPPINGS: Record<string, string> = {
  // Example shape (activates the exact_structured_code tier when a source
  // supplies codes — none of the Gulf sources do):
  // "abudhabi_adgpg:facilities management": "cap-tax.industrial_maintenance",

  // ── AusTender UNSPSC activation (AU overlay, Phase C) ──────────────────────
  // AusTender publishes a UNSPSC code on every notice. Curated high-value
  // segment/family codes for Vaultry's ICP; unmapped codes fall through to the
  // curated_taxonomy tier exactly as before (never a forced match). Keys are
  // `<sourceId>:<code>` — the src.au.* namespace cannot collide with Gulf keys.
  "src.au.austender_atm:72000000": "cap-tax.civil_works", // Building & construction & maintenance services
  "src.au.austender_atm:72141000": "cap-tax.civil_works", // Heavy construction services
  "src.au.austender_atm:72101500": "cap-tax.industrial_maintenance", // Building maintenance services
  "src.au.austender_atm:81101500": "cap-tax.civil_works", // Civil engineering
  "src.au.austender_atm:83101500": "cap-tax.water", // Water & sewer utilities
  "src.au.austender_atm:83101800": "cap-tax.power", // Electric utilities
  "src.au.austender_atm:77000000": "cap-tax.environmental", // Environmental services
  "src.au.austender_atm:46191600": "cap-tax.fire_systems", // Fire protection
  "src.au.austender_atm:39120000": "cap-tax.electrical", // Electrical equipment/components
  "src.au.austender_atm:43230000": "cap-tax.systems_integration", // Software
  "src.au.austender_cn:72000000": "cap-tax.civil_works",
  "src.au.austender_cn:72141000": "cap-tax.civil_works",
  "src.au.austender_cn:81101500": "cap-tax.civil_works",
  "src.au.austender_cn:83101500": "cap-tax.water",
  "src.au.austender_cn:83101800": "cap-tax.power",
  "src.au.austender_cn:77000000": "cap-tax.environmental",
};

// Negative (disqualifying) pairings: a tender whose text clearly belongs to
// the LEFT domain must not match a company whose ONLY evidenced capability is
// the RIGHT one, even if a stray synonym fires.
const NEGATIVE_PAIRS: Array<{ tenderPattern: RegExp; incompatibleCapability: string; reason: string }> = [
  { tenderPattern: /\b(catering|food supply|foodstuff)\b/i, incompatibleCapability: "cap-tax.mep", reason: "catering scope is incompatible with MEP-only capability" },
  { tenderPattern: /\b(stationery|office supplies|printing)\b/i, incompatibleCapability: "cap-tax.civil_works", reason: "office-supplies scope is incompatible with civil-works-only capability" },
  { tenderPattern: /\b(medical|pharmaceutical|hospital equipment)\b/i, incompatibleCapability: "cap-tax.fabrication", reason: "medical-supply scope is incompatible with fabrication-only capability" },
  { tenderPattern: /\b(consultancy|advisory|study)\b/i, incompatibleCapability: "cap-tax.logistics", reason: "consultancy scope is incompatible with logistics-only capability" },
];

function related(aId: string, bId: string): boolean {
  if (aId === bId) return true;
  const a = taxonomyOf(aId);
  const b = taxonomyOf(bId);
  return a?.parent === bId || b?.parent === aId || (a?.parent !== undefined && a.parent === b?.parent);
}

export interface MatchInput {
  pkg: OpportunityPackage;
  capabilities: ExtractedCapability[]; // company side (Move-2 output)
  structuredCode?: string; // source-provided category code, when available
  sourceId?: string; // for SOURCE_CATEGORY_MAPPINGS lookup
}

/** Match one opportunity against one company's evidenced capabilities. */
export function matchOpportunity(input: MatchInput): CategoryMatch {
  const { pkg, capabilities } = input;
  const tenderText = [pkg.title ?? "", pkg.category ?? "", pkg.workScope ?? ""].join(" ").trim();
  const base: Omit<CategoryMatch, "strength" | "mappingPath"> = {
    opportunityId: pkg.opportunityId,
    sourceEvidence: [],
    uncertainty: [],
    disqualifiers: [],
    humanReviewRequired: false,
  };

  if (capabilities.length === 0 || tenderText === "") {
    return { ...base, strength: "unsupported", mappingPath: "no evidenced capabilities or empty tender text" };
  }

  // Tier 1 — exact structured code (dormant until sources provide codes).
  if (input.structuredCode && input.sourceId) {
    const mapped = SOURCE_CATEGORY_MAPPINGS[`${input.sourceId}:${input.structuredCode.toLowerCase()}`];
    if (mapped) {
      const companyHit = capabilities.find((c) => related(c.capabilityId, mapped));
      if (companyHit) {
        return {
          ...base,
          companyCapabilityId: companyHit.capabilityId,
          opportunityCategoryHit: mapped,
          strength: "exact_structured_code",
          mappingPath: `source code "${input.structuredCode}" → ${mapped} ↔ company ${companyHit.capabilityId} (${companyHit.direct ? "direct" : "inferred"} evidence)`,
          sourceEvidence: [
            `tender: structured category code from ${input.sourceId}`,
            `company: ${companyHit.evidence[0]?.kind} — "${companyHit.originalWording[0]}"`,
          ],
          uncertainty: companyHit.direct ? [] : ["company-side evidence is inferred, not a direct offering claim"],
        };
      }
    } else {
      base.uncertainty.push(`unmapped source code "${input.structuredCode}" — queued for curation (human review)`);
      base.humanReviewRequired = true;
    }
  }

  // Tender side through the taxonomy.
  const tenderHits: TaxonomyHit[] = matchTaxonomy(tenderText);

  // Negative screen: categorically incompatible pairing kills the match.
  for (const neg of NEGATIVE_PAIRS) {
    if (neg.tenderPattern.test(tenderText)) {
      const onlyIncompatible =
        capabilities.length > 0 && capabilities.every((c) => related(c.capabilityId, neg.incompatibleCapability));
      if (onlyIncompatible) {
        return {
          ...base,
          strength: "unsupported",
          mappingPath: `negative mapping: ${neg.reason}`,
          disqualifiers: [neg.reason],
        };
      }
    }
  }

  if (tenderHits.length > 0) {
    // A promotable match (curated/strong) requires DIRECT company-side evidence.
    // An INFERRED (parent-rollup) capability was the FSE false-positive vector —
    // the auditor caught it, so inferred hits can only ever be weak_text.
    // Tier 2 — same taxonomy node, company side DIRECT.
    for (const hit of tenderHits) {
      const exact = capabilities.find((c) => c.capabilityId === hit.capabilityId && c.direct);
      if (exact) {
        return {
          ...base,
          companyCapabilityId: exact.capabilityId,
          opportunityCategoryHit: hit.capabilityId,
          strength: "curated_taxonomy",
          mappingPath: `tender text "${hit.matchedSynonym}" → ${hit.capabilityId} ↔ company ${exact.capabilityId} (direct, conf ${exact.confidence.toFixed(2)})`,
          sourceEvidence: [
            `tender: "${pkg.title ?? pkg.opportunityId}" matched synonym "${hit.matchedSynonym}"`,
            `company: ${exact.evidence[0]?.kind} — "${exact.originalWording[0]}"`,
          ],
          uncertainty: ["tender scope beyond the title/category not reviewed (documents not fetched)"],
        };
      }
    }
    // Tier 3 — adjacent node, company side DIRECT.
    for (const hit of tenderHits) {
      const adjacent = capabilities.find((c) => c.direct && related(c.capabilityId, hit.capabilityId));
      if (adjacent) {
        return {
          ...base,
          companyCapabilityId: adjacent.capabilityId,
          opportunityCategoryHit: hit.capabilityId,
          strength: "strong_semantic",
          mappingPath: `tender "${hit.matchedSynonym}" → ${hit.capabilityId} ~adjacent~ company ${adjacent.capabilityId} (direct)`,
          sourceEvidence: [
            `tender: matched synonym "${hit.matchedSynonym}"`,
            `company: ${adjacent.evidence[0]?.kind} — "${adjacent.originalWording[0]}"`,
          ],
          uncertainty: ["match is via taxonomy adjacency (parent/child/sibling), not identical capability"],
        };
      }
    }
    // Inferred-only capability hit → NOT promotable; recorded as weak_text.
    for (const hit of tenderHits) {
      const inferred = capabilities.find((c) => !c.direct && related(c.capabilityId, hit.capabilityId));
      if (inferred) {
        return {
          ...base,
          companyCapabilityId: inferred.capabilityId,
          opportunityCategoryHit: hit.capabilityId,
          strength: "weak_text",
          mappingPath: `tender "${hit.matchedSynonym}" → ${hit.capabilityId} matched only an INFERRED company capability (${inferred.capabilityId}) — not promotable`,
          sourceEvidence: [],
          uncertainty: ["company-side capability is inferred (parent rollup), not a direct offering — insufficient to promote"],
        };
      }
    }
  }

  // Tier 4 — leftover non-generic token overlap. NEVER promotes; recorded for
  // measurement against the old matcher.
  const tenderTokens = new Set(tenderText.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 5));
  const overlap = capabilities
    .flatMap((c) => c.originalWording.join(" ").toLowerCase().split(/[^a-z0-9]+/))
    .filter((t) => t.length >= 5 && tenderTokens.has(t));
  if (overlap.length > 0) {
    return {
      ...base,
      strength: "weak_text",
      mappingPath: `non-taxonomy token overlap only: ${[...new Set(overlap)].slice(0, 3).join(", ")}`,
      sourceEvidence: [],
      uncertainty: ["weak text overlap — never sufficient for promotion"],
    };
  }

  return { ...base, strength: "unsupported", mappingPath: "no taxonomy or token connection" };
}

/** Match a company's capabilities against a set of opportunities; keep the
 *  promotable ones (plus weak/unsupported tallies for measurement). */
export function matchAll(
  capabilities: ExtractedCapability[],
  packages: OpportunityPackage[],
  opts: { maxMatches?: number } = {},
): { promotable: CategoryMatch[]; tallies: Record<MatchStrength, number> } {
  const tallies: Record<MatchStrength, number> = {
    exact_structured_code: 0, curated_taxonomy: 0, strong_semantic: 0, weak_text: 0, unsupported: 0,
  };
  const promotable: CategoryMatch[] = [];
  for (const pkg of packages) {
    const match = matchOpportunity({ pkg, capabilities });
    tallies[match.strength]++;
    if (PROMOTABLE_STRENGTHS.includes(match.strength)) promotable.push(match);
    if (promotable.length >= (opts.maxMatches ?? 10)) break;
  }
  return { promotable, tallies };
}
