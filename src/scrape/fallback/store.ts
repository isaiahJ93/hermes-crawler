/**
 * Fallback budget + circuit-breaker + result cache state (WS6 Stage E).
 *
 * Persistence is pluggable. The default is a JSON file under STORAGE_DIR so the
 * monthly caps and circuit state survive across runs without requiring the full
 * Postgres stack for the benchmark. In production the same interface can be
 * backed by Postgres (the system-of-record). Month rolls over by YYYY-MM key.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { config } from "../../config";

export interface CachedFallback {
  url: string;
  at: string;
  markdown: string;
  text: string;
  costUsd: number;
  credits?: number;
  finalUrl?: string;
}

export interface FallbackState {
  monthKey: string; // YYYY-MM
  globalSpentUsd: number;
  perDomainUsd: Record<string, number>;
  consecutiveFailures: Record<string, number>; // per host; reset on success
  cache: Record<string, CachedFallback>; // url → last successful fallback
}

export interface FallbackStore {
  load(monthKey: string): FallbackState;
  save(state: FallbackState): void;
}

function empty(monthKey: string): FallbackState {
  return { monthKey, globalSpentUsd: 0, perDomainUsd: {}, consecutiveFailures: {}, cache: {} };
}

/** JSON-file store (default). Path: STORAGE_DIR/fallback-budget.json. */
export class FileFallbackStore implements FallbackStore {
  private readonly file: string;
  constructor(file?: string) {
    this.file = file ?? path.join(config.STORAGE_DIR ?? "./.data", "fallback-budget.json");
  }
  load(monthKey: string): FallbackState {
    try {
      const s = JSON.parse(readFileSync(this.file, "utf8")) as FallbackState;
      if (s.monthKey !== monthKey) return empty(monthKey); // new month ⇒ caps reset
      return { ...empty(monthKey), ...s };
    } catch {
      return empty(monthKey);
    }
  }
  save(state: FallbackState): void {
    try {
      mkdirSync(path.dirname(this.file), { recursive: true });
      writeFileSync(this.file, JSON.stringify(state, null, 2));
    } catch {
      /* best-effort; a persistence failure must not crash a scrape */
    }
  }
}

/** In-memory store — for tests and ephemeral runs. */
export class MemoryFallbackStore implements FallbackStore {
  private state: FallbackState | undefined;
  load(monthKey: string): FallbackState {
    if (!this.state || this.state.monthKey !== monthKey) this.state = empty(monthKey);
    return this.state;
  }
  save(state: FallbackState): void {
    this.state = state;
  }
}
