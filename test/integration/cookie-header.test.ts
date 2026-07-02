import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

// Local server lives on 127.0.0.1 (private) — allow that before config import.
process.env.ALLOW_LOCAL_ADDRESSES = "true";

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
let rawFetch: typeof import("../../src/scrape/engines/fetch").rawFetch;

/**
 * F5 ASM regression (observed live on adgpg.gov.ae): http-cookie-agent sets
 * `cookie: ""` when its jar is empty, and F5 rejects any request carrying an
 * empty Cookie header ("Request Rejected" / support-ID page, HTTP 200). The
 * secure dispatcher must strip the empty header — while still sending REAL
 * cookies once the jar has them (session continuity must survive the fix).
 */
describe("secure dispatcher — empty Cookie header is stripped, real cookies still flow", () => {
  let server: http.Server;
  let port: number;
  const seenCookieHeaders: (string | undefined)[] = [];

  beforeAll(async () => {
    ({ rawFetch } = await import("../../src/scrape/engines/fetch"));
    server = http.createServer((req, res) => {
      seenCookieHeaders.push(req.headers.cookie);
      res.writeHead(200, {
        "Content-Type": "text/plain",
        "Set-Cookie": "hermes_session=abc123; Path=/",
      });
      res.end("ok");
    });
    await new Promise<void>(r => server.listen(0, "127.0.0.1", () => r()));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>(r => server.close(() => r()));
  });

  it("first request (empty jar) sends NO cookie header at all", async () => {
    await rawFetch(`http://127.0.0.1:${port}/first`, {}, 1 << 20);
    expect(seenCookieHeaders[0]).toBeUndefined();
  });

  it("second request DOES send the cookie the server set (jar still works)", async () => {
    await rawFetch(`http://127.0.0.1:${port}/second`, {}, 1 << 20);
    expect(seenCookieHeaders[1]).toContain("hermes_session=abc123");
  });
});
