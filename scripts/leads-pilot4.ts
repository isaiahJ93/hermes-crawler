// Phase-4 live pilots (Moves 5+6+7 execution).
//
//   RENDER_SERVICE_URL=... npm run leads:pilot4 -- <project_chain|buyer_ecosystem|monitoring>
//
// Runs the recall-expansion funnel against REAL public Gulf sources through the
// live source-execution layer, project-chain extraction, buyer-ecosystem
// population and change monitoring. Bounded (caps as ceilings). Honest: many
// Gulf sources are render-required, login-gated or WAF-blocked — outcomes are
// classified, never silently skipped. No outreach/monitoring-notification.

import { mkdirSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/db/pg";
import { makeLiveAcquire } from "../src/leads/acquire";
import { syncSeed, listSources } from "../src/leads/registry/store";
import { defaultExecutionProfile, executeSource, computeHealth, type ExecutionResult } from "../src/leads/live/sourceExecution";
import { extractChainEdges } from "../src/leads/discovery/projectChain";
import { detectChange, type MonitorSnapshot } from "../src/leads/live/monitoring";
import type { LiveAccessMethod } from "../src/leads/live/sourceExecution";

const OUT = ".data/teams/pilot4";
const CAPS = { projects: 50, companies: 250, enriched: 75, promotable: 20 };

function accessToLive(method: string): LiveAccessMethod {
  const map: Record<string, LiveAccessMethod> = {
    adapter: "adapter", rss: "rss", static_fetch: "static_fetch", browser_render: "browser_render",
    blocked: "blocked", operator_assisted: "operator_assisted", search_discovery: "search_discovery",
  };
  return map[method] ?? "static_fetch";
}

async function main(): Promise<void> {
  const pilot = process.argv[2] ?? "project_chain";
  const now = new Date().toISOString();
  mkdirSync(OUT, { recursive: true });
  await syncSeed();
  const sources = await listSources();
  const acquire = makeLiveAcquire({ missionId: `m.pilot4.${pilot}` });

  // Pick live project/buyer sources for this pilot.
  const projectSources = sources.filter((s) => s.sourceType === "project_database" && s.enabled);
  const buyerSources = sources.filter((s) => (s.sourceType === "buyer_website" || s.sourceType === "government_agency") && s.enabled && !s.loginRequired && s.accessMethod !== "blocked");
  const targets = pilot === "buyer_ecosystem" ? buyerSources : projectSources;

  const results: ExecutionResult[] = [];
  const chainEdges: Array<{ source: string; edges: number }> = [];
  const monitorBaselines: MonitorSnapshot[] = [];
  const outcomes: Record<string, number> = {};

  for (const s of targets.slice(0, CAPS.projects)) {
    const profile = defaultExecutionProfile(s.sourceId, accessToLive(s.accessMethod), {
      fetchPolicy: { timeoutMs: 20000, retries: 1, backoffStrategy: "exponential", concurrencyLimit: 1, rateLimitPerMinute: 20, cacheTtlSeconds: 3600 },
    });
    const url = s.discoveryUrls?.[0] ?? s.baseUrl;
    const r = await executeSource(
      profile,
      { missionId: `m.pilot4.${pilot}`, url, now: () => Date.now() },
      acquire,
      (ev) => {
        const text = (ev.html ?? ev.articleBody ?? ev.xml ?? "");
        const meaningful = text.length > 500 && !ev.botChallenge;
        // Relevance = does it name companies/projects/awards?
        const relevantEntities = (text.match(/\b(LLC|WLL|PJSC|Contracting|Construction|Engineering)\b/g) ?? []).length;
        const relevantOpportunities = (text.match(/\b(tender|award|contract|project|EPC)\b/gi) ?? []).length > 3 ? 1 : 0;
        return { meaningful, relevantEntities, relevantOpportunities };
      },
    );
    results.push(r);
    outcomes[r.outcome.status] = (outcomes[r.outcome.status] ?? 0) + 1;
    if (r.outcome.status === "failure") outcomes[`fail:${r.outcome.failureClass}`] = (outcomes[`fail:${r.outcome.failureClass}`] ?? 0) + 1;
    console.log(`  ${s.sourceId} → ${r.outcome.status}${r.outcome.status === "failure" ? ` (${r.outcome.failureClass})` : ` ${r.outcome.status === "success" ? `ent=${r.outcome.relevantEntities} opp=${r.outcome.relevantOpportunities}` : ""}`}`);

    // Project-chain extraction on any acquired content.
    if (r.evidence && (r.evidence.html || r.evidence.articleBody) && (pilot === "project_chain")) {
      const edges = extractChainEdges({ fromEntityId: `project.${s.sourceId}`, text: r.evidence.html ?? r.evidence.articleBody ?? "", sourceUrl: url, now });
      chainEdges.push({ source: s.sourceId, edges: edges.length });
    }
    // Monitoring baseline for the monitoring pilot.
    if (pilot === "monitoring" && r.evidence) {
      const first = detectChange(undefined, { rawContent: r.evidence.html ?? r.evidence.articleBody ?? "", httpStatus: r.evidence.httpStatus } as never, now, s.sourceId, url);
      monitorBaselines.push(first.newSnapshot);
    }
  }

  const health = targets.slice(0, CAPS.projects).map((s) => computeHealth(s.sourceId, results.filter((r) => r.sourceId === s.sourceId)));
  const summary = {
    pilot, caps: CAPS, at: now,
    sourcesAttempted: targets.slice(0, CAPS.projects).length,
    outcomes,
    successfulSources: results.filter((r) => r.outcome.status === "success").length,
    totalRelevantEntities: results.reduce((a, r) => a + (r.outcome.status === "success" ? r.outcome.relevantEntities : 0), 0),
    chainEdgesBySource: chainEdges,
    totalChainEdges: chainEdges.reduce((a, c) => a + c.edges, 0),
    monitorBaselines: monitorBaselines.length,
    health: health.map((h) => ({ sourceId: h.sourceId, success: h.acquisitionSuccessRate, meaningful: h.meaningfulContentRate, entities: h.relevantEntityYield })),
  };
  writeFileSync(`${OUT}/pilot4_${pilot}.json`, JSON.stringify(summary, null, 2));
  console.log(`\n${JSON.stringify(summary, null, 2)}`);
}

main().then(async () => { await closeDb().catch(() => undefined); process.exit(0); }).catch(async (e) => { console.error(e); await closeDb().catch(() => undefined); process.exit(1); });
