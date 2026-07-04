// Phase-6 Move 4 — sentence-level relationship extraction v2.
//
// Extracts project/award/appointment/supplier/procurement relationships from
// article/document BODIES with sentence-level evidence + offsets. Deterministic
// lexical rules run first. The hard distinctions are non-negotiable: award vs
// announcement/MOU, bidder vs winner, prequalified vs awarded, consultant vs
// EPC, main vs sub, mention vs participation, planned vs completed.

export type PredicateV2 =
  | "OWNS_PROJECT" | "DEVELOPS_PROJECT" | "OPERATES_PROJECT" | "FINANCES_PROJECT" | "REGULATES_PROJECT"
  | "DESIGNS_PROJECT" | "MANAGES_PROJECT" | "CONSULTANT_FOR" | "EPC_FOR" | "MAIN_CONTRACTOR_FOR"
  | "SUBCONTRACTOR_FOR" | "SUPPLIES_PROJECT" | "AWARDED_CONTRACT_FOR" | "APPOINTED_TO_PROJECT"
  | "JOINT_VENTURE_ON" | "PARTNER_ON" | "WON_LOT" | "BID_FOR" | "SHORTLISTED_FOR"
  | "PREQUALIFIED_FOR" | "REGISTERED_WITH" | "ANNOUNCED_PROJECT" | "ISSUED_TENDER"
  | "OPENED_REGISTRATION" | "OPENED_PREQUALIFICATION";

export interface RelationshipEvidenceV2 {
  subjectId?: string;
  subjectRaw: string;
  predicate: PredicateV2;
  objectId?: string;
  objectRaw: string;
  role?: string;
  sentence: string;
  paragraph?: string;
  sourceUrl: string;
  publicationDate?: string;
  evidenceOffsets?: { start: number; end: number };
  extractionMethod: "lexical_rule" | "model";
  direct: boolean;
  confidence: number;
  sourceAuthority: string;
  reviewRequired: boolean;
}

// Lexical rules: explicit phrase → predicate + role + direct flag.
const RULES: Array<{ re: RegExp; predicate: PredicateV2; role: string; direct: boolean }> = [
  { re: /\bawarded (?:the )?(?:main |epc )?contract to\b|\b(?:main )?contract (?:was |has been )?awarded to\b/i, predicate: "AWARDED_CONTRACT_FOR", role: "main_contractor", direct: true },
  { re: /\bnamed (?:as )?(?:the )?EPC contractor\b|\bEPC contract (?:was |has been )?awarded to\b|\bselected as EPC\b/i, predicate: "EPC_FOR", role: "epc", direct: true },
  { re: /\bappointed (?:as )?(?:the )?(?:design )?consultant\b|\bawarded (?:the )?(?:design )?consultancy\b/i, predicate: "CONSULTANT_FOR", role: "consultant", direct: true },
  { re: /\bappointed (?:as )?(?:the )?project manager\b/i, predicate: "MANAGES_PROJECT", role: "project_manager", direct: true },
  { re: /\bawarded (?:a )?subcontract to\b|\bsubcontracted to\b|\bas (?:a )?subcontractor\b/i, predicate: "SUBCONTRACTOR_FOR", role: "subcontractor", direct: true },
  { re: /\bwill supply\b|\bselected as (?:the )?supplier\b|\bawarded (?:the )?supply (?:contract|package)\b/i, predicate: "SUPPLIES_PROJECT", role: "supplier", direct: true },
  { re: /\bwon (?:lot|package)\b/i, predicate: "WON_LOT", role: "winner", direct: true },
  { re: /\bformed (?:a )?joint venture\b|\bJV (?:with|partner)\b/i, predicate: "JOINT_VENTURE_ON", role: "jv_partner", direct: true },
  { re: /\bprequalified (?:for|to)\b|\bpre-qualified (?:for|to)\b/i, predicate: "PREQUALIFIED_FOR", role: "prequalified_party", direct: true },
  { re: /\bshortlisted (?:for|to bid)\b/i, predicate: "SHORTLISTED_FOR", role: "shortlisted_bidder", direct: true },
  { re: /\b(?:submitted a bid|bid for|tendered for|is bidding)\b/i, predicate: "BID_FOR", role: "bidder", direct: true },
  { re: /\bregistered (?:as (?:a )?supplier |with )\b/i, predicate: "REGISTERED_WITH", role: "registered_supplier", direct: true },
  { re: /\bdeveloped by\b|\bdeveloper of\b/i, predicate: "DEVELOPS_PROJECT", role: "developer", direct: true },
  { re: /\bowned by\b|\bowner of\b/i, predicate: "OWNS_PROJECT", role: "owner", direct: true },
  { re: /\bwill operate\b|\boperator of\b/i, predicate: "OPERATES_PROJECT", role: "operator", direct: true },
  { re: /\bfinanced by\b|\bproviding financing\b|\bfinancial close\b/i, predicate: "FINANCES_PROJECT", role: "financier", direct: true },
  { re: /\bannounced (?:the |a )?(?:new )?project\b|\bunveiled (?:the |a )?project\b/i, predicate: "ANNOUNCED_PROJECT", role: "owner", direct: true },
  { re: /\bissued (?:a )?tender\b|\bfloated (?:a )?tender\b|\blaunched (?:a )?tender\b/i, predicate: "ISSUED_TENDER", role: "buyer", direct: true },
  { re: /\bopened (?:supplier )?registration\b|\binvites? (?:supplier )?registration\b/i, predicate: "OPENED_REGISTRATION", role: "buyer", direct: true },
  { re: /\bopened prequalification\b|\binvites? prequalification\b/i, predicate: "OPENED_PREQUALIFICATION", role: "buyer", direct: true },
];

// Phrasing that must NEVER become an award/participation relationship.
const NON_COMMITTAL = /\b(working on|supporting|partnering with|in talks|exploring|memorandum of understanding|\bMOU\b|signed an MOU|intends to|plans to|expected to|is a partner|collaborat|located near|in the vicinity of)\b/i;
const AWARD_PREDICATES = new Set<PredicateV2>(["AWARDED_CONTRACT_FOR", "EPC_FOR", "SUBCONTRACTOR_FOR", "SUPPLIES_PROJECT", "WON_LOT", "MAIN_CONTRACTOR_FOR"]);

const COMPANY = /\b([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+){0,5}\s+(?:LLC|L\.L\.C|WLL|W\.L\.L|PJSC|PSC|Co\.?|Company|Contracting|Construction|Engineering|Industries|Group|International|Technologies|Systems|Consultants?|Partners))\b/g;

export interface ExtractV2Input {
  body: string;
  projectEntityId: string;
  projectName: string;
  sourceUrl: string;
  sourceAuthority: string;
  publicationDate?: string;
  now: string;
  resolveEntity?: (raw: string) => string | undefined;
}

export interface ExtractV2Result {
  relations: RelationshipEvidenceV2[];
  rejected: Array<{ sentence: string; reason: string }>;
}

/** Extract sentence-level relationships. Award rules require an explicit award
 *  phrase AND a company AND no non-committal phrasing. Every relation carries a
 *  reconstructable sentence + offsets. */
export function extractRelationshipsV2(input: ExtractV2Input): ExtractV2Result {
  const relations: RelationshipEvidenceV2[] = [];
  const rejected: Array<{ sentence: string; reason: string }> = [];
  const seen = new Set<string>();
  let cursor = 0;
  for (const sentence of input.body.split(/(?<=[.!?])\s+|\n+/)) {
    const start = input.body.indexOf(sentence, cursor);
    cursor = start + sentence.length;
    const nonCommittal = NON_COMMITTAL.test(sentence);
    for (const rule of RULES) {
      if (!rule.re.test(sentence)) continue;
      const isBidLike = rule.predicate === "BID_FOR" || rule.predicate === "PREQUALIFIED_FOR" || rule.predicate === "SHORTLISTED_FOR";
      if (nonCommittal && (AWARD_PREDICATES.has(rule.predicate) || (!isBidLike && rule.role !== "buyer" && rule.role !== "owner"))) {
        rejected.push({ sentence: sentence.trim().slice(0, 160), reason: "non-committal phrasing (MOU/intent/working-on/mention) — not an award/participation" });
        continue;
      }
      COMPANY.lastIndex = 0;
      let m: RegExpExecArray | null;
      let found = false;
      while ((m = COMPANY.exec(sentence)) !== null) {
        const name = m[1]!.trim();
        const key = `${rule.predicate}|${name.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found = true;
        relations.push({
          subjectRaw: name, subjectId: input.resolveEntity?.(name),
          predicate: rule.predicate, objectRaw: input.projectName, objectId: input.projectEntityId,
          role: rule.role, sentence: sentence.trim().slice(0, 300), sourceUrl: input.sourceUrl,
          publicationDate: input.publicationDate, evidenceOffsets: { start: Math.max(0, start), end: cursor },
          extractionMethod: "lexical_rule", direct: rule.direct,
          confidence: rule.role === "winner" || rule.role === "main_contractor" || rule.role === "epc" ? 0.8 : 0.7,
          sourceAuthority: input.sourceAuthority,
          reviewRequired: !input.resolveEntity?.(name) && name.length < 8,
        });
      }
      if (!found && (rule.role === "buyer" || rule.role === "owner")) {
        // Buyer/owner-scope events (tender issued, registration opened) may not
        // name a company — record with the object project as subject context.
        relations.push({
          subjectRaw: input.projectName, subjectId: input.projectEntityId,
          predicate: rule.predicate, objectRaw: input.projectName, objectId: input.projectEntityId,
          role: rule.role, sentence: sentence.trim().slice(0, 300), sourceUrl: input.sourceUrl,
          publicationDate: input.publicationDate, evidenceOffsets: { start: Math.max(0, start), end: cursor },
          extractionMethod: "lexical_rule", direct: true, confidence: 0.6, sourceAuthority: input.sourceAuthority, reviewRequired: false,
        });
      }
    }
  }
  return { relations, rejected };
}
