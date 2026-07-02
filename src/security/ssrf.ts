import dns from "node:dns/promises";
import net from "node:net";
import ipaddr from "ipaddr.js";
import { config } from "../config";

/**
 * SSRF pre-check for a caller-supplied URL. Defense-in-depth: this validates the
 * scheme and resolves the host to reject private/non-unicast targets BEFORE we
 * open a socket. The vendored secure dispatcher (secure-dispatcher.ts) also
 * checks the actual remote address at connect time, which closes the DNS-rebind
 * (TOCTOU) gap this pre-check alone cannot.
 */
export class SsrfError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = "SsrfError";
    this.code = code;
  }
}

export async function assertUrlAllowed(rawUrl: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new SsrfError("invalid_url", `Not a valid URL: ${rawUrl}`);
  }

  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new SsrfError("unsupported_scheme", `Unsupported scheme: ${u.protocol}`);
  }

  if (config.ALLOW_LOCAL_ADDRESSES) return u;

  const host = u.hostname;
  let addresses: string[];
  if (net.isIP(host)) {
    addresses = [host];
  } else {
    try {
      const resolved = await dns.lookup(host, { all: true });
      addresses = resolved.map(r => r.address);
    } catch {
      throw new SsrfError("dns_resolution_failed", `Could not resolve ${host}`);
    }
  }

  if (addresses.length === 0) {
    throw new SsrfError("dns_resolution_failed", `No addresses for ${host}`);
  }

  for (const addr of addresses) {
    if (ipaddr.isValid(addr) && ipaddr.parse(addr).range() !== "unicast") {
      throw new SsrfError(
        "private_address",
        `${host} resolves to a private/reserved address (${addr})`,
      );
    }
  }

  return u;
}
