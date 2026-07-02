import { describe, it, expect } from "vitest";
import { looksLikeBotChallenge } from "../../src/scrape/challenge";
import { assessHtmlSufficiency } from "../../src/scrape/quality";

describe("looksLikeBotChallenge", () => {
  it("detects Imperva/F5 (bobcmn / TSPD), Cloudflare, PerimeterX, DataDome", () => {
    expect(looksLikeBotChallenge('<script>window["bobcmn"]="101..."</script>')).toBe(true);
    expect(looksLikeBotChallenge('<script src="/TSPD/abc?type=5"></script>')).toBe(true);
    expect(looksLikeBotChallenge("<title>Just a moment...</title> challenge-platform")).toBe(true);
    expect(looksLikeBotChallenge("<div>_Incapsula_Resource</div> incap_ses")).toBe(true);
    expect(looksLikeBotChallenge("perimeterx px-captcha")).toBe(true);
    expect(looksLikeBotChallenge("datadome")).toBe(true);
  });
  it("does not flag ordinary content", () => {
    expect(looksLikeBotChallenge("<html><body><h1>Tenders</h1><table><tr><td>ref</td></tr></table></body></html>")).toBe(false);
    expect(looksLikeBotChallenge("")).toBe(false);
    expect(looksLikeBotChallenge(undefined)).toBe(false);
  });
});

describe("assessHtmlSufficiency treats a bot challenge as insufficient", () => {
  it("→ reason bot_challenge (never a silent success)", () => {
    const html = '<html><head><script>window["bobcmn"]="x"</script></head><body>Please enable JavaScript and cookies to continue</body></html>';
    const a = assessHtmlSufficiency(html);
    expect(a.sufficient).toBe(false);
    expect(a.reason).toBe("bot_challenge");
  });
});
