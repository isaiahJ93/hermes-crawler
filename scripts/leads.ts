// Super Saiyan Hermes — terminal control plane (Phase 16).
//
// Extension-level command registration (no Hermes core patches): the spec's
// `hermes leads <cmd>` surface is provided as `npm run leads -- <cmd>` here;
// a thin shell alias can map `hermes leads` onto it without touching upstream.
//
//   npm run leads -- sources list|inspect <id>|enable <id>|disable <id>|test <id>|health
//   npm run leads -- mission create <missionId> "<objective>" [depth]
//   npm run leads -- mission inspect <missionId>
//   npm run leads -- mission pause|resume|cancel <missionId>
//   npm run leads -- coverage <missionId>
//   npm run leads -- conflicts <missionId>
//   npm run leads -- companies inspect <entityId>
//   npm run leads -- leads inspect <path.json>
//   npm run leads -- review-queue [missionId]
//   npm run leads -- spend <missionId>
//   npm run leads -- performance
//   npm run leads -- provenance <entityId>

import "./lib/dotenv"; // FIRST: .env pin (DATABASE_URL) before the pool initialises
import { readFileSync } from "node:fs";
import { closeDb, pool } from "../src/db/pg";
import { compileResearchPlan } from "../src/leads/plan/compiler";
import { evaluatePlan } from "../src/leads/plan/evals";
import {
  createMission, getMission, listEvents, setMissionStatus,
} from "../src/leads/mission/graph";
import { getSource, health, listSources, recordOutcome, setEnabled, syncSeed } from "../src/leads/registry/store";
import { edgesFrom, getEntity } from "../src/leads/graph/store";
import { scrapeUrl } from "../src/scrape/scrapeUrl";
import { leadHardFailures, contradictionScan } from "../src/leads/qa/gates";
import type { VaultryLeadPackage } from "../src/leads/output/leadPackage";

async function main(): Promise<number> {
  const [group, cmd, ...rest] = process.argv.slice(2);

  if (group === "sources") {
    if (cmd === "list") {
      await syncSeed();
      // B1: optional slice filter — `sources list --jurisdiction australia`.
      const jIdx = rest.indexOf("--jurisdiction");
      const jur = jIdx >= 0 ? (rest[jIdx + 1] as "gulf" | "australia") : undefined;
      for (const s of await listSources(jur)) {
        console.log(
          `${s.enabled ? "●" : "○"} ${s.sourceId.padEnd(42)} ${s.sourceType.padEnd(20)} ${s.authority.padEnd(20)} ${s.accessMethod}${s.loginRequired ? " [login]" : ""}`,
        );
      }
      return 0;
    }
    if (cmd === "inspect") {
      const s = await getSource(rest[0]!);
      console.log(JSON.stringify(s, null, 2));
      return s ? 0 : 1;
    }
    if (cmd === "enable" || cmd === "disable") {
      await setEnabled(rest[0]!, cmd === "enable");
      console.log(`${rest[0]}: enabled=${cmd === "enable"}`);
      return 0;
    }
    if (cmd === "test") {
      const s = await getSource(rest[0]!);
      if (!s) { console.error("unknown source"); return 1; }
      if (s.accessMethod === "operator_assisted" || s.accessMethod === "blocked") {
        console.log(`SKIP ${s.sourceId}: accessMethod=${s.accessMethod} (not probeable)`);
        return 0;
      }
      const started = Date.now();
      const r = await scrapeUrl(s.discoveryUrls?.[0] ?? s.baseUrl, {});
      const challenged = Boolean((r.metadata as Record<string, unknown> | undefined)?.botChallenge);
      const ok = r.status === "success" && !challenged;
      await recordOutcome({
        sourceId: s.sourceId,
        outcome: ok ? "success" : challenged ? "blocked" : "failed",
        meaningful: ok && (r.cleanedText?.length ?? 0) > 200,
        latencyMs: Date.now() - started,
        failureClass: ok ? undefined : (r.diagnostics?.blockReason ?? r.error?.code ?? "unknown"),
      });
      console.log(`${ok ? "OK  " : "FAIL"} ${s.sourceId} status=${r.provenance.httpStatus} engine=${r.extractionMethod} text=${r.cleanedText?.length ?? 0} challenged=${challenged}`);
      return ok ? 0 : 1;
    }
    if (cmd === "health") {
      for (const h of await health()) {
        console.log(
          `${h.enabled ? "●" : "○"} ${h.sourceId.padEnd(42)} attempts=${String(h.attempts).padEnd(4)} success=${h.successRate !== undefined ? (h.successRate * 100).toFixed(0) + "%" : "—"} meaningful=${h.meaningfulRate !== undefined ? (h.meaningfulRate * 100).toFixed(0) + "%" : "—"} lastFail=${h.lastFailureClass ?? "—"}`,
        );
      }
      return 0;
    }
  }

  if (group === "mission") {
    if (cmd === "create") {
      const [missionId, objective] = [rest[0]!, rest[1]!];
      const depth = (rest[2] && !rest[2].startsWith("--") ? rest[2] : "standard") as never;
      // D2: `mission create <id> "<objective>" [depth] [--jurisdiction australia]`
      // compiles FAIL-CLOSED against that jurisdiction's registry slice.
      const jIdx = rest.indexOf("--jurisdiction");
      const jurisdiction = jIdx >= 0 ? (rest[jIdx + 1] as "gulf" | "australia") : undefined;
      await syncSeed();
      const sources = await listSources();
      const plan = compileResearchPlan({ missionId, objective, depth, ...(jurisdiction ? { jurisdiction } : {}) }, sources);
      await createMission(plan);
      const m = evaluatePlan(plan);
      console.log(`mission ${missionId} created: ${plan.tasks.length} tasks, ${plan.sourceClasses.length} source classes, modes=[${plan.selectedModes.map((x) => x.mode).join(", ")}]`);
      console.log(`plan eval: diversity=${m.sourceDiversity} relationshipCoverage=${m.relationshipCoverage} leadDims=${m.leadDimensionCoverage} dupTasks=${m.duplicatedTaskCount} blockedRecorded=${m.blockedSourcesRecorded}`);
      return 0;
    }
    if (cmd === "inspect") {
      const m = await getMission(rest[0]!);
      if (!m) { console.error("unknown mission"); return 1; }
      console.log(JSON.stringify({ status: m.status, planVersion: m.planVersion, tasks: m.plan.tasks.length, objective: m.plan.objective }, null, 2));
      for (const e of (await listEvents(rest[0]!, 20)).reverse()) console.log(`  ${e.at} ${e.kind} ${JSON.stringify(e.detail)}`);
      return 0;
    }
    if (cmd === "pause" || cmd === "resume" || cmd === "cancel") {
      await setMissionStatus(rest[0]!, cmd === "pause" ? "paused" : cmd === "resume" ? "running" : "cancelled");
      console.log(`mission ${rest[0]}: ${cmd}d`);
      return 0;
    }
  }

  if (group === "coverage" && cmd) {
    const m = await getMission(cmd);
    if (!m) { console.error("unknown mission"); return 1; }
    const res = await pool.query(`SELECT coverage FROM leads_missions WHERE mission_id = $1`, [cmd]);
    console.log(JSON.stringify(res.rows[0]?.coverage ?? { note: "no coverage recorded yet", planned: m.plan.coverageDimensions.length }, null, 2));
    return 0;
  }

  if (group === "conflicts" && cmd) {
    const res = await pool.query(
      `SELECT from_id, rel, to_id, confidence FROM leads_relationships WHERE conflicting ORDER BY last_confirmed_at DESC LIMIT 50`,
    );
    console.log(res.rows.length === 0 ? "no conflicting edges recorded" : JSON.stringify(res.rows, null, 2));
    return 0;
  }

  if (group === "companies" && cmd === "inspect") {
    const e = await getEntity(rest[0]!);
    if (!e) { console.error("unknown entity"); return 1; }
    console.log(JSON.stringify(e, null, 2));
    for (const edge of await edgesFrom(rest[0]!)) {
      console.log(`  ${edge.rel} → ${edge.toId} (conf ${edge.confidence}${edge.conflicting ? ", CONFLICTING" : ""})`);
    }
    return 0;
  }

  if (group === "leads" && cmd === "inspect") {
    const pkg = JSON.parse(readFileSync(rest[0]!, "utf8")) as VaultryLeadPackage;
    const hard = leadHardFailures(pkg);
    const contra = contradictionScan(pkg);
    console.log(`lead ${pkg.leadId} band=${pkg.assessment.priorityBand} triggers=${pkg.triggers.length} angles=${pkg.opportunityAngles.length} gaps=${pkg.evidenceGapSignals.length}`);
    console.log(`QA: ${hard.length} hard failure(s), ${contra.length} contradiction(s)`);
    for (const f of [...hard, ...contra]) console.log(`  [${f.rule}] ${f.path}: ${f.message}`);
    return hard.length === 0 ? 0 : 1;
  }

  if (group === "review-queue") {
    const res = await pool.query(
      `SELECT mission_id, detail, at FROM leads_mission_events WHERE kind = 'human_review_item' ORDER BY at DESC LIMIT 50`,
    );
    console.log(res.rows.length === 0 ? "review queue empty" : "");
    for (const r of res.rows) console.log(`${r.at} [${r.mission_id}] ${JSON.stringify(r.detail)}`);
    return 0;
  }

  if (group === "spend" && cmd) {
    const res = await pool.query(
      `SELECT count(*)::int AS fetches, coalesce(sum(cost_usd),0) AS cost, coalesce(avg(latency_ms),0)::int AS avg_latency
       FROM leads_source_outcomes WHERE mission_id = $1`,
      [cmd],
    );
    console.log(JSON.stringify(res.rows[0], null, 2));
    return 0;
  }

  if (group === "performance") {
    for (const h of await health()) {
      if (h.attempts > 0) {
        console.log(`${h.sourceId.padEnd(42)} attempts=${h.attempts} success=${((h.successRate ?? 0) * 100).toFixed(0)}% meaningful=${((h.meaningfulRate ?? 0) * 100).toFixed(0)}%`);
      }
    }
    return 0;
  }

  if (group === "provenance" && cmd) {
    for (const edge of await edgesFrom(cmd)) {
      console.log(`${edge.rel} → ${edge.toId}`);
      for (const p of edge.provenance) console.log(`    ${p.sourceTier}/${p.retrievalTier} ${p.sourceUrl} @ ${p.fetchedAt}`);
    }
    return 0;
  }

  console.error("usage: leads <sources|mission|coverage|conflicts|companies|leads|review-queue|spend|performance|provenance> ...");
  return 2;
}

main()
  .then(async (code) => { await closeDb().catch(() => undefined); process.exit(code); })
  .catch(async (err) => { console.error(err); await closeDb().catch(() => undefined); process.exit(1); });
