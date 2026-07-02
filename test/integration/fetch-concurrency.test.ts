import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { createHash } from "node:crypto";
import * as undici from "undici";
import { readBodyCapped } from "../../src/scrape/engines/fetch";

/**
 * Real-undici concurrency integrity test. Serves a fixed ~3 MB binary blob from a
 * local server and reads it back through readBodyCapped over many concurrent
 * connections. This exercises undici's actual receive-buffer recycling under load
 * — the condition a single fetch cannot reproduce — asserting every response is
 * byte-exact against a known-good hash.
 */
const SIZE = 3_000_000;
const blob = Buffer.alloc(SIZE);
for (let i = 0; i < SIZE; i++) blob[i] = i % 251; // deterministic, no randomness
const KNOWN = createHash("sha256").update(blob).digest("hex");

let server: http.Server;
let base = "";

describe("readBodyCapped under concurrent undici load", () => {
  beforeAll(async () => {
    server = http.createServer((_req, res) => {
      res.setHeader("content-type", "application/octet-stream");
      res.setHeader("content-length", String(blob.length));
      res.end(blob);
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (addr && typeof addr === "object") base = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it("returns byte-exact bodies across 32 concurrent fetches", async () => {
    const one = async () => {
      const res = await undici.fetch(base + "/blob");
      const cl = Number(res.headers.get("content-length"));
      const buf = await readBodyCapped(
        res.body as ReadableStream<Uint8Array>,
        Number.isFinite(cl) ? cl : undefined,
        10 * 1024 * 1024,
      );
      return createHash("sha256").update(buf).digest("hex");
    };

    // A few concurrent rounds to give buffer recycling many chances to bite.
    for (let round = 0; round < 3; round++) {
      const hashes = await Promise.all(Array.from({ length: 32 }, () => one()));
      for (const h of hashes) expect(h).toBe(KNOWN);
    }
  });
});
