import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

// Local proxies live on 127.0.0.1 (private) — allow that before config import.
process.env.ALLOW_LOCAL_ADDRESSES = "true";

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
let rawFetch: typeof import("../../src/scrape/engines/fetch").rawFetch;

/** A proxy that answers every CONNECT with a fixed status line, then closes. */
function connectProxy(statusLine: string): Promise<{ server: http.Server; port: number }> {
  return new Promise(resolve => {
    const server = http.createServer((_req, res) => {
      res.writeHead(400);
      res.end();
    });
    server.on("connect", (_req, socket) => {
      socket.write(statusLine + "\r\nConnection: close\r\n\r\n");
      socket.destroy();
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: (server.address() as AddressInfo).port }));
  });
}

let p403: { server: http.Server; port: number };
let p407: { server: http.Server; port: number };

describe("proxy CONNECT failures are classified distinctly (not target WAF, not fetch bug)", () => {
  beforeAll(async () => {
    ({ rawFetch } = await import("../../src/scrape/engines/fetch"));
    p403 = await connectProxy("HTTP/1.1 403 Forbidden\r\nx-error-message: Access denied. restricted target.");
    p407 = await connectProxy("HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm=\"x\"");
  });
  afterAll(async () => {
    await new Promise<void>(r => p403.server.close(() => r()));
    await new Promise<void>(r => p407.server.close(() => r()));
  });

  it("CONNECT 403 restricted target → proxy_provider_denied_target (creds redacted)", async () => {
    const proxy = { server: `http://127.0.0.1:${p403.port}`, username: "hermes_u", password: "SUPER_SECRET_PW" };
    await expect(rawFetch("https://example.com/", {}, 1 << 20, proxy)).rejects.toSatisfy((e: any) => {
      expect(e.code).toBe("proxy_provider_denied_target");
      expect(`${e.message} ${JSON.stringify(e, Object.getOwnPropertyNames(e))}`).not.toContain("SUPER_SECRET_PW");
      return true;
    });
  }, 30000);

  it("CONNECT 407 → proxy_auth_failed", async () => {
    const proxy = { server: `http://127.0.0.1:${p407.port}`, username: "hermes_u", password: "SUPER_SECRET_PW" };
    await expect(rawFetch("https://example.com/", {}, 1 << 20, proxy)).rejects.toSatisfy((e: any) => {
      expect(e.code).toBe("proxy_auth_failed");
      return true;
    });
  }, 30000);
});
