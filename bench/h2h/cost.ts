/**
 * Explicit cost model (operator correction 3). We report TWO numbers per arm and
 * cost per USABLE extraction (not per request), with every assumption stated:
 *
 *  - MARGINAL variable cost: what one more page costs given the service already
 *    runs. Hermes = marginal compute (wall-clock × $/CPU-hr) + proxy bandwidth
 *    (bytes × $/GB, only where a proxy was used) + optional egress. Firecrawl =
 *    credits × $/credit (a pure per-call price to us).
 *  - FULLY-LOADED cost: marginal + amortized always-on infra spread over a stated
 *    throughput. Hermes = + (monthly fixed / pages-per-month) for the Redis +
 *    Postgres + render service + base VM that must run regardless. Firecrawl has
 *    no infra on our side, so its fully-loaded == marginal (a managed price).
 *
 * ALL knobs are env-overridable and echoed into the report; defaults are labelled
 * ESTIMATES, not measured truths. Crawling is inbound-dominated (ingress is
 * usually free), so egress defaults to 0 and is called out.
 */
import type { NormalizedResult, ResultAnalysis, ProviderName } from "./types";

export interface CostAssumptions {
  hermesCpuUsdPerHr: number;
  hermesEgressUsdPerGb: number;
  hermesMonthlyFixedUsd: number;
  hermesPagesPerMonth: number;
  firecrawlUsdPerCredit: number;
  firecrawlCreditsPerPage: number;
}

export function costAssumptions(): CostAssumptions {
  const n = (k: string, d: number) => (process.env[k] !== undefined ? Number(process.env[k]) : d);
  return {
    hermesCpuUsdPerHr: n("HERMES_CPU_USD_PER_HR", 0.04), // ~1 vCPU of a small cloud instance
    hermesEgressUsdPerGb: n("HERMES_EGRESS_USD_PER_GB", 0.0), // crawling is ingress (usually free); override if billed
    hermesMonthlyFixedUsd: n("HERMES_MONTHLY_FIXED_USD", 60), // always-on Redis+Postgres+render+VM (estimate)
    hermesPagesPerMonth: n("HERMES_PAGES_PER_MONTH", 100_000), // throughput assumption for amortization
    firecrawlUsdPerCredit: n("FIRECRAWL_USD_PER_CREDIT", 0.00083),
    firecrawlCreditsPerPage: n("FIRECRAWL_CREDITS_PER_PAGE", 1),
  };
}

export interface CostBreakdown {
  provider: ProviderName;
  pages: number;
  usablePages: number; // acquisitionSuccess count — the denominator for cost-per-usable
  marginalTotalUsd: number;
  fullyLoadedTotalUsd: number;
  marginalPerUsableUsd: number; // per USABLE extraction
  fullyLoadedPerUsableUsd: number;
  marginalPer1000UsableUsd: number;
  fullyLoadedPer1000UsableUsd: number;
  notes: string[];
}

/** Hermes marginal cost for one page from its raw signals (NOT estimatedCostUsd). */
function hermesMarginal(r: NormalizedResult, a: CostAssumptions): number {
  const computeUsd = (r.latencyMs / 3_600_000) * a.hermesCpuUsdPerHr; // wall-clock as a CPU-time proxy (rough)
  const bytesGb = (r.bytesTransferred ?? 0) / 1e9;
  const egressUsd = bytesGb * a.hermesEgressUsdPerGb;
  // Proxy bandwidth is billed even though ingress egress usually is not. Prefer
  // the measured proxy cost the diagnostics computed; else 0 (no proxy used).
  const proxyUsd = r.proxyUsed ? (r.estimatedCostUsd || 0) : 0;
  // estimatedCostUsd for Hermes includes the amortized per-page constant; strip
  // it out of the marginal figure — only the proxy portion is marginal here.
  const proxyMarginal = r.proxyUsed ? Math.max(0, proxyUsd - hermesAmortizedConstant()) : 0;
  return computeUsd + egressUsd + proxyMarginal;
}

/** The HERMES_COST_PER_PAGE_USD constant the provider folded into estimatedCostUsd. */
function hermesAmortizedConstant(): number {
  return Number(process.env.HERMES_COST_PER_PAGE_USD ?? "0");
}

export function computeCost(
  provider: ProviderName,
  finals: NormalizedResult[],
  analyses: ResultAnalysis[],
  a: CostAssumptions,
): CostBreakdown {
  const pages = finals.length;
  const usablePages = analyses.filter(x => x.acquisitionSuccess).length;
  const notes: string[] = [];

  let marginalTotal = 0;
  let fullyLoadedTotal = 0;

  if (provider === "hermes") {
    const perPageFixed = a.hermesPagesPerMonth > 0 ? a.hermesMonthlyFixedUsd / a.hermesPagesPerMonth : 0;
    for (const r of finals) {
      const m = hermesMarginal(r, a);
      marginalTotal += m;
      fullyLoadedTotal += m + perPageFixed;
    }
    notes.push(`Hermes marginal = compute(latency×$${a.hermesCpuUsdPerHr}/CPU-hr) + egress(bytes×$${a.hermesEgressUsdPerGb}/GB) + proxy bandwidth where used.`);
    notes.push(`Hermes fully-loaded adds $${a.hermesMonthlyFixedUsd}/mo fixed ÷ ${a.hermesPagesPerMonth} pages/mo = $${perPageFixed.toFixed(6)}/page (always-on Redis+Postgres+render+VM). ESTIMATE.`);
    if (a.hermesEgressUsdPerGb === 0) notes.push("Egress defaulted to $0 (crawling is ingress-dominated; set HERMES_EGRESS_USD_PER_GB if your provider bills download).");
  } else {
    for (const r of finals) {
      const credits = r.estimatedCostUsd > 0 ? r.estimatedCostUsd : a.firecrawlCreditsPerPage * a.firecrawlUsdPerCredit;
      marginalTotal += credits;
      fullyLoadedTotal += credits; // managed service: no infra on our side to amortize
    }
    notes.push(`Firecrawl cost = credits×$${a.firecrawlUsdPerCredit}/credit (a managed per-call price to us). Fully-loaded == marginal (no infra on our side).`);
    notes.push("Firecrawl bytes/wire cost are internal to the vendor and not billed to us directly — only credits are.");
  }

  const perUsable = (total: number) => (usablePages > 0 ? total / usablePages : NaN);
  const round = (n: number) => (Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 : n);

  return {
    provider,
    pages,
    usablePages,
    marginalTotalUsd: round(marginalTotal),
    fullyLoadedTotalUsd: round(fullyLoadedTotal),
    marginalPerUsableUsd: round(perUsable(marginalTotal)),
    fullyLoadedPerUsableUsd: round(perUsable(fullyLoadedTotal)),
    marginalPer1000UsableUsd: round(perUsable(marginalTotal) * 1000),
    fullyLoadedPer1000UsableUsd: round(perUsable(fullyLoadedTotal) * 1000),
    notes,
  };
}
