// Research Plan Compiler (Phase 2) — code-level planning, not prompt garnish.
//
// Deterministically expands a mission into questions, hypotheses, the buyer-
// ecosystem relationship chain, source classes (from the live registry),
// mode selections, dependent tasks, evidence requirements, coverage dimensions,
// stop conditions and revision triggers. Never a generic four-task plan: tasks
// are generated per source class × workstream × mode.

import type { ResearchSource } from "../registry/types";
import {
  JurisdictionScopeError, deriveAustralianGeographies, effectiveJurisdiction, jurisdictionOfGeo,
} from "../jurisdiction";
import { MODE_STRATEGIES, type ResearchMode } from "./modes";
import type {
  CoverageDimension,
  EvidenceRequirement,
  PlannedSourceClass,
  PlannedTask,
  ResearchMissionInput,
  ResearchPlan,
  ResearchQuestion,
  StopCondition,
  TaskDependency,
  TargetEntity,
  Workstream,
} from "./types";

// The 12 lead-definition dimensions (spec CORE BUSINESS PURPOSE).
export const LEAD_DIMENSIONS = [
  "identity", "activity", "geography", "buyer_project_relevance", "trigger",
  "applicable_opportunities", "public_evidence", "evidence_gaps",
  "vaultry_relevance", "contact_path", "provenance", "unknowns",
] as const;

// Buyer-ecosystem relationship chain the planner walks for supplier-side missions.
const ECOSYSTEM_CHAIN = [
  "owners_developers", "consultants", "epc_main_contractors",
  "mep_specialist_subcontractors", "suppliers", "registration_systems",
  "announced_projects", "awarded_contracts", "planned_projects",
] as const;

const DEPTH_MODES: Record<NonNullable<ResearchMissionInput["depth"]>, ResearchMode[]> = {
  quick: ["reconnaissance", "breadth", "entity_resolution"],
  standard: ["reconnaissance", "breadth", "depth", "entity_resolution", "verification", "opportunity", "temporal"],
  deep: [
    "reconnaissance", "breadth", "depth", "entity_resolution", "verification", "opportunity",
    "temporal", "document", "weak_signal", "contradiction",
  ],
  exhaustive: [
    "reconnaissance", "breadth", "depth", "entity_resolution", "verification", "opportunity",
    "temporal", "document", "weak_signal", "contradiction", "negative_space", "red_team",
    "competitive", "requirements", "cross_jurisdiction",
  ],
};

function matchGeo(source: ResearchSource, geos: string[]): boolean {
  if (geos.length === 0) return true;
  return source.geographies.includes("*") || source.geographies.some((g) => geos.includes(g));
}

function matchSector(source: ResearchSource, sectors: string[]): boolean {
  if (sectors.length === 0) return true;
  return (
    source.sectors.includes("*") ||
    source.sectors.includes("all") ||
    source.sectors.includes("government") ||
    source.sectors.some((s) => sectors.some((m) => s.includes(m) || m.includes(s)))
  );
}

/** Derive sectors from objective text when not given explicitly (deterministic keyword map). */
export function deriveSectors(objective: string, explicit?: string[]): string[] {
  if (explicit && explicit.length > 0) return explicit;
  const text = objective.toLowerCase();
  const map: Record<string, string[]> = {
    "data centre": ["data_centre", "construction", "mep", "energy"],
    "data center": ["data_centre", "construction", "mep", "energy"],
    industrial: ["industrial"],
    infrastructure: ["infrastructure", "construction"],
    energy: ["energy"],
    oil: ["oil_gas"],
    utility: ["utilities", "energy"],
    construction: ["construction"],
    epc: ["epc", "construction"],
    manufacturing: ["manufacturing", "industrial"],
  };
  const hits = Object.entries(map).filter(([k]) => text.includes(k)).flatMap(([, v]) => v);
  return [...new Set(hits)];
}

export function deriveGeographies(objective: string, explicit?: string[]): string[] {
  if (explicit && explicit.length > 0) return explicit;
  const text = objective.toLowerCase();
  const map: Record<string, string> = {
    uae: "AE", "abu dhabi": "AE", dubai: "AE", emirati: "AE",
    saudi: "SA", ksa: "SA", qatar: "QA", bahrain: "BH", oman: "OM", kuwait: "KW",
  };
  const hits = Object.entries(map).filter(([k]) => text.includes(k)).map(([, v]) => v);
  // D1: Australian tokens are word-bounded (never substrings) and short state
  // codes are case-sensitive — see src/leads/jurisdiction.ts. Purely additive:
  // objectives without Australian tokens derive exactly what they always did.
  hits.push(...deriveAustralianGeographies(objective));
  return [...new Set(hits)];
}

export function compileResearchPlan(
  input: ResearchMissionInput,
  registry: ResearchSource[],
): ResearchPlan {
  const depth = input.depth ?? "standard";
  const geos = deriveGeographies(input.objective, input.geographies);
  const sectors = deriveSectors(input.objective, input.sectors);
  const modes = DEPTH_MODES[depth];

  // ── D2: FAIL-CLOSED jurisdiction scope ──────────────────────────────────────
  // Only when the mission is jurisdiction-scoped. Unscoped legacy missions keep
  // the pre-overlay behaviour byte-for-byte (including empty-geos = match-all).
  let scopedRegistry = registry;
  if (input.jurisdiction) {
    const jur = input.jurisdiction;
    if (geos.length === 0) {
      throw new JurisdictionScopeError(
        `mission ${input.missionId}: objective geography is UNRESOLVED for a ${jur}-scoped mission — empty geography never means match-all; name the market explicitly`,
        { missionId: input.missionId, jurisdiction: jur, kind: "unresolved_geography" },
      );
    }
    const foreign = geos.filter((g) => jurisdictionOfGeo(g) !== jur);
    if (foreign.length > 0) {
      throw new JurisdictionScopeError(
        `mission ${input.missionId}: geography [${foreign.join(", ")}] resolves OUTSIDE the ${jur} jurisdiction — cross-jurisdiction missions are not compiled`,
        { missionId: input.missionId, jurisdiction: jur, kind: "foreign_geography" },
      );
    }
    scopedRegistry = registry.filter((s) => effectiveJurisdiction(s.jurisdiction) === jur);
    const eligibleScoped = scopedRegistry.filter((s) => matchGeo(s, geos) && matchSector(s, sectors));
    if (eligibleScoped.length === 0) {
      throw new JurisdictionScopeError(
        `mission ${input.missionId}: the ${jur} registry slice has NO eligible source for geos=[${geos.join(", ")}] sectors=[${sectors.join(", ")}] — admit sources first; the plan will not silently widen`,
        { missionId: input.missionId, jurisdiction: jur, kind: "empty_source_slice" },
      );
    }
  }

  // ── Questions: one per lead dimension, parameterised by the mission ────────
  const questions: ResearchQuestion[] = LEAD_DIMENSIONS.map((dim, i) => ({
    questionId: `q.${input.missionId}.${dim}`,
    question: {
      identity: `Which companies (legal identity, strong keys) are candidates for: ${input.objective}?`,
      activity: "What does each candidate actually do (services, sectors, capabilities), per its own site and official records?",
      geography: `Where does each candidate operate relative to [${geos.join(", ") || "mission geographies"}]?`,
      buyer_project_relevance: `Which buyers, projects and sectors connect each candidate to the mission${input.buyerTargets?.length ? ` (targets: ${input.buyerTargets.join(", ")})` : ""}?`,
      trigger: "What dated commercial trigger makes each candidate timely NOW (award, project, registration window, hire, expansion)?",
      applicable_opportunities: "Which tenders, registrations, prequalifications or future packages may apply to each candidate?",
      public_evidence: "What evidence is publicly visible for each candidate (certifications, registrations, references, HSE, capability statements)?",
      evidence_gaps: "What expected evidence was NOT FOUND in the reviewed sources (recorded as not-found, never as absence-of-fact)?",
      vaultry_relevance: "Why is each candidate commercially relevant to Vaultry's evidence/readiness services?",
      contact_path: "What PUBLIC contact path exists (company-domain role addresses, official channels — no private email guessing)?",
      provenance: "What sources support every material conclusion (both tier axes, per claim)?",
      unknowns: "What remains unknown or requires human review?",
    }[dim] as string,
    leadDimension: dim,
    requiredEvidence: dim === "identity" ? ["official register or company-site legal identity"] : ["sourceRef per material claim"],
    ...(i >= 0 ? {} : {}),
  }));

  // ── Hypotheses (tested, disconfirmable) ─────────────────────────────────────
  const hypotheses = [
    {
      hypothesisId: `h.${input.missionId}.award_pressure`,
      statement: "Companies that recently won or were shortlisted for relevant work face near-term registration/prequalification evidence pressure.",
      testedBy: [`t.${input.missionId}.awards`, `t.${input.missionId}.triggers`],
    },
    {
      hypothesisId: `h.${input.missionId}.capability_gap`,
      statement: "Capable suppliers with weak public evidence (no visible certs/registrations) are high-fit Vaultry leads.",
      testedBy: [`t.${input.missionId}.gaps`],
    },
    {
      hypothesisId: `h.${input.missionId}.ecosystem_chain`,
      statement: "Buyer/project activity implies downstream packages for subcontractors and suppliers before tenders become visible.",
      testedBy: [`t.${input.missionId}.angles`],
    },
  ];

  // ── Target entities from the ecosystem chain + explicit targets ────────────
  const targetEntities: TargetEntity[] = [
    ...(input.buyerTargets ?? []).map((b) => ({ entityType: "buyer", name: b, reason: "explicit mission target" })),
    ...ECOSYSTEM_CHAIN.map((stage) => ({
      entityType: "ecosystem_stage",
      name: stage,
      reason: "buyer-ecosystem relationship chain (owners → consultants → EPC → subs → suppliers → registrations → projects)",
    })),
  ];

  // ── Source classes from the live registry (jurisdiction slice when scoped) ──
  const eligible = scopedRegistry.filter((s) => matchGeo(s, geos) && matchSector(s, sectors));
  const classMap = new Map<string, PlannedSourceClass>();
  for (const s of eligible) {
    const blockedOrLogin = s.accessMethod === "blocked" || s.loginRequired || !s.enabled;
    const role: PlannedSourceClass["role"] = blockedOrLogin
      ? "blocked_recorded"
      : s.authority === "discovery_only"
        ? "discovery"
        : "evidence";
    const key = `${s.sourceType}:${s.authority}:${role}`;
    const existing = classMap.get(key);
    if (existing) existing.sourceIds.push(s.sourceId);
    else
      classMap.set(key, {
        classId: `sc.${input.missionId}.${classMap.size + 1}.${s.sourceType}`,
        sourceType: s.sourceType,
        authority: s.authority,
        sourceIds: [s.sourceId],
        role,
        notes: blockedOrLogin ? "recorded for coverage honesty; routes to HumanReviewQueue where applicable (D4)" : undefined,
      });
  }
  const sourceClasses = [...classMap.values()];

  // ── Workstreams ─────────────────────────────────────────────────────────────
  const workstreamDefs: Array<{ workstreamId: string; title: string; purpose: string; modes: ResearchMode[] }> = [
    { workstreamId: `ws.${input.missionId}.recon`, title: "Reconnaissance", purpose: "map sources + entities, no conclusions", modes: ["reconnaissance"] },
    { workstreamId: `ws.${input.missionId}.buyerside`, title: "Buyer & project side", purpose: "buyers, projects, tenders, awards, registrations", modes: modes.filter((m) => ["opportunity", "requirements", "competitive"].includes(m)) },
    { workstreamId: `ws.${input.missionId}.companyside`, title: "Company side", purpose: "discovery, resolution, enrichment, documents", modes: modes.filter((m) => ["breadth", "depth", "entity_resolution", "document"].includes(m)) },
    { workstreamId: `ws.${input.missionId}.signals`, title: "Signals & timing", purpose: "news, weak signals, timelines, triggers", modes: modes.filter((m) => ["weak_signal", "temporal"].includes(m)) },
    { workstreamId: `ws.${input.missionId}.qualification`, title: "Qualification & QA", purpose: "gaps, angles, assessment, contradiction, red team, review", modes: modes.filter((m) => ["contradiction", "negative_space", "red_team", "verification", "cross_jurisdiction"].includes(m)) },
  ];
  const workstreams: Workstream[] = workstreamDefs.filter(
    (w) => w.modes.length > 0 || w.workstreamId.endsWith(".recon"),
  );

  // ── Tasks: per workstream stage, parameterised by source classes ────────────
  const tasks: PlannedTask[] = [];
  const dependencies: TaskDependency[] = [];
  const t = (id: string) => `t.${input.missionId}.${id}`;

  const evidenceClasses = sourceClasses.filter((c) => c.role === "evidence");
  const portalClasses = evidenceClasses.filter((c) => ["procurement_portal", "tender_platform", "buyer_website", "government_agency", "government_register"].includes(c.sourceType));
  const newsClasses = evidenceClasses.filter((c) => c.sourceType === "news_publisher" || c.sourceType === "rss_feed");
  const directoryClasses = evidenceClasses.filter((c) => c.sourceType === "company_directory" || c.sourceType === "trade_association");

  tasks.push({
    taskId: t("recon"), workstreamId: workstreams[0]!.workstreamId, mode: "reconnaissance",
    title: "Shallow-probe every eligible source class; record access outcomes and entity landscape",
    action: "probe_source", sourceClassIds: sourceClasses.map((c) => c.classId),
    requiredOutputs: MODE_STRATEGIES.reconnaissance.requiredOutputs,
  });

  for (const [i, c] of portalClasses.entries()) {
    tasks.push({
      taskId: t(`portal_discovery_${i + 1}`), workstreamId: workstreams[1]?.workstreamId ?? workstreams[0]!.workstreamId,
      mode: "opportunity",
      title: `Walk ${c.sourceType} class (${c.sourceIds.join(", ")}) for tenders/awards/registrations`,
      action: c.sourceIds.some((id) => id.startsWith("src.adapter.")) ? "run_adapter" : "probe_source",
      sourceClassIds: [c.classId],
      requiredOutputs: ["opportunity_packages", "coverage_report", "discovered_companies(awards)"],
    });
    dependencies.push({ taskId: t(`portal_discovery_${i + 1}`), dependsOn: [t("recon")] });
  }

  for (const [i, c] of newsClasses.entries()) {
    tasks.push({
      taskId: t(`news_sweep_${i + 1}`), workstreamId: workstreams.find((w) => w.title.startsWith("Signals"))?.workstreamId ?? workstreams[0]!.workstreamId,
      mode: "weak_signal",
      title: `Sweep news class (${c.sourceIds.join(", ")}) for awards/projects/expansion/hiring signals`,
      action: "discover_feed", sourceClassIds: [c.classId],
      requiredOutputs: ["weak_signals", "commercial_events", "discovered_companies(news)"],
    });
    dependencies.push({ taskId: t(`news_sweep_${i + 1}`), dependsOn: [t("recon")] });
  }

  for (const [i, c] of directoryClasses.entries()) {
    tasks.push({
      taskId: t(`directory_${i + 1}`), workstreamId: workstreams.find((w) => w.title.startsWith("Company"))?.workstreamId ?? workstreams[0]!.workstreamId,
      mode: "breadth",
      title: `Ingest company directory class (${c.sourceIds.join(", ")})`,
      action: "probe_source", sourceClassIds: [c.classId],
      requiredOutputs: ["discovered_companies(directory)"],
    });
    dependencies.push({ taskId: t(`directory_${i + 1}`), dependsOn: [t("recon")] });
  }

  const discoveryTasks = tasks.filter((x) => x.taskId !== t("recon")).map((x) => x.taskId);

  tasks.push({
    taskId: t("resolve"), workstreamId: workstreams.find((w) => w.title.startsWith("Company"))!.workstreamId,
    mode: "entity_resolution",
    title: "Strong-key resolution of all discovered companies; ambiguity → HumanReviewQueue",
    action: "resolve_entities", sourceClassIds: [],
    requiredOutputs: ["merge_groups", "ambiguous_merges_queue"],
  });
  dependencies.push({ taskId: t("resolve"), dependsOn: discoveryTasks });

  if (modes.includes("depth")) {
    tasks.push({
      taskId: t("enrich"), workstreamId: workstreams.find((w) => w.title.startsWith("Company"))!.workstreamId,
      mode: "depth",
      title: "Official-first deep enrichment of relevance-thresholded companies (site sections, documents, references)",
      action: "enrich_company", sourceClassIds: evidenceClasses.map((c) => c.classId),
      requiredOutputs: MODE_STRATEGIES.depth.requiredOutputs,
      budget: { maxEnrichedCompanies: input.budget?.maxEnrichedCompanies },
    });
    dependencies.push({ taskId: t("enrich"), dependsOn: [t("resolve")] });
  }

  tasks.push({
    taskId: t("match"), workstreamId: workstreams.find((w) => w.title.startsWith("Buyer"))?.workstreamId ?? workstreams[0]!.workstreamId,
    mode: "opportunity",
    title: "Match companies ↔ buyers/projects/opportunities across the graph",
    action: "match_relationships", sourceClassIds: [],
    requiredOutputs: ["entity_matches", "relationship_provenance"],
  });
  dependencies.push({ taskId: t("match"), dependsOn: [modes.includes("depth") ? t("enrich") : t("resolve")] });

  tasks.push({
    taskId: t("awards"), workstreamId: workstreams.find((w) => w.title.startsWith("Buyer"))?.workstreamId ?? workstreams[0]!.workstreamId,
    mode: "temporal",
    title: "Detect dated triggers (awards, openings, hires, expansions) with decay",
    action: "detect_triggers", sourceClassIds: [],
    requiredOutputs: ["triggers", "decay_flags"],
  });
  dependencies.push({ taskId: t("awards"), dependsOn: [t("match")] });
  // alias kept for hypothesis reference
  tasks.push({
    taskId: t("triggers"), workstreamId: workstreams.find((w) => w.title.startsWith("Signals"))?.workstreamId ?? workstreams[0]!.workstreamId,
    mode: "temporal",
    title: "Fold weak signals into trigger candidates; expire stale ones",
    action: "detect_triggers", sourceClassIds: [],
    targets: ["weak_signal_fold"], // distinct sub-target — not a duplicate of the award/opening pass
    requiredOutputs: ["trigger_candidates"],
  });
  dependencies.push({ taskId: t("triggers"), dependsOn: [t("awards")] });

  tasks.push({
    taskId: t("gaps"), workstreamId: workstreams.find((w) => w.title.startsWith("Qualification"))!.workstreamId,
    mode: "negative_space",
    title: "Evidence-gap analysis (not-found phrasing, searched-coverage recorded)",
    action: "analyse_evidence_gaps", sourceClassIds: [],
    requiredOutputs: ["evidence_gap_signals"],
  });
  dependencies.push({ taskId: t("gaps"), dependsOn: [modes.includes("depth") ? t("enrich") : t("resolve")] });

  tasks.push({
    taskId: t("angles"), workstreamId: workstreams.find((w) => w.title.startsWith("Qualification"))!.workstreamId,
    mode: "opportunity",
    title: "Generate + validate opportunity angles (evidence-backed, disconfirmable)",
    action: "generate_angles", sourceClassIds: [],
    requiredOutputs: ["opportunity_angles"],
  });
  dependencies.push({ taskId: t("angles"), dependsOn: [t("match"), t("triggers"), t("gaps")] });

  tasks.push({
    taskId: t("assess"), workstreamId: workstreams.find((w) => w.title.startsWith("Qualification"))!.workstreamId,
    mode: "verification",
    title: "Explainable lead assessment (dimension scores, no fused score)",
    action: "assess_leads", sourceClassIds: [],
    requiredOutputs: ["lead_assessments"],
  });
  dependencies.push({ taskId: t("assess"), dependsOn: [t("angles")] });

  if (modes.includes("red_team")) {
    tasks.push({
      taskId: t("redteam"), workstreamId: workstreams.find((w) => w.title.startsWith("Qualification"))!.workstreamId,
      mode: "red_team",
      title: "Red-team high-priority leads (disprove relevance, wrong-entity, staleness)",
      action: "qa_review", sourceClassIds: [],
      requiredOutputs: MODE_STRATEGIES.red_team.requiredOutputs,
    });
    dependencies.push({ taskId: t("redteam"), dependsOn: [t("assess")] });
  }

  tasks.push({
    taskId: t("qa"), workstreamId: workstreams.find((w) => w.title.startsWith("Qualification"))!.workstreamId,
    mode: "contradiction",
    title: "Deterministic lint + Codex auditor review (fresh context, evidence-only)",
    action: "qa_review", sourceClassIds: [],
    requiredOutputs: ["qa_verdicts"],
  });
  dependencies.push({ taskId: t("qa"), dependsOn: [modes.includes("red_team") ? t("redteam") : t("assess")] });

  tasks.push({
    taskId: t("review"), workstreamId: workstreams.find((w) => w.title.startsWith("Qualification"))!.workstreamId,
    mode: "verification",
    title: "Operator review queue (accepted leads + HumanReviewQueue)",
    action: "operator_review", sourceClassIds: [],
    requiredOutputs: ["operator_queue"],
  });
  dependencies.push({ taskId: t("review"), dependsOn: [t("qa")] });

  // ── Evidence requirements ───────────────────────────────────────────────────
  const evidenceRequirements: EvidenceRequirement[] = [
    { requirementId: `er.${input.missionId}.identity`, claimKind: "company_identity", minimumAuthority: "official_primary", rule: "legal identity from an official register or the company's own site (JSON-LD/legal pages); never from news alone" },
    { requirementId: `er.${input.missionId}.buyer_rel`, claimKind: "buyer_relationship", minimumAuthority: "official_primary", rule: "buyer/project relationships need an official record (award, tender, register) or the company's own claim marked as self-declared" },
    { requirementId: `er.${input.missionId}.trigger`, claimKind: "trigger", minimumAuthority: "reputable_secondary", rule: "every trigger carries a dated source; news-only triggers are secondary tier and decay" },
    { requirementId: `er.${input.missionId}.contact`, claimKind: "contact", minimumAuthority: "official_primary", rule: "public role addresses on the company domain only; no private email guessing" },
    { requirementId: `er.${input.missionId}.gap`, claimKind: "evidence_gap", minimumAuthority: "official_primary", rule: "gaps state not-found-in-reviewed-sources with searched coverage; never absence-as-fact" },
    { requirementId: `er.${input.missionId}.search`, claimKind: "any", minimumAuthority: "discovery_only", rule: "search snippets are pointers; the retrieved official page becomes the evidence" },
  ];

  // ── Coverage dimensions ─────────────────────────────────────────────────────
  const coverageDimensions: CoverageDimension[] = [
    ...sourceClasses.map((c) => ({ dimensionId: `cov.${c.classId}`, kind: "source_class" as const, target: c.classId })),
    ...geos.map((g) => ({ dimensionId: `cov.geo.${g}`, kind: "geography" as const, target: g })),
    ...(input.buyerTargets ?? []).map((b) => ({ dimensionId: `cov.buyer.${b}`, kind: "buyer" as const, target: b })),
    ...modes.map((m) => ({ dimensionId: `cov.mode.${m}`, kind: "research_mode" as const, target: m })),
    ...evidenceRequirements.map((er) => ({ dimensionId: `cov.${er.requirementId}`, kind: "evidence_requirement" as const, target: er.requirementId })),
    ...LEAD_DIMENSIONS.map((d) => ({ dimensionId: `cov.lead.${d}`, kind: "lead_dimension" as const, target: d })),
  ];

  // ── Stop conditions + revision triggers ─────────────────────────────────────
  const b = input.budget ?? {};
  const stopConditions: StopCondition[] = [
    { conditionId: "stop.discovered", description: `discovered companies cap (${b.maxDiscoveredCompanies ?? 250})`, kind: "cap", threshold: b.maxDiscoveredCompanies ?? 250 },
    { conditionId: "stop.enriched", description: `enriched companies cap (${b.maxEnrichedCompanies ?? 75})`, kind: "cap", threshold: b.maxEnrichedCompanies ?? 75 },
    { conditionId: "stop.leads", description: `high-priority leads cap (${b.maxHighPriorityLeads ?? 20})`, kind: "cap", threshold: b.maxHighPriorityLeads ?? 20 },
    { conditionId: "stop.angles", description: `active angles cap (${b.maxActiveAngles ?? 30})`, kind: "cap", threshold: b.maxActiveAngles ?? 30 },
    { conditionId: "stop.diminishing", description: "<10% new entities across 2 consecutive discovery batches", kind: "diminishing_returns", threshold: 0.1 },
    { conditionId: "stop.coverage", description: "all coverage dimensions complete/blocked/not_applicable", kind: "coverage_complete" },
    { conditionId: "stop.operator", description: "operator pause/cancel", kind: "operator" },
  ];
  const revisionTriggers = [
    { triggerId: "rev.new_company", event: "a new company is discovered", response: "queue resolution + relevance threshold before any enrichment branch" },
    { triggerId: "rev.link", event: "a company is linked to a project/buyer/EPC", response: "add matching + trigger tasks for the link" },
    { triggerId: "rev.contradiction", event: "an official source contradicts an earlier finding", response: "open conflict record; contradiction task; suspend affected lead" },
    { triggerId: "rev.amendment", event: "a tender amendment changes timing", response: "refresh deadline provenance; re-run affected triggers" },
    { triggerId: "rev.blocked", event: "a source is blocked", response: "record coverage=blocked; HumanReviewQueue item; never backfill from secondaries" },
    { triggerId: "rev.weak_signal", event: "a weak signal justifies deeper research", response: "spawn bounded depth branch (relevance threshold + branch budget + depth limit)" },
    { triggerId: "rev.fail_qual", event: "a lead fails qualification", response: "record kill reason; do not resurrect without new evidence" },
    { triggerId: "rev.new_angle", event: "a new opportunity angle emerges", response: "validate angle (evidence, chain, timing) before adding tasks" },
    { triggerId: "rev.coverage_gap", event: "required coverage remains incomplete", response: "planner may add tasks for uncovered dimensions or mark unresolved" },
  ];

  return {
    missionId: input.missionId,
    objective: input.objective,
    ...(input.jurisdiction ? { jurisdiction: input.jurisdiction } : {}),
    questions,
    hypotheses,
    targetEntities,
    sourceClasses,
    selectedModes: modes.map((m) => ({
      mode: m,
      reason: `${depth} depth selection: ${MODE_STRATEGIES[m].purpose.split(".")[0]}`,
      workstreams: workstreams.filter((w) => w.modes.includes(m) || w.workstreamId.endsWith(".recon")).map((w) => w.workstreamId),
    })),
    workstreams,
    tasks,
    dependencies,
    evidenceRequirements,
    coverageDimensions,
    stopConditions,
    revisionTriggers,
    humanApprovalsRequired: [
      "operator review of accepted leads (always)",
      ...sourceClasses.filter((c) => c.role === "blocked_recorded").map((c) => `blocked/login source class ${c.classId} (D4)`),
    ],
  };
}
