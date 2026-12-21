#!/usr/bin/env bash
# lookstar19 health check: service active, the live process runs the release /opt/lookstar19/current points to,
# both languages render, the missions API answers. With --public it also checks through nginx (and the static
# asset path nginx serves itself) and, with --url, through Cloudflare.
#
#   healthcheck.sh                         exit 0 healthy, 1 unhealthy
#   healthcheck.sh --wait 120              poll until healthy or timeout
#   healthcheck.sh --nginx                 also check nginx on 127.0.0.1:8080 (Host: lookstar19.org)
#   healthcheck.sh --url https://lookstar19.org   also check a public URL end to end
set -uo pipefail
HERE=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
# shellcheck source=lib.sh
. "$HERE/lib.sh"

WAIT=0 NGINX=0 URL=''
while (( $# )); do
  case $1 in
    --wait) WAIT=${2:-60}; shift ;;
    --nginx) NGINX=1 ;;
    --url) URL=${2:-}; shift ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done

want=$(current_sha 2>/dev/null || true)
[[ -n $want ]] || { echo "UNHEALTHY: no current release"; exit 1; }
if (( WAIT > 0 )); then wait_healthy "$want" "$WAIT" || { echo "UNHEALTHY"; exit 1; }
elif ! reason=$(app_healthy "$want" 2>&1); then echo "UNHEALTHY: $reason"; exit 1; fi
echo "app OK: release $want"

fail=0
probe() {  # probe <label> <url> <expected-code> [curl args...]
  local label=$1 url=$2 want=$3 code; shift 3
  code=$(curl -sS -m 20 -o /dev/null -w '%{http_code}' "$@" "$url" 2>/dev/null) || code=000
  if [[ $code == "$want" ]]; then echo "  ok   $label ($code)"; else echo "  FAIL $label: HTTP $code, expected $want"; fail=1; fi
}
if (( NGINX )); then
  N=http://127.0.0.1:8080 H=(-H 'Host: lookstar19.org' -H 'X-Forwarded-Proto: https')
  probe "nginx /en"                 "$N/en" 200 "${H[@]}"
  probe "nginx static GLB"          "$N/models/ast/bennu.glb" 200 "${H[@]}"
  probe "nginx /_next/static chunk" "$N$(curl -s "${H[@]}" "$N/en" | grep -o '/_next/static/[^"]*\.js' | head -1)" 200 "${H[@]}"
  probe "nginx www redirect"        "$N/en" 301 -H 'Host: www.lookstar19.org'
fi
if [[ -n $URL ]]; then
  probe "public /en"        "$URL/en" 200
  probe "public /tr"        "$URL/tr" 200
  probe "public API"        "$URL/api/missions?find=apollo" 200
  probe "public GLB"        "$URL/models/sat/iss.glb" 200
fi
(( fail )) && { echo "UNHEALTHY (edge checks)"; exit 1; }
echo "HEALTHY"
