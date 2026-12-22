#!/usr/bin/env bash
# lookstar19 manual rollback. Switches /opt/lookstar19/current to an earlier release that is still on disk, restarts the
# service, health-checks it, and pauses automatic deploys (HOLD) so the timer does not immediately move forward again.
#
#   rollback.sh                 roll back to the previous release (/opt/lookstar19/previous)
#   rollback.sh --to <sha>      roll back to a specific release in /opt/lookstar19/releases
#   rollback.sh --list          list releases on disk
#   rollback.sh --no-hold       do not pause automatic deploys afterwards
#
# To return to automatic deploys afterwards:  sudo /opt/lookstar19/bin/deploy.sh --unhold
# A release that is no longer on disk can be redeployed from its GitHub artifact: deploy.sh --sha <sha>
set -Eeuo pipefail
HERE=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
# shellcheck source=lib.sh
. "$HERE/lib.sh"

TO='' HOLD=1
while (( $# )); do
  case $1 in
    --to) TO=${2:-}; shift ;;
    --no-hold) HOLD=0 ;;
    --list)
      live=$(current_sha 2>/dev/null || true); prev=$(previous_sha 2>/dev/null || true)
      for r in $(ls -1t "$LS19_RELEASES" | grep -E '^[0-9a-f]{40}$'); do
        tag=''; [[ $r == "$live" ]] && tag=' (live)'; [[ $r == "$prev" ]] && tag=' (previous)'
        [[ -f $LS19_STATE/failed/$r ]] && tag="$tag (failed)"
        printf '%s  built %s%s\n' "$r" "$(jq -r .built_at "$LS19_RELEASES/$r/RELEASE.json" 2>/dev/null)" "$tag"
      done
      exit 0 ;;
    -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
  shift
done
[[ $(id -u) == 0 || -n ${LS19_ALLOW_NONROOT:-} ]] || die "run as root (sudo)"

exec 9>"$LS19_STATE/deploy.lock"
flock -w 600 9 || die "a deploy is running; try again later"

LIVE=$(current_sha 2>/dev/null || true)
[[ -n $TO ]] || TO=$(previous_sha 2>/dev/null || true)
[[ -n $TO ]] || die "no previous release recorded; use --to <sha> (see --list)"
is_sha "$TO" || die "not a release id: $TO"
[[ $TO != "$LIVE" ]] || die "$TO is already live"
[[ -d $LS19_RELEASES/$TO ]] || die "release $TO is not on disk (redeploy it with: deploy.sh --sha $TO)"
reason=$(validate_release_tree "$LS19_RELEASES/$TO" "$TO" 2>&1) || die "release $TO is incomplete: $reason"

PREV_BEFORE=$(previous_sha 2>/dev/null || true)
[[ -n $PREV_BEFORE && -d $LS19_RELEASES/$PREV_BEFORE ]] || PREV_BEFORE=''
log "rolling back: $LIVE -> $TO"
rm -f "$LS19_PENDING"        # an interrupted deploy is settled by this manual choice
switch_link "$LS19_CURRENT" "$LS19_RELEASES/$TO"
[[ -n $LIVE ]] && switch_link "$LS19_PREVIOUS" "$LS19_RELEASES/$LIVE"
svc restart 9>&- || true
if wait_healthy "$TO" "$LS19_HEALTH_TIMEOUT"; then
  history_add "rollback $LIVE -> $TO"
  if (( HOLD )); then
    echo "rollback to $TO from $LIVE ($(date -u +%FT%TZ))" > "$LS19_STATE/HOLD"
    log "automatic deploys paused; resume with: sudo $LS19_BASE/bin/deploy.sh --unhold"
  fi
  [[ -n $LIVE ]] && touch "$LS19_STATE/failed/$LIVE" && log "marked $LIVE as failed so the timer will not redeploy it"
  log "rollback complete"
else
  history_add "rollback to $TO UNHEALTHY"
  warn "release $TO is not healthy; returning to $LIVE"
  if [[ -n $LIVE && -d $LS19_RELEASES/$LIVE ]]; then
    switch_link "$LS19_CURRENT" "$LS19_RELEASES/$LIVE"
    [[ -n $PREV_BEFORE ]] && switch_link "$LS19_PREVIOUS" "$LS19_RELEASES/$PREV_BEFORE"
    svc restart 9>&- || true
    if wait_healthy "$LIVE" "$LS19_HEALTH_TIMEOUT"; then
      history_add "rollback aborted; $LIVE live again"
      die "rollback aborted: $TO was unhealthy, $LIVE is live again (journalctl -u $LS19_SERVICE -n 100)" 1
    fi
  fi
  die "CRITICAL: neither $TO nor ${LIVE:-the previous release} is healthy; check: journalctl -u $LS19_SERVICE -n 100" 2
fi
