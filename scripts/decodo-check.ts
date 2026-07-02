/**
 * Decodo connectivity check — a SINGLE low-bandwidth request to ip.decodo.com/json
 * through the Decodo residential proxy. No crawl. Reports exit IP, country, bytes,
 * and estimated cost. Fails loud (never silently) if unconfigured or over budget.
 * Creds are env-only and never printed.
 *
 *   DECODO_PROXY_HOST=... DECODO_PROXY_PORT=... DECODO_PROXY_USERNAME=... \
 *   DECODO_PROXY_PASSWORD=... DECODO_USD_PER_GB=... npm run decodo:check
 */
import { decodo, parseDecodoIpResponse } from "../src/proxy/decodo";
import { rawFetch, decodeHtml } from "../src/scrape/engines/fetch";

async function main() {
  if (!decodo.isConfigured()) {
    console.error("Decodo NOT configured. Set DECODO_PROXY_HOST / _PORT / _USERNAME / _PASSWORD (env-only).");
    process.exit(2);
  }
  if (await decodo.isBudgetExhausted()) {
    console.error(`Decodo budget exhausted (used ${Math.round(decodo.usedBytes() / 1048576)} MB of ${Math.round(decodo.budgetBytes() / 1048576)} MB). Refusing request.`);
    process.exit(3);
  }

  const ep = decodo.endpoint(); // server carries NO creds
  console.log(`→ ip.decodo.com/json via decodo ${decodo.host()}:${decodo.port()} (${decodo.country() ?? "no country set"})`);
  try {
    const raw = await rawFetch("https://ip.decodo.com/json", {}, 1024 * 1024, {
      server: ep.server,
      username: ep.username,
      password: ep.password,
    });
    const bytes = raw.bytes.length;
    decodo.addBytes(bytes);
    const info = parseDecodoIpResponse(decodeHtml(raw));
    const countryStr = info.countryCode ? `${info.countryCode}${info.countryName ? ` (${info.countryName})` : ""}` : "?";
    console.log(`  HTTP ${raw.statusCode}  exitIP=${info.ip ?? "?"}  country=${countryStr}  city=${info.city ?? "?"}  isp=${info.isp ?? "?"}`);
    const used = decodo.usedBytes();
    const budgetMB = Math.round(decodo.budgetBytes() / 1048576);
    // Bytes-first — the readable unit at trial scale; an over-pull is obvious.
    console.log(`  bytes=${bytes}  estCost=$${decodo.estimatedCostUsd(bytes).toFixed(6)}  budgetUsed=${used} bytes (${(used / 1048576).toFixed(5)}MB) / ${budgetMB}MB`);
    if (!info.ip) console.log("  raw:", decodeHtml(raw).slice(0, 200));
  } catch (e) {
    // rawFetch already redacts proxy creds from the message.
    console.error("Decodo request failed:", e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
  process.exit(0);
}

void main();
