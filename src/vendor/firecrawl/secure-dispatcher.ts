/**
 * ADAPTED FROM Firecrawl @ 183d750
 *   apps/api/src/scraper/scrapeURL/engines/utils/safeFetch.ts
 * License: AGPL-3.0 (see ./NOTICE, ./LICENSE)
 *
 * Changes vs upstream: a per-proxy dispatcher FACTORY (was a module singleton
 * bound to one config proxy) so the proxy-escalation ladder can pick a rung per
 * request; sources allow-local from our config; keeps the cookie-bearing scraping
 * dispatcher only; strips the EMPTY `cookie:` header http-cookie-agent emits when
 * the jar has no cookies (browsers never send one — F5 ASM rejects the request
 * outright on that signature alone; observed live on adgpg.gov.ae). Behaviour
 * preserved: follow redirects, optionally proxy, and DESTROY any connection that
 * resolves to a private/non-unicast IP (SSRF guard) unless local addresses are
 * explicitly allowed.
 */
import type { Socket } from "net";
import type { TLSSocket } from "tls";
import * as undici from "undici";
import { interceptors } from "undici";
import { CookieJar } from "tough-cookie";
import { cookie } from "http-cookie-agent/undici";
import ipaddr from "ipaddr.js";
import { config } from "../../config";

export class InsecureConnectionError extends Error {
  constructor() {
    super("Connection violated security rules (resolved to a private IP).");
    this.name = "InsecureConnectionError";
  }
}

export interface ProxyOpts {
  server?: string;
  username?: string;
  password?: string;
}

export function isIPPrivate(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  const addr = ipaddr.parse(address);
  return addr.range() !== "unicast";
}

function createBaseAgent(proxy: ProxyOpts | undefined, skipTlsVerification: boolean) {
  const baseAgent = proxy?.server
    ? new undici.ProxyAgent({
        uri: proxy.server.includes("://") ? proxy.server : "http://" + proxy.server,
        token: proxy.username
          ? `Basic ${Buffer.from(proxy.username + ":" + (proxy.password ?? "")).toString("base64")}`
          : undefined,
        requestTls: { rejectUnauthorized: !skipTlsVerification },
      })
    : new undici.Agent({ connect: { rejectUnauthorized: !skipTlsVerification } });

  return baseAgent.compose(interceptors.redirect({ maxRedirections: 16 }));
}

function attachSecurityCheck(agent: undici.Dispatcher) {
  agent.on("connect", (_, targets) => {
    const client = targets.slice(-1)[0] as undici.Client;
    const socketSymbol = Object.getOwnPropertySymbols(client).find(x => x.description === "socket");
    if (!socketSymbol) return;
    const socket: Socket | TLSSocket = (client as any)[socketSymbol];
    if (
      socket?.remoteAddress &&
      isIPPrivate(socket.remoteAddress) &&
      config.ALLOW_LOCAL_ADDRESSES !== true
    ) {
      socket.destroy(new InsecureConnectionError());
    }
  });
}

/**
 * http-cookie-agent's interceptor ALWAYS sets `headers.cookie`, even to "" when
 * the jar is empty. An empty `cookie:` line is a non-browser signature that some
 * WAFs (F5 ASM) reject with an HTTP-200 "Request Rejected" page. Drop the header
 * when it carries no value. The interceptor normalizes headers to a plain object
 * before dispatch, but handle the flat-array form too for safety.
 */
function stripEmptyCookie(dispatch: undici.Dispatcher["dispatch"]): undici.Dispatcher["dispatch"] {
  return (opts, handler) => {
    const h = opts.headers;
    if (Array.isArray(h)) {
      for (let i = 0; i + 1 < h.length; i += 2) {
        if (String(h[i]).toLowerCase() === "cookie" && String(h[i + 1] ?? "") === "") {
          h.splice(i, 2);
          break;
        }
      }
    } else if (h && typeof h === "object") {
      for (const k of Object.keys(h)) {
        const v = (h as Record<string, unknown>)[k];
        if (k.toLowerCase() === "cookie" && (v == null || String(v) === "")) {
          delete (h as Record<string, unknown>)[k];
        }
      }
    }
    return dispatch(opts, handler);
  };
}

function makeSecureDispatcher(proxy: ProxyOpts | undefined, skipTlsVerification: boolean) {
  const baseAgent = createBaseAgent(proxy, skipTlsVerification);
  const cookieJar = new CookieJar();
  // compose order: LAST is outermost — cookie() sets the header, then (inner)
  // stripEmptyCookie removes it if empty, before redirect/wire.
  const agent = baseAgent.compose(stripEmptyCookie, cookie({ jar: cookieJar }));
  attachSecurityCheck(agent);
  return agent;
}

const cache = new Map<string, undici.Dispatcher>();

/** Get (or build+cache) a secure dispatcher for a given proxy rung. */
export function getDispatcher(proxy?: ProxyOpts, skipTlsVerification = false): undici.Dispatcher {
  const key = `${proxy?.server ?? "none"}|${proxy?.username ?? ""}|${skipTlsVerification}`;
  let d = cache.get(key);
  if (!d) {
    d = makeSecureDispatcher(proxy, skipTlsVerification);
    cache.set(key, d);
  }
  return d;
}
