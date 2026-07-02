import { load } from "cheerio";
import { looksLikeBotChallenge } from "./challenge";

/**
 * Content-quality gate that drives fetch → render escalation.
 *
 * The HARD rule: we escalate to a browser not only on HTTP errors but when a
 * "200 OK" body is empty or a JavaScript shell that has no real content until
 * scripts run. This function inspects the *raw fetched HTML* and decides whether
 * the cheap fetch produced usable content.
 */
export interface ContentAssessment {
  sufficient: boolean;
  reason?: string;
  visibleTextLength: number;
  signals: string[];
}

/** Below this many chars of visible text, a page is "thin". */
export const MIN_SUFFICIENT_TEXT = 200;

/** Common single-page-app mount points that are empty until JS runs. */
const SPA_MOUNT_SELECTORS = [
  "#root",
  "#app",
  "#__next",
  "#__nuxt",
  "[data-reactroot]",
  "[ng-app]",
  "[ng-version]",
];

const JS_REQUIRED_PATTERNS = [
  /enable\s+javascript/i,
  /requires?\s+javascript/i,
  /please\s+enable\s+js/i,
  /javascript\s+is\s+(?:required|disabled)/i,
  /you\s+need\s+to\s+enable\s+javascript/i,
];

export function assessHtmlSufficiency(html: string): ContentAssessment {
  const signals: string[] = [];

  if (!html || html.trim().length === 0) {
    return {
      sufficient: false,
      reason: "empty_body",
      visibleTextLength: 0,
      signals: ["empty_body"],
    };
  }

  // A managed bot-defense JS challenge (Imperva/F5/Cloudflare/…) returns 200 with
  // no real content — never treat it as sufficient.
  if (looksLikeBotChallenge(html)) {
    return { sufficient: false, reason: "bot_challenge", visibleTextLength: 0, signals: ["bot_challenge"] };
  }

  const $ = load(html);

  // JS-required banner text often lives inside <noscript>; capture it before strip.
  const noscriptText = $("noscript").text();
  const requiresJs = JS_REQUIRED_PATTERNS.some(
    re => re.test(noscriptText) || re.test(html),
  );

  const scriptCount = $("script").length;

  // Visible text = body minus script/style/noscript.
  $("script, style, noscript, template").remove();
  const bodyText = ($("body").text() || $.root().text() || "").replace(/\s+/g, " ").trim();
  const visibleTextLength = bodyText.length;

  // Does the page consist of an (essentially empty) SPA mount node?
  let emptyMount = false;
  for (const sel of SPA_MOUNT_SELECTORS) {
    const el = $(sel).first();
    if (el.length > 0) {
      const inner = el.text().replace(/\s+/g, " ").trim();
      if (inner.length < 50) {
        emptyMount = true;
        signals.push(`empty_mount:${sel}`);
      }
      break;
    }
  }

  if (visibleTextLength === 0) signals.push("no_visible_text");
  else if (visibleTextLength < MIN_SUFFICIENT_TEXT) signals.push("thin_content");
  if (requiresJs) signals.push("requires_javascript");
  if (scriptCount > 0 && visibleTextLength < MIN_SUFFICIENT_TEXT)
    signals.push("script_present_thin");

  // Decision.
  if (visibleTextLength === 0) {
    return { sufficient: false, reason: "empty_after_strip", visibleTextLength, signals };
  }
  if (requiresJs && visibleTextLength < MIN_SUFFICIENT_TEXT) {
    return { sufficient: false, reason: "requires_javascript", visibleTextLength, signals };
  }
  if (emptyMount && visibleTextLength < MIN_SUFFICIENT_TEXT) {
    return { sufficient: false, reason: "js_app_shell", visibleTextLength, signals };
  }
  if (visibleTextLength < MIN_SUFFICIENT_TEXT) {
    return { sufficient: false, reason: "thin_content", visibleTextLength, signals };
  }

  return { sufficient: true, visibleTextLength, signals };
}
