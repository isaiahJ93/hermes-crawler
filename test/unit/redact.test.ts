import { describe, it, expect } from "vitest";
import { redactSecrets, redactError } from "../../src/proxy/redact";

describe("redactSecrets", () => {
  it("scrubs every secret occurrence", () => {
    const out = redactSecrets("connect http://user123:PaSsWoRd@host failed for user123", ["user123", "PaSsWoRd"]);
    expect(out).not.toContain("user123");
    expect(out).not.toContain("PaSsWoRd");
    expect(out).toContain("***");
  });
  it("ignores empty / trivially short secrets", () => {
    expect(redactSecrets("hi ab", ["", undefined, "ab"])).toBe("hi ab"); // "ab" < 3 chars, not redacted
  });
  it("redactError pulls the message from an Error", () => {
    const e = new Error("proxy auth SECRETPW failed");
    expect(redactError(e, ["SECRETPW"])).not.toContain("SECRETPW");
  });
});
