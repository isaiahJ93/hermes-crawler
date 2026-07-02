import express, { type Request, type Response } from "express";
import { config } from "../config";
import { logger } from "../logger";
import { scrapeUrl } from "../scrape/scrapeUrl";
import { mapDomain, type MapOptions } from "../discovery/map";
import { getChanges, getHistory } from "../changes/detect";
import { scrapeQueue, crawlQueue } from "../queue/queue";
import type { CrawlOptions } from "../crawl/crawl";
import type { ScrapeOptions } from "../types";

/**
 * Internal HTTP API for Hermes. Phase-1 surface:
 *   POST /scrape        -> synchronous scrape, returns ScrapeResult
 *   POST /scrape { async:true } -> enqueue, returns { jobId }
 *   GET  /status/:jobId -> job state + result
 *   GET  /health
 */
export function createApp() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok", service: "hermes-crawler", phase: 1 });
  });

  app.post("/scrape", async (req: Request, res: Response) => {
    const { url, async: isAsync, ...rest } = (req.body ?? {}) as {
      url?: string;
      async?: boolean;
    } & ScrapeOptions;

    if (!url || typeof url !== "string") {
      res.status(400).json({ error: { code: "bad_request", message: "url is required" } });
      return;
    }
    const options = rest as ScrapeOptions;

    try {
      if (isAsync) {
        const job = await scrapeQueue.add("scrape", { url, options });
        res.status(202).json({ jobId: job.id, status: "queued" });
        return;
      }
      const result = await scrapeUrl(url, options, logger.child({ via: "http" }));
      // 200 even for classified partial/failed: the body carries the status.
      res.json(result);
    } catch (e) {
      logger.error("scrape endpoint error", { error: e instanceof Error ? e.message : String(e) });
      res.status(500).json({ error: { code: "internal_error", message: "scrape failed" } });
    }
  });

  app.get("/status/:jobId", async (req: Request, res: Response) => {
    const jobId = req.params.jobId;
    if (!jobId) {
      res.status(400).json({ error: { code: "bad_request", message: "jobId required" } });
      return;
    }
    const job = await scrapeQueue.getJob(jobId);
    if (!job) {
      res.status(404).json({ error: { code: "not_found", message: "no such job" } });
      return;
    }
    const state = await job.getState();
    res.json({
      jobId: job.id,
      state,
      result: job.returnvalue ?? null,
      failedReason: job.failedReason ?? null,
    });
  });

  // --- map: enumerate in-scope URLs (sitemap + link discovery) ---
  app.post("/map", async (req: Request, res: Response) => {
    const { url, ...rest } = (req.body ?? {}) as { url?: string } & MapOptions;
    if (!url || typeof url !== "string") {
      res.status(400).json({ error: { code: "bad_request", message: "url is required" } });
      return;
    }
    try {
      res.json(await mapDomain(url, rest as MapOptions, logger.child({ via: "http" })));
    } catch (e) {
      logger.error("map endpoint error", { error: e instanceof Error ? e.message : String(e) });
      res.status(500).json({ error: { code: "internal_error", message: "map failed" } });
    }
  });

  // --- crawl: always async (crawls are long) ---
  app.post("/crawl", async (req: Request, res: Response) => {
    const { url, ...rest } = (req.body ?? {}) as { url?: string } & CrawlOptions;
    if (!url || typeof url !== "string") {
      res.status(400).json({ error: { code: "bad_request", message: "url is required" } });
      return;
    }
    const job = await crawlQueue.add("crawl", { url, options: rest as CrawlOptions });
    res.status(202).json({ jobId: job.id, kind: "crawl", status: "queued" });
  });

  app.get("/crawl/status/:jobId", async (req: Request, res: Response) => {
    const jobId = req.params.jobId;
    if (!jobId) {
      res.status(400).json({ error: { code: "bad_request", message: "jobId required" } });
      return;
    }
    const job = await crawlQueue.getJob(jobId);
    if (!job) {
      res.status(404).json({ error: { code: "not_found", message: "no such crawl job" } });
      return;
    }
    const state = await job.getState();
    const result = job.returnvalue as { stats?: unknown; pages?: unknown[] } | null;
    // Crawl results can be large; summarize by default, full pages via ?full=1.
    const full = req.query.full === "1";
    res.json({
      jobId: job.id,
      state,
      stats: result?.stats ?? null,
      pageCount: Array.isArray(result?.pages) ? result!.pages!.length : 0,
      pages: full ? (result?.pages ?? null) : undefined,
      failedReason: job.failedReason ?? null,
    });
  });

  // --- change detection ---
  app.get("/changes", async (req: Request, res: Response) => {
    const url = typeof req.query.url === "string" ? req.query.url : undefined;
    if (!url) {
      res.status(400).json({ error: { code: "bad_request", message: "url query param required" } });
      return;
    }
    res.json((await getChanges(url)) ?? { url, tracked: false });
  });

  app.get("/history", async (req: Request, res: Response) => {
    const url = typeof req.query.url === "string" ? req.query.url : undefined;
    if (!url) {
      res.status(400).json({ error: { code: "bad_request", message: "url query param required" } });
      return;
    }
    res.json({ url, history: await getHistory(url) });
  });

  return app;
}

export function startApi() {
  const app = createApp();
  return app.listen(config.PORT, config.HOST, () => {
    logger.info("hermes-crawler api up", { host: config.HOST, port: config.PORT });
  });
}

// Start when run directly (tsx src/api/server.ts).
startApi();
