import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

// Allow localhost + isolate storage BEFORE config is imported (ESM hoists imports,
// so config would otherwise capture the real values).
process.env.ALLOW_LOCAL_ADDRESSES = "true";
process.env.STORAGE_DIR = path.resolve(".data/test/payload-invariants");

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
let scrapeUrl: typeof import("../../src/scrape/scrapeUrl").scrapeUrl;

const SCRIPT_SENTINEL = "RAWHTMLSCRIPTSENTINEL";
const COMMENT_SENTINEL = "RAWCOMMENTSENTINEL";
const BODY_TEXT =
  "Acme supplies chilled-water and CRAC precision cooling units for hyperscale and edge data centres across the region, with capability statements and project references available on request. ".repeat(4);

const PAGE = `<!DOCTYPE html><html lang="en"><head><title>Acme Cooling</title>
<script>window.X="${SCRIPT_SENTINEL}"</script></head>
<body><!-- ${COMMENT_SENTINEL} --><nav><a href="/x">nav</a></nav>
<main><h1>Data Centre Cooling</h1><p>${BODY_TEXT}</p></main>
<footer>© 2026 Acme</footer></body></html>`;

let server: http.Server;
let base = "";

describe("payload invariant — no raw HTML in the Hermes result", () => {
  beforeAll(async () => {
    ({ scrapeUrl } = await import("../../src/scrape/scrapeUrl"));
    server = http.createServer((_req, res) => {
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.end(PAGE);
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (addr && typeof addr === "object") base = `http://127.0.0.1:${addr.port}`;
  });
  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it("(a) the serialized payload contains NO raw HTML, and rawHtmlPath is a stored path", async () => {
    const r = await scrapeUrl(base + "/", {}, undefined);
    expect(r.status).toBe("success");
    expect(r.extractionMethod).toBe("fetch"); // rich body ⇒ no render escalation

    const payload = JSON.stringify(r);
    for (const marker of ["<script", "<!doctype", "<html", "</div>", "<footer", SCRIPT_SENTINEL, COMMENT_SENTINEL]) {
      expect(payload.toLowerCase()).not.toContain(marker.toLowerCase());
    }
    // cleaned content is present...
    expect((r.cleanedText ?? "").length).toBeGreaterThan(200);
    expect(r.cleanedMarkdown ?? "").toContain("Data Centre Cooling");

    // ...and the raw HTML lives ONLY on disk (path, never inline).
    expect(typeof r.rawHtmlPath).toBe("string");
    const rawOnDisk = await readFile(r.rawHtmlPath!, "utf8");
    expect(rawOnDisk).toContain(SCRIPT_SENTINEL); // proof raw was stored, not embedded
  });
});
