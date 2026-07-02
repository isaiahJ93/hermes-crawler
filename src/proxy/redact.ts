/**
 * Credential redaction. The leak vector is proxy auth (user/pass) stringified into
 * undici/Playwright error objects and stacks. We (a) never build a user:pass@host
 * URL, and (b) scrub any known secret out of error text before it reaches a
 * result, diagnostic, or log. Applied on the FAILURE path, not just success.
 */
export function redactSecrets(text: string, secrets: Array<string | undefined>): string {
  let out = text ?? "";
  for (const s of secrets) {
    // Guard against redacting trivially short / empty values.
    if (s && s.length >= 3) out = out.split(s).join("***");
  }
  return out;
}

/** Redact secrets from an unknown thrown value's message. */
export function redactError(err: unknown, secrets: Array<string | undefined>): string {
  const msg = err instanceof Error ? err.message : String(err);
  return redactSecrets(msg, secrets);
}

export interface ErrorDetail {
  name: string;
  message: string;
  code?: string;
  /** Inferred transport phase: dns | connect_refused | connect | tls | timeout | socket_close | proxy_auth | unknown */
  phase: string;
  chain: { name: string; message: string; code?: string }[];
}

function inferPhase(codes: string, messages: string): string {
  const s = (codes + " " + messages).toLowerCase();
  if (/enotfound|eai_again|getaddrinfo/.test(s)) return "dns";
  if (/timeout|etimedout|und_err_connect_timeout|und_err_headers_timeout|und_err_body_timeout/.test(s)) return "timeout";
  if (/certificate|err_tls|err_ssl|\bssl\b|self.signed|depth_zero|handshake|\balert\b|wrong version/.test(s)) return "tls";
  if (/407|proxy authentication/.test(s)) return "proxy_auth";
  if (/econnrefused/.test(s)) return "connect_refused";
  if (/econnreset|socket hang up|epipe|und_err_socket|other side closed|closed/.test(s)) return "socket_close";
  if (/und_err_connect|\bconnect\b|econnaborted|ehostunreach|enetunreach/.test(s)) return "connect";
  return "unknown";
}

/**
 * Sanitized, structured description of a thrown error — walks the `cause` chain
 * (undici wraps the real socket/TLS error in a "fetch failed" TypeError.cause),
 * redacting every secret, and infers the transport phase. Turns an opaque
 * fetch_error into a real classified reason.
 */
export function describeError(err: unknown, secrets: Array<string | undefined>): ErrorDetail {
  const chain: { name: string; message: string; code?: string }[] = [];
  const codes: string[] = [];
  const messages: string[] = [];
  let cur: any = err;
  for (let i = 0; i < 6 && cur; i++) {
    const name = redactSecrets(String(cur?.name ?? typeof cur), secrets);
    const message = redactSecrets(String(cur?.message ?? cur), secrets);
    const code = cur?.code != null ? String(cur.code) : cur?.errno != null ? String(cur.errno) : undefined;
    chain.push({ name, message, code });
    if (code) codes.push(code);
    messages.push(message);
    cur = cur?.cause;
  }
  const top = chain[0] ?? { name: "Error", message: "" };
  return {
    name: top.name,
    message: top.message,
    code: chain.find(c => c.code)?.code,
    phase: inferPhase(codes.join(" "), messages.join(" ")),
    chain,
  };
}
