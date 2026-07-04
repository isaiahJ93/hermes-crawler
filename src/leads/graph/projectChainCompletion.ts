// Phase-6 Move 7 — project-chain completion engine.
//
// Uses newly-accepted edges to complete real project chains. Direct / inferred /
// unknown links stay separate; no downstream package is ever invented; ONE
// bounded research action per highest-value missing link; the persistent graph
// is reused before new research; stop on diminishing returns.

export type CoverageState = "direct" | "inferred" | "unknown";

export interface ProjectChainStatus {
  projectId: string;
  owner: CoverageState;
  developer: CoverageState;
  operator: CoverageState;
  financier: CoverageState;
  regulator: CoverageState;
  consultant: CoverageState;
  projectManager: CoverageState;
  epc: CoverageState;
  mainContractor: CoverageState;
  subcontractors: CoverageState;
  suppliers: CoverageState;
  workPackages: CoverageState;
  currentProcurement: CoverageState;
  evidenceFreshness: CoverageState;
  completeness: number;
  missingLinks: string[];
  nextBestResearchActions: string[];
}

// Role → chain slot (from accepted edges).
const ROLE_SLOT: Record<string, keyof Omit<ProjectChainStatus, "projectId" | "completeness" | "missingLinks" | "nextBestResearchActions">> = {
  owner: "owner", developer: "developer", operator: "operator", financier: "financier",
  regulator: "regulator", consultant: "consultant", project_manager: "projectManager",
  epc: "epc", main_contractor: "mainContractor", subcontractor: "subcontractors",
  supplier: "suppliers", buyer: "currentProcurement",
};

// Priority of missing links to research (highest-value first).
const RESEARCH_PRIORITY: Array<keyof ProjectChainStatus> = ["epc", "mainContractor", "consultant", "workPackages", "currentProcurement", "subcontractors", "suppliers", "developer", "owner"];

const RESEARCH_ACTION: Partial<Record<keyof ProjectChainStatus, string>> = {
  epc: "search EPC-award articles + contractor portfolios",
  mainContractor: "search main-contract award notices",
  consultant: "search consultant appointment announcements",
  workPackages: "fetch procurement plan / project brief documents",
  currentProcurement: "check buyer tender + registration pages",
  subcontractors: "fetch subcontract award notices",
  suppliers: "fetch supplier/category lists",
};

export interface ChainEdgeInput {
  role?: string;
  status: "accepted_direct" | "accepted_inferred";
  freshDays: number;
}

/** Build/refresh a project chain from accepted edges. direct beats inferred;
 *  no slot is invented. completeness = filled slots / total slots. */
export function completeProjectChain(projectId: string, edges: ChainEdgeInput[], opts: { staleDays: number; maxResearchActions: number }): ProjectChainStatus {
  const slots: Array<keyof Omit<ProjectChainStatus, "projectId" | "completeness" | "missingLinks" | "nextBestResearchActions">> =
    ["owner", "developer", "operator", "financier", "regulator", "consultant", "projectManager", "epc", "mainContractor", "subcontractors", "suppliers", "workPackages", "currentProcurement", "evidenceFreshness"];
  const status = Object.fromEntries(slots.map((s) => [s, "unknown" as CoverageState])) as Record<typeof slots[number], CoverageState>;
  let freshest = Infinity;

  for (const e of edges) {
    if (!e.role) continue;
    const slot = ROLE_SLOT[e.role];
    if (!slot) continue;
    const cov: CoverageState = e.status === "accepted_direct" ? "direct" : "inferred";
    // direct beats inferred; never downgrade.
    if (status[slot] === "unknown" || (status[slot] === "inferred" && cov === "direct")) status[slot] = cov;
    freshest = Math.min(freshest, e.freshDays);
  }
  status.evidenceFreshness = freshest === Infinity ? "unknown" : freshest <= opts.staleDays ? "direct" : "inferred";

  const filled = slots.filter((s) => status[s] !== "unknown").length;
  const completeness = Number((filled / slots.length).toFixed(3));
  const missingLinks = slots.filter((s) => status[s] === "unknown").map(String);

  // ONE bounded research action per highest-value missing link (capped).
  const nextBestResearchActions: string[] = [];
  for (const slot of RESEARCH_PRIORITY) {
    if (nextBestResearchActions.length >= opts.maxResearchActions) break;
    if (status[slot as keyof typeof status] === "unknown" && RESEARCH_ACTION[slot]) nextBestResearchActions.push(`${String(slot)}: ${RESEARCH_ACTION[slot]}`);
  }

  return { projectId, ...status, completeness, missingLinks, nextBestResearchActions };
}
