# shellcheck shell=bash disable=SC2034  # SC2034: variables are used by the scripts that source this file
# Shared helpers for the lookstar19 VM scripts (deploy.sh, rollback.sh, healthcheck.sh, monitor.sh).
# Installed to /opt/lookstar19/bin/lib.sh by bootstrap.sh. Not executable on its own.

LS19_BASE=${LS19_BASE:-/opt/lookstar19}
LS19_ETC=${LS19_ETC:-/etc/lookstar19}
LS19_RELEASES="$LS19_BASE/releases"
LS19_STATE="$LS19_BASE/shared/state"
LS19_PENDING="$LS19_STATE/pending.json"     # a switch that has not been verified yet (deploy.sh)
LS19_TMP="$LS19_BASE/tmp"
LS19_CURRENT="$LS19_BASE/current"
LS19_PREVIOUS="$LS19_BASE/previous"
LS19_APP_USER=${LS19_APP_USER:-lookstar19}
LS19_SERVICE=${LS19_SERVICE:-lookstar19.service}
LS19_APP_URL=${LS19_APP_URL:-http://127.0.0.1:3000}
LS19_HEALTH_TIMEOUT=${LS19_HEALTH_TIMEOUT:-120}
LS19_KEEP_RELEASES=${LS19_KEEP_RELEASES:-3}

# deploy configuration (root-only file; may override the defaults above)
if [[ -r $LS19_ETC/deploy.env ]]; then
  # shellcheck disable=SC1091
  set -a; . "$LS19_ETC/deploy.env"; set +a
fi

log()  { printf '%s %s\n' "$(date -u +%H:%M:%SZ)" "$*"; }
warn() { printf '%s WARN %s\n' "$(date -u +%H:%M:%SZ)" "$*" >&2; }
die()  { printf '%s ERROR %s\n' "$(date -u +%H:%M:%SZ)" "$1" >&2; exit "${2:-1}"; }

# Service control. Overridable (LS19_SVC_CTL=<script>) so the deploy flow can be exercised without systemd.
# restart clears the unit's failed state and start counter first: a release that crash-loops uses up StartLimitBurst, and
# systemd would then refuse the restart that brings the previous release back (the site would stay down after a rollback).
svc_ctl() {
  if [[ -n ${LS19_SVC_CTL:-} ]]; then "$LS19_SVC_CTL" "$1"; else systemctl "$1" "$LS19_SERVICE"; fi
}
svc() {
  case $1 in
    mainpid) if [[ -n ${LS19_SVC_CTL:-} ]]; then svc_ctl mainpid; else systemctl show -p MainPID --value "$LS19_SERVICE"; fi ;;
    restart) svc_ctl reset-failed >/dev/null 2>&1 || true
             svc_ctl restart || { warn "restarting $LS19_SERVICE failed"; return 1; } ;;
    *)       svc_ctl "$1" ;;
  esac
}

release_of() { local t; t=$(readlink -f "$1" 2>/dev/null) || return 1; [[ -d $t ]] || return 1; basename "$t"; }
current_sha()  { release_of "$LS19_CURRENT"; }
previous_sha() { release_of "$LS19_PREVIOUS"; }
running_sha()  {   # release the live process was started from (its cwd is the resolved release directory)
  local pid; pid=$(svc mainpid 2>/dev/null)
  [[ -n $pid && $pid != 0 ]] || return 1
  basename "$(readlink -f "/proc/$pid/cwd")"
}
is_sha() { [[ $1 =~ ^[0-9a-f]{40}$ ]]; }

# atomic symlink switch: build the new link beside the old one, then rename(2) over it
switch_link() {  # switch_link <link> <target-dir>
  local link=$1 target=$2 tmp
  tmp="$link.tmp.$$"
  ln -sfn "$target" "$tmp"
  mv -Tf "$tmp" "$link"
}

history_add() { mkdir -p "$LS19_STATE"; printf '%s\t%s\n' "$(date -u +%FT%TZ)" "$*" >> "$LS19_STATE/history.log"; }

# HTTP probe: http_ok <path> [pattern]; 0 if HTTP 200 (and body matches the pattern when given)
http_ok() {
  local body code
  body=$(curl -sS -m 20 -o - -w '\n%{http_code}' -H 'User-Agent: lookstar19-healthcheck' "$LS19_APP_URL$1" 2>/dev/null) || return 1
  code=${body##*$'\n'}; body=${body%$'\n'*}
  [[ $code == 200 ]] || return 1
  [[ -z ${2:-} ]] || grep -q -- "$2" <<<"$body"
}

# Application health: service active, live process runs the expected release, pages and API answer.
# app_healthy [expected-sha] → 0 healthy, 1 not (reason on stderr)
app_healthy() {
  local want=${1:-} got
  svc is-active >/dev/null 2>&1 || { echo "service not active" >&2; return 1; }
  if [[ -n $want ]]; then
    got=$(running_sha) || { echo "no main PID" >&2; return 1; }
    [[ $got == "$want" ]] || { echo "running release $got, expected $want" >&2; return 1; }
  fi
  http_ok /en 'lang="en"'                 || { echo "/en failed" >&2; return 1; }
  http_ok /tr 'lang="tr"'                 || { echo "/tr failed" >&2; return 1; }
  http_ok '/api/missions?find=apollo' '"rows"' || { echo "/api/missions failed" >&2; return 1; }
  http_ok /robots.txt                     || { echo "/robots.txt failed" >&2; return 1; }
  return 0
}

# wait_healthy <sha> <timeout-seconds>
wait_healthy() {
  local want=$1 limit=$2 start=$SECONDS reason=''
  while (( SECONDS - start < limit )); do
    if reason=$(app_healthy "$want" 2>&1); then log "healthy after $((SECONDS - start))s"; return 0; fi
    sleep 2
  done
  warn "not healthy after ${limit}s: $reason"
  return 1
}

# make the ISR / fetch / image cache locations writable for the app user; everything else stays root-owned and read-only
prepare_release_perms() {
  local d=$1
  chown -R root:root "$d"
  chmod -R u=rwX,go=rX "$d"
  # data-only caches (no code): owned by the app user
  install -d -o "$LS19_APP_USER" -g "$LS19_APP_USER" -m 0750 "$d/.next/cache" "$d/.next/server/route-cache"
  # .next/server/app holds the compiled route code *and* receives pages Next renders on demand (ISR). Its directories stay
  # root-owned, group-writable for the app user, with the sticky bit: the app can create files and subdirectories and
  # rewrite its own files, but cannot delete, rename or overwrite any root-owned file of the build (page.js bundles).
  find "$d/.next/server/app" -type d -exec chgrp "$LS19_APP_USER" {} + -exec chmod 1775 {} +
}

REQUIRED_PATHS=(server.js package.json RELEASE.json .next/BUILD_ID .next/required-server-files.json .next/prerender-manifest.json
  .next/routes-manifest.json .next/server/app .next/static public/models/ast public/models/sat public/models/craft public/tex
  node_modules/next/package.json node_modules/react/package.json)
validate_release_tree() {  # validate_release_tree <dir> <sha>
  local d=$1 sha=$2 p
  for p in "${REQUIRED_PATHS[@]}"; do [[ -e $d/$p ]] || { echo "missing $p" >&2; return 1; }; done
  [[ $(jq -r .sha "$d/RELEASE.json") == "$sha" ]] || { echo "RELEASE.json sha mismatch" >&2; return 1; }
  [[ $(jq -r .app "$d/RELEASE.json") == lookstar19-site ]] || { echo "RELEASE.json app mismatch" >&2; return 1; }
  find "$d/public/models/ast" -name '*.glb' -print -quit | grep -q . || { echo "no asteroid models" >&2; return 1; }
  find "$d" -maxdepth 2 -name '.env*' -print -quit | grep -q . && { echo "release contains .env files" >&2; return 1; }
  return 0
}
