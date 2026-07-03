/**
 * Wall-corpus vendor probe (Phase 4 Track 3, step 5). Probes the candidate wall
 * URLs, detects the actual bot-defense vendor + current wall state, and writes a
 * report to build the frozen wall corpus from confirmed detections.
 *
 *   npm run wall:probe
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { WALL_CANDIDATES } from "../bench/h2h/wall-corpus";
import { probeWall, type WallProbe } from "../bench/h2h/wall-detect";

async function main() {
  const started = new Date().toISOString();
  console.log(`\n=== Wall-corpus vendor probe (${WALL_CANDIDATES.length} candidates) ===\n`);
  const out: WallProbe[] = new Array(WALL_CANDIDATES.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= WALL_CANDIDATES.length) return;
      const c = WALL_CANDIDATES[i]!;
      out[i] = await probeWall(c.url, fetch, 20_000, started);
      const p = out[i]!;
      console.log(`  ${c.id.padEnd(20)} suspected=${c.suspectedVendor.padEnd(11)} detected=${p.vendor.padEnd(11)} status=${String(p.httpStatus).padStart(3)} walled=${p.walledNow} ${p.vendorEvidence}`);
    }
  };
  await Promise.all(Array.from({ length: 8 }, () => worker()));

  const byVendor: Record<string, number> = {};
  const walledByVendor: Record<string, number> = {};
  for (const p of out) {
    byVendor[p.vendor] = (byVendor[p.vendor] ?? 0) + 1;
    if (p.walledNow) walledByVendor[p.vendor] = (walledByVendor[p.vendor] ?? 0) + 1;
  }
  console.log(`\n--- detected vendors --- ${JSON.stringify(byVendor)}`);
  console.log(`--- walled-now by vendor --- ${JSON.stringify(walledByVendor)}`);
  const vendorsSeen = Object.keys(byVendor).filter(v => v !== "none" && v !== "unknown");
  console.log(`\ndistinct real vendors detected: ${vendorsSeen.length} (${vendorsSeen.join(", ")})`);
  console.log(`usable wall targets (walledNow OR known vendor): ${out.filter(p => p.walledNow || (p.vendor !== "none" && p.vendor !== "unknown")).length}`);

  const dir = path.resolve("bench/results", `wall-probe-${started.replace(/[:.]/g, "-")}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "wall-probes.json"), JSON.stringify({ started, candidates: WALL_CANDIDATES, probes: out, byVendor, walledByVendor }, null, 2));
  console.log(`\nreport → ${dir}`);
}

void main().catch(e => { console.error("wall:probe failed:", e instanceof Error ? e.message : String(e)); process.exit(1); });
