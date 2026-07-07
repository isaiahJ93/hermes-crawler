// Australian relationship overlay (Phase C — confusion bars; see
// docs/AUSTRALIAN_PROCUREMENT_SEMANTICS_AUDIT.md).
//
// Runs the SHARED extractor first (its winner≠bidder / prequalified≠awarded /
// MOU≠award bars are frozen and fully apply to Australian text), then an
// AU-specific pass that (a) recognises Australian company suffixes (Pty Ltd /
// Limited — the shared COMPANY pattern is Gulf-suffix-shaped) and (b) encodes
// the Australian hard bars as NON-AWARD classifications:
//
//   panel member            ≠ contract winner        → PANEL_MEMBER_OF
//   prequalified supplier   ≠ awarded supplier       → PREQUALIFIED_FOR
//   shortlisted supplier    ≠ preferred tenderer     → (stays shortlisted)
//   preferred tenderer      ≠ executed contract      → PREFERRED_TENDERER_FOR
//   scheme membership       ≠ buyer registration     → REGISTERED_ON_SCHEME
//   ICN listing             ≠ award/participation    → REJECTED (recorded)
//   Supply Nation status    ≠ award                  → REJECTED (recorded)
//   contract variation      ≠ fresh award            → REJECTED (recorded)
//   project mention         ≠ participation          → (shared bar, unchanged)
//
// Every AU edge id is au:-namespaced so the D3 cross-jurisdiction guard holds.

import {
  extractRelationships, type CommercialRole, type ExtractionInput, type ExtractionResult,
  type ProjectPredicate, type RelationshipEdge,
} from "../discovery/relationshipExtraction";

// Australian legal-entity suffixes (the shared pattern covers LLC/PJSC/WLL…).
const AU_COMPANY = /\b([A-Z][A-Za-z0-9&.\-']+(?:\s+[A-Z][A-Za-z0-9&.\-']+){0,5}\s+(?:Pty\.?\s?Ltd\.?|Pty\.?\s?Limited|Limited|Ltd\.?|NL|Group|Constructions?|Contracting|Engineering|Infrastructure|Services|Corporation|Holdings|JV|Alliance))\b/g;

// AU role rules — deliberately NON-award predicates for the bar concepts.
const AU_ROLE_RULES: Array<{ re: RegExp; predicate: ProjectPredicate; role: CommercialRole }> = [
  { re: /\b(?:appointed|named|announced) (?:as )?(?:the )?preferred tenderer\b|\bpreferred tenderer (?:for|on)\b/i, predicate: "PREFERRED_TENDERER_FOR", role: "preferred_tenderer" },
  { re: /\b(?:added to|appointed to|member of|admitted to) (?:the )?(?:supplier )?panel\b|\bpanel member\b|\bstanding offer (?:panel|arrangement)\b/i, predicate: "PANEL_MEMBER_OF", role: "panel_member" },
  { re: /\bregistered (?:on|under|with) (?:the )?(?:prequalification )?scheme\b|\bscheme member(?:ship)?\b/i, predicate: "REGISTERED_ON_SCHEME", role: "scheme_registrant" },
  { re: /\bawarded (?:the )?(?:managing|head|principal) contractor\b|\bappointed (?:as )?(?:the )?(?:managing|head|principal) contractor\b|\b(?:managing|head|principal) contractor (?:was |has been )?appointed\b/i, predicate: "AWARDED_MAIN_CONTRACT_FOR", role: "main_contractor" },
  { re: /\bawarded (?:the )?work package\b|\bwon (?:the )?work package\b/i, predicate: "WON_LOT", role: "winner" },
  { re: /\bselected (?:as )?(?:the )?alliance (?:partner|contractor)\b|\balliance contract (?:was )?awarded to\b/i, predicate: "AWARDED_MAIN_CONTRACT_FOR", role: "main_contractor" },
];

// AU sentences that must NEVER produce an award/participation edge.
const AU_NON_AWARD = /\b(icn (?:listing|gateway)|listed on icn|supply nation (?:registered|certified|registration|certification)|indigenous business direct|contract variation|variation to (?:the )?contract|reconciliation action plan)\b/i;

export interface AuExtractionResult extends ExtractionResult {
  rejectedAuBars: string[]; // AU-bar sentences recorded, never edges
}

function auEntityId(name: string): string {
  return `au:company.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
}

/** Extract relationships from Australian text: shared frozen rules first (with
 *  au:-namespaced ids), then the AU role rules + AU non-award bars. */
export function extractAuRelationships(input: ExtractionInput): AuExtractionResult {
  // The AU project/opportunity node must already be au:-namespaced by the caller.
  const shared = extractRelationships(input);
  const edges: RelationshipEdge[] = shared.edges.map((e) => ({
    ...e,
    subjectEntityId: e.subjectEntityId.startsWith("au:") ? e.subjectEntityId : `au:${e.subjectEntityId}`,
  }));
  const rejectedAuBars: string[] = [];
  const seen = new Set(edges.map((e) => `${e.predicate}|${e.subjectName.toLowerCase()}`));

  for (const sentence of input.text.split(/(?<=[.!?])\s+|\n+/)) {
    if (AU_NON_AWARD.test(sentence)) {
      rejectedAuBars.push(sentence.trim().slice(0, 160));
      continue; // ICN listing / Supply Nation status / variation: NEVER an edge
    }
    for (const rule of AU_ROLE_RULES) {
      if (!rule.re.test(sentence)) continue;
      AU_COMPANY.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = AU_COMPANY.exec(sentence)) !== null) {
        const name = m[1]!.trim();
        const key = `${rule.predicate}|${name.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({
          subjectEntityId: auEntityId(name),
          subjectName: name,
          predicate: rule.predicate,
          objectEntityId: input.projectEntityId,
          objectName: input.projectName,
          role: rule.role,
          direct: true,
          sourceUrl: input.sourceUrl,
          publicationDate: input.publicationDate,
          evidenceSpan: sentence.trim().slice(0, 240),
          // Non-award roles never carry award-grade confidence.
          confidence: rule.role === "winner" || rule.role === "main_contractor" ? 0.8 : 0.65,
          sourceAuthority: input.sourceAuthority,
          firstSeenAt: input.now,
          lastConfirmedAt: input.now,
          missionId: input.missionId,
          extractionMethod: "phrase_rule",
        });
      }
    }
  }
  return { edges, rejectedNonAward: shared.rejectedNonAward, rejectedAuBars };
}

/** The Australian confusion-bar contract, machine-checkable: these roles and
 *  predicates are NEVER award-grade. Used by QA gates and the AU gold corpus. */
export const AU_NEVER_AWARD_ROLES: readonly CommercialRole[] = ["panel_member", "preferred_tenderer", "scheme_registrant", "prequalified_party", "shortlisted_bidder", "bidder"];
export const AU_NEVER_AWARD_PREDICATES: readonly ProjectPredicate[] = ["PANEL_MEMBER_OF", "PREFERRED_TENDERER_FOR", "REGISTERED_ON_SCHEME", "PREQUALIFIED_FOR", "BID_FOR"];

export function auEdgeViolatesBars(edge: Pick<RelationshipEdge, "predicate" | "role">): boolean {
  const neverAwardRole = AU_NEVER_AWARD_ROLES.includes(edge.role);
  const awardPredicate = ["AWARDED_MAIN_CONTRACT_FOR", "EPC_FOR", "WON_LOT", "SUBCONTRACTOR_FOR", "SUPPLIES"].includes(edge.predicate);
  return neverAwardRole && awardPredicate; // a barred role must never ride an award predicate
}
