/**
 * Per-domain rate limiter. Enforces a minimum interval between requests to the
 * same host (honouring robots crawl-delay where higher), serializing acquisitions
 * per host so concurrent crawlers don't stampede one domain. In-memory /
 * single-process for Phase 2; a Redis-backed limiter for multi-worker is P2b.
 */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return url;
  }
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export class DomainRateLimiter {
  private lastAt = new Map<string, number>();
  private tail = new Map<string, Promise<void>>();

  constructor(private defaultIntervalMs: number) {}

  /** Wait until it is polite to hit `url`'s host, then reserve the slot. */
  async acquire(url: string, intervalMs?: number): Promise<void> {
    const host = hostOf(url);
    const interval = Math.max(0, intervalMs ?? this.defaultIntervalMs);

    const prev = this.tail.get(host) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>(r => (release = r));
    this.tail.set(host, prev.then(() => mine));

    await prev; // wait our turn in this host's queue
    const now = Date.now();
    const wait = Math.max(0, (this.lastAt.get(host) ?? 0) + interval - now);
    if (wait > 0) await sleep(wait);
    this.lastAt.set(host, Date.now());
    release(); // let the next waiter for this host proceed
  }
}
