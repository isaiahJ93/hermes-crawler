/**
 * Gulf priority-list access report (Rider 1). Profile-only — no crawling.
 *   npm run access:report
 */
import { GULF_PROFILES } from "../bench/gulf-access-profiles";
import { accessReport } from "../src/adapters/types";

const pad = (s: string, n: number) => (s + " ".repeat(n)).slice(0, n);

function verdict(p: (typeof GULF_PROFILES)[number]): string {
  if (p.portalAgentDependent) return "PORTAL-AGENT (login)";
  if (p.wallClass === "geo_fenced") return "GEO-FENCED (country egress)";
  if (p.botChallenge) return "FIRECRAWL/Tier-1 (fingerprint)";
  if (p.proxyNeeded) return "DECODO (ip-reputation)";
  if (p.wallClass === "open") return `SELF-HOSTABLE (${Object.values(p.paths).join("/") || "?"})`;
  return p.wallClass;
}

console.log(`\n=== GULF PRIORITY-LIST ACCESS REPORT (profile-only, ${GULF_PROFILES.length} targets) ===\n`);
console.log(pad("#", 3) + pad("source", 24) + pad("cc", 4) + pad("wall", 16) + "verdict");
console.log("-".repeat(92));
GULF_PROFILES.forEach((p, i) => {
  console.log(pad(String(i + 1), 3) + pad(p.source, 24) + pad(p.country, 4) + pad(p.wallClass, 16) + verdict(p));
});

const r = accessReport(GULF_PROFILES);
console.log(`\n--- percentages (n=${r.totalProbed}) ---`);
const rows: [string, number][] = [
  ["open / self-hostable", r.openSelfHostablePct],
  ["render-required", r.renderRequiredPct],
  ["API-first", r.apiFirstPct],
  ["proxy-needed (true IP-rep)", r.proxyNeededPct],
  ["geo-fenced", r.geoFencedPct],
  ["login-only", r.loginOnlyPct],
  ["bot-challenge / fingerprint", r.botChallengePct],
  ["official-channel-found", r.officialChannelPct],
  ["Firecrawl-dependent (Tier 1)", r.firecrawlDependentPct],
  ["Portal-Agent-dependent", r.portalAgentDependentPct],
];
for (const [k, v] of rows) console.log(`  ${pad(k, 32)} ${v}%`);
console.log("");
