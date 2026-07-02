import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readBodyCapped } from "../../src/scrape/engines/fetch";
import { CrawlError } from "../../src/errors";

const sha = (b: Buffer | Uint8Array) => createHash("sha256").update(b).digest("hex");

/**
 * Adversarial stream: every chunk is a VIEW into ONE shared scratch buffer that
 * is fully overwritten on each pull — exactly the hazard undici's reusable
 * receive buffer creates. A reader that copies each chunk *before the next read*
 * survives; a reader that keeps the view and copies later gets corruption.
 */
function reuseHazardStream(parts: Uint8Array[]): {
  stream: ReadableStream<Uint8Array>;
  scratch: Uint8Array;
} {
  const len = parts[0]!.length;
  const scratch = new Uint8Array(len); // reused for every chunk
  let i = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i >= parts.length) {
        controller.close();
        return;
      }
      scratch.set(parts[i++]!); // overwrite what any prior view pointed at
      controller.enqueue(scratch.subarray(0, len)); // hand out a VIEW, not a copy
    },
  });
  return { stream, scratch };
}

/** The OLD bug: keep the views, assemble at the end. Used to prove the test bites. */
async function readHoldingViews(body: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = body.getReader();
  const held: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) held.push(value); // NO copy — the latent bug
  }
  return Buffer.concat(held.map(v => Buffer.from(v.buffer, v.byteOffset, v.byteLength)));
}

describe("readBodyCapped — buffer-corruption regression", () => {
  // 5 distinct chunks, each 9000 bytes (> Node's 8 KB pool) so any aliasing bites.
  const parts = Array.from({ length: 5 }, (_, k) => new Uint8Array(9000).fill(k + 1));
  const expected = Buffer.concat(parts.map(p => Buffer.from(p)));
  const knownGood = sha(expected);

  it("keeps bytes byte-exact when the source recycles its buffer per chunk", async () => {
    const { stream } = reuseHazardStream(parts);
    const out = await readBodyCapped(stream, undefined, 10 * 1024 * 1024);
    expect(out.length).toBe(expected.length);
    expect(sha(out)).toBe(knownGood);
  });

  it("SELF-CHECK: a hold-the-view reader IS corrupted by the same stream (so the test bites)", async () => {
    const { stream } = reuseHazardStream(parts);
    const bad = await readHoldingViews(stream);
    // All held views alias the one scratch → they all read the final chunk.
    expect(sha(bad)).not.toBe(knownGood);
  });

  it("enforces the cap via Content-Length before reading", async () => {
    const { stream } = reuseHazardStream(parts);
    await expect(readBodyCapped(stream, 100_000, 10_000)).rejects.toBeInstanceOf(CrawlError);
  });

  it("enforces the cap mid-stream when Content-Length is absent", async () => {
    const { stream } = reuseHazardStream(parts); // 45000 bytes total
    await expect(readBodyCapped(stream, undefined, 20_000)).rejects.toMatchObject({ code: "too_large" });
  });

  it("returns empty for a null body", async () => {
    const out = await readBodyCapped(null, undefined, 1000);
    expect(out.length).toBe(0);
  });
});
