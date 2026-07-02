import { describe, it, expect } from "vitest";
import { assertUrlAllowed, SsrfError } from "../../src/security/ssrf";

describe("SSRF pre-check", () => {
  it("blocks link-local / cloud-metadata IP literals", async () => {
    await expect(assertUrlAllowed("http://169.254.169.254/latest/meta-data/")).rejects.toMatchObject({
      code: "private_address",
    });
  });
  it("blocks loopback IP literals", async () => {
    await expect(assertUrlAllowed("http://127.0.0.1:6379/")).rejects.toBeInstanceOf(SsrfError);
  });
  it("rejects non-http(s) schemes", async () => {
    await expect(assertUrlAllowed("ftp://example.com/x")).rejects.toMatchObject({
      code: "unsupported_scheme",
    });
    await expect(assertUrlAllowed("file:///etc/passwd")).rejects.toMatchObject({
      code: "unsupported_scheme",
    });
  });
  it("rejects malformed URLs", async () => {
    await expect(assertUrlAllowed("not a url")).rejects.toMatchObject({ code: "invalid_url" });
  });
});
