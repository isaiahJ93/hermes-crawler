/**
 * Managed-wall vendor detection (Phase 4 Track 3). Identifies which bot-defense
 * vendor fronts a URL from response headers + body markers, and whether a naive
 * client is currently walled. Used to build + classify the dedicated wall corpus
 * and to attribute every remaining Firecrawl advantage by vendor/configuration.
 *
 * Detection is observational only (headers/body a public client already receives)
 * — no probing of internals, no evasion.
 */
import { looksLikeBotChallenge } from "../../src/scrape/challenge";

export type WafVendor =
  | "cloudflare"
  | "imperva" // Incapsula / TSPD (also F5 Shape uses /TSPD/)
  | "f5_big_ip"
  | "akamai"
  | "datadome"
  | "perimeterx" // HUMAN
  | "aws_waf"
  | "sucuri"
  | "none"
  | "unknown";

export interface WallProbe {
  url: string;
  httpStatus: number;
  finalUrl: string;
  vendor: WafVendor;
  vendorEvidence: string; // which header/marker identified the vendor
  walledNow: boolean; // this naive request was challenged/blocked
  challengeMarkers: boolean;
  bytes: number;
  verifiedAt: string;
}

interface VendorRule { vendor: WafVendor; header?: [string, RegExp]; anyHeaderKey?: RegExp; body?: RegExp; }

// Ordered — first match wins. Header/body signatures a normal client receives.
const RULES: VendorRule[] = [
  { vendor: "cloudflare", anyHeaderKey: /^cf-ray$/i },
  { vendor: "cloudflare", header: ["server", /cloudflare/i] },
  { vendor: "imperva", anyHeaderKey: /^x-iinfo$|^x-cdn$/i },
  { vendor: "imperva", header: ["set-cookie", /incap_ses|visid_incap|nlbi_/i] },
  { vendor: "imperva", body: /_incapsula_|incap_ses|\/tspd\/|tspd_10|support id is/i },
  { vendor: "f5_big_ip", header: ["set-cookie", /\bTS[0-9a-f]{6,}=|\bBIGip|\bf5_/i] },
  { vendor: "f5_big_ip", body: /the requested url was rejected|support id is:/i },
  { vendor: "akamai", anyHeaderKey: /^x-akamai|^akamai-/i },
  { vendor: "akamai", header: ["server", /akamai/i] },
  { vendor: "akamai", header: ["set-cookie", /ak_bmsc|bm_sv|bm_sz|_abck/i] },
  { vendor: "datadome", anyHeaderKey: /^x-datadome/i },
  { vendor: "datadome", header: ["set-cookie", /datadome/i] },
  { vendor: "perimeterx", header: ["set-cookie", /_px\d?=|_pxhd|pxvid/i] },
  { vendor: "perimeterx", body: /px-captcha|perimeterx|human challenge|_px/i },
  { vendor: "aws_waf", header: ["set-cookie", /aws-waf-token/i] },
  { vendor: "aws_waf", body: /aws waf|awswaf/i },
  { vendor: "sucuri", anyHeaderKey: /^x-sucuri/i },
];

function headersToMap(h: Headers): Record<string, string> {
  const m: Record<string, string> = {};
  h.forEach((v, k) => { m[k.toLowerCase()] = m[k.toLowerCase()] ? `${m[k.toLowerCase()]}; ${v}` : v; });
  return m;
}

export function detectVendor(headers: Record<string, string>, body: string): { vendor: WafVendor; evidence: string } {
  for (const r of RULES) {
    if (r.anyHeaderKey) {
      const hit = Object.keys(headers).find(k => r.anyHeaderKey!.test(k));
      if (hit) return { vendor: r.vendor, evidence: `header:${hit}` };
    }
    if (r.header) {
      const [k, re] = r.header;
      if (headers[k] && re.test(headers[k]!)) return { vendor: r.vendor, evidence: `header:${k}` };
    }
    if (r.body && r.body.test(body.slice(0, 8000))) return { vendor: r.vendor, evidence: "body-marker" };
  }
  return { vendor: "unknown", evidence: "" };
}

export async function probeWall(url: string, fetchImpl: typeof fetch = fetch, timeoutMs = 20_000, now?: string): Promise<WallProbe> {
  const verifiedAt = now ?? new Date().toISOString();
  try {
    const res = await fetchImpl(url, {
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const headers = headersToMap(res.headers);
    const buf = Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
    const body = buf.subarray(0, 8000).toString("latin1");
    const { vendor, evidence } = detectVendor(headers, body);
    const challengeMarkers = looksLikeBotChallenge(body);
    // A wall is "active" now when the naive request was blocked (403/429/503) OR a
    // challenge shell was served (200 with markers).
    const walledNow = res.status === 403 || res.status === 429 || res.status === 503 || challengeMarkers;
    return { url, httpStatus: res.status, finalUrl: res.url || url, vendor, vendorEvidence: evidence, walledNow, challengeMarkers, bytes: buf.length, verifiedAt };
  } catch (e) {
    return { url, httpStatus: 0, finalUrl: url, vendor: "unknown", vendorEvidence: (e instanceof Error ? e.name : "error"), walledNow: false, challengeMarkers: false, bytes: 0, verifiedAt };
  }
}
