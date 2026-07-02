/**
 * URL normalization, dedup keys, and crawl-scope filtering. Keeps a crawl bounded
 * to the Hermes-supplied domain (optionally its subdomains) and path rules.
 */
export interface CrawlScope {
  rootHost: string; // e.g. "example.com" (lowercased, no www)
  includeSubdomains: boolean;
  /** If set, a URL's path must start with one of these prefixes. */
  includePaths?: string[];
  /** A URL whose path starts with one of these is excluded. */
  excludePaths?: string[];
}

function stripWww(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

/** Canonical form for fetching: drop fragment, normalize host case, default port. */
export function normalizeUrl(input: string, base?: string): string | undefined {
  let u: URL;
  try {
    u = base ? new URL(input, base) : new URL(input);
  } catch {
    return undefined;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return undefined;
  u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  // drop default ports
  if ((u.protocol === "http:" && u.port === "80") || (u.protocol === "https:" && u.port === "443")) {
    u.port = "";
  }
  return u.toString();
}

/** Stable key for the visited/queued set: protocol- and www-insensitive, no trailing slash. */
export function dedupeKey(input: string): string {
  const n = normalizeUrl(input);
  if (!n) return input.trim().toLowerCase();
  const u = new URL(n);
  const host = stripWww(u.hostname);
  let path = u.pathname.replace(/\/+$/, "");
  if (path === "") path = "/";
  return host + path + (u.search || "");
}

export function scopeFromSeed(
  seed: string,
  opts: { includeSubdomains?: boolean; includePaths?: string[]; excludePaths?: string[] } = {},
): CrawlScope | undefined {
  const n = normalizeUrl(seed);
  if (!n) return undefined;
  return {
    rootHost: stripWww(new URL(n).hostname),
    includeSubdomains: opts.includeSubdomains ?? false,
    includePaths: opts.includePaths,
    excludePaths: opts.excludePaths,
  };
}

export function inScope(url: string, scope: CrawlScope): boolean {
  const n = normalizeUrl(url);
  if (!n) return false;
  const u = new URL(n);
  const host = stripWww(u.hostname);

  const hostOk = scope.includeSubdomains
    ? host === scope.rootHost || host.endsWith("." + scope.rootHost)
    : host === scope.rootHost;
  if (!hostOk) return false;

  const path = u.pathname;
  if (scope.includePaths && scope.includePaths.length > 0) {
    if (!scope.includePaths.some(p => path.startsWith(p))) return false;
  }
  if (scope.excludePaths && scope.excludePaths.some(p => path.startsWith(p))) return false;

  return true;
}
