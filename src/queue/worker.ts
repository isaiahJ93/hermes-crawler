import { Worker } from "bullmq";
import { config } from "../config";
import { logger } from "../logger";
import { scrapeUrl } from "../scrape/scrapeUrl";
import { crawlDomain } from "../crawl/crawl";
import { recordDiagnostics } from "../diagnostics/store";
import {
  connection,
  SCRAPE_QUEUE,
  CRAWL_QUEUE,
  type ScrapeJobData,
  type CrawlJobData,
} from "./queue";

/**
 * Workers: scrape jobs run the HTTP-first single-URL pipeline; crawl jobs run a
 * whole bounded domain crawl. Each job's return value IS the Hermes result
 * (JSON-serializable), retrievable via the status endpoints.
 */
export const scrapeWorker = new Worker<ScrapeJobData>(
  SCRAPE_QUEUE,
  async job => {
    const r = await scrapeUrl(job.data.url, job.data.options ?? {}, logger.child({ jobId: job.id }));
    try {
      await recordDiagnostics(r);
    } catch (e) {
      logger.warn("diagnostics persist failed", { jobId: job.id, error: e instanceof Error ? e.message : String(e) });
    }
    return r;
  },
  { connection, concurrency: config.MAX_CONCURRENT_PAGES },
);

export const crawlWorker = new Worker<CrawlJobData>(
  CRAWL_QUEUE,
  async job => crawlDomain(job.data.url, job.data.options ?? {}, logger.child({ crawlJobId: job.id })),
  // Crawls are heavy and self-throttle per domain; keep a low concurrency.
  { connection, concurrency: 2 },
);

scrapeWorker.on("failed", (job, err) => logger.error("scrape job failed", { jobId: job?.id, error: err.message }));
crawlWorker.on("failed", (job, err) => logger.error("crawl job failed", { jobId: job?.id, error: err.message }));
scrapeWorker.on("ready", () => logger.info("scrape worker ready"));
crawlWorker.on("ready", () => logger.info("crawl worker ready"));
