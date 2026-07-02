import { config } from "../config";
import { decodo } from "./decodo";
import type { ProxyProvider } from "./provider";
import type { ProxyMode, ScrapeOptions, ScrapeResult } from "../types";

/**
 * Proxy escalation ladder. Cheapest first; step up ONLY on a block signal:
 *   no_proxy → datacenter/standard → decodo_residential → stop / human_review
 * - datacenter is an INTERFACE PLACEHOLDER (we have no datacenter provider yet):
 *   a config-only rung, included only if PROXY_DATACENTER_SERVER/PROXY_SERVER is set.
 * - decodo_residential is a real provider, included only if configured.
 * Unconfigured rungs are SKIPPED gracefully (never an error). Residential is never
 * the default. Block-signal thresholds are config-driven (PROXY_BLOCK_*).
 */
export interface ProxyTier {
  mode: ProxyMode;
  server?: string;
  username?: string;
  password?: string;
  provider?: ProxyProvider; // present for paid rungs with a budget (Decodo)
}

export const NO_PROXY: ProxyTier = { mode: "none" };

function datacenterTier(): ProxyTier | undefined {
  const server = config.PROXY_DATACENTER_SERVER ?? config.PROXY_SERVER;
  if (!server) return undefined; // placeholder rung — skipped until a DC provider exists
  return {
    mode: "datacenter",
    server: server.includes("://") ? server : `http://${server}`,
    username: config.PROXY_DATACENTER_USERNAME ?? config.PROXY_USERNAME,
    password: config.PROXY_DATACENTER_PASSWORD ?? config.PROXY_PASSWORD,
  };
}

function decodoTier(): ProxyTier {
  const ep = decodo.endpoint();
  return { mode: decodo.mode, server: ep.server, username: ep.username, password: ep.password, provider: decodo };
}

export function proxyLadder(options?: ScrapeOptions): ProxyTier[] {
  const m = options?.proxyMode;
  if (m === "none") return [NO_PROXY];
  if (m === "decodo_residential") return [decodoTier()]; // caller pre-validates configured

  // auto
  const ladder: ProxyTier[] = [NO_PROXY];
  if (config.PROXY_ESCALATION_ENABLED && !options?.disableProxyEscalation) {
    const dc = datacenterTier();
    if (dc) ladder.push(dc);
    if (decodo.isConfigured()) ladder.push(decodoTier());
  }
  return ladder;
}

const BLOCK_CODES = new Set(
  config.PROXY_BLOCK_STATUS_CODES.split(",").map(s => Number(s.trim())).filter(Number.isFinite),
);
const BLOCK_MARKERS = config.PROXY_BLOCK_MARKERS.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

/** True when a result looks like a proxy/WAF block worth escalating past. */
export function isBlockSignal(result: ScrapeResult): boolean {
  const code = result.provenance.httpStatus;
  if (code !== undefined && BLOCK_CODES.has(code)) return true;
  if (result.status !== "success") {
    const hay = `${result.cleanedText ?? ""} ${result.title ?? ""} ${result.error?.message ?? ""}`.toLowerCase();
    if (BLOCK_MARKERS.some(m => hay.includes(m))) return true;
  }
  return false;
}
