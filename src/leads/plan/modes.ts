// Executable research modes (Phase 3). A mode is a RUNTIME STRATEGY object the
// pipeline runners consume — it filters sources, sets depth/budget knobs,
// defines required outputs, and owns stop/escalation predicates. Modes alter
// execution; they are not prompt garnish.

import type { ResearchSource, SourceAuthority } from "../registry/types";

export type ResearchMode =
  | "reconnaissance"
  | "breadth"
  | "depth"
  | "verification"
  | "contradiction"
  | "document"
  | "entity_resolution"
  | "temporal"
  | "requirements"
  | "opportunity"
  | "competitive"
  | "cross_jurisdiction"
  | "weak_signal"
  | "negative_space"
  | "red_team";

export const RESEARCH_MODES: readonly ResearchMode[] = [
  "reconnaissance", "breadth", "depth", "verification", "contradiction",
  "document", "entity_resolution", "temporal", "requirements", "opportunity",
  "competitive", "cross_jurisdiction", "weak_signal", "negative_space", "red_team",
];

export interface ModeCoverageCriterion {
  dimension: string;
  bar: string;
}

export interface ModeExecutionKnobs {
  /** Registry filter: which sources this mode will touch. */
  sourceFilter: (s: ResearchSource) => boolean;
  /** Preferred order of authorities (first = try first). */
  authorityOrder: SourceAuthority[];
  /** Max sources to touch per target entity before stopping. */
  maxSourcesPerEntity: number;
  /** Max fetches per source (mode-level politeness/depth cap). */
  maxPagesPerSource: number;
  /** May follow discovery pointers (search/news) beyond seed sources. */
  discoveryAllowed: boolean;
  /** May this mode conclude commercially? (recon must not) */
  mayConcludeCommercially: boolean;
  /** Budget multiplier relative to mission default (depth spends more). */
  budgetWeight: number;
}

export interface ModeStrategy {
  mode: ResearchMode;
  purpose: string;
  sourceStrategy: string;
  toolPreferences: string[];
  requiredOutputs: string[];
  coverageCriteria: ModeCoverageCriterion[];
  stopConditions: string[];
  escalationConditions: string[];
  budgetBehavior: string;
  suitableRoles: string[]; // deterministic module vs codex profile
  planRevisionTriggers: string[];
  knobs: ModeExecutionKnobs;
}

const officialFirst: SourceAuthority[] = [
  "official_primary", "official_secondary", "industry_primary", "reputable_secondary", "discovery_only",
];

function knobs(over: Partial<ModeExecutionKnobs>): ModeExecutionKnobs {
  return {
    sourceFilter: (s) => s.enabled,
    authorityOrder: officialFirst,
    maxSourcesPerEntity: 5,
    maxPagesPerSource: 20,
    discoveryAllowed: false,
    mayConcludeCommercially: true,
    budgetWeight: 1,
    ...over,
  };
}

export const MODE_STRATEGIES: Record<ResearchMode, ModeStrategy> = {
  reconnaissance: {
    mode: "reconnaissance",
    purpose: "Broad source discovery, entity map, terminology, likely source classes, unknowns. No final commercial conclusions.",
    sourceStrategy: "touch every enabled source class shallowly; record access outcomes; map the entity landscape",
    toolPreferences: ["adapter", "map/sitemap", "static_fetch"],
    requiredOutputs: ["entity_map", "source_class_outcomes", "terminology_notes", "unknowns"],
    coverageCriteria: [{ dimension: "source_class", bar: "every enabled class attempted at least once" }],
    stopConditions: ["all enabled source classes attempted", "per-source page cap reached"],
    escalationConditions: ["an official source class is entirely blocked"],
    budgetBehavior: "cheap: shallow caps, native fetch only",
    suitableRoles: ["deterministic"],
    planRevisionTriggers: ["new source class discovered", "expected source class inaccessible"],
    knobs: knobs({ maxPagesPerSource: 3, mayConcludeCommercially: false, budgetWeight: 0.3 }),
  },
  breadth: {
    mode: "breadth",
    purpose: "Wide discovery of companies/projects/opportunities across the selected source classes.",
    sourceStrategy: "official registers and portals first, then news; cap depth per source to maximise variety",
    toolPreferences: ["adapter", "rss", "sitemap", "static_fetch"],
    requiredOutputs: ["discovered_entities", "discovery_provenance", "per_source_counts"],
    coverageCriteria: [{ dimension: "geography", bar: "every mission geography has ≥1 successful discovery source or a recorded block" }],
    stopConditions: ["discovery cap reached", "diminishing returns: <10% new entities across 2 consecutive batches"],
    escalationConditions: ["duplicate rate >30% suggests source overlap misconfiguration"],
    budgetBehavior: "moderate; spread over sources rather than deep per source",
    suitableRoles: ["deterministic"],
    planRevisionTriggers: ["new company discovered", "new buyer/EPC relationship appears"],
    knobs: knobs({ maxPagesPerSource: 10, budgetWeight: 1 }),
  },
  depth: {
    mode: "depth",
    purpose: "Exhaustive investigation of selected entities: official sources first, related documents, historical changes, project/client references, evidence gaps.",
    sourceStrategy: "official-first per entity; follow the entity's own site + documents; pull register/portal records",
    toolPreferences: ["adapter", "browser_render", "document extraction"],
    requiredOutputs: ["company_profile", "documents", "project_references", "evidence_gaps", "change_history"],
    coverageCriteria: [{ dimension: "company", bar: "each selected entity: site sections + documents + register presence attempted" }],
    stopConditions: ["per-entity source cap", "no new material fields across last 3 pages"],
    escalationConditions: ["identity ambiguity discovered mid-enrichment"],
    budgetBehavior: "expensive; reserved for entities that passed relevance thresholds",
    suitableRoles: ["deterministic", "codex_synthesis"],
    planRevisionTriggers: ["weak signal justifies deeper research", "official source contradicts an earlier finding"],
    knobs: knobs({ maxSourcesPerEntity: 10, maxPagesPerSource: 30, budgetWeight: 2 }),
  },
  verification: {
    mode: "verification",
    purpose: "Re-verify load-bearing claims on official sources; refresh lastConfirmedAt; re-tier where evidence improved.",
    sourceStrategy: "only official_primary/official_secondary; exact URLs from existing provenance",
    toolPreferences: ["static_fetch", "browser_render"],
    requiredOutputs: ["verification_results", "re_tier_events"],
    coverageCriteria: [{ dimension: "evidence_requirement", bar: "every gate-adjacent claim re-verified or honestly blocked" }],
    stopConditions: ["all queued claims processed"],
    escalationConditions: ["verification contradicts a published finding"],
    budgetBehavior: "cheap per claim; volume-bounded",
    suitableRoles: ["deterministic"],
    planRevisionTriggers: ["a tender amendment changes timing", "a source is blocked"],
    knobs: knobs({ sourceFilter: (s) => s.enabled && (s.authority === "official_primary" || s.authority === "official_secondary"), maxPagesPerSource: 5, budgetWeight: 0.5 }),
  },
  contradiction: {
    mode: "contradiction",
    purpose: "Actively search for evidence AGAINST current findings (wrong entity, stale project, contradicting official record).",
    sourceStrategy: "official sources + news for the same entities, looking for conflicting values",
    toolPreferences: ["static_fetch", "news clustering", "document extraction"],
    requiredOutputs: ["conflicts", "disconfirming_evidence"],
    coverageCriteria: [{ dimension: "lead_dimension", bar: "every accepted lead has had a contradiction pass" }],
    stopConditions: ["all target findings checked once"],
    escalationConditions: ["material contradiction on an accepted lead"],
    budgetBehavior: "moderate; targeted at accepted/near-accepted findings",
    suitableRoles: ["deterministic", "codex_audit"],
    planRevisionTriggers: ["official source contradicts an earlier finding"],
    knobs: knobs({ maxPagesPerSource: 8, budgetWeight: 0.8 }),
  },
  document: {
    mode: "document",
    purpose: "Deep document work: tender packs, award PDFs, manuals, capability statements.",
    sourceStrategy: "documents already discovered by other modes; official documents first",
    toolPreferences: ["pdf/docx/xlsx extraction", "doc structure"],
    requiredOutputs: ["document_records", "extracted_entities", "document_provenance"],
    coverageCriteria: [{ dimension: "document", bar: "every discovered official document fetched or honestly failed" }],
    stopConditions: ["document queue empty", "per-mission document cap"],
    escalationConditions: ["scanned/OCR-required documents accumulate (no OCR in v1)"],
    budgetBehavior: "bandwidth-heavy; asset caps apply",
    suitableRoles: ["deterministic"],
    planRevisionTriggers: ["a document names new companies/projects"],
    knobs: knobs({ maxPagesPerSource: 50, budgetWeight: 1.2 }),
  },
  entity_resolution: {
    mode: "entity_resolution",
    purpose: "Strong-key dedup/merge of discovered entities; ambiguity goes to humans, never fuzzy-merged.",
    sourceStrategy: "no fetching — operates on the graph; may fetch official registers to obtain strong keys",
    toolPreferences: ["resolveCompanies (strong keys)", "register lookups"],
    requiredOutputs: ["merge_groups", "ambiguous_merges_queue"],
    coverageCriteria: [{ dimension: "company", bar: "every discovered company passed through resolution" }],
    stopConditions: ["all entities processed"],
    escalationConditions: ["ambiguous merge involving an accepted lead"],
    budgetBehavior: "cheap/deterministic",
    suitableRoles: ["deterministic"],
    planRevisionTriggers: ["entity_resolution_changed"],
    knobs: knobs({ maxPagesPerSource: 2, budgetWeight: 0.2 }),
  },
  temporal: {
    mode: "temporal",
    purpose: "Timeline construction: what changed when (projects, registrations, certifications, awards); trigger freshness/decay.",
    sourceStrategy: "change-detection records + dated news + document dates",
    toolPreferences: ["change detection", "news timestamps"],
    requiredOutputs: ["timelines", "trigger_candidates", "decay_flags"],
    coverageCriteria: [{ dimension: "time_period", bar: "mission time window covered for each target entity" }],
    stopConditions: ["window covered"],
    escalationConditions: ["timing invented rather than sourced"],
    budgetBehavior: "cheap",
    suitableRoles: ["deterministic"],
    planRevisionTriggers: ["a trigger appears/expires"],
    knobs: knobs({ maxPagesPerSource: 5, budgetWeight: 0.4 }),
  },
  requirements: {
    mode: "requirements",
    purpose: "Buyer/portal/tender requirement capture under P1–P5 (feeds Team 2).",
    sourceStrategy: "buyer's own portal/documents only for gates; regulators as inference tier",
    toolPreferences: ["adapter", "document extraction"],
    requiredOutputs: ["requirement_candidates", "gate_promotion_queue"],
    coverageCriteria: [{ dimension: "buyer", bar: "each target buyer's registration/prequal pages attempted" }],
    stopConditions: ["target buyers covered"],
    escalationConditions: ["a gate would rest on non-buyer sources"],
    budgetBehavior: "moderate",
    suitableRoles: ["deterministic", "analyst_profile"],
    planRevisionTriggers: ["requirement changes on a monitored buyer"],
    knobs: knobs({ maxPagesPerSource: 15, budgetWeight: 1 }),
  },
  opportunity: {
    mode: "opportunity",
    purpose: "Direct opportunity capture: tenders, EOI/RFQ/RFP, amendments, awards, reissues, upcoming packages.",
    sourceStrategy: "procurement portals/adapters first; buyer procurement pages; project sites",
    toolPreferences: ["adapter", "browser_render"],
    requiredOutputs: ["opportunity_packages", "coverage_report"],
    coverageCriteria: [{ dimension: "opportunity", bar: "every reachable portal walked to exhaustion or a disclosed cap" }],
    stopConditions: ["pagination exhausted", "disclosed cap"],
    escalationConditions: ["silent cap detected"],
    budgetBehavior: "moderate",
    suitableRoles: ["deterministic"],
    planRevisionTriggers: ["a relevant opportunity appears", "tender amendment changes timing"],
    knobs: knobs({ maxPagesPerSource: 40, budgetWeight: 1.2 }),
  },
  competitive: {
    mode: "competitive",
    purpose: "Map who else supplies the target buyers/sectors — concentration, incumbents, category coverage.",
    sourceStrategy: "award records first (who won what), then company sites",
    toolPreferences: ["adapter awards", "document extraction"],
    requiredOutputs: ["incumbent_map", "category_concentration"],
    coverageCriteria: [{ dimension: "buyer", bar: "award history sampled per target buyer" }],
    stopConditions: ["award history window covered"],
    escalationConditions: [],
    budgetBehavior: "moderate",
    suitableRoles: ["deterministic", "codex_synthesis"],
    planRevisionTriggers: ["competitor weakness signal appears"],
    knobs: knobs({ maxPagesPerSource: 20, budgetWeight: 0.8 }),
  },
  cross_jurisdiction: {
    mode: "cross_jurisdiction",
    purpose: "Match capability in one geography to demand in another (expansion-readiness, cross-border angles).",
    sourceStrategy: "compare graph across geographies; verify presence claims on official sources",
    toolPreferences: ["graph queries", "register lookups"],
    requiredOutputs: ["cross_border_matches", "expansion_signals"],
    coverageCriteria: [{ dimension: "geography", bar: "each geography pair with mission relevance compared" }],
    stopConditions: ["pairs exhausted"],
    escalationConditions: ["jurisdiction mixing (ICV/iktva) risk"],
    budgetBehavior: "cheap (graph-driven)",
    suitableRoles: ["deterministic", "codex_synthesis"],
    planRevisionTriggers: ["company enters a new geography"],
    knobs: knobs({ maxPagesPerSource: 5, budgetWeight: 0.5 }),
  },
  weak_signal: {
    mode: "weak_signal",
    purpose: "Early/indirect signals: consultant appointments, permits, financing, hiring, land awards, approvals, executive statements, registration windows, stage movement.",
    sourceStrategy: "news + agency announcement pages + project sites; every signal needs a dated source",
    toolPreferences: ["rss", "news clustering", "static_fetch"],
    requiredOutputs: ["weak_signals", "signal_provenance"],
    coverageCriteria: [{ dimension: "source_class", bar: "news + agency classes swept over the mission window" }],
    stopConditions: ["window swept", "signal cap"],
    escalationConditions: ["signal without dated source"],
    budgetBehavior: "cheap per item, volume-capped",
    suitableRoles: ["deterministic", "codex_synthesis"],
    planRevisionTriggers: ["a weak signal justifies deeper research"],
    knobs: knobs({ discoveryAllowed: true, maxPagesPerSource: 15, budgetWeight: 0.7 }),
  },
  negative_space: {
    mode: "negative_space",
    purpose: "What is expected but absent: unannounced packages, buyers without visible tenders, capable suppliers without registrations, capability with weak public evidence, active markets with thin supplier coverage.",
    sourceStrategy: "graph comparison against expectation templates; verify absences by RECORDING SEARCHED COVERAGE, never asserting non-existence",
    toolPreferences: ["graph queries", "coverage engine"],
    requiredOutputs: ["negative_space_findings (each with searched-coverage record)"],
    coverageCriteria: [{ dimension: "lead_dimension", bar: "every finding lists what was searched" }],
    stopConditions: ["expectation templates exhausted"],
    escalationConditions: ["absence phrased as fact instead of not-found"],
    budgetBehavior: "cheap (graph-driven)",
    suitableRoles: ["deterministic", "codex_synthesis"],
    planRevisionTriggers: ["a new opportunity angle emerges"],
    knobs: knobs({ maxPagesPerSource: 3, budgetWeight: 0.4 }),
  },
  red_team: {
    mode: "red_team",
    purpose: "Attempt to disprove lead relevance: wrong-entity risk, stale projects, overstated fit, contradictory evidence.",
    sourceStrategy: "target the lead's weakest evidence first; official sources for identity",
    toolPreferences: ["register lookups", "contradiction search"],
    requiredOutputs: ["disqualification_attempts", "surviving_leads", "killed_leads_with_reasons"],
    coverageCriteria: [{ dimension: "lead_dimension", bar: "every high-priority lead red-teamed before operator review" }],
    stopConditions: ["all high-priority leads processed"],
    escalationConditions: ["lead killed after operator had seen it"],
    budgetBehavior: "moderate; only high-priority leads",
    suitableRoles: ["codex_audit", "deterministic"],
    planRevisionTriggers: ["a lead fails qualification"],
    knobs: knobs({ maxPagesPerSource: 8, budgetWeight: 0.6 }),
  },
};
