// Super Saiyan Hermes — bounded pilot (Phase 18).
//
//   RENDER_SERVICE_URL=http://127.0.0.1:3000 npm run leads:pilot
//
// Caps (spec, ceilings not quotas): ≤250 discovered companies, ≤75 enriched,
// ≤20 high-priority leads, ≤30 active angles. No Firecrawl, no residential
// proxy, no authenticated LinkedIn, no outreach, no client creation.
// PILOT_ENRICH (default 10) bounds live site enrichment for wall-clock/session
// budget (rule 21); the cap ceiling stays 75.
//
// Stages: source selection → reconnaissance → company discovery → entity
// resolution → site enrichment → project/buyer matching → trigger detection →
// evidence-gap analysis → opportunity-angle generation → QA → operator review.

import { mkdirSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/db/pg";
import { pool } from "../src/db/pg";
import { getAdapter } from "../src/adapters";
import { transformAdapterRun } from "../src/contracts/transform/opportunity";
import { lintArtifact } from "../src/contracts/lint";
import type { HumanReviewItem, OpportunityPackage } from "../src/contracts/types";
import { makeLiveAcquire } from "../src/leads/acquire";
import { compileResearchPlan } from "../src/leads/plan/compiler";
import { MODE_STRATEGIES } from "../src/leads/plan/modes";
import { createMission, logEvent, setMissionStatus } from "../src/leads/mission/graph";
import { listSources, recordOutcome, syncSeed } from "../src/leads/registry/store";
import {
  loadOperatorCatalogue, runCompanyEnrichment, runNewsSweep,
} from "../src/leads/discovery/pipelines";
import { resolveAndUpsertCompanies, type CompanyCandidate } from "../src/leads/graph/store";
import { linkedInPolicy } from "../src/leads/discovery/linkedin";
import { CoverageTracker } from "../src/leads/engines/coverage";
import { activeTriggers, triggersFromEvents, triggersFromOpportunities } from "../src/leads/engines/triggers";
import { analyseEvidenceGaps, dedupeCertifications } from "../src/leads/engines/gaps";
import { assessLead } from "../src/leads/engines/assessment";
import { acceptAngles, generateAngles } from "../src/leads/engines/angles";
import { matchAll } from "../src/leads/match/categories";
import { validateContacts } from "../src/leads/enrich/contacts";
import { contradictionScan, leadHardFailures } from "../src/leads/qa/gates";
import { toProposal } from "../src/leads/output/vaultryClient";
import type { VaultryLeadPackage } from "../src/leads/output/leadPackage";

const MISSION = "m.pilot.ssh1";
const OUT = ".data/teams/pilot-ssh";
const CAPS = { discovered: 250, enriched: 75, highPriority: 20, angles: 30 };
const ENRICH_N = Number(process.env.PILOT_ENRICH ?? 10);
// Founder-reviewed operator set (150 UAE suppliers with real domains). The
// master indexes are header-only; the batch files carry the actual rows.
const CATALOGUE =
  process.env.PILOT_CATALOGUE ??
  "/Users/isaiah/tenderready_lead_catalogue/batches/phase3a_founder_review/phase3a_contact_acquisition_top_150.csv";

// Move 3 replaces token overlap: matching runs through the capability taxonomy
// and the strength ladder (categories.ts). Nothing here scores by raw tokens.

async function main(): Promise<number> {
  const now = new Date().toISOString();
  mkdirSync(OUT, { recursive: true });
  console.log(`=== SSH bounded pilot ${MISSION} @ ${now} ===`);

  // ── Stage 0: sources + mission ────────────────────────────────────────────
  await syncSeed();
  const sources = await listSources();
  const plan = compileResearchPlan(
    {
      missionId: MISSION,
      objective: "Find high-value UAE (and reachable Gulf) industrial/infrastructure suppliers likely to need Vaultry, anchored to live Abu Dhabi government opportunities.",
      depth: "deep",
      budget: { maxDiscoveredCompanies: CAPS.discovered, maxEnrichedCompanies: CAPS.enriched, maxHighPriorityLeads: CAPS.highPriority, maxActiveAngles: CAPS.angles },
    },
    sources,
  );
  await createMission(plan);
  await setMissionStatus(MISSION, "running");
  const coverage = new CoverageTracker();
  coverage.init(plan.coverageDimensions, now);

  // KSA is honestly blocked in this environment: Etimad fingerprint wall + the
  // no-Firecrawl rule. Recorded, not worked around.
  coverage.set("cov.geo.SA", "blocked", "Etimad fingerprint_bot; no-Firecrawl rule in force (spec rule 16)", now);
  const queue: HumanReviewItem[] = [];

  // ── Stage 1: reconnaissance (shallow, no conclusions) ─────────────────────
  const recon = MODE_STRATEGIES.reconnaissance;
  const probeable = sources.filter((s) => recon.knobs.sourceFilter(s) && !s.loginRequired && s.accessMethod !== "blocked" && s.accessMethod !== "operator_assisted" && s.accessMethod !== "adapter" && s.accessMethod !== "search_discovery");
  console.log(`recon: ${probeable.length} probeable sources (shallow), ${sources.length - probeable.length} adapter/blocked/login/operator recorded`);
  for (const s of sources.filter((x) => x.loginRequired)) {
    queue.push({
      queueId: `q.${MISSION}.login.${s.sourceId}`,
      kind: "authenticated_human_confirmation",
      refId: s.sourceId,
      checklist: [`${s.name} requires login (D4); opportunities behind it are invisible to this pilot.`, "Operator: decide Portal Agent scope or accept the coverage gap."],
      createdAt: now,
    });
    coverage.set(`cov.sc.${s.sourceId}`, "blocked", "loginRequired (D4)", now);
  }

  // ── Stage 2: discovery ─────────────────────────────────────────────────────
  // 2a. ADGPG adapter (fresh live walk).
  const adapter = getAdapter("abudhabi_adgpg")!;
  const run = await adapter.collect({ maxPages: 30 });
  const { packages: oppPackages, coverage: oppCoverage } = transformAdapterRun(run, MISSION);
  const oppLintClean = oppPackages.every((p) => lintArtifact("opportunity_package", p).ok);
  await recordOutcome({ sourceId: "src.adapter.abudhabi_adgpg", missionId: MISSION, outcome: "success", meaningful: true });
  console.log(`discovery: ADGPG ${oppPackages.length} opportunities (lint ${oppLintClean ? "clean" : "FAIL"}, ${oppCoverage.silentCaps.length} caps)`);
  coverage.set("cov.geo.AE", "partial", `ADGPG walked (${oppPackages.length}); federal/Dubai portals login-blocked`, now);
  writeFileSync(`${OUT}/opportunity_package.abudhabi_adgpg.json`, JSON.stringify(oppPackages, null, 2));
  writeFileSync(`${OUT}/coverage_report.abudhabi_adgpg.json`, JSON.stringify(oppCoverage, null, 2));

  // 2b. News sweep (feeds probed live; honest outcomes).
  const newsSources = sources.filter((s) => s.sourceType === "news_publisher" && s.enabled);
  const newsCandidates: CompanyCandidate[] = [];
  const newsEvents: Array<{ event: Parameters<typeof triggersFromEvents>[0][0]["event"]; entityId: string; provenance: Parameters<typeof triggersFromEvents>[0][0]["provenance"] }> = [];
  for (const s of newsSources) {
    const acquire = makeLiveAcquire({ missionId: MISSION, sourceId: s.sourceId });
    const sweep = await runNewsSweep(s, { missionId: MISSION, now, mode: MODE_STRATEGIES.weak_signal }, acquire, 15);
    console.log(`news: ${s.sourceId} → ${sweep.feedOutcome}, ${sweep.articleCount} articles, ${sweep.events.length} events, ${sweep.companyCandidates.length} company mentions`);
    coverage.set(`cov.news.${s.sourceId}`, sweep.feedOutcome === "ok" ? "complete" : "unresolved", `feed=${sweep.feedOutcome}`, now);
    newsCandidates.push(...sweep.companyCandidates);
    for (const { articleId, event } of sweep.events) {
      const cand = sweep.companyCandidates.find((c) => event.organisations.includes(c.name));
      if (cand) newsEvents.push({ event, entityId: `company.${cand.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`, provenance: cand.provenance });
      void articleId;
    }
  }

  // 2c. Operator catalogue (operator-provided UAE suppliers with real domains).
  const catalogue = loadOperatorCatalogue(CATALOGUE);
  console.log(`catalogue: ${catalogue.length} operator-provided companies with domains`);

  const allCandidates = [...catalogue, ...newsCandidates].slice(0, CAPS.discovered);
  if (catalogue.length + newsCandidates.length > CAPS.discovered) {
    console.log(`cap: discovery truncated to ${CAPS.discovered} (disclosed)`);
  }

  // ── Stage 3: entity resolution (strong keys; ambiguity → humans) ──────────
  const resolution = await resolveAndUpsertCompanies(allCandidates, now);
  queue.push(...resolution.ambiguous);
  console.log(`resolution: ${allCandidates.length} candidates → ${resolution.companies.length} companies (${resolution.mergedCount} merged, ${resolution.ambiguous.length} ambiguous → human queue)`);

  // ── Stage 4: enrichment (official-first site profiling; bounded) ──────────
  const enrichTargets = resolution.companies
    .filter((c) => c.strongKeys?.rootDomain)
    .slice(0, Math.min(ENRICH_N, CAPS.enriched));
  console.log(`enrichment: ${enrichTargets.length} companies (PILOT_ENRICH=${ENRICH_N}, cap ${CAPS.enriched})`);
  const leadPackages: VaultryLeadPackage[] = [];
  const matchTallies = { exact_structured_code: 0, curated_taxonomy: 0, strong_semantic: 0, weak_text: 0, unsupported: 0 };
  let capabilityTotal = 0;
  let angleBudget = CAPS.angles;
  const openTenders = oppPackages.filter((p) => p.kind === "tender" && p.deadline && Date.parse(p.deadline.closingDate) > Date.parse(now));

  for (const company of enrichTargets) {
    const domain = company.strongKeys!.rootDomain!;
    const acquire = makeLiveAcquire({ missionId: MISSION });
    const enriched = await runCompanyEnrichment(domain, { missionId: MISSION, now, mode: MODE_STRATEGIES.depth }, acquire);
    console.log(`  enrich ${domain}: ${enriched.outcome}`);
    if (!enriched.profile) {
      coverage.set(`cov.company.${domain}`, "unresolved", "site unreachable/empty", now);
      continue;
    }
    const profile = enriched.profile;
    // One canonical id across package, assessment and angles (auditor round-1).
    profile.companyId = company.entityId;
    // Dedupe extraction variants at the PACKAGE level too — round 2 caught the
    // dedupe living only inside the gap analyser while company.certifications
    // still carried "API 650"/"API650".
    profile.certifications = dedupeCertifications(profile.certifications);
    // Move-4 QA: validate contacts (drop the ZIP+4-as-phone class the auditor
    // caught) and replace the junk raw service list with direct-capability
    // labels so downstream ICP scoring is not inflated by nav/footer items.
    const { valid: validContacts } = validateContacts(profile.publicContacts);
    profile.publicContacts = validContacts;
    const directCaps = enriched.capabilities.filter((c) => c.direct);
    profile.services = directCaps.map((c) => c.label);
    capabilityTotal += enriched.capabilities.length;
    coverage.set(`cov.company.${domain}`, "complete", `${enriched.capabilities.length} capabilities, ${profile.certifications.length} certs`, now);

    // LinkedIn policy (public/operator-assisted only).
    const li = linkedInPolicy(profile, now);
    if (li.queueItem) queue.push(li.queueItem);

    // ── Stage 5: matching (Move 3 — taxonomy category ladder, not tokens) ──
    const capabilities = enriched.capabilities;
    const { promotable, tallies } = matchAll(capabilities, openTenders, { maxMatches: 5 });
    const matchByOpp = new Map(promotable.map((cm) => [cm.opportunityId, cm]));
    const matches = promotable.map((cm) => ({
      pkg: openTenders.find((p) => p.opportunityId === cm.opportunityId)!,
      matchReason: cm.mappingPath,
    }));
    matchTallies.curated_taxonomy += tallies.curated_taxonomy;
    matchTallies.strong_semantic += tallies.strong_semantic;
    matchTallies.weak_text += tallies.weak_text;
    matchTallies.unsupported += tallies.unsupported;
    matchTallies.exact_structured_code += tallies.exact_structured_code;

    // ── Stage 6: triggers ────────────────────────────────────────────────────
    const companyTriggers = activeTriggers(
      [
        ...triggersFromEvents(newsEvents.filter((e) => e.entityId === company.entityId), now),
        ...triggersFromOpportunities(matches.map((m) => m.pkg), now),
      ],
      now,
    );

    // ── Stage 7: evidence gaps ───────────────────────────────────────────────
    const gaps = analyseEvidenceGaps(profile, ["about", "services", "certifications", "contact", "projects"], now);

    // ── Stage 8: angles (validated; budget-capped) ───────────────────────────
    const generated = generateAngles({ companyId: company.entityId, profile, matchedOpportunities: matches, triggers: companyTriggers, gapSignals: gaps, now });
    const { accepted: angles, rejected } = acceptAngles(generated);
    // Dedupe repeated evidence objects within each angle (auditor: same ADGPG
    // source object appeared twice, inflating apparent evidentiary weight).
    for (const a of angles) {
      const seen = new Set<string>();
      a.evidence = a.evidence.filter((e) => {
        const k = `${e.sourceUrl}|${e.sourceTier}|${e.retrievalTier}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }
    const kept = angles.slice(0, Math.max(0, angleBudget));
    angleBudget -= kept.length;

    // ── Stage 9: assessment ──────────────────────────────────────────────────
    const provenance = [
      ...matches.map((m) => m.pkg.buyer.source),
      ...companyTriggers.flatMap((t) => t.evidence),
      { sourceUrl: `https://${domain}`, retrievalTier: "headless_fetch" as const, sourceTier: "document_sourced" as const, fetchedAt: now },
    ];
    const assessment = assessLead({
      leadId: `lead.${MISSION}.${domain}`,
      companyId: company.entityId,
      profile,
      missionSectors: ["industrial", "construction", "infrastructure", "energy", "mep"],
      missionGeographies: ["AE"],
      matchedBuyerNames: [...new Set(matches.map((m) => m.pkg.buyer.name))],
      matchedProjectNames: [],
      openOpportunityCount: matches.length,
      triggers: companyTriggers,
      gapSignals: gaps,
      provenance,
      now,
      directCapabilityCount: directCaps.length,
      // No evidenced buyer relationships in the graph for this pilot (we have
      // tender-existence matches only) — the auditor's exact distinction.
      evidencedBuyerRelationships: 0,
    });

    const pkg: VaultryLeadPackage = {
      leadId: assessment.leadId,
      company: profile,
      companyMergeCount: 0,
      relevantBuyers: [...new Set(matches.map((m) => m.pkg.buyer.name))].map((name) => ({
        entityId: `buyer.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        name,
        matchReason: `publishes open tender(s) matched to company capability via taxonomy: ${matches.filter((m) => m.pkg.buyer.name === name).map((m) => matchByOpp.get(m.pkg.opportunityId)?.strength).filter(Boolean).join(", ")}`,
        evidence: matches.filter((m) => m.pkg.buyer.name === name).map((m) => m.pkg.buyer.source),
      })),
      relevantProjects: [],
      relevantOpportunities: matches.map((m) => ({
        entityId: `opportunity.${m.pkg.opportunityId}`,
        name: m.pkg.title ?? m.pkg.opportunityId,
        matchReason: m.matchReason,
        evidence: [m.pkg.buyer.source],
      })),
      triggers: companyTriggers,
      evidenceGapSignals: gaps,
      opportunityAngles: kept,
      assessment,
      publicContacts: profile.publicContacts,
      sourceCoverage: { jobId: MISSION, targetsPlanned: 1, targetsCovered: 1, sourcesAttempted: [{ url: `https://${domain}`, outcome: "collected", retrievalTier: "headless_fetch" }], silentCaps: [], paginationStates: [] },
      conflicts: { jobId: MISSION, conflicts: [] },
      // Move-4 QA: when evidence-gap relevance is load-bearing (drives band), the
      // negative-space findings need operator confirmation before any external
      // use (D5) — attach an explicit review item so the flag is consistent.
      humanReviewItems: [
        ...(li.queueItem ? [li.queueItem] : []),
        ...(assessment.evidenceGapRelevance.score >= 0.4
          ? [{
              queueId: `q.gapconfirm.${domain}`,
              kind: "conflict_adjudication" as const,
              refId: assessment.leadId,
              checklist: [
                `Lead band rests partly on negative-space evidence gaps (${gaps.filter((g) => g.finding === "not_found_in_reviewed_sources").map((g) => g.aspect).join(", ")}).`,
                "These are NOT-FOUND-in-reviewed-sources findings, not factual absence. Operator must confirm before any external/outreach use (D5).",
              ],
              createdAt: now,
            }]
          : []),
      ],
      firstSeenAt: now,
      lastConfirmedAt: now,
      version: 1,
    };

    // ── Stage 10: deterministic QA ───────────────────────────────────────────
    const hard = leadHardFailures(pkg);
    const contra = contradictionScan(pkg);
    if (hard.length + contra.length > 0) {
      console.log(`    QA FAIL ${domain}: ${[...hard, ...contra].map((f) => f.rule).join(", ")} — withheld from operator set`);
      writeFileSync(`${OUT}/rejected.${domain}.json`, JSON.stringify({ pkg, hard, contra }, null, 2));
      continue;
    }
    if (rejected.length > 0) {
      await logEvent(MISSION, "angles_rejected", { domain, count: rejected.length, rules: rejected.flatMap((r) => r.issues.map((i) => i.rule)) });
    }
    leadPackages.push(pkg);
    writeFileSync(`${OUT}/lead.${domain}.json`, JSON.stringify(pkg, null, 2));
  }

  // High-priority cap (ceiling).
  const high = leadPackages.filter((p) => ["high", "human_review"].includes(p.assessment.priorityBand)).slice(0, CAPS.highPriority);

  // ── Stage 11: operator review queue + mission bookkeeping ─────────────────
  for (const item of queue) await logEvent(MISSION, "human_review_item", item as unknown as Record<string, unknown>);
  await pool.query(`UPDATE leads_missions SET coverage = $2, updated_at = now() WHERE mission_id = $1`, [MISSION, JSON.stringify({ entries: coverage.all(), summary: coverage.summary(), report: coverage.report() })]);
  await setMissionStatus(MISSION, "review");
  writeFileSync(`${OUT}/human_review_queue.json`, JSON.stringify(queue, null, 2));
  writeFileSync(`${OUT}/proposals.dryrun.json`, JSON.stringify(openTenders.slice(0, 10).map(toProposal), null, 2));

  const bands = leadPackages.reduce<Record<string, number>>((acc, p) => { acc[p.assessment.priorityBand] = (acc[p.assessment.priorityBand] ?? 0) + 1; return acc; }, {});
  const summary = {
    mission: MISSION,
    caps: CAPS,
    discovered: allCandidates.length,
    resolvedCompanies: resolution.companies.length,
    ambiguousMerges: resolution.ambiguous.length,
    enrichedAttempted: enrichTargets.length,
    leadPackages: leadPackages.length,
    bands,
    highPriority: high.length,
    capabilitiesExtracted: capabilityTotal,
    matchLadder: matchTallies, // exact/curated/strong = promotable; weak/unsupported never promote
    promotableMatches: matchTallies.exact_structured_code + matchTallies.curated_taxonomy + matchTallies.strong_semantic,
    anglesAccepted: leadPackages.reduce((a, p) => a + p.opportunityAngles.length, 0),
    openTenders: openTenders.length,
    queueItems: queue.length,
    coverage: coverage.summary(),
    at: now,
  };
  writeFileSync(`${OUT}/pilot_summary.json`, JSON.stringify(summary, null, 2));
  console.log(`\npilot summary: ${JSON.stringify(summary, null, 2)}`);
  return 0;
}

main()
  .then(async (code) => { await closeDb().catch(() => undefined); process.exit(code); })
  .catch(async (err) => { console.error(err); await closeDb().catch(() => undefined); process.exit(1); });
