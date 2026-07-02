import { Pool } from "pg";
import { config } from "../config";

/**
 * Lean Postgres access — the SYSTEM OF RECORD for crawl history, content hashes,
 * and change events. Redis stays for queue/locks/cache/rate-limiting only; it is
 * NOT authoritative state. Raw `pg`, no ORM.
 */
export const pool = new Pool({ connectionString: config.DATABASE_URL, max: 8 });

const SCHEMA = `
CREATE TABLE IF NOT EXISTS crawl_sources (
  source_key       text PRIMARY KEY,
  url              text NOT NULL,
  content_hash     text,
  normalized_hash  text,
  simhash          text,
  first_seen_at    timestamptz NOT NULL,
  last_seen_at     timestamptz NOT NULL,
  last_changed_at  timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS change_events (
  id               bigserial PRIMARY KEY,
  source_key       text NOT NULL REFERENCES crawl_sources(source_key) ON DELETE CASCADE,
  content_hash     text,
  normalized_hash  text,
  change_kind      text NOT NULL,
  at               timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_change_events_source ON change_events (source_key, at DESC);

CREATE TABLE IF NOT EXISTS page_diagnostics (
  id                bigserial PRIMARY KEY,
  source_url        text NOT NULL,
  source_key        text NOT NULL,
  status            text,
  extraction_method text,
  fetch_mode        text,
  render_mode       text,
  proxy_mode        text,
  bytes_transferred bigint,
  retry_count       int,
  extraction_size   int,
  markdown_size     int,
  change_status     text,
  rendered          boolean,
  http_status       int,
  proxy_provider    text,
  proxy_host        text,
  proxy_port        int,
  proxy_country     text,
  block_reason      text,
  estimated_proxy_cost_usd double precision,
  at                timestamptz NOT NULL DEFAULT now()
);

-- idempotent migrations for pre-existing tables
ALTER TABLE page_diagnostics ADD COLUMN IF NOT EXISTS proxy_provider text;
ALTER TABLE page_diagnostics ADD COLUMN IF NOT EXISTS proxy_host text;
ALTER TABLE page_diagnostics ADD COLUMN IF NOT EXISTS proxy_port int;
ALTER TABLE page_diagnostics ADD COLUMN IF NOT EXISTS proxy_country text;
ALTER TABLE page_diagnostics ADD COLUMN IF NOT EXISTS block_reason text;
ALTER TABLE page_diagnostics ADD COLUMN IF NOT EXISTS estimated_proxy_cost_usd double precision;

CREATE INDEX IF NOT EXISTS idx_page_diag_at ON page_diagnostics (at DESC);
CREATE INDEX IF NOT EXISTS idx_page_diag_proxy ON page_diagnostics (proxy_mode);
CREATE INDEX IF NOT EXISTS idx_page_diag_render ON page_diagnostics (render_mode);
CREATE INDEX IF NOT EXISTS idx_page_diag_provider ON page_diagnostics (proxy_provider);
`;

let schemaReady: Promise<void> | undefined;

/** Idempotent schema init; runs once per process. */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) schemaReady = pool.query(SCHEMA).then(() => undefined);
  return schemaReady;
}

export async function pingDb(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

export async function closeDb(): Promise<void> {
  await pool.end();
}
