import { Queue, type ConnectionOptions } from "bullmq";
import IORedis from "ioredis";
import { config } from "../config";
import type { ScrapeOptions } from "../types";
import type { CrawlOptions } from "../crawl/crawl";

export const SCRAPE_QUEUE = "hermes-scrape";
export const CRAWL_QUEUE = "hermes-crawl";

export interface ScrapeJobData {
  url: string;
  options?: ScrapeOptions;
}

export interface CrawlJobData {
  url: string;
  options?: CrawlOptions;
}

/**
 * Shared Redis connection. `maxRetriesPerRequest: null` is required by BullMQ.
 * The cast bridges our top-level ioredis and the copy BullMQ bundles (identical
 * runtime, divergent nominal types).
 */
export const connection = new IORedis(config.REDIS_URL, {
  maxRetriesPerRequest: null,
}) as unknown as ConnectionOptions;

const defaultJobOptions = {
  attempts: 2,
  backoff: { type: "exponential" as const, delay: 2000 },
  removeOnComplete: { age: 3600, count: 1000 },
  removeOnFail: { age: 24 * 3600 },
};

export const scrapeQueue = new Queue<ScrapeJobData>(SCRAPE_QUEUE, {
  connection,
  defaultJobOptions,
});

export const crawlQueue = new Queue<CrawlJobData>(CRAWL_QUEUE, {
  connection,
  // Crawls are long; don't auto-retry a whole crawl on failure.
  defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
});
