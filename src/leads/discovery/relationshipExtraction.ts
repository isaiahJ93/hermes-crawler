// Phase-5 Move 2 — project, award & appointment relationship extraction.
//
// Creates dense, evidence-backed project-chain edges from article/document text
// with EXACT role distinctions. Deterministic phrase rules run first. The hard
// rules are non-negotiable: "working on"/"supporting"/"partnering" are not
// awards; bidder is never winner unless stated; prequalified is never awarded;
// mention is not participation; MOU is not a contract award.

import type { SourceRef } from "../../contracts/types";

export type ProjectPredicate =
  | "OWNS" | "DEVELOPS" | "DESIGNS" | "MANAGES" | "AWARDED_MAIN_CONTRACT_FOR"
  | "EPC_FOR" | "APPOINTED_TO" | "SUBCONTRACTOR_FOR" | "SUPPLIES"
  | "JOINT_VENTURE_PARTNER_ON" | "WON_LOT" | "BID_FOR" | "PREQUALIFIED_FOR"
  // Australian overlay predicates (produced ONLY by src/leads/au/relationships.ts;
  // none of these is an award — the AU confusion bars hold by type):
  | "PANEL_MEMBER_OF" | "PREFERRED_TENDERER_FOR" | "REGISTERED_ON_SCHEME";

export type CommercialRole =
  | "winner" | "bidder" | "shortlisted_bidder" | "prequalified_party" | "consultant"
  | "project_manager" | "developer" | "epc" | "main_contractor" | "subcontractor"
  | "supplier" | "operator" | "financier" | "regulator"
  // Australian overlay roles (never award-grade):
  | "panel_member" | "preferred_tenderer" | "scheme_registrant";

export interface RelationshipEdge {
  subjectEntityId: string;
  subjectName: string;
  predicate: ProjectPredicate;
  objectEntityId: string; // project/opportunity
  objectName: string;
  role: CommercialRole;
  direct: boolean;
  sourceUrl: string;
  publicationDate?: string;
  evidenceSpan: string;
  page?: number;
  cell?: { row: number; col: number };
  confidence: number;
  sourceAuthority: SourceRef["sourceTier"];
  firstSeenAt: string;
  lastConfirmedAt: string;
  missionId?: string;
  extractionMethod: "phrase_rule" | "table" | "model";
}

// Award-grade phrases (explicit award/appointment) → predicate + role.
const AWARD_RULES: Array<{ re: RegExp; predicate: ProjectPredicate; role: CommercialRole }> = [
  { re: /\bawarded (?:the )?(?:main |epc )?contract to\b|\b(?:main )?contract (?:was |has been )?awarded to\b/i, predicate: "AWARDED_MAIN_CONTRACT_FOR", role: "main_contractor" },
  { re: /\bEPC contract (?:was |has been )?awarded to\b|\bnamed (?:as )?EPC contractor\b|\bselected as EPC\b/i, predicate: "EPC_FOR", role: "epc" },
  { re: /\bappointed (?:as )?(?:the )?(?:design )?consultant\b|\bawarded (?:the )?(?:design )?consultancy\b/i, predicate: "DESIGNS", role: "consultant" },
  { re: /\bappointed (?:as )?(?:the )?project manager\b/i, predicate: "MANAGES", role: "project_manager" },
  { re: /\bawarded (?:a )?subcontract to\b|\bsubcontracted to\b/i, predicate: "SUBCONTRACTOR_FOR", role: "subcontractor" },
  { re: /\bselected as (?:the )?supplier\b|\bawarded (?:the )?supply (?:contract|package)\b/i, predicate: "SUPPLIES", role: "supplier" },
  { re: /\bwon (?:lot|package)\b/i, predicate: "WON_LOT", role: "winner" },
  { re: /\bformed (?:a )?joint venture\b|\bJV (?:with|partner)\b/i, predicate: "JOINT_VENTURE_PARTNER_ON", role: "main_contractor" },
  { re: /\bprequalified (?:for|to)\b|\bpre-qualified (?:for|to)\b|\bshortlisted for\b/i, predicate: "PREQUALIFIED_FOR", role: "prequalified_party" },
  { re: /\b(?:submitted a bid|bid for|tendered for|is bidding)\b/i, predicate: "BID_FOR", role: "bidder" },
  { re: /\bdeveloped by\b|\bdeveloper of\b/i, predicate: "DEVELOPS", role: "developer" },
  { re: /\bowned by\b|\bowner of\b/i, predicate: "OWNS", role: "developer" },
];

// NON-award phrases that must NEVER become award relationships (hard rules).
const NON_AWARD = /\b(working on|supporting|partnering with|in talks|exploring|memorandum of understanding|\bMOU\b|signed an MOU|intends to|plans to|expected to be awarded|shortlist(?:ed)? to bid|is a partner|collaborat)/i;

const COMPANY = /\b([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+){0,5}\s+(?:LLC|L\.L\.C|WLL|W\.L\.L|PJSC|PSC|Co\.?|Company|Contracting|Construction|Engineering|Industries|Group|Est\.?|Establishment|International|Technologies|Systems|Consultants?|Partners))\b/g;

export interface ExtractionInput {
  text: string;
  projectEntityId: string;
  projectName: string;
  sourceUrl: string;
  sourceAuthority: SourceRef["sourceTier"];
  publicationDate?: string;
  now: string;
  missionId?: string;
}

export interface ExtractionResult {
  edges: RelationshipEdge[];
  rejectedNonAward: string[]; // sentences that looked relationship-y but were MOU/intent/etc.
}

/** Extract relationship edges. Each award rule requires an explicit award phrase
 *  AND a nearby company; MOU/intent/mention sentences are rejected. */
export function extractRelationships(input: ExtractionInput): ExtractionResult {
  const edges: RelationshipEdge[] = [];
  const rejectedNonAward: string[] = [];
  const seen = new Set<string>();
  for (const sentence of input.text.split(/(?<=[.!?])\s+|\n+/)) {
    // Reject non-award phrasing outright (bidder/MOU/intent never award).
    if (NON_AWARD.test(sentence)) {
      // Still allow explicit BID_FOR / PREQUALIFIED (they are their own roles),
      // but block anything that would otherwise map to an award predicate.
      const isBidLike = /\bbid for\b|\btendered for\b|\bprequalif/i.test(sentence);
      if (!isBidLike) { rejectedNonAward.push(sentence.trim().slice(0, 160)); continue; }
    }
    for (const rule of AWARD_RULES) {
      if (!rule.re.test(sentence)) continue;
      // Award predicates require the sentence to NOT be an MOU/intent (double-guard).
      const awardPredicates: ProjectPredicate[] = ["AWARDED_MAIN_CONTRACT_FOR", "EPC_FOR", "SUBCONTRACTOR_FOR", "SUPPLIES", "WON_LOT"];
      if (awardPredicates.includes(rule.predicate) && NON_AWARD.test(sentence)) { rejectedNonAward.push(sentence.trim().slice(0, 160)); continue; }
      COMPANY.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = COMPANY.exec(sentence)) !== null) {
        const name = m[1]!.trim();
        const key = `${rule.predicate}|${name.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({
          subjectEntityId: `company.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
          subjectName: name,
          predicate: rule.predicate,
          objectEntityId: input.projectEntityId,
          objectName: input.projectName,
          role: rule.role,
          direct: true, // explicit phrase = direct
          sourceUrl: input.sourceUrl,
          publicationDate: input.publicationDate,
          evidenceSpan: sentence.trim().slice(0, 240),
          confidence: rule.role === "winner" || rule.role === "main_contractor" || rule.role === "epc" ? 0.8 : 0.7,
          sourceAuthority: input.sourceAuthority,
          firstSeenAt: input.now,
          lastConfirmedAt: input.now,
          missionId: input.missionId,
          extractionMethod: "phrase_rule",
        });
      }
    }
  }
  return { edges, rejectedNonAward };
}
