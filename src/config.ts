import { z } from "zod";

/**
 * Central config. Env-only (secrets never hardcoded). No external-service
 * assumptions: there is NO Postgres / Supabase / GCS / ClickHouse here — the
 * lifted engine functions do not read any cloud cache (see docs/GCS_INDEPENDENCE.md).
 */
const boolish = (def: boolean) =>
  z
    .string()
    .optional()
    .transform(v => (v === undefined ? def : /^(1|true|yes|on)$/i.test(v)));

const intish = (def: number) =>
  z
    .string()
    .optional()
    .transform(v => (v === undefined || v === "" ? def : Number(v)))
    .pipe(z.number().int().positive());

const RawEnv = z.object({
  PORT: intish(3010),
  HOST: z.string().default("0.0.0.0"),
  REDIS_URL: z.string().default("redis://127.0.0.1:6379"),
  // System-of-record (crawl history, hashes, change events). Postgres, owned by us.
  DATABASE_URL: z.string().default("postgres://localhost:5432/hermes_crawler"),
  RENDER_SERVICE_URL: z.string().optional(),
  // Legacy single proxy (treated as the datacenter rung if the tier vars are unset).
  PROXY_SERVER: z.string().optional(),
  PROXY_USERNAME: z.string().optional(),
  PROXY_PASSWORD: z.string().optional(),
  // Proxy escalation ladder. Default rung is ALWAYS "none". Datacenter/residential
  // are used ONLY on a block signal, and only when configured. Never default residential.
  PROXY_DATACENTER_SERVER: z.string().optional(),
  PROXY_DATACENTER_USERNAME: z.string().optional(),
  PROXY_DATACENTER_PASSWORD: z.string().optional(),
  PROXY_RESIDENTIAL_SERVER: z.string().optional(),
  PROXY_RESIDENTIAL_USERNAME: z.string().optional(),
  PROXY_RESIDENTIAL_PASSWORD: z.string().optional(),
  PROXY_ESCALATION_ENABLED: boolish(true),
  // Decodo residential provider (first paid residential rung). Creds are ENV-ONLY;
  // never hardcode, never log. host/port are kept separate from creds so nothing
  // ever builds a user:pass@host URL (the leak vector).
  DECODO_PROXY_HOST: z.string().optional(),
  DECODO_PROXY_PORT: z.string().optional(),
  DECODO_PROXY_USERNAME: z.string().optional(),
  DECODO_PROXY_PASSWORD: z.string().optional(),
  DECODO_COUNTRY: z.string().optional(),
  // trial cap — the hard stop. 0 is a valid kill switch (halts all Decodo use).
  DECODO_BUDGET_MB: z
    .string()
    .optional()
    .transform(v => (v === undefined || v === "" ? 100 : Number(v)))
    .pipe(z.number().int().nonnegative()),
  DECODO_USD_PER_GB: z.string().optional(), // parsed to number by the provider
  // Block-signal THRESHOLDS — config-driven, NOT hardcoded. Tune against real WAF
  // responses through real proxies on the real-host trip (see REAL_HOST_VERIFICATION).
  PROXY_BLOCK_STATUS_CODES: z.string().default("403,429,503"),
  PROXY_BLOCK_MARKERS: z
    .string()
    .default(
      "cloudflare,captcha,attention required,access denied,request unsuccessful,are you human,verify you are human,cf-challenge,ddos protection,just a moment",
    ),
  ALLOW_LOCAL_ADDRESSES: boolish(false),
  MAX_HTML_BYTES: intish(10 * 1024 * 1024),
  MAX_DOCUMENT_BYTES: intish(50 * 1024 * 1024),
  STORAGE_DIR: z.string().default("./.data"),
  BLOCK_MEDIA: boolish(true),
  MAX_CONCURRENT_PAGES: intish(5),
  NAV_TIMEOUT_MS: intish(20000),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export type Config = z.infer<typeof RawEnv>;

export const config: Config = RawEnv.parse(process.env);

/** True when the browser render engine is wired up. Fetch-only if false. */
export const renderAvailable = (): boolean =>
  typeof config.RENDER_SERVICE_URL === "string" &&
  config.RENDER_SERVICE_URL.length > 0;
