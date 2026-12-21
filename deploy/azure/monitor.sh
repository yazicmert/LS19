#!/usr/bin/env bash
# lookstar19 lightweight local monitoring (no agents, no paid Azure services). Reads /proc, df, systemd and the app itself.
#
#   monitor.sh              human-readable report
#   monitor.sh --log        one summary line (what lookstar19-monitor.timer writes to the journal every 15 minutes)
#   monitor.sh --maintain   trim the on-disk ISR cache if it is above its size cap, clean old temp files
#   monitor.sh --json       machine-readable report
# Exit status: 0 OK, 1 warning, 2 critical. Thresholds can be overridden in /etc/lookstar19/deploy.env.
set -uo pipefail
HERE=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
# shellcheck source=lib.sh
. "$HERE/lib.sh"

MEM_WARN_MB=${LS19_MEM_WARN_MB:-120}  MEM_CRIT_MB=${LS19_MEM_CRIT_MB:-60}
SWAP_WARN_PCT=${LS19_SWAP_WARN_PCT:-50} SWAP_CRIT_PCT=${LS19_SWAP_CRIT_PCT:-80}
DISK_WARN_PCT=${LS19_DISK_WARN_PCT:-80} DISK_CRIT_PCT=${LS19_DISK_CRIT_PCT:-90}
CPU_WARN_PCT=${LS19_CPU_WARN_PCT:-90}   STEAL_WARN_PCT=${LS19_STEAL_WARN_PCT:-20}
RSS_WARN_MB=${LS19_RSS_WARN_MB:-480}
ROUTE_CACHE_MAX_MB=${LS19_ROUTE_CACHE_MAX_MB:-2048}

MODE=report
case ${1:-} in --log) MODE=log ;; --json) MODE=json ;; --maintain) MODE=maintain ;; -h|--help) sed -n '2,9p' "$0"; exit 0 ;; esac

if [[ $MODE == maintain ]]; then
  rc=$(readlink -f "$LS19_CURRENT" 2>/dev/null)/.next/server/route-cache
  if [[ -d $rc ]]; then
    size=$(du -sm "$rc" | cut -f1)
    if (( size > ROUTE_CACHE_MAX_MB )); then
      # ISR entries are regenerated on the next visit; removing old ones only costs one render each
      for days in 14 7 3 1; do
        find "$rc" -type f -mtime +"$days" -delete 2>/dev/null
        find "$rc" -mindepth 1 -type d -empty -delete 2>/dev/null
        size=$(du -sm "$rc" | cut -f1); (( size <= ROUTE_CACHE_MAX_MB )) && break
      done
      log "route-cache trimmed to ${size} MB (cap ${ROUTE_CACHE_MAX_MB} MB)"
    else
      log "route-cache ${size} MB (cap ${ROUTE_CACHE_MAX_MB} MB), nothing to trim"
    fi
  fi
  find "$LS19_TMP" -mindepth 1 -maxdepth 1 -mmin +180 -exec rm -rf {} + 2>/dev/null
  exit 0
fi

level=0 notes=()
flag() { (( $1 > level )) && level=$1; notes+=("$2"); }

# memory and swap
read -r mem_total mem_avail swap_total swap_free < <(awk '/^MemTotal/{t=$2}/^MemAvailable/{a=$2}/^SwapTotal/{st=$2}/^SwapFree/{sf=$2}END{print int(t/1024),int(a/1024),int(st/1024),int(sf/1024)}' /proc/meminfo)
swap_used=$(( swap_total - swap_free )); swap_pct=$(( swap_total > 0 ? swap_used * 100 / swap_total : 0 ))
(( mem_avail < MEM_CRIT_MB )) && flag 2 "available memory ${mem_avail}MB" || { (( mem_avail < MEM_WARN_MB )) && flag 1 "available memory ${mem_avail}MB"; }
(( swap_pct >= SWAP_CRIT_PCT )) && flag 2 "swap ${swap_pct}%" || { (( swap_pct >= SWAP_WARN_PCT )) && flag 1 "swap ${swap_pct}%"; }

# CPU over one second, including steal (on B-series, sustained steal means CPU credits are exhausted)
read -r -a a < <(head -1 /proc/stat); sleep 1; read -r -a b < <(head -1 /proc/stat)
tot=0; for i in 1 2 3 4 5 6 7 8; do tot=$(( tot + b[i] - a[i] )); done
idle=$(( b[4] - a[4] + b[5] - a[5] )); steal=$(( b[8] - a[8] ))
cpu=$(( tot > 0 ? (tot - idle) * 100 / tot : 0 )); steal_pct=$(( tot > 0 ? steal * 100 / tot : 0 ))
load=$(cut -d' ' -f1-3 /proc/loadavg)
(( cpu >= CPU_WARN_PCT )) && flag 1 "cpu ${cpu}%"
(( steal_pct >= STEAL_WARN_PCT )) && flag 1 "cpu steal ${steal_pct}% (burst credits?)"

# disk
disk_pct=$(df -P "$LS19_BASE" | awk 'NR==2{gsub("%","",$5); print $5}')
disk_free=$(df -Pm "$LS19_BASE" | awk 'NR==2{print $4}')
(( disk_pct >= DISK_CRIT_PCT )) && flag 2 "disk ${disk_pct}%" || { (( disk_pct >= DISK_WARN_PCT )) && flag 1 "disk ${disk_pct}%"; }

# service and process
active=$(svc is-active 2>/dev/null || true)
pid=$(svc mainpid 2>/dev/null || echo 0)
restarts=$(systemctl show -p NRestarts --value "$LS19_SERVICE" 2>/dev/null || echo '?')
rss=0 vmswap=0
if [[ -n $pid && $pid != 0 && -r /proc/$pid/status ]]; then
  read -r rss vmswap < <(awk '/^VmRSS/{r=$2}/^VmSwap/{s=$2}END{print int(r/1024),int(s/1024)}' "/proc/$pid/status")
fi
[[ $active == active ]] || flag 2 "service $active"
(( rss > RSS_WARN_MB )) && flag 1 "node rss ${rss}MB"

# HTTP: pages and APIs (the satellite API depends on LS19_VERI_TOKEN and the private CelesTrak mirror)
code() { curl -sS -m 20 -o /dev/null -w '%{http_code} %{time_total}' -H 'User-Agent: lookstar19-monitor' "$LS19_APP_URL$1" 2>/dev/null || echo "000 0"; }
read -r c_en t_en < <(code /en); read -r c_tr _ < <(code /tr)
read -r c_ms _ < <(code '/api/missions?find=apollo'); read -r c_sat _ < <(code '/api/sat?find=iss')
[[ $c_en == 200 && $c_tr == 200 ]] || flag 2 "pages en=$c_en tr=$c_tr"
[[ $c_ms == 200 ]] || flag 2 "missions api $c_ms"
[[ $c_sat == 200 ]] || flag 1 "satellite api $c_sat (LS19_VERI_TOKEN / data mirror?)"

# version and recent errors
live=$(current_sha 2>/dev/null || echo none); running=$(running_sha 2>/dev/null || echo none)
[[ $live == "$running" || $active != active ]] || flag 1 "running $running but current is $live (restart pending?)"
errs=$(journalctl -u "$LS19_SERVICE" --since -1h --no-pager -o cat 2>/dev/null | grep -cE '⨯|Error|FATAL|ECONNRESET|ETIMEDOUT|heap out of memory' || true)
(( errs > 50 )) && flag 1 "${errs} error lines in the last hour"
[[ -f $LS19_STATE/HOLD ]] && notes+=("deploys on hold")
# the deploy poller failing (expired GitHub token, API or network trouble) does not affect the live site, but must be noticed
dres=$(systemctl show -p Result --value lookstar19-deploy.service 2>/dev/null || true)
[[ -z $dres || $dres == success ]] || flag 1 "last deploy run: $dres (journalctl -u lookstar19-deploy -n 50)"

status=(OK WARN CRIT); st=${status[$level]}
case $MODE in
  log)
    echo "$st mem_avail=${mem_avail}MB swap=${swap_used}MB(${swap_pct}%) cpu=${cpu}% steal=${steal_pct}% load=${load// /,} disk=${disk_pct}% rss=${rss}MB nodeswap=${vmswap}MB svc=$active restarts=$restarts en=$c_en(${t_en}s) api=$c_ms sat=$c_sat errs1h=$errs release=${live:0:12}${notes:+ — ${notes[*]}}" ;;
  json)
    jq -n --arg st "$st" --argjson mem_avail "$mem_avail" --argjson mem_total "$mem_total" --argjson swap_used "$swap_used" --argjson swap_pct "$swap_pct" \
      --argjson cpu "$cpu" --argjson steal "$steal_pct" --arg load "$load" --argjson disk "$disk_pct" --argjson rss "$rss" --arg svc "$active" \
      --arg restarts "$restarts" --arg en "$c_en" --arg tr "$c_tr" --arg api "$c_ms" --arg sat "$c_sat" --argjson errs "$errs" --arg live "$live" \
      --arg notes "${notes[*]:-}" '{status:$st, mem_avail_mb:$mem_avail, mem_total_mb:$mem_total, swap_used_mb:$swap_used, swap_pct:$swap_pct, cpu_pct:$cpu, steal_pct:$steal, load:$load, disk_pct:$disk, node_rss_mb:$rss, service:$svc, restarts:$restarts, http:{en:$en,tr:$tr,missions_api:$api,sat_api:$sat}, errors_1h:$errs, release:$live, notes:$notes}' ;;
  report)
    rc=$(readlink -f "$LS19_CURRENT" 2>/dev/null)/.next/server/route-cache
    cat <<EOF
lookstar19 status: $st ${notes:+(${notes[*]})}
  memory     ${mem_avail} MB available of ${mem_total} MB; swap ${swap_used}/${swap_total} MB (${swap_pct}%)
  cpu        ${cpu}% busy, ${steal_pct}% steal over 1 s; load ${load}
  disk       ${disk_pct}% used, ${disk_free} MB free on $LS19_BASE
  service    $active, pid ${pid:-0}, restarts $restarts, node RSS ${rss} MB (swapped ${vmswap} MB)
  http       /en $c_en (${t_en}s), /tr $c_tr, /api/missions $c_ms, /api/sat $c_sat
  release    current ${live}, running ${running}
  isr cache  $(du -sh "$rc" 2>/dev/null | cut -f1 || echo '?') in route-cache (cap ${ROUTE_CACHE_MAX_MB} MB)
  errors     ${errs} error lines in the last hour (journalctl -u $LS19_SERVICE --since -1h)
EOF
    ;;
esac
exit "$level"
