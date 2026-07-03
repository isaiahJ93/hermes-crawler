// Live AcquireFn (Phase 6) — bridges the intel layer's injected-acquisition
// boundary onto the real crawler (D5: Hermes Crawler native is the primary and
// only backend; the Firecrawl fallback stays disabled).

import { readFile } from "node:fs/promises";
import { scrapeUrl } from "../scrape/scrapeUrl";
import type { AcquiredEvidence } from "../intel/pipelines";
import { recordOutcome } from "./registry/store";

export interface AcquireOptions {
  missionId?: string;
  sourceId?: string; // registry source this fetch belongs to (for outcomes)
}

export function makeLiveAcquire(opts: AcquireOptions = {}) {
  return async function acquire(url: string): Promise<AcquiredEvidence> {
    const started = Date.now();
    try {
      const r = await scrapeUrl(url, {});
      const challenged = Boolean((r.metadata as Record<string, unknown> | undefined)?.botChallenge);
      const ok = r.status === "success" && !challenged;
      if (opts.sourceId) {
        await recordOutcome({
          sourceId: opts.sourceId,
          missionId: opts.missionId,
          outcome: ok ? "success" : challenged ? "blocked" : "failed",
          meaningful: ok && (r.cleanedText?.length ?? 0) > 200,
          latencyMs: Date.now() - started,
          failureClass: ok ? undefined : (r.diagnostics?.blockReason ?? r.error?.code ?? "unknown"),
        }).catch(() => undefined); // outcome logging never breaks acquisition
      }
      // The intel layer parses RAW markup (JSON-LD, DOM, feed XML). The crawler
      // keeps raw bytes on disk (payload invariant: no raw HTML in payloads),
      // so read them back from rawHtmlPath for the intel boundary.
      let raw: string | undefined;
      if (r.rawHtmlPath) {
        raw = await readFile(r.rawHtmlPath, "utf8").catch(() => undefined);
      }
      const looksXml =
        (r.provenance.contentType ?? "").includes("xml") ||
        url.endsWith(".xml") || url.includes("/rss") || url.includes("/feed") ||
        (raw ?? "").trimStart().startsWith("<?xml");
      return {
        url,
        finalUrl: r.canonicalUrl,
        html: looksXml ? undefined : raw,
        xml: looksXml ? raw : undefined,
        articleBody: r.cleanedText,
        contentType: r.provenance.contentType,
        httpStatus: r.provenance.httpStatus,
        botChallenge: challenged,
        extractionRoute: r.extractionMethod,
        crawlTimestamp: r.crawlTimestamp,
      };
    } catch (err) {
      if (opts.sourceId) {
        await recordOutcome({
          sourceId: opts.sourceId,
          missionId: opts.missionId,
          outcome: "failed",
          latencyMs: Date.now() - started,
          failureClass: `throw:${(err as Error).message.slice(0, 80)}`,
        }).catch(() => undefined);
      }
      return {
        url,
        botChallenge: false,
        httpStatus: undefined,
        extractionRoute: "none",
        crawlTimestamp: new Date().toISOString(),
      };
    }
  };
}
