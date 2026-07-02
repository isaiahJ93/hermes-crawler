/**
 * Proxy + bot/WAF reliability proof — REAL-HOST harness. A single lucky headless
 * pass proves nothing; this hammers a WAF-protected target N times THROUGH the
 * configured proxy and reports the success/block distribution.
 *
 * Requires real egress proxies. Run on a host with PROXY_SERVER (and creds) set:
 *   PROXY_SERVER=... PROXY_USERNAME=... PROXY_PASSWORD=... \
 *   RENDER_SERVICE_URL=http://127.0.0.1:3000 \
 *   npx tsx scripts/proxy-proof.ts "https://target.example/" 20
 *
 * PASS bar (suggested): >=90% non-blocked over >=20 sequential hits, with the
 * block rate not climbing over the run (i.e., not getting progressively banned).
 */
import { scrapeUrl } from "../src/scrape/scrapeUrl";
import { config } from "../src/config";
import { logger } from "../src/logger";

const target = process.argv[2];
const n = Number(process.argv[3] ?? 20);

async function main() {
  if (!target) {
    console.error("usage: proxy-proof.ts <url> [n]");
    process.exit(1);
  }
  if (!config.PROXY_SERVER) {
    console.error("REAL-HOST ONLY: PROXY_SERVER is not set. This proof is meaningless without real proxies.");
    process.exit(2);
  }
  console.log(`proxy=${config.PROXY_SERVER ? "set" : "none"} target=${target} hits=${n}\n`);

  const outcomes: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = await scrapeUrl(target, {}, logger.child({ proxyProof: i }));
    const blocked = r.provenance.httpStatus === 403 || r.provenance.httpStatus === 429 || r.status === "failed";
    const tag = `${r.status}/${r.provenance.httpStatus ?? "-"}/${r.rendered ? "render" : "fetch"}`;
    outcomes.push(blocked ? `BLOCK(${tag})` : `OK(${tag})`);
    console.log(`  #${String(i + 1).padStart(2, "0")} ${outcomes[i]}`);
  }

  const blocks = outcomes.filter(o => o.startsWith("BLOCK")).length;
  const firstHalfBlocks = outcomes.slice(0, Math.floor(n / 2)).filter(o => o.startsWith("BLOCK")).length;
  const secondHalfBlocks = outcomes.slice(Math.floor(n / 2)).filter(o => o.startsWith("BLOCK")).length;
  console.log(`\nsuccess: ${n - blocks}/${n} (${Math.round(((n - blocks) / n) * 100)}%)`);
  console.log(`block trend: first-half=${firstHalfBlocks} second-half=${secondHalfBlocks} (rising ⇒ getting banned)`);
  process.exit(0);
}

void main();
