import { pool, ensureSchema } from "../db/pg";
import { dedupeKey } from "../discovery/urlScope";
import type { ChangeRecord, ChangeStatus } from "../types";
import type { Fingerprint } from "./normalize";

/**
 * Postgres-backed change store — the SYSTEM OF RECORD for per-source hashes and
 * change events (dedupe-keyed so http/https/www/trailing-slash variants of a page
 * collapse). Not Redis, not a JSON file: authoritative, queryable, concurrency-safe.
 */
const MAX_HISTORY = 50;

export interface SourceRow {
  sourceKey: string;
  url: string;
  contentHash?: string;
  normalizedHash?: string;
  simhash?: string;
  firstSeenAt: string;
  lastSeenAt: string;
  lastChangedAt: string;
}

export async function getSource(url: string): Promise<SourceRow | undefined> {
  await ensureSchema();
  const key = dedupeKey(url);
  const { rows } = await pool.query(
    `SELECT source_key, url, content_hash, normalized_hash, simhash,
            first_seen_at, last_seen_at, last_changed_at
       FROM crawl_sources WHERE source_key = $1`,
    [key],
  );
  const r = rows[0];
  if (!r) return undefined;
  return {
    sourceKey: r.source_key,
    url: r.url,
    contentHash: r.content_hash ?? undefined,
    normalizedHash: r.normalized_hash ?? undefined,
    simhash: r.simhash ?? undefined,
    firstSeenAt: new Date(r.first_seen_at).toISOString(),
    lastSeenAt: new Date(r.last_seen_at).toISOString(),
    lastChangedAt: new Date(r.last_changed_at).toISOString(),
  };
}

/** Upsert the source and, for new/changed, append a change event. */
export async function upsert(
  url: string,
  fp: Fingerprint,
  kind: ChangeStatus,
  atMs: number,
): Promise<void> {
  await ensureSchema();
  const key = dedupeKey(url);
  const at = new Date(atMs).toISOString();
  const changed = kind !== "same";

  await pool.query(
    `INSERT INTO crawl_sources
        (source_key, url, content_hash, normalized_hash, simhash, first_seen_at, last_seen_at, last_changed_at)
      VALUES ($1,$2,$3,$4,$5,$6,$6,$6)
      ON CONFLICT (source_key) DO UPDATE SET
        url = EXCLUDED.url,
        content_hash = EXCLUDED.content_hash,
        normalized_hash = EXCLUDED.normalized_hash,
        simhash = EXCLUDED.simhash,
        last_seen_at = EXCLUDED.last_seen_at,
        last_changed_at = CASE WHEN $7 THEN EXCLUDED.last_changed_at ELSE crawl_sources.last_changed_at END`,
    [key, url, fp.contentHash ?? null, fp.normalizedHash, fp.simhash, at, changed],
  );

  if (changed) {
    await pool.query(
      `INSERT INTO change_events (source_key, content_hash, normalized_hash, change_kind, at)
        VALUES ($1,$2,$3,$4,$5)`,
      [key, fp.contentHash ?? null, fp.normalizedHash, kind, at],
    );
  }
}

/** Full change record + recent event history for the API. */
export async function getRecord(url: string): Promise<ChangeRecord | undefined> {
  const src = await getSource(url);
  if (!src) return undefined;
  const key = dedupeKey(url);
  const { rows } = await pool.query(
    `SELECT content_hash, normalized_hash, change_kind, at
       FROM change_events WHERE source_key = $1 ORDER BY at ASC LIMIT $2`,
    [key, MAX_HISTORY],
  );
  return {
    url: src.url,
    contentHash: src.contentHash,
    normalizedHash: src.normalizedHash,
    simhash: src.simhash,
    firstSeenAt: src.firstSeenAt,
    lastSeenAt: src.lastSeenAt,
    lastChangedAt: src.lastChangedAt,
    history: rows.map(r => ({
      contentHash: r.content_hash ?? undefined,
      normalizedHash: r.normalized_hash ?? undefined,
      kind: r.change_kind,
      at: new Date(r.at).toISOString(),
    })),
  };
}

/** Count reprocess-triggering change events for a source (new/changed only). */
export async function _countEvents(url: string): Promise<number> {
  await ensureSchema();
  const { rows } = await pool.query(
    "SELECT count(*)::int AS n FROM change_events WHERE source_key = $1",
    [dedupeKey(url)],
  );
  return rows[0]?.n ?? 0;
}

/** Test helper: wipe all change state. */
export async function _truncate(): Promise<void> {
  await ensureSchema();
  await pool.query("TRUNCATE change_events, crawl_sources RESTART IDENTITY");
}
