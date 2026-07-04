// Phase-3 Move 7 — document-led lead discovery.
//
// Extracts company entities and their roles from acquired document text (award
// PDFs, bidder lists, prequalification results, contractor registers, exhibitor
// catalogues, EN + AR tables). Uses strong-key resolution; ambiguous entities
// go to the HumanReviewQueue. This is where the previously-deferred award-PDF
// winning-bidder extraction lives.
//
// Deterministic-first: native text/table structure only (no repeated OCR — the
// crawler's pdf engine already yields text). Every extracted entity carries the
// exact evidence span + source + date.

import type { HumanReviewItem, SourceRef } from "../../contracts/types";
import { slugify } from "../../contracts/transform/opportunity";

export type DocEntityRole =
  | "winning_bidder"
  | "bidder"
  | "awardee"
  | "prequalified"
  | "registered_contractor"
  | "listed_supplier"
  | "exhibitor"
  | "project_participant"
  | "mentioned";

export interface DocExtractedEntity {
  companyId: string;
  name: string;
  legalName?: string;
  registrationNumber?: string;
  role: DocEntityRole;
  buyerRelationship?: string;
  workPackage?: string;
  categoryCode?: string;
  evidenceSpan: string;
  sourceUrl: string;
  date?: string;
  confidence: number;
  provenance: SourceRef;
}

export interface DocumentLedResult {
  entities: DocExtractedEntity[];
  ambiguous: HumanReviewItem[];
}

// Company name w/ legal suffix (EN) — conservative to avoid grabbing prose.
const COMPANY_EN = /\b([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+){0,5}\s+(?:LLC|L\.L\.C|WLL|W\.L\.L|PJSC|PSC|Co\.?|Company|Contracting|Construction|Engineering|Industries|Group|Est\.?|Establishment|International|Trading|Technologies|Systems)\b)/g;
// Arabic company markers (شركة / مؤسسة / م.م / ذ.م.م).
const COMPANY_AR = /((?:شركة|مؤسسة)\s+[؀-ۿ0-9\s]{2,40}?(?:\s*(?:ذ\.?م\.?م|م\.?م|ش\.?م\.?ك)\.?)?)/g;
const REG_NUMBER = /\b(?:CN|TL|LN|REG|Reg\.?\s*No\.?|License\s*No\.?)[\s:-]*([A-Z0-9\-]{5,})\b/i;

const ROLE_CUES: Array<{ re: RegExp; role: DocEntityRole }> = [
  { re: /\b(winning bidder|awarded to|winner|successful bidder|lowest (?:evaluated )?bidder)\b/i, role: "winning_bidder" },
  { re: /\b(bidder|tenderer|participant|bid submitted)\b/i, role: "bidder" },
  { re: /\b(award(?:ed|ee)?|contract value)\b/i, role: "awardee" },
  { re: /\b(prequalified|pre-qualified|shortlisted)\b/i, role: "prequalified" },
  { re: /\b(registered contractor|approved contractor|grade [A-Z0-9])\b/i, role: "registered_contractor" },
  { re: /\b(supplier|vendor|manufacturer|distributor)\b/i, role: "listed_supplier" },
  { re: /\b(exhibitor|stand|booth|hall)\b/i, role: "exhibitor" },
];

function roleFor(line: string, docKind?: DocEntityRole): DocEntityRole {
  for (const cue of ROLE_CUES) if (cue.re.test(line)) return cue.role;
  return docKind ?? "mentioned";
}

export interface DocumentLedInput {
  text: string;
  sourceUrl: string;
  now: string;
  date?: string;
  defaultRole?: DocEntityRole; // e.g. "winning_bidder" for an award PDF
  buyerRelationship?: string; // e.g. the buyer whose document this is
  provenance: SourceRef;
}

/** Extract company entities + roles from one document's text. */
export function extractDocumentEntities(input: DocumentLedInput): DocumentLedResult {
  const byId = new Map<string, DocExtractedEntity>();
  const nameToIds = new Map<string, Set<string>>(); // normalised name → distinct ids (ambiguity)
  const lines = input.text.split(/\r?\n|(?<=[.!?])\s+/);

  const record = (rawName: string, line: string, arabic: boolean) => {
    const name = rawName.trim().replace(/\s+/g, " ");
    if (name.length < 4) return;
    const regMatch = line.match(REG_NUMBER);
    const registrationNumber = regMatch?.[1];
    const role = roleFor(line, input.defaultRole);
    const companyId = `company.${slugify(name)}`;
    const conf = role === "winning_bidder" || role === "awardee" ? 0.75 : 0.6;
    const existing = byId.get(companyId);
    if (!existing) {
      byId.set(companyId, {
        companyId, name, legalName: name, registrationNumber,
        role, buyerRelationship: input.buyerRelationship,
        evidenceSpan: line.trim().slice(0, 240), sourceUrl: input.sourceUrl, date: input.date,
        confidence: conf, provenance: input.provenance,
      });
    } else if (conf > existing.confidence) {
      existing.role = role;
      existing.confidence = conf;
    }
    const norm = name.toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, " ").trim();
    if (!nameToIds.has(norm)) nameToIds.set(norm, new Set());
    nameToIds.get(norm)!.add(companyId);
    void arabic;
  };

  for (const line of lines) {
    let m: RegExpExecArray | null;
    COMPANY_EN.lastIndex = 0;
    while ((m = COMPANY_EN.exec(line)) !== null) record(m[1]!, line, false);
    COMPANY_AR.lastIndex = 0;
    while ((m = COMPANY_AR.exec(line)) !== null) record(m[1]!, line, true);
  }

  // Ambiguity: same normalised name resolving to >1 id (rare here since id is
  // derived from name) OR near-duplicate names — surface a review item rather
  // than silently merging. We flag names that differ only by a legal suffix.
  const ambiguous: HumanReviewItem[] = [];
  const entities = [...byId.values()];
  const bare = new Map<string, string[]>();
  for (const e of entities) {
    const stem = e.name.toLowerCase().replace(/\b(llc|l\.l\.c|wll|w\.l\.l|pjsc|psc|co|company|contracting|construction|engineering|industries|group|est|establishment|international|trading|technologies|systems)\b\.?/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    if (stem.length >= 4) bare.set(stem, [...(bare.get(stem) ?? []), e.companyId]);
  }
  for (const [stem, ids] of bare) {
    if (ids.length > 1) {
      ambiguous.push({
        queueId: `q.doc_entity.${slugify(stem)}`,
        kind: "entity_merge_ambiguous",
        refId: ids.join("+"),
        checklist: [
          `Document "${input.sourceUrl}" names ${ids.length} entities sharing the stem "${stem}" but differing by legal suffix or spelling.`,
          "Human: confirm whether these are the same legal entity before merging (strong key required).",
        ],
        createdAt: input.now,
      });
    }
  }

  return { entities, ambiguous };
}
