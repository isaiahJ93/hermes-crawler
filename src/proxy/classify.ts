import type { ErrorDetail } from "./redact";

/**
 * Classify a proxy CONNECT-stage failure from a (sanitized) error description.
 * These are PROVIDER-level outcomes, distinct from a target WAF response:
 *  - proxy_auth_failed          — CONNECT 407 (bad/empty proxy credentials)
 *  - proxy_provider_denied_target — CONNECT 403 (the proxy REFUSES this destination,
 *    e.g. Decodo "restricted target"). This is NOT the target's WAF and NOT a
 *    Hermes fetch bug — the request never reached the target.
 * Returns undefined when it isn't a recognizable proxy CONNECT denial (caller then
 * falls back to a phase-classified fetch_failed).
 */
export function classifyProxyConnectError(detail: ErrorDetail): { code: string; reason: string } | undefined {
  const hay = detail.chain.map(c => `${c.name} ${c.message} ${c.code ?? ""}`).join(" | ").toLowerCase();
  const resp = hay.match(/proxy response \((\d{3})\)/)?.[1];
  const has = (re: RegExp) => re.test(hay);

  if (resp === "407" || has(/\b407\b/) || has(/proxy authentication required/)) {
    return { code: "proxy_auth_failed", reason: "proxy authentication failed at CONNECT (407) — check proxy credentials" };
  }
  if (resp === "403" || has(/restricted target/) || (has(/\b403\b/) && has(/connect|tunnel|proxy|forbidden|denied|restricted/))) {
    return {
      code: "proxy_provider_denied_target",
      reason:
        "proxy provider refused CONNECT to this target (403 restricted/denied) — the PROXY blocks this destination; " +
        "the request never reached the target, so this is NOT the target's WAF and NOT a Hermes fetch bug",
    };
  }
  return undefined;
}
