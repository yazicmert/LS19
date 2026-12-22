#!/usr/bin/env bash
# Store a secret on the VM without it appearing in shell history, process lists or the terminal.
#
#   sudo /opt/lookstar19/bin/setsecret.sh github-token   → /etc/lookstar19/github-token (deploy: read runs + artifacts)
#   sudo /opt/lookstar19/bin/setsecret.sh veri-token     → LS19_VERI_TOKEN in /etc/lookstar19/lookstar19.env (runtime)
#
# The token is read from the terminal with echo off (or from stdin when piped), checked against the GitHub API,
# and written root-only (0600).
set -Eeuo pipefail
ETC=${LS19_ETC:-/etc/lookstar19}
[[ $(id -u) == 0 ]] || { echo "run as root (sudo)" >&2; exit 1; }
kind=${1:-}
case $kind in github-token|veri-token) ;; *) sed -n '2,9p' "$0"; exit 2 ;; esac

if [[ -t 0 ]]; then read -rsp "Paste the $kind (input hidden): " tok; echo; else read -r tok || [[ -n ${tok:-} ]] || true; fi      # input without a final newline (printf %s … |) is complete too
tok=${tok//[$'\t\r\n ']/}
[[ -n $tok ]] || { echo "no token was given on standard input" >&2; exit 1; }
[[ $tok =~ ^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$ ]] || { echo "that does not look like a GitHub token" >&2; exit 1; }

# the token reaches curl on stdin (-H @-), never on a command line (visible to every local user in ps / /proc)
api() { printf 'Authorization: Bearer %s\n' "$tok" | curl -sS -o /dev/null -w '%{http_code}' -m 20 -H @- -H 'Accept: application/vnd.github+json' -H 'User-Agent: lookstar19-setsecret' "https://api.github.com$1"; }
install -d -m 0755 "$ETC"
if [[ $kind == github-token ]]; then
  repo=$(. "$ETC/deploy.env" 2>/dev/null; echo "${LS19_REPO:-yazicmert/LS19}")
  # the deployer lists workflow runs and artifacts, then downloads one: check the same permission (Actions: read)
  code=$(api "/repos/$repo/actions/artifacts?per_page=1") || code=000
  [[ $code == 200 ]] || { echo "token check failed: GET /repos/$repo/actions/artifacts → HTTP $code (needs Actions: Read-only on $repo)" >&2; exit 1; }
  umask 077; printf '%s\n' "$tok" > "$ETC/github-token.new"; mv -f "$ETC/github-token.new" "$ETC/github-token"
  chown root:root "$ETC/github-token"; chmod 0600 "$ETC/github-token"
  echo "saved $ETC/github-token (verified: can read $repo workflow artifacts)"
else
  code=$(api "/repos/yazicmert/LS19-data") || code=000
  [[ $code == 200 ]] || { echo "token check failed: GET /repos/yazicmert/LS19-data → HTTP $code (needs Contents: Read-only on that repository)" >&2; exit 1; }
  f="$ETC/lookstar19.env"; [[ -f $f ]] || { echo "$f missing; run bootstrap.sh first" >&2; exit 1; }
  umask 077
  grep -v '^LS19_VERI_TOKEN=' "$f" > "$f.new" || true
  printf 'LS19_VERI_TOKEN=%s\n' "$tok" >> "$f.new"
  mv -f "$f.new" "$f"; chown root:root "$f"; chmod 0600 "$f"
  echo "saved LS19_VERI_TOKEN in $f (verified: can read yazicmert/LS19-data). Apply with: sudo systemctl restart lookstar19"
fi
