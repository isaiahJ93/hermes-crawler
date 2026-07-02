#!/usr/bin/env bash
# One-command real-host verification. Run on a host WITH Docker + real egress
# proxies + a cloud Firecrawl key + the operator's real use-case corpus.
# Nothing here is simulated; each step fails loudly if its prerequisite is absent.
#
#   PROXY_SERVER=... PROXY_USERNAME=... PROXY_PASSWORD=... \
#   FIRECRAWL_API_KEY=fc-... FIRECRAWL_USD_PER_CREDIT=0.00083 \
#   HERMES_COST_PER_PAGE_USD=0.0004 \
#   PROXY_PROOF_TARGET="https://a-waf-protected-target.example/" \
#   bash scripts/realhost-verify.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# ── prerequisites (fail loud) ──
: "${PROXY_SERVER:?REAL-HOST: set PROXY_SERVER (+ PROXY_USERNAME/PROXY_PASSWORD) for the proxy/WAF proof}"
: "${FIRECRAWL_API_KEY:?REAL-HOST: set FIRECRAWL_API_KEY for the cloud-Firecrawl bench arm}"
: "${PROXY_PROOF_TARGET:?REAL-HOST: set PROXY_PROOF_TARGET to a WAF-protected URL for the proxy proof}"
command -v docker >/dev/null || { echo "REAL-HOST: docker not found"; exit 1; }
[ -f bench/hermes-corpus.json ] || { echo "REAL-HOST: bench/hermes-corpus.json missing (operator real seed list) — use-case leg is not decision-grade without it"; exit 1; }

# ── local render service for the tsx harnesses (proxy-proof, bench) ──
echo "== starting local render service =="
RENDER_PORT=3000 npm run render >/tmp/hermes-render.log 2>&1 &
RENDER_PID=$!
trap 'kill $RENDER_PID 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -fsS http://127.0.0.1:3000/health >/dev/null 2>&1 && break || sleep 1; done
export RENDER_SERVICE_URL=http://127.0.0.1:3000

echo; echo "== 1/3 PROXY / WAF RELIABILITY (biggest unretired risk) =="
npx tsx scripts/proxy-proof.ts "$PROXY_PROOF_TARGET" "${PROXY_PROOF_HITS:-20}"

echo; echo "== 2/3 DOCKER COMPOSE FULL-STACK SHAKEDOWN =="
docker compose up -d --build
for _ in $(seq 1 90); do curl -fsS "http://localhost:${PORT:-3010}/health" >/dev/null 2>&1 && { echo "api healthy"; break; } || sleep 2; done
curl -fsS "http://localhost:${PORT:-3010}/health" >/dev/null || { echo "compose api never came healthy"; docker compose logs --tail=50; exit 1; }

echo; echo "== 3/3 BENCH vs CLOUD FIRECRAWL (THE number) =="
npx tsx scripts/bench-compare.ts "${BENCH_LEG:-}"

echo; echo "== done. bench/results/ has the artifacts. 'docker compose down' to stop the stack. =="
