import { describe, it, expect } from "vitest";
import { rawFetch } from "../../src/scrape/engines/fetch";
import { renderFetch } from "../../src/scrape/engines/render";
import { renderAvailable } from "../../src/config";

/**
 * CREDENTIAL MASKING on the FAILURE path — the real leak vector. Broken proxy
 * auth (unreachable proxy host) must NOT surface the username/password anywhere in
 * the thrown error / serialized object. Uses an explicit fake proxy (no DECODO env
 * needed), so it runs in the sandbox. Distinctive creds so any leak is obvious.
 */
const USER = "hermes_leak_user";
const PW = "LEAKPW_must_not_appear_42";
const FAKE_PROXY = { server: "http://nonexistent.decodo.invalid:7777", username: USER, password: PW };
const TARGET = "https://ip.decodo.com/json";

function assertNoCreds(err: unknown) {
  const hay = `${err instanceof Error ? err.message : String(err)} ${JSON.stringify(err, Object.getOwnPropertyNames(err))}`;
  expect(hay).not.toContain(PW);
  expect(hay).not.toContain(USER);
}

describe("proxy credential masking (broken-auth failure path)", () => {
  it("undici fetch through a broken proxy leaks no credentials", async () => {
    await expect(rawFetch(TARGET, {}, 1 << 20, FAKE_PROXY)).rejects.toSatisfy((e: unknown) => {
      assertNoCreds(e);
      return true;
    });
  }, 30000);

  it.skipIf(!renderAvailable())("Playwright render through a broken proxy leaks no credentials", async () => {
    await expect(renderFetch(TARGET, {}, FAKE_PROXY)).rejects.toSatisfy((e: unknown) => {
      assertNoCreds(e);
      return true;
    });
  }, 60000);
});
