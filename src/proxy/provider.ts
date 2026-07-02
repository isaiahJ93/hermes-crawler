import type { ProxyMode } from "../types";

/** Endpoint for undici/Playwright. `server` is http://host:port — NEVER user:pass@host. */
export interface ProxyEndpoint {
  server: string;
  username?: string;
  password?: string;
}

/**
 * Provider-agnostic proxy interface. Decodo is the first implementation; Bright
 * Data / IPRoyal / Oxylabs slot in behind this with NO crawler-logic change.
 * host()/port() are sourced from config for diagnostics — never parsed from the
 * auth URL (masking). secrets() feeds error redaction. Budget methods let the
 * ladder halt a paid rung BEFORE issuing a request.
 */
export interface ProxyProvider {
  readonly name: string; // e.g. "decodo"
  readonly mode: ProxyMode; // e.g. "residential"

  isConfigured(): boolean;
  /** Throws if not configured. server carries NO credentials. */
  endpoint(): ProxyEndpoint;

  host(): string | undefined;
  port(): number | undefined;
  /** The REQUESTED/configured country — a fallback only. */
  country(): string | undefined;
  /**
   * Extract the ACTUAL exit country from a response body, when the body reveals it
   * (e.g. an ip-check endpoint). Returns a clean code string or undefined. Used to
   * persist fact over the config echo (residential rotates per request).
   */
  parseExitCountry?(body: string): string | undefined;
  /** Secret values to scrub from any error/log/diagnostic. */
  secrets(): Array<string | undefined>;

  // budget guard (per-provider running counter vs a hard ceiling)
  isBudgetExhausted(): Promise<boolean>;
  addBytes(n: number): void;
  usedBytes(): number;
  remainingBytes(): number;
  budgetBytes(): number;

  usdPerGb(): number;
  estimatedCostUsd(bytes: number): number;
}
