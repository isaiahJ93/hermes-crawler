// Move 1 (Phase-2 spec) — real feed / press-release / event-feed discovery.
//
// Never relies on guessed /feed//rss paths alone. Per publisher/source:
//   1. fetch the base + newsroom candidate pages;
//   2. mine `<link rel="alternate" type=rss/atom>` tags and feed-ish anchors;
//   3. mine robots.txt Sitemap: lines and sitemap indexes (news sitemaps);
//   4. probe every candidate and CLASSIFY it honestly
//      (valid_feed / sitemap_news / newsroom_crawl / no_feed_found / blocked /
//       login_required / malformed / stale);
//   5. persist working URLs into ResearchSource.discoveryUrls with provenance.
//
// A guessed path that 404s is NOT a configured feed — it is simply not saved.

import { discoverFromXml } from "../../intel/news/discovery";
import type { AcquireFn } from "../../intel/pipelines";
import type { ResearchSource } from "../registry/types";

export type FeedClass =
  | "valid_feed"
  | "sitemap_news"
  | "newsroom_crawl"
  | "no_feed_found"
  | "blocked"
  | "login_required"
  | "malformed"
  | "stale";

export interface FeedCandidate {
  url: string;
  discoveredVia:
    | "link_rel_alternate"
    | "anchor_text"
    | "robots_sitemap"
    | "sitemap_index"
    | "seed_discovery_url"
    | "common_path"
    | "search_discovery";
  fromPage?: string;
}

export interface ClassifiedFeed {
  url: string;
  discoveredVia: FeedCandidate["discoveredVia"];
  class: FeedClass;
  itemCount?: number;
  newestItemAt?: string;
  language?: string;
  cadenceGuess?: "daily" | "weekly" | "monthly" | "unknown";
  detail?: string;
  probedAt: string;
}

export interface FeedDiscoveryResult {
  sourceId: string;
  candidates: FeedCandidate[];
  classified: ClassifiedFeed[];
  working: ClassifiedFeed[]; // valid_feed | sitemap_news | newsroom_crawl (fresh)
  outcome: FeedClass; // best outcome for the source overall
}

const FEED_LINK_REL = /<link[^>]+rel=["']alternate["'][^>]*>/gi;
const HREF = /href=["']([^"']+)["']/i;
const TYPE = /type=["']([^"']+)["']/i;
const ANCHOR = /<a[^>]+href=["']([^"']+)["'][^>]*>([^<]{0,80})<\/a>/gi;
const FEEDISH_HREF = /(rss|atom|\/feed(s)?\b|\.xml(\?|$)|newsfeed)/i;
const FEEDISH_TEXT = /\b(rss|feed|subscribe)\b/i;
const NEWSROOMISH = /\/(news|media|press|newsroom|media-centre|media-center|press-release|announcements|updates)([/?#]|$)/i;
const ARABIC = /[؀-ۿ]/;

const STALE_DAYS = 120;

function absolutize(href: string, base: string): string | undefined {
  try {
    return new URL(href, base).href;
  } catch {
    return undefined;
  }
}

/** Mine candidate feed/newsroom URLs from a fetched HTML page. */
export function mineCandidatesFromHtml(html: string, pageUrl: string): FeedCandidate[] {
  const out: FeedCandidate[] = [];
  const seen = new Set<string>();
  const push = (url: string | undefined, via: FeedCandidate["discoveredVia"]) => {
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push({ url, discoveredVia: via, fromPage: pageUrl });
    }
  };
  for (const tag of html.match(FEED_LINK_REL) ?? []) {
    const type = tag.match(TYPE)?.[1] ?? "";
    if (/rss|atom|xml/i.test(type)) push(absolutize(tag.match(HREF)?.[1] ?? "", pageUrl), "link_rel_alternate");
  }
  let m: RegExpExecArray | null;
  ANCHOR.lastIndex = 0;
  while ((m = ANCHOR.exec(html)) !== null) {
    const [, href, text] = m;
    if (FEEDISH_HREF.test(href!) || FEEDISH_TEXT.test(text ?? "")) {
      push(absolutize(href!, pageUrl), "anchor_text");
    } else if (NEWSROOMISH.test(href!)) {
      push(absolutize(href!, pageUrl), "anchor_text");
    }
  }
  return out;
}

/** Mine Sitemap: lines from robots.txt. */
export function mineRobotsSitemaps(robotsTxt: string, baseUrl: string): FeedCandidate[] {
  return robotsTxt
    .split(/\r?\n/)
    .map((l) => l.match(/^\s*sitemap:\s*(\S+)/i)?.[1])
    .filter((u): u is string => Boolean(u))
    .map((u) => ({ url: absolutize(u, baseUrl)!, discoveredVia: "robots_sitemap" as const, fromPage: `${baseUrl}/robots.txt` }))
    .filter((c) => c.url);
}

function cadenceOf(dates: number[]): ClassifiedFeed["cadenceGuess"] {
  if (dates.length < 3) return "unknown";
  const sorted = [...dates].sort((a, b) => b - a);
  const spanDays = (sorted[0]! - sorted[Math.min(sorted.length - 1, 9)]!) / 86400000;
  const per = spanDays / Math.min(sorted.length, 10);
  if (per <= 1.5) return "daily";
  if (per <= 9) return "weekly";
  return "monthly";
}

/** Probe one candidate URL and classify it. */
export async function classifyCandidate(
  candidate: FeedCandidate,
  acquire: AcquireFn,
  now: string,
): Promise<ClassifiedFeed> {
  const base: Omit<ClassifiedFeed, "class"> = {
    url: candidate.url,
    discoveredVia: candidate.discoveredVia,
    probedAt: now,
  };
  const ev = await acquire(candidate.url);
  if (ev.botChallenge) return { ...base, class: "blocked", detail: "bot challenge" };
  if (ev.httpStatus === 401 || ev.httpStatus === 403) {
    return { ...base, class: ev.httpStatus === 401 ? "login_required" : "blocked", detail: `HTTP ${ev.httpStatus}` };
  }
  if (!ev.httpStatus || ev.httpStatus >= 400 || (!ev.xml && !ev.html)) {
    return { ...base, class: "no_feed_found", detail: `HTTP ${ev.httpStatus ?? "unreachable"}` };
  }

  const xml = ev.xml ?? (ev.html?.trimStart().startsWith("<?xml") ? ev.html : undefined);
  if (xml) {
    try {
      const { items, nestedSitemaps } = await discoverFromXml({
        xml,
        sourceUrl: ev.finalUrl ?? candidate.url,
        discoveredAt: now,
      });
      if (items.length === 0 && nestedSitemaps.length === 0) {
        return { ...base, class: "malformed", detail: "parseable XML but zero items/sitemaps" };
      }
      const dates = items
        .map((i) => Date.parse(i.suppliedPublishedAt ?? i.suppliedUpdatedAt ?? ""))
        .filter((n) => !Number.isNaN(n));
      const newest = dates.length > 0 ? Math.max(...dates) : undefined;
      const isNews = items.some((i) => i.discoveryMethod === "news_sitemap" || i.discoveryMethod === "rss" || i.discoveryMethod === "atom");
      const cls: FeedClass =
        newest !== undefined && Date.parse(now) - newest > STALE_DAYS * 86400000
          ? "stale"
          : isNews || items.length > 0
            ? items.some((i) => i.discoveryMethod === "news_sitemap")
              ? "sitemap_news"
              : items.some((i) => i.discoveryMethod === "rss" || i.discoveryMethod === "atom")
                ? "valid_feed"
                : "sitemap_news"
            : "malformed";
      return {
        ...base,
        class: cls,
        itemCount: items.length,
        newestItemAt: newest ? new Date(newest).toISOString() : undefined,
        language: items.some((i) => ARABIC.test(i.suppliedTitle ?? "")) ? "ar" : "en",
        cadenceGuess: cadenceOf(dates),
        detail: nestedSitemaps.length > 0 ? `${nestedSitemaps.length} nested sitemaps` : undefined,
      };
    } catch (err) {
      return { ...base, class: "malformed", detail: (err as Error).message.slice(0, 80) };
    }
  }

  // HTML page: a newsroom index is usable via crawl if it links dated articles.
  if (ev.html && NEWSROOMISH.test(candidate.url)) {
    const articleLinks = (ev.html.match(ANCHOR) ?? []).filter((a) => {
      const href = a.match(HREF)?.[1] ?? "";
      return /news|press|article|story|release|20\d\d/i.test(href);
    });
    if (articleLinks.length >= 3) {
      return {
        ...base,
        class: "newsroom_crawl",
        itemCount: articleLinks.length,
        language: ARABIC.test(ev.html) ? "ar" : "en",
        detail: "HTML newsroom index (crawl fallback)",
      };
    }
  }
  return { ...base, class: "no_feed_found", detail: "HTML page without feed links or article index" };
}

const WORKING: FeedClass[] = ["valid_feed", "sitemap_news", "newsroom_crawl"];

/** Full discovery for one source: mine → probe → classify → pick working URLs. */
export async function discoverFeeds(
  source: ResearchSource,
  acquire: AcquireFn,
  now: string,
  maxProbes = 8,
): Promise<FeedDiscoveryResult> {
  const candidates: FeedCandidate[] = (source.discoveryUrls ?? []).map((u) => ({
    url: u,
    discoveredVia: "seed_discovery_url",
  }));

  // Base page: mine link tags + anchors.
  const baseEv = await acquire(source.baseUrl);
  if (baseEv.html) candidates.push(...mineCandidatesFromHtml(baseEv.html, baseEv.finalUrl ?? source.baseUrl));
  // robots.txt sitemaps.
  const robotsEv = await acquire(`${source.baseUrl.replace(/\/$/, "")}/robots.txt`);
  const robotsBody = robotsEv.articleBody ?? robotsEv.html ?? robotsEv.xml ?? "";
  if (robotsBody && (robotsEv.httpStatus ?? 500) < 400) {
    candidates.push(...mineRobotsSitemaps(robotsBody, source.baseUrl));
  }

  // Dedupe, keep order (seeds first, then mined).
  const seen = new Set<string>();
  const unique = candidates.filter((c) => {
    if (seen.has(c.url)) return false;
    seen.add(c.url);
    return true;
  });

  const classified: ClassifiedFeed[] = [];
  for (const candidate of unique.slice(0, maxProbes)) {
    classified.push(await classifyCandidate(candidate, acquire, now));
    if (classified.filter((c) => WORKING.includes(c.class)).length >= 2) break; // enough working feeds
  }

  const working = classified.filter((c) => WORKING.includes(c.class));
  const outcome: FeedClass =
    working[0]?.class ??
    (classified.some((c) => c.class === "blocked")
      ? "blocked"
      : classified.some((c) => c.class === "login_required")
        ? "login_required"
        : classified.some((c) => c.class === "stale")
          ? "stale"
          : classified.some((c) => c.class === "malformed")
            ? "malformed"
            : "no_feed_found");

  return { sourceId: source.sourceId, candidates: unique, classified, working, outcome };
}
