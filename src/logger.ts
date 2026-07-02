import { config } from "./config";

/**
 * Minimal structured logger. JSON lines to stdout/stderr. No external sinks
 * (no Sentry / ClickHouse / PostHog). Callers must NOT pass secrets or full
 * fetched page bodies in `meta` — this logger will serialize whatever it is given.
 */
type Level = "debug" | "info" | "warn" | "error";
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const threshold = ORDER[config.LOG_LEVEL];

export interface Logger {
  debug(msg: string, meta?: Record<string, unknown>): void;
  info(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, meta?: Record<string, unknown>): void;
  child(bindings: Record<string, unknown>): Logger;
}

function make(bindings: Record<string, unknown>): Logger {
  const emit = (level: Level, msg: string, meta?: Record<string, unknown>) => {
    if (ORDER[level] < threshold) return;
    const line = JSON.stringify({
      t: new Date().toISOString(),
      level,
      msg,
      ...bindings,
      ...(meta ?? {}),
    });
    if (level === "error" || level === "warn") process.stderr.write(line + "\n");
    else process.stdout.write(line + "\n");
  };
  return {
    debug: (m, meta) => emit("debug", m, meta),
    info: (m, meta) => emit("info", m, meta),
    warn: (m, meta) => emit("warn", m, meta),
    error: (m, meta) => emit("error", m, meta),
    child: b => make({ ...bindings, ...b }),
  };
}

export const logger = make({});
