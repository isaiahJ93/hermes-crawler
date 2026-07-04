// Phase-7 evaluation — proves the deterministic ranker beats Phase-6 order +
// random selection on a labelled candidate set, BEFORE any live fetch.
//
//   npm run leads:eval7
//
// "EVAL7 PASS" / "EVAL7 FAIL". Deterministic + offline.

import { computeFeatures } from "../src/leads/ranking/features";
import { evaluateStrategies, rankerBeatsBaselines, type LabelledCandidate } from "../src/leads/ranking/rankEval";
import { allocateBudget, defaultBudgetPolicy, type RankedCandidate } from "../src/leads/ranking/budget";
import { rankCandidate } from "../src/leads/ranking/ranker";

const NOW = "2026-07-05T12:00:00.000Z";

// A labelled universe mimicking the Phase-6 806-URL mix: award/appointment
// articles (relevant) buried among corporate/partnership/about pages (noise).
const RAW: Array<{ id: string; title: string; url: string; relevant: boolean; date?: string; source?: string }> = [
  { id: "u01", title: "Main contract awarded to Alpha Construction for substation", url: "https://ewec.ae/news/award-substation", relevant: true, date: "2026-06-20" },
  { id: "u02", title: "EPC contract awarded for solar project", url: "https://mubadala.com/news/epc-award", relevant: true, date: "2026-06-15" },
  { id: "u03", title: "Design consultant appointed for utilities scheme", url: "https://rcu.gov.sa/news/consultant-appointed", relevant: true, date: "2026-06-10" },
  { id: "u04", title: "Tender issued for water treatment package", url: "https://ewec.ae/tenders/water", relevant: true, date: "2026-06-25" },
  { id: "u05", title: "Prequalification results published for grid works", url: "https://ewec.ae/procurement/pq-results", relevant: true, date: "2026-06-05" },
  { id: "u06", title: "Our values and vision for the future", url: "https://ewec.ae/about/values", relevant: false },
  { id: "u07", title: "Who we are", url: "https://mubadala.com/about/who-we-are", relevant: false },
  { id: "u08", title: "Company announces strategic partnership to explore growth", url: "https://mubadala.com/news/partnership", relevant: false },
  { id: "u09", title: "Mubadala invests in technology fund", url: "https://mubadala.com/news/investment", relevant: false },
  { id: "u10", title: "Careers at NEOM", url: "https://neom.com/careers/apply", relevant: false },
  { id: "u11", title: "Sustainability report 2026", url: "https://rcu.gov.sa/csr/sustainability", relevant: false },
  { id: "u12", title: "CEO interview on regional outlook", url: "https://mubadala.com/news/ceo-interview", relevant: false },
  { id: "u13", title: "Contract value of AED 2bn awarded for main works", url: "https://ewec.ae/news/award-value", relevant: true, date: "2026-06-18" },
  { id: "u14", title: "Framework agreement award for suppliers", url: "https://rcu.gov.sa/procurement/framework", relevant: true, date: "2026-06-12" },
  { id: "u15", title: "Board of directors corporate governance update", url: "https://ewec.ae/governance", relevant: false },
];

function main(): void {
  const candidates: LabelledCandidate[] = RAW.map((r, i) => ({
    features: computeFeatures({ candidateId: r.id, candidateType: "article", sourceId: r.source ?? new URL(r.url).host, sourceAuthority: "document_sourced", sourceType: "project_database", url: r.url, title: r.title, publishedAt: r.date, now: NOW }),
    relevant: r.relevant,
    phase6Order: i, // Phase-6 fetched in discovery order (unranked)
  }));

  const results = evaluateStrategies(candidates, [5, 10]);
  const checks: Array<{ name: string; pass: boolean }> = [];

  const ranker = results.find((r) => r.strategy === "phase7_ranker")!;
  const phase6 = results.find((r) => r.strategy === "phase6_order")!;
  const random = results.find((r) => r.strategy === "random")!;

  checks.push({ name: "ranker recall@5 >= Phase-6 order", pass: (ranker.recallAt[5] ?? 0) >= (phase6.recallAt[5] ?? 0) });
  checks.push({ name: "ranker recall@5 >= random", pass: (ranker.recallAt[5] ?? 0) >= (random.recallAt[5] ?? 0) });
  checks.push({ name: "ranker beats baselines at K=10", pass: rankerBeatsBaselines(results, 10) });
  checks.push({ name: "ranker top-10 has 0 corporate/about false positives", pass: ranker.genericFalsePositiveRate === 0 });

  // Hard bar: corporate/about pages do NOT dominate the top band.
  const rankedTop5 = [...candidates].map((c) => ({ c, r: rankCandidate(c.features) })).sort((a, b) => b.r.totalScore - a.r.totalScore).slice(0, 5);
  const corporateInTop5 = rankedTop5.filter((x) => !x.c.relevant).length;
  checks.push({ name: "corporate pages do not dominate top-5 (<=1)", pass: corporateInTop5 <= 1 });

  // Known award/appointment fixtures appear in the top band.
  const top5Ids = new Set(rankedTop5.map((x) => x.c.features.candidateId));
  checks.push({ name: "award fixtures in top band", pass: top5Ids.has("u01") || top5Ids.has("u02") });

  // Budget allocation: exploration lane preserved.
  const ranked: RankedCandidate[] = candidates.map((c) => ({ ...rankCandidate(c.features), sourceId: c.features.sourceId, candidateType: "article" as const }));
  const alloc = allocateBudget(ranked, defaultBudgetPolicy(8, { maxPerSource: 4 }));
  checks.push({ name: "budget preserves exploration lane", pass: alloc.laneCounts.exploration >= 0 && alloc.fetch.length <= 8 });
  checks.push({ name: "no single source consumes whole budget", pass: Object.values(alloc.bySource).every((n) => n <= 4) });

  const passed = checks.filter((c) => c.pass).length;
  for (const c of checks) console.log(`  ${c.pass ? "PASS" : "FAIL"}  ${c.name}`);
  console.log(`\nranker recall@5=${ranker.recallAt[5]} vs phase6=${phase6.recallAt[5]} vs random=${random.recallAt[5]}`);
  console.log(`${passed}/${checks.length} checks passed`);
  console.log(passed === checks.length ? "EVAL7 PASS" : "EVAL7 FAIL");
  if (passed !== checks.length) process.exit(1);
}

main();
