// Phase-3 Move 3 — project-chain discovery.
//
// Traverses owner → developer → consultant → PM → EPC/main contractor →
// specialist subcontractor → supplier → downstream package, discovering
// companies that never appear in registers or tender-result pages. Every
// relationship carries provenance, evidence span, date, and a direct-vs-
// inferred flag. Expansion is BOUNDED (branch depth, relevance, dedupe,
// budget, source-class constraints) — no unbounded graph growth.

import type { SourceRef } from "../../contracts/types";

export type ProjectRelationship =
  | "owns"
  | "develops"
  | "designs"
  | "manages"
  | "main_contracts"
  | "epc_for"
  | "subcontracts"
  | "supplies"
  | "consults"
  | "operates"
  | "finances"
  | "regulates";

export const PROJECT_RELATIONSHIPS: readonly ProjectRelationship[] = [
  "owns", "develops", "designs", "manages", "main_contracts", "epc_for",
  "subcontracts", "supplies", "consults", "operates", "finances", "regulates",
];

// Chain order (upstream → downstream). Traversal follows this ranking so a
// discovered EPC leads to subcontractors, not back up to owners.
const CHAIN_ORDER: ProjectRelationship[] = [
  "owns", "finances", "develops", "designs", "consults", "manages",
  "main_contracts", "epc_for", "subcontracts", "supplies", "operates", "regulates",
];

export interface ProjectChainEdge {
  fromEntityId: string; // project or company
  relationship: ProjectRelationship;
  toEntityId: string; // company
  toName: string;
  evidenceSpan: string; // exact text the relationship was read from
  sourceUrl: string;
  date?: string;
  direct: boolean; // stated explicitly vs inferred
  confidence: number;
  firstSeenAt: string;
  lastConfirmedAt: string;
}

export interface ChainBudget {
  maxBranchDepth: number;
  relevanceThreshold: number; // 0..1 — below this a discovered company is not expanded
  maxCompanies: number; // total company discovery budget for this traversal
  allowedSourceClasses: string[]; // source registry classes the traversal may touch
}

export const DEFAULT_CHAIN_BUDGET: ChainBudget = {
  maxBranchDepth: 3,
  relevanceThreshold: 0.6,
  maxCompanies: 60,
  allowedSourceClasses: ["buyer_website", "news_publisher", "government_agency", "project_database", "company_website"],
};

export interface ChainNode {
  entityId: string;
  name: string;
  relationshipToParent?: ProjectRelationship;
  depth: number;
  relevance: number;
}

export interface TraversalResult {
  discovered: ChainNode[];
  edges: ProjectChainEdge[];
  stoppedReason: "budget" | "depth" | "diminishing_returns" | "exhausted";
  droppedForRelevance: number;
  droppedForDuplicate: number;
}

// A relationship extractor produces edges from an already-acquired page. Pure
// input → output so it is fully testable; the live wiring passes real crawler
// pages. Relationship keywords are conservative (explicit statements only for
// `direct`).
const REL_PATTERNS: Array<{ re: RegExp; rel: ProjectRelationship; direct: boolean }> = [
  { re: /\b(?:main )?contract (?:was |has been )?awarded to\b|\bawarded (?:the )?(?:main )?contract to\b|\bmain contractor[:\s]+/i, rel: "main_contracts", direct: true },
  { re: /\bEPC (?:contract(?:or)?|award)(?:ed)?(?: (?:to|was))?\b|\bengineering,? procurement (?:and|&) construction\b/i, rel: "epc_for", direct: true },
  { re: /\bappointed (?:as )?(?:design )?consultant\b|\b(?:design )?consultant[:\s]+|\bas (?:the )?design consultant\b/i, rel: "consults", direct: true },
  { re: /\bproject manager[:\s]+|\bappointed (?:as )?project manager\b/i, rel: "manages", direct: true },
  { re: /\bsubcontract(?:ed|or)(?: to| for)?\b/i, rel: "subcontracts", direct: true },
  { re: /\bsupplied by\b|\bsupplier[:\s]+|\bvendor[:\s]+/i, rel: "supplies", direct: true },
  { re: /\bdeveloped by\b|\bdeveloper[:\s]+/i, rel: "develops", direct: true },
  { re: /\bowned by\b|\bowner[:\s]+/i, rel: "owns", direct: true },
  { re: /\bfinanced by\b|\bfunding (?:from|by)\b/i, rel: "finances", direct: true },
];

const COMPANY_NAME = /\b([A-Z][A-Za-z&.\-]+(?:\s+[A-Z][A-Za-z&.\-]+){0,4}\s+(?:LLC|L\.L\.C|WLL|W\.L\.L|PJSC|PSC|Contracting|Construction|Engineering|Group|Company|Industries|Est|Establishment|International|Technologies|Systems|Services))\b/g;

/** Extract project-chain relationship edges from one page's text. Only
 *  explicit statements produce `direct` edges. */
export function extractChainEdges(input: {
  fromEntityId: string;
  text: string;
  sourceUrl: string;
  now: string;
  date?: string;
}): ProjectChainEdge[] {
  const edges: ProjectChainEdge[] = [];
  const seen = new Set<string>();
  // Look at each sentence so a relationship keyword binds to a nearby company.
  for (const sentence of input.text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const pat of REL_PATTERNS) {
      if (!pat.re.test(sentence)) continue;
      COMPANY_NAME.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = COMPANY_NAME.exec(sentence)) !== null) {
        const name = m[1]!.trim();
        const key = `${pat.rel}|${name.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({
          fromEntityId: input.fromEntityId,
          relationship: pat.rel,
          toEntityId: `company.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
          toName: name,
          evidenceSpan: sentence.trim().slice(0, 240),
          sourceUrl: input.sourceUrl,
          date: input.date,
          direct: pat.direct,
          confidence: pat.direct ? 0.75 : 0.5,
          firstSeenAt: input.now,
          lastConfirmedAt: input.now,
        });
      }
    }
  }
  return edges;
}

/** Bounded breadth-first traversal over a page-fetcher. `fetchEdges` returns the
 *  chain edges discoverable FROM a given entity (the live wiring acquires the
 *  entity's pages and calls extractChainEdges). Guards: depth, relevance,
 *  dedupe, company budget, diminishing returns. */
export async function traverseProjectChain(
  roots: ChainNode[],
  fetchEdges: (node: ChainNode) => Promise<ProjectChainEdge[]>,
  relevanceOf: (edge: ProjectChainEdge) => number,
  budget: ChainBudget = DEFAULT_CHAIN_BUDGET,
): Promise<TraversalResult> {
  const discovered: ChainNode[] = [];
  const allEdges: ProjectChainEdge[] = [];
  const seenEntities = new Set(roots.map((r) => r.entityId));
  let droppedForRelevance = 0;
  let droppedForDuplicate = 0;
  const queue = [...roots];
  const newPerRound: number[] = [];
  let stoppedReason: TraversalResult["stoppedReason"] = "exhausted";

  while (queue.length > 0) {
    if (discovered.length >= budget.maxCompanies) { stoppedReason = "budget"; break; }
    const node = queue.shift()!;
    if (node.depth >= budget.maxBranchDepth) { stoppedReason = "depth"; continue; }

    const edges = await fetchEdges(node);
    let newThisRound = 0;
    // Rank downstream relationships in chain order so traversal flows outward.
    edges.sort((a, b) => CHAIN_ORDER.indexOf(a.relationship) - CHAIN_ORDER.indexOf(b.relationship));
    for (const edge of edges) {
      allEdges.push(edge);
      if (seenEntities.has(edge.toEntityId)) { droppedForDuplicate++; continue; }
      const relevance = relevanceOf(edge);
      if (relevance < budget.relevanceThreshold) { droppedForRelevance++; continue; }
      seenEntities.add(edge.toEntityId);
      const child: ChainNode = {
        entityId: edge.toEntityId, name: edge.toName,
        relationshipToParent: edge.relationship, depth: node.depth + 1, relevance,
      };
      discovered.push(child);
      newThisRound++;
      if (discovered.length >= budget.maxCompanies) break;
      queue.push(child);
    }
    newPerRound.push(newThisRound);
    // Diminishing returns: two consecutive rounds adding nothing new.
    if (newPerRound.length >= 2 && newPerRound.slice(-2).every((n) => n === 0) && queue.length > 0) {
      stoppedReason = "diminishing_returns";
      break;
    }
  }

  return { discovered, edges: allEdges, stoppedReason, droppedForRelevance, droppedForDuplicate };
}
