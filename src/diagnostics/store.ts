import { pool, ensureSchema } from "../db/pg";
import { dedupeKey } from "../discovery/urlScope";
import type { ScrapeResult } from "../types";

/**
 * Persist per-page diagnostics to Postgres for cost rollup. bytesTransferred is
 * the priority field (the proxy bandwidth bill). Best-effort: a diagnostics write
 * failure must never fail a scrape/crawl (callers catch).
 */
export async function recordDiagnostics(result: ScrapeResult): Promise<void> {
  const d = result.diagnostics;
  if (!d) return;
  await ensureSchema();
  await pool.query(
    `INSERT INTO page_diagnostics
       (source_url, source_key, status, extraction_method, fetch_mode, render_mode,
        proxy_mode, bytes_transferred, retry_count, extraction_size, markdown_size,
        change_status, rendered, http_status,
        proxy_provider, proxy_host, proxy_port, proxy_country, block_reason, estimated_proxy_cost_usd)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
    [
      result.sourceUrl,
      dedupeKey(result.sourceUrl),
      result.status,
      result.extractionMethod,
      d.fetchMode,
      d.renderMode,
      d.proxyMode,
      d.bytesTransferred,
      d.retryCount,
      d.extractionSize,
      d.markdownSize,
      result.changeStatus ?? null,
      result.rendered,
      result.provenance.httpStatus ?? null,
      d.proxyProvider ?? null,
      d.proxyHost ?? null,
      d.proxyPort ?? null,
      d.proxyCountry ?? null,
      d.blockReason ?? null,
      d.estimatedProxyCostUsd ?? null,
    ],
  );
}

export interface DiagnosticsRollup {
  pages: number;
  renderRatePct: number;
  proxyRatePct: number;
  residentialRatePct: number;
  totalBytes: number;
  avgBytes: number;
}

/** Aggregate rollup over recent diagnostics (for cost reporting). */
export async function diagnosticsRollup(sinceHours = 24): Promise<DiagnosticsRollup> {
  await ensureSchema();
  const { rows } = await pool.query(
    `SELECT
        count(*)::int AS pages,
        coalesce(sum(bytes_transferred),0)::bigint AS total_bytes,
        coalesce(avg(bytes_transferred),0)::float AS avg_bytes,
        coalesce(avg((render_mode <> 'none')::int),0)::float AS render_rate,
        coalesce(avg((proxy_mode <> 'none')::int),0)::float AS proxy_rate,
        coalesce(avg((proxy_mode = 'residential')::int),0)::float AS residential_rate
       FROM page_diagnostics
      WHERE at > now() - ($1 || ' hours')::interval`,
    [sinceHours],
  );
  const r = rows[0] ?? {};
  return {
    pages: r.pages ?? 0,
    renderRatePct: Math.round((r.render_rate ?? 0) * 1000) / 10,
    proxyRatePct: Math.round((r.proxy_rate ?? 0) * 1000) / 10,
    residentialRatePct: Math.round((r.residential_rate ?? 0) * 1000) / 10,
    totalBytes: Number(r.total_bytes ?? 0),
    avgBytes: Math.round(r.avg_bytes ?? 0),
  };
}

export async function _truncateDiagnostics(): Promise<void> {
  await ensureSchema();
  await pool.query("TRUNCATE page_diagnostics RESTART IDENTITY");
}
