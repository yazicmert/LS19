#!/usr/bin/env bash
# lookstar19 pull-based deployer. Runs on the Azure VM as root (lookstar19-deploy.service, started by lookstar19-deploy.timer).
#
# It never builds. It asks the GitHub API for the newest *successful* run of .github/workflows/azure-launch.yml on main,
# downloads that run's release artifact over outbound HTTPS, verifies it (GitHub's artifact digest, the SHA-256 file inside,
# the commit SHA in RELEASE.json, a safe archive listing and the release structure), extracts it into
# /opt/lookstar19/releases/<sha>, switches /opt/lookstar19/current atomically, restarts lookstar19.service, and health-checks it.
# A release that fails the health check is rolled back automatically and remembered as failed, so the timer does not retry
# it every few minutes; the same goes for a build whose contents are rejected. An interrupted deploy is finished by the next run.
#
# Usage:
#   deploy.sh                       deploy the newest successful main build if it is not live yet (what the timer runs)
#   deploy.sh --sha <sha>           deploy the build of a specific commit (an older one too; ignores the hold) and then
#                                   pause automatic deploys so the timer does not move away from it (--no-hold: don't)
#   deploy.sh --file <tar.zst> --sha <sha>   deploy a local release archive (needs <tar.zst>.sha256 beside it); also holds
#   deploy.sh --force               deploy even if the build was marked failed or is older than the deployed run
#   deploy.sh --dry-run             resolve and download nothing; print what would be deployed
#   deploy.sh --status              print live release, previous release, hold, failed builds and recent history
#   deploy.sh --hold [reason]       pause automatic deploys     deploy.sh --unhold    resume them
#   deploy.sh --clear-failed [sha]  forget failed marker(s) so the build may be deployed again
set -Eeuo pipefail
HERE=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
# shellcheck source=lib.sh
. "$HERE/lib.sh"

LS19_REPO=${LS19_REPO:-yazicmert/LS19}
LS19_BRANCH=${LS19_BRANCH:-main}
LS19_WORKFLOW=${LS19_WORKFLOW:-azure-launch.yml}
LS19_API=${LS19_API:-https://api.github.com}
LS19_GITHUB_TOKEN_FILE=${LS19_GITHUB_TOKEN_FILE:-$LS19_ETC/github-token}
LS19_MAX_ARTIFACT_MB=${LS19_MAX_ARTIFACT_MB:-400}

MODE=auto SHA='' FILE='' FORCE=0 DRY=0 REASON='' SHA_ARG=0 NOHOLD=0
while (( $# )); do
  case $1 in
    --sha) SHA=${2:-}; SHA_ARG=1; shift ;;
    --file) FILE=${2:-}; shift ;;
    --force) FORCE=1 ;;
    --no-hold) NOHOLD=1 ;;
    --dry-run) DRY=1 ;;
    --status) MODE=status ;;
    --hold) MODE=hold; [[ ${2:-} && ${2:0:2} != -- ]] && { REASON=$2; shift; } ;;
    --unhold) MODE=unhold ;;
    --clear-failed) MODE=clearfailed; [[ ${2:-} && ${2:0:2} != -- ]] && { SHA=$2; shift; } ;;
    -h|--help) sed -n '2,25p' "$0"; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
  shift
done
[[ -z $SHA ]] || is_sha "$SHA" || die "--sha needs a full 40-character commit SHA"
[[ $(id -u) == 0 || -n ${LS19_ALLOW_NONROOT:-} ]] || die "run as root (sudo)"
mkdir -p "$LS19_STATE/failed" "$LS19_TMP" "$LS19_RELEASES"

case $MODE in
  status)
    echo "live:      $(current_sha 2>/dev/null || echo none)"
    echo "running:   $(running_sha 2>/dev/null || echo none)"
    echo "previous:  $(previous_sha 2>/dev/null || echo none)"
    [[ -f $LS19_STATE/deployed.json ]] && echo "deployed:  $(jq -c '{sha,run_number,run_id,at}' "$LS19_STATE/deployed.json")"
    if [[ -f $LS19_STATE/HOLD ]]; then echo "hold:      YES — $(cat "$LS19_STATE/HOLD")"; else echo "hold:      no"; fi
    [[ -f $LS19_PENDING ]] && echo "pending:   $(jq -c '{sha,prev}' "$LS19_PENDING") (interrupted; the next run finishes it)"
    echo "failed:    $(ls "$LS19_STATE/failed" 2>/dev/null | tr '\n' ' ')"
    echo "releases:  $(ls -1t "$LS19_RELEASES" 2>/dev/null | grep -E '^[0-9a-f]{40}$' | tr '\n' ' ')"
    echo "history:"; tail -n 10 "$LS19_STATE/history.log" 2>/dev/null | sed 's/^/  /'
    exit 0 ;;
  hold)   echo "${REASON:-manual hold} ($(date -u +%FT%TZ))" > "$LS19_STATE/HOLD"; history_add "hold ${REASON:-manual}"; log "automatic deploys paused"; exit 0 ;;
  unhold) rm -f "$LS19_STATE/HOLD"; history_add unhold; log "automatic deploys resumed"; exit 0 ;;
  clearfailed)
    if [[ -n $SHA ]]; then rm -f "$LS19_STATE/failed/$SHA"; else rm -f "$LS19_STATE/failed/"*; fi
    log "failed markers cleared"; exit 0 ;;
esac

# one deploy at a time (timer + manual run); a second instance exits quietly
exec 9>"$LS19_STATE/deploy.lock"
flock -n 9 || { log "another deploy is running; exiting"; exit 0; }

# ---------------------------------------------------------------- verification of a switch, in two phases
# pending.json is written before the symlink switch and removed once the new release is healthy or the old one is back. If the
# script dies in between (OOM, reboot, TimeoutStartSec), the next run finds it and finishes the check or the rollback;
# without it an unhealthy release would stay live, because the timer sees "SHA is already live" and does nothing.
# These functions use: SHA PREV OLD_PREVIOUS RUN_ID RUN_NUMBER MANUAL
pending_write() {
  jq -n --arg sha "$SHA" --arg prev "$PREV" --arg old "$OLD_PREVIOUS" --arg run_id "${RUN_ID:-local}" --argjson run_number "${RUN_NUMBER:-0}" --argjson manual "$MANUAL" \
    '{sha:$sha, prev:$prev, old_previous:$old, run_id:$run_id, run_number:$run_number, manual:$manual}' > "$LS19_PENDING.tmp"
  mv -f "$LS19_PENDING.tmp" "$LS19_PENDING"
}
record_success() {
  jq -n --arg sha "$SHA" --arg run_id "${RUN_ID:-local}" --argjson run_number "${RUN_NUMBER:-0}" --arg at "$(date -u +%FT%TZ)" --arg prev "$PREV" \
    '{sha:$sha, run_id:$run_id, run_number:$run_number, at:$at, previous:$prev}' > "$LS19_STATE/deployed.json.tmp"
  mv -f "$LS19_STATE/deployed.json.tmp" "$LS19_STATE/deployed.json"
  rm -f "$LS19_STATE/failed/$SHA"
  if [[ $MANUAL == true ]]; then
    echo "pinned by manual deploy of $SHA ($(date -u +%FT%TZ))" > "$LS19_STATE/HOLD"
    log "automatic deploys paused so this manual deploy stays live; resume with: deploy.sh --unhold"
  fi
  rm -f "$LS19_PENDING"
  history_add "deployed $SHA run=${RUN_NUMBER:-local} prev=${PREV:-none}"
  log "deploy of $SHA succeeded"
}
roll_back() {   # never returns
  if [[ -z $PREV || $PREV == "$SHA" || ! -d $LS19_RELEASES/$PREV ]]; then
    rm -f "$LS19_PENDING"; die "no previous release to roll back to; the site is down" 2
  fi
  switch_link "$LS19_CURRENT" "$LS19_RELEASES/$PREV"
  svc restart 9>&- || true
  if ! wait_healthy "$PREV" "$LS19_HEALTH_TIMEOUT"; then
    # neither release is healthy. pending.json is marked "critical": later runs look for a newer build first and, when there is
    # none, try this rollback again. It must not block the deploy that would repair the site.
    jq '.critical = true' "$LS19_PENDING" > "$LS19_PENDING.tmp" && mv -f "$LS19_PENDING.tmp" "$LS19_PENDING"
    history_add "CRITICAL rollback to $PREV unhealthy"; die "CRITICAL: rollback to $PREV is not healthy either" 2
  fi
  history_add "rolled back to $PREV"
  # restore the previous-release link as it was, and drop the failed tree (its artifact stays on GitHub for 7 days)
  if [[ -n $OLD_PREVIOUS && -d $LS19_RELEASES/$OLD_PREVIOUS ]]; then switch_link "$LS19_PREVIOUS" "$LS19_RELEASES/$OLD_PREVIOUS"; else rm -f "$LS19_PREVIOUS"; fi
  rm -rf "${LS19_RELEASES:?}/$SHA"
  rm -f "$LS19_PENDING"
  die "rolled back to $PREV; $SHA is marked failed" 1
}
settle() {      # the switch is done: verify it, or go back
  if wait_healthy "$SHA" "$LS19_HEALTH_TIMEOUT"; then record_success; return 0; fi
  touch "$LS19_STATE/failed/$SHA"
  history_add "FAILED $SHA run=${RUN_NUMBER:-local}; rolling back to ${PREV:-none}"
  warn "deploy of $SHA failed its health check; recent service log:"
  journalctl -u "$LS19_SERVICE" -n 30 --no-pager 2>/dev/null | sed 's/^/    /' >&2 || true
  roll_back
}
resume_pending() (   # subshell: its variables must not leak into the deploy that follows
  SHA=$(jq -r '.sha // ""' "$LS19_PENDING" 2>/dev/null || true)
  if ! is_sha "$SHA"; then rm -f "$LS19_PENDING"; exit 0; fi
  PREV=$(jq -r .prev "$LS19_PENDING"); OLD_PREVIOUS=$(jq -r .old_previous "$LS19_PENDING"); RUN_ID=$(jq -r .run_id "$LS19_PENDING")
  RUN_NUMBER=$(jq -r .run_number "$LS19_PENDING"); MANUAL=$(jq -r .manual "$LS19_PENDING")
  warn "an earlier deploy of $SHA was interrupted before it was verified; finishing it"
  if [[ -f $LS19_STATE/failed/$SHA ]]; then roll_back; fi                                    # interrupted during the rollback
  if [[ $(current_sha 2>/dev/null || true) != "$SHA" ]]; then rm -f "$LS19_PENDING"; exit 0; fi   # interrupted before the switch
  [[ -n $PREV && $PREV != "$SHA" && -d $LS19_RELEASES/$PREV ]] && switch_link "$LS19_PREVIOUS" "$LS19_RELEASES/$PREV"
  [[ $(running_sha 2>/dev/null || true) == "$SHA" ]] || svc restart 9>&- || true
  settle
)
# a "critical" record (the rollback was unhealthy too) does not stop this run: a newer build may be the repair. pending_write replaces it.
CRITICAL=0
if [[ -f $LS19_PENDING && $DRY == 0 ]]; then
  if [[ $(jq -r '.critical // false' "$LS19_PENDING" 2>/dev/null) == true ]]; then CRITICAL=1; else resume_pending; fi
fi
retry_critical() { if (( CRITICAL )); then resume_pending; fi; }     # called where the run would otherwise end without a new build

if [[ $MODE == auto && -z $SHA && -z $FILE && -f $LS19_STATE/HOLD ]]; then
  retry_critical
  log "automatic deploys are on hold ($(cat "$LS19_STATE/HOLD")); 'deploy.sh --unhold' resumes"; exit 0
fi

WORK=$(mktemp -d "$LS19_TMP/deploy.XXXXXX")
cleanup() { rm -rf "$WORK" "$LS19_RELEASES"/.incoming-* 2>/dev/null || true; }
trap cleanup EXIT

gh_api() {  # gh_api <path> → JSON on stdout
  # the token goes to curl on stdin (-H @-), never on its command line, where any local user could read it in ps/proc
  auth_header | curl -fsS --retry 3 --retry-delay 5 --retry-all-errors -m 60 \
    -H @- -H 'Accept: application/vnd.github+json' -H 'X-GitHub-Api-Version: 2022-11-28' \
    -H 'User-Agent: lookstar19-deploy' "$LS19_API$1"
}
# reject <reason>: this build can never be deployed (its contents are wrong). Remembered like a failed health check, so the timer
# does not download it again every few minutes. Network and disk errors use die: those are worth another try.
reject() {
  if [[ -z $FILE ]]; then touch "$LS19_STATE/failed/$SHA"; history_add "REJECTED $SHA run=${RUN_NUMBER:-?}: $*"; fi
  die "$*"
}
auth_header() { printf 'Authorization: Bearer %s\n' "$(<"$LS19_GITHUB_TOKEN_FILE")"; }   # printf is a builtin: no process

RUN_ID='' RUN_NUMBER=0 ARCHIVE=''
if [[ -n $FILE ]]; then
  [[ -n $SHA ]] || die "--file needs --sha"
  [[ -f $FILE && -f $FILE.sha256 ]] || die "$FILE or $FILE.sha256 missing"
  cp "$FILE" "$FILE.sha256" "$WORK/"
  ARCHIVE="$WORK/$(basename "$FILE")"
  [[ $(basename "$ARCHIVE") == "lookstar19-site-$SHA.tar.zst" ]] || die "archive name does not match --sha"
  [[ -f $(dirname "$FILE")/RELEASE.json ]] && cp "$(dirname "$FILE")/RELEASE.json" "$WORK/"
else
  [[ -s $LS19_GITHUB_TOKEN_FILE ]] || die "GitHub token file $LS19_GITHUB_TOKEN_FILE is missing (see deploy/azure/docs/SECURITY.md)"
  # newest successful run of the deploy workflow, built from a push to (or manual run on) main in this repository itself:
  # runs for pull requests or forks are never deployable, whatever they contain
  runs=$(gh_api "/repos/$LS19_REPO/actions/workflows/$LS19_WORKFLOW/runs?branch=$LS19_BRANCH&status=success&per_page=30&exclude_pull_requests=true") \
    || { retry_critical; die "GitHub API request failed (token, network or repository settings)"; }
  run=$(jq -c --arg b "$LS19_BRANCH" --arg r "$LS19_REPO" --arg wf ".github/workflows/$LS19_WORKFLOW" --arg sha "$SHA" '
    [.workflow_runs[] | select(.conclusion == "success" and .head_branch == $b and (.event == "push" or .event == "workflow_dispatch")
       and .head_repository.full_name == $r and .repository.full_name == $r and (.path | startswith($wf)))
       | select($sha == "" or .head_sha == $sha)] | sort_by(.run_number) | last // empty' <<<"$runs")
  [[ -n $run ]] || { if [[ -n $SHA ]]; then die "no successful $LS19_WORKFLOW run on $LS19_BRANCH for $SHA"; fi; retry_critical; log "no successful build found yet"; exit 0; }
  SHA=$(jq -r .head_sha <<<"$run"); RUN_ID=$(jq -r .id <<<"$run"); RUN_NUMBER=$(jq -r .run_number <<<"$run")
  is_sha "$SHA" || die "API returned an invalid head_sha"
fi

LIVE=$(current_sha 2>/dev/null || true)
if [[ $SHA == "$LIVE" ]]; then
  retry_critical
  (( SHA_ARG || FORCE )) && log "$SHA is already live (to restart it: systemctl restart $LS19_SERVICE)"
  exit 0
fi
if [[ -f $LS19_STATE/failed/$SHA && $FORCE == 0 ]]; then
  retry_critical
  log "build $SHA was rejected or failed its health check earlier; skipping (deploy.sh --sha $SHA --force to retry)"; exit 0
fi
# out-of-order protection: the timer never moves back to an older run than the one deployed (an explicit --sha may)
DEPLOYED_RUN=$(jq -r '.run_number // 0' "$LS19_STATE/deployed.json" 2>/dev/null || echo 0)
if (( ! SHA_ARG && ! FORCE )) && [[ -z $FILE ]] && (( RUN_NUMBER < DEPLOYED_RUN )); then
  retry_critical
  log "newest successful run #$RUN_NUMBER is older than deployed run #$DEPLOYED_RUN; nothing to do"; exit 0
fi
log "target $SHA${RUN_ID:+ (run #$RUN_NUMBER, id $RUN_ID)}; live ${LIVE:-none}"
(( DRY )) && { log "dry run: stopping here"; exit 0; }

# ---------------------------------------------------------------- download (GitHub artifact) and verify
if [[ -z $FILE ]]; then
  arts=$(gh_api "/repos/$LS19_REPO/actions/runs/$RUN_ID/artifacts?per_page=100") || die "cannot list artifacts of run $RUN_ID"
  art=$(jq -c --arg n "lookstar19-site-$SHA" '[.artifacts[] | select(.name == $n and .expired == false)] | last // empty' <<<"$arts")
  [[ -n $art ]] || die "run $RUN_ID has no unexpired artifact lookstar19-site-$SHA"
  ART_ID=$(jq -r .id <<<"$art"); ART_SIZE=$(jq -r .size_in_bytes <<<"$art"); ART_DIGEST=$(jq -r '.digest // ""' <<<"$art")
  (( ART_SIZE < LS19_MAX_ARTIFACT_MB * 1024 * 1024 )) || die "artifact is ${ART_SIZE} bytes, above the ${LS19_MAX_ARTIFACT_MB} MB limit"
  need=$(( ART_SIZE * 4 / 1024 + 300 * 1024 )); avail=$(df -Pk "$LS19_BASE" | awk 'NR==2{print $4}')
  (( avail > need )) || die "not enough disk: ${avail} KiB free, ${need} KiB needed"
  log "downloading artifact $ART_ID ($(( ART_SIZE / 1048576 )) MB)"
  # the API answers with a redirect to short-lived blob storage; curl drops the Authorization header on the cross-host redirect
  auth_header | curl -fsSL --retry 3 --retry-delay 10 --retry-all-errors -m 900 --max-filesize $(( LS19_MAX_ARTIFACT_MB * 1024 * 1024 )) \
    -H @- -H 'Accept: application/vnd.github+json' -H 'User-Agent: lookstar19-deploy' \
    -o "$WORK/artifact.zip" "$LS19_API/repos/$LS19_REPO/actions/artifacts/$ART_ID/zip" || die "artifact download failed"
  if [[ $ART_DIGEST == sha256:* ]]; then
    [[ $(sha256sum "$WORK/artifact.zip" | cut -d' ' -f1) == "${ART_DIGEST#sha256:}" ]] || reject "artifact zip does not match GitHub's digest"
    log "artifact digest verified"
  else
    warn "GitHub returned no artifact digest; relying on the SHA-256 file inside"
  fi
  # the zip must hold exactly the three files the workflow uploads, with plain names
  listing=$(unzip -Z1 "$WORK/artifact.zip") || reject "artifact is not a valid zip"
  expected=$(printf '%s\n' RELEASE.json "lookstar19-site-$SHA.tar.zst" "lookstar19-site-$SHA.tar.zst.sha256" | sort)
  [[ $(sort <<<"$listing") == "$expected" ]] || reject "unexpected artifact contents: $(tr '\n' ' ' <<<"$listing")"
  unzip -q -o "$WORK/artifact.zip" -d "$WORK" && rm -f "$WORK/artifact.zip"
  ARCHIVE="$WORK/lookstar19-site-$SHA.tar.zst"
fi

(cd "$WORK" && sha256sum -c --strict --quiet "$(basename "$ARCHIVE").sha256") || reject "archive checksum mismatch"
log "archive checksum verified"
if [[ -f $WORK/RELEASE.json ]]; then
  [[ $(jq -r .sha "$WORK/RELEASE.json") == "$SHA" ]] || reject "RELEASE.json names another commit"
  if [[ -z $FILE ]]; then
    [[ $(jq -r .repository "$WORK/RELEASE.json") == "$LS19_REPO" ]] || reject "RELEASE.json names another repository"
    [[ $(jq -r .run_id "$WORK/RELEASE.json") == "$RUN_ID" ]] || reject "RELEASE.json was built by another run"
  fi
fi

# archive must contain only regular files and directories under ./ (no links, devices, absolute or parent paths).
# The listing is written to a file first: grep exiting early inside a pipeline would hide a failure under pipefail.
zstd -dc "$ARCHIVE" | tar -tvf - > "$WORK/listing.txt" || die "archive is unreadable"
if awk 'substr($1,1,1) != "-" && substr($1,1,1) != "d" { bad = 1 } END { exit !bad }' "$WORK/listing.txt"; then
  reject "archive contains links or special files: $(awk 'substr($1,1,1) != "-" && substr($1,1,1) != "d"' "$WORK/listing.txt" | head -3)"
fi
zstd -dc "$ARCHIVE" | tar -tf - > "$WORK/names.txt" || die "archive is unreadable"
if grep -qE '(^/|(^|/)\.\.(/|$))' "$WORK/names.txt"; then reject "archive contains absolute or parent paths"; fi

# ---------------------------------------------------------------- extract into an isolated release directory
IN="$LS19_RELEASES/.incoming-$SHA"
rm -rf "$IN"; mkdir -p "$IN"
zstd -dc "$ARCHIVE" | tar -xf - -C "$IN" --no-same-owner --no-same-permissions || die "extraction failed"
rm -f "$ARCHIVE"
reason=$(validate_release_tree "$IN" "$SHA" 2>&1) || reject "release structure invalid: $reason"
# the manifest inside the archive must be the very one the workflow published beside it
if [[ -f $WORK/RELEASE.json ]]; then cmp -s "$WORK/RELEASE.json" "$IN/RELEASE.json" || reject "RELEASE.json inside the archive differs from the published one"; fi
prepare_release_perms "$IN"
DEST="$LS19_RELEASES/$SHA"
if [[ -d $DEST ]]; then
  [[ $DEST != "$(readlink -f "$LS19_CURRENT" 2>/dev/null)" ]] || die "refusing to replace the live release directory"
  rm -rf "$DEST"
fi
mv -T "$IN" "$DEST"
log "release extracted to $DEST ($(du -sh "$DEST" | cut -f1))"

# ---------------------------------------------------------------- activate, restart, verify, roll back on failure
PREV=$(current_sha 2>/dev/null || true); OLD_PREVIOUS=$(previous_sha 2>/dev/null || true)
MANUAL=false; (( (SHA_ARG || ${#FILE}) && ! NOHOLD )) && MANUAL=true
pending_write
switch_link "$LS19_CURRENT" "$DEST"
[[ -n $PREV && $PREV != "$SHA" ]] && switch_link "$LS19_PREVIOUS" "$LS19_RELEASES/$PREV"
log "current -> $SHA; restarting $LS19_SERVICE (brief downtime while Next.js starts)"
svc restart 9>&- || true
settle

# ---------------------------------------------------------------- keep a few releases, clean up
keep_live=$(current_sha); keep_prev=$(previous_sha 2>/dev/null || true)
mapfile -t old < <(ls -1t "$LS19_RELEASES" | grep -E '^[0-9a-f]{40}$' | grep -vx -e "$keep_live" -e "${keep_prev:-none}" | tail -n +"$(( LS19_KEEP_RELEASES > 2 ? LS19_KEEP_RELEASES - 1 : 1 ))")
for r in "${old[@]}"; do rm -rf "${LS19_RELEASES:?}/$r"; log "pruned release $r"; done
find "$LS19_TMP" -mindepth 1 -maxdepth 1 -mmin +120 -exec rm -rf {} + 2>/dev/null || true
find "$LS19_STATE/failed" -type f -mtime +30 -delete 2>/dev/null || true
exit 0
