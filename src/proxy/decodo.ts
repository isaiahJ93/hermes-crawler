import { config } from "../config";
import type { ProxyEndpoint, ProxyProvider } from "./provider";

const MB = 1024 * 1024;
const GB = 1024 * 1024 * 1024;

/**
 * Per-provider running byte counter vs a hard ceiling (the 100 MB trial). Seeded
 * once from the persisted diagnostics sum so the cap survives restarts; if the DB
 * is unreachable it falls back to in-process counting (fail-safe toward NOT
 * overspending is impossible without state, so we count what we can).
 */
class ByteBudget {
  private used = 0;
  private seeded = false;
  constructor(private readonly ceiling: number) {}

  private async ensureSeeded(): Promise<void> {
    if (this.seeded) return;
    this.seeded = true;
    try {
      const { pool, ensureSchema } = await import("../db/pg");
      await ensureSchema();
      const { rows } = await pool.query(
        "SELECT coalesce(sum(bytes_transferred),0)::bigint AS b FROM page_diagnostics WHERE proxy_provider = 'decodo'",
      );
      this.used = Number(rows[0]?.b ?? 0);
    } catch {
      /* DB down → in-process counting only */
    }
  }

  async exhausted(): Promise<boolean> {
    await this.ensureSeeded();
    return this.used >= this.ceiling;
  }
  add(n: number): void {
    this.used += Math.max(0, n);
  }
  usedBytes(): number {
    return this.used;
  }
  remaining(): number {
    return Math.max(0, this.ceiling - this.used);
  }
  ceilingBytes(): number {
    return this.ceiling;
  }
}

export class DecodoResidentialProvider implements ProxyProvider {
  readonly name = "decodo";
  readonly mode = "residential" as const;
  private readonly budget = new ByteBudget(config.DECODO_BUDGET_MB * MB);

  isConfigured(): boolean {
    return !!(
      config.DECODO_PROXY_HOST &&
      config.DECODO_PROXY_PORT &&
      config.DECODO_PROXY_USERNAME &&
      config.DECODO_PROXY_PASSWORD
    );
  }

  host(): string | undefined {
    return config.DECODO_PROXY_HOST;
  }
  port(): number | undefined {
    return config.DECODO_PROXY_PORT ? Number(config.DECODO_PROXY_PORT) : undefined;
  }
  country(): string | undefined {
    return config.DECODO_COUNTRY;
  }
  /** Actual exit country from an ip.decodo.com-style response (clean code or undefined). */
  parseExitCountry(body: string): string | undefined {
    return parseDecodoIpResponse(body).countryCode;
  }

  endpoint(): ProxyEndpoint {
    if (!this.isConfigured()) throw new Error("Decodo proxy is not configured");
    // server carries NO credentials — creds go via undici token / Playwright fields.
    return {
      server: `http://${this.host()}:${this.port()}`,
      username: config.DECODO_PROXY_USERNAME,
      password: config.DECODO_PROXY_PASSWORD,
    };
  }

  secrets(): Array<string | undefined> {
    return [config.DECODO_PROXY_USERNAME, config.DECODO_PROXY_PASSWORD];
  }

  async isBudgetExhausted(): Promise<boolean> {
    return this.budget.exhausted();
  }
  addBytes(n: number): void {
    this.budget.add(n);
  }
  usedBytes(): number {
    return this.budget.usedBytes();
  }
  remainingBytes(): number {
    return this.budget.remaining();
  }
  budgetBytes(): number {
    return this.budget.ceilingBytes();
  }

  usdPerGb(): number {
    return config.DECODO_USD_PER_GB ? Number(config.DECODO_USD_PER_GB) : 0;
  }
  estimatedCostUsd(bytes: number): number {
    return (bytes / GB) * this.usdPerGb();
  }
}

export const decodo = new DecodoResidentialProvider();

/** Clean, flattened view of an ip.decodo.com/json response. */
export interface DecodoExitInfo {
  ip?: string;
  countryCode?: string; // e.g. "JP" — extracted ONCE here so CLI + DB never see the object
  countryName?: string;
  city?: string;
  isp?: string;
}

/**
 * Parse ip.decodo.com/json. Its `country`/`city`/`isp` are OBJECTS
 * ({name, code, ...}); extract the flat code/name here so no `[object Object]`
 * or JSON blob ever reaches a display or a persisted `proxy_country` column.
 */
export function parseDecodoIpResponse(body: string): DecodoExitInfo {
  let j: any;
  try {
    j = JSON.parse(body);
  } catch {
    return {};
  }
  const c = j?.country;
  const countryCode =
    c && typeof c === "object" ? (typeof c.code === "string" ? c.code : typeof c.name === "string" ? c.name : undefined)
      : typeof c === "string" ? c
        : undefined;
  const countryName = c && typeof c === "object" && typeof c.name === "string" ? c.name : undefined;
  const city = j?.city && typeof j.city === "object" ? j.city.name : typeof j?.city === "string" ? j.city : undefined;
  const isp = j?.isp && typeof j.isp === "object" ? (j.isp.isp ?? j.isp.organization) : typeof j?.isp === "string" ? j.isp : undefined;
  return {
    ip: j?.proxy?.ip ?? j?.ip,
    countryCode: typeof countryCode === "string" ? countryCode : undefined,
    countryName,
    city: typeof city === "string" ? city : undefined,
    isp: typeof isp === "string" ? isp : undefined,
  };
}
