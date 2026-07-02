/**
 * Bot-challenge / interstitial detection. A managed bot defense (Imperva/F5,
 * Cloudflare, PerimeterX, DataDome, Akamai) often returns HTTP 200 with a
 * JavaScript challenge instead of the real content. Naively that reads as
 * "accessed" — it is NOT: there is no real content, and headless render frequently
 * does not solve it. Detecting the challenge markers keeps classification honest.
 */
const BOT_CHALLENGE_MARKERS = [
  "bobcmn", "/tspd/", "tspd_10", // F5/Imperva Shape
  "incapsula", "incap_ses", "visid_incap", "_incap_", "distil", // Imperva/Distil
  "support id is", "support id:", "request unsuccessful", // Imperva block page
  "challenge-platform", "just a moment", "cf-chl-", // Cloudflare
  "perimeterx", "px-captcha", "_pxhd", // PerimeterX
  "datadome", // DataDome
  "enable javascript and cookies to continue",
];

export function looksLikeBotChallenge(html: string | undefined): boolean {
  if (!html) return false;
  const h = html.slice(0, 8000).toLowerCase();
  return BOT_CHALLENGE_MARKERS.some(m => h.includes(m));
}
