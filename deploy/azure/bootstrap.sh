#!/usr/bin/env bash
# lookstar19 one-time (and repeatable) VM setup. Idempotent: run it again after `git pull` to update scripts and units.
# It never touches DNS, the Azure NSG, SSH settings, or cloudflared, and never overwrites existing secrets or env files.
#
#   cd /home/azureuser/LS19 && sudo deploy/azure/bootstrap.sh            set up / update
#   sudo deploy/azure/bootstrap.sh --check                               preflight checks only, change nothing
#
# What it does:
#   1. checks OS, CPU architecture, Node.js 22 (system-wide path), nginx, swap
#   2. installs the small tools the deploy script uses: jq, zstd, unzip, curl (apt)
#   3. creates the unprivileged service user "lookstar19" and /opt/lookstar19/{releases,shared,tmp,bin}
#   4. installs scripts to /opt/lookstar19/bin, systemd units, the nginx site, journald and sysctl drop-ins
#   5. creates /etc/lookstar19/{lookstar19.env,deploy.env} from the examples if they do not exist
#   6. enables lookstar19.service (starts once a release exists), the monitor/maintenance timers, and the deploy timer
#      once the GitHub token is in place
set -Eeuo pipefail
SRC=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
BASE=/opt/lookstar19 ETC=/etc/lookstar19 USER_NAME=lookstar19
CHECK=0; [[ ${1:-} == --check ]] && CHECK=1

ok()   { printf '  \033[32mok\033[0m    %s\n' "$*"; }
note() { printf '  \033[33mnote\033[0m  %s\n' "$*"; }
fail() { printf '  \033[31mFAIL\033[0m  %s\n' "$*"; FAILED=1; }
FAILED=0
[[ $(id -u) == 0 ]] || { echo "run as root: sudo $0" >&2; exit 1; }

echo "== preflight"
. /etc/os-release
[[ $ID == ubuntu ]] && ok "Ubuntu $VERSION_ID" || note "not Ubuntu ($ID $VERSION_ID): untested"
[[ $(uname -m) == x86_64 ]] && ok "x86_64" || fail "architecture $(uname -m): the CI artifact is built for linux-x64 (sharp binaries)"
NODE=$(command -v node || true)
if [[ -z $NODE ]]; then fail "node not found in PATH"
else
  NODE=$(readlink -f "$NODE")
  ver=$("$NODE" -v); [[ $ver == v22.* ]] && ok "node $ver at $NODE" || fail "node $ver: Node.js 22.x is required (package.json engines)"
  case $NODE in
    /home/*|/root/*) fail "node is under a home directory ($NODE, nvm?). The service user cannot use it; install Node 22 system-wide (NodeSource apt) " ;;
  esac
fi
command -v nginx >/dev/null && ok "$(nginx -v 2>&1)" || fail "nginx not installed (sudo apt-get install nginx)"
command -v systemctl >/dev/null && ok "systemd $(systemctl --version | head -1 | awk '{print $2}')" || fail "systemd missing"
swap=$(awk '/^SwapTotal/{print int($2/1024)}' /proc/meminfo); (( swap >= 1024 )) && ok "swap ${swap} MB" || note "swap ${swap} MB: at least 1-2 GB is recommended on a 1 GiB VM"
mem=$(awk '/^MemTotal/{print int($2/1024)}' /proc/meminfo); ok "memory ${mem} MB"
free_gb=$(df -Pk / | awk 'NR==2{print int($4/1048576)}'); (( free_gb >= 5 )) && ok "disk ${free_gb} GB free" || fail "only ${free_gb} GB free on /"
ss -ltnH 2>/dev/null | awk '{print $4}' | grep -qE '(^|:)3000$' && note "something already listens on :3000 (expected only if lookstar19 is running)"
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q 'Status: active'; then note "ufw is active; nothing needs opening (nginx listens on 127.0.0.1 only)"; fi
(( FAILED )) && { echo "preflight failed; nothing changed"; exit 1; }
(( CHECK )) && { echo "preflight passed (--check: nothing changed)"; exit 0; }

echo "== packages"
need=(); for p in jq zstd unzip curl; do command -v "$p" >/dev/null || need+=("$p"); done
if (( ${#need[@]} )); then
  DEBIAN_FRONTEND=noninteractive apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends "${need[@]}"
  ok "installed ${need[*]}"
else ok "jq zstd unzip curl present"; fi

echo "== user and directories"
if ! id "$USER_NAME" >/dev/null 2>&1; then
  useradd --system --user-group --home-dir /nonexistent --no-create-home --shell /usr/sbin/nologin "$USER_NAME"
  ok "created system user $USER_NAME"
else ok "user $USER_NAME exists"; fi
install -d -o root -g root -m 0755 "$BASE" "$BASE/releases" "$BASE/shared" "$BASE/shared/maintenance" "$BASE/bin"
install -d -o root -g root -m 0700 "$BASE/tmp" "$BASE/shared/state" "$BASE/shared/state/failed"
install -d -o root -g root -m 0755 "$ETC"
ok "$BASE and $ETC"

echo "== scripts"
for f in lib.sh deploy.sh rollback.sh healthcheck.sh monitor.sh setsecret.sh; do
  install -o root -g root -m "$([[ $f == lib.sh ]] && echo 0644 || echo 0755)" "$SRC/$f" "$BASE/bin/$f"
done
install -o root -g root -m 0644 "$SRC/tools/smoke.mjs" "$BASE/bin/smoke.mjs"
install -o root -g root -m 0644 "$SRC/nginx/maintenance.html" "$BASE/shared/maintenance/__ls19_maintenance.html"
ok "installed to $BASE/bin"

echo "== configuration (existing files are never overwritten)"
if [[ ! -f $ETC/lookstar19.env ]]; then install -o root -g root -m 0600 "$SRC/env.example" "$ETC/lookstar19.env"; ok "created $ETC/lookstar19.env"
else chmod 0600 "$ETC/lookstar19.env"; chown root:root "$ETC/lookstar19.env"; ok "$ETC/lookstar19.env kept"; fi
if [[ ! -f $ETC/deploy.env ]]; then install -o root -g root -m 0600 "$SRC/deploy.env.example" "$ETC/deploy.env"; ok "created $ETC/deploy.env"
else ok "$ETC/deploy.env kept"; fi

echo "== systemd"
for u in lookstar19.service lookstar19-deploy.service lookstar19-deploy.timer lookstar19-monitor.service lookstar19-monitor.timer \
         lookstar19-maintain.service lookstar19-maintain.timer; do
  install -o root -g root -m 0644 "$SRC/systemd/$u" "/etc/systemd/system/$u"
done
# node lives somewhere other than /usr/bin/node (e.g. /usr/local/bin): point ExecStart at it with a drop-in
dropin=/etc/systemd/system/lookstar19.service.d/node-path.conf
if [[ $NODE != /usr/bin/node ]]; then
  install -d -m 0755 "$(dirname "$dropin")"
  printf '[Service]\nExecStart=\nExecStart=%s --max-old-space-size=256 server.js\n' "$NODE" > "$dropin"
  ok "drop-in: ExecStart uses $NODE"
else rm -f "$dropin"; fi
install -d -m 0755 /etc/systemd/journald.conf.d
cat > /etc/systemd/journald.conf.d/lookstar19.conf <<'EOF'
# lookstar19: keep the journal small on a 64 GB disk / 1 GiB VM, and write less often
[Journal]
SystemMaxUse=300M
SystemKeepFree=2G
MaxRetentionSec=1month
SyncIntervalSec=5min
EOF
systemctl daemon-reload
systemctl restart systemd-journald
systemd-analyze verify /etc/systemd/system/lookstar19*.service /etc/systemd/system/lookstar19*.timer 2>&1 | grep -v -e 'Unknown key' -e '^$' || true
ok "units installed"

echo "== kernel memory policy"
cat > /etc/sysctl.d/60-lookstar19.conf <<'EOF'
# lookstar19 on a 1 GiB VM: prefer dropping file cache over swapping out the Node.js heap; still swap before OOM.
vm.swappiness = 10
EOF
if sysctl -q -p /etc/sysctl.d/60-lookstar19.conf 2>/dev/null; then ok "vm.swappiness=10 (remove /etc/sysctl.d/60-lookstar19.conf to revert)"
else note "could not apply vm.swappiness now; it applies at next boot"; fi

echo "== nginx"
install -o root -g root -m 0644 "$SRC/nginx/lookstar19-proxy.conf" /etc/nginx/snippets/lookstar19-proxy.conf
install -o root -g root -m 0644 "$SRC/nginx/lookstar19.conf" /etc/nginx/sites-available/lookstar19.conf
ln -sfn /etc/nginx/sites-available/lookstar19.conf /etc/nginx/sites-enabled/lookstar19.conf
# Ubuntu's stock default site listens on 0.0.0.0:80; with the tunnel nothing should listen publicly. Only the symlink is
# removed (the file stays in sites-available; restore with: ln -s ../sites-available/default /etc/nginx/sites-enabled/).
if [[ -L /etc/nginx/sites-enabled/default && $(readlink -f /etc/nginx/sites-enabled/default) == /etc/nginx/sites-available/default ]]; then
  rm /etc/nginx/sites-enabled/default; ok "disabled stock default site (port 80)"
fi
if nginx -t 2>/tmp/lookstar19-nginx-test.log; then
  # restart, not reload: nginx rejects a reload that changes a limit zone's key (it logs [emerg] and keeps the old config
  # while `systemctl reload` still reports success). A restart takes well under a second.
  systemctl enable --quiet nginx; systemctl restart nginx
  systemctl is-active --quiet nginx && ok "nginx config valid and restarted (listening on 127.0.0.1:8080 only)" || fail "nginx did not start: journalctl -u nginx -n 50"
else
  cat /tmp/lookstar19-nginx-test.log; fail "nginx -t failed; the previous configuration is still running"
fi

echo "== services"
systemctl enable --quiet lookstar19.service
if [[ -L $BASE/current ]]; then systemctl restart lookstar19.service; ok "lookstar19.service restarted on $(basename "$(readlink -f "$BASE/current")")"
else note "no release yet: lookstar19.service is enabled and starts with the first deploy"; fi
systemctl enable --quiet --now lookstar19-monitor.timer lookstar19-maintain.timer
ok "monitor (15 min) and maintenance (daily) timers enabled"
if [[ -s $ETC/github-token ]]; then
  systemctl enable --quiet --now lookstar19-deploy.timer; ok "deploy timer enabled (polls GitHub every 5 minutes)"
else
  note "deploy timer NOT enabled yet: store the GitHub token first, then:"
  note "  sudo $BASE/bin/setsecret.sh github-token && sudo systemctl enable --now lookstar19-deploy.timer"
fi
grep -q '^LS19_VERI_TOKEN=.\+' "$ETC/lookstar19.env" || note "LS19_VERI_TOKEN is empty: sudo $BASE/bin/setsecret.sh veri-token"

(( FAILED )) && { echo "bootstrap finished with errors"; exit 1; }
echo "bootstrap complete. Next: sudo systemctl start lookstar19-deploy.service && journalctl -u lookstar19-deploy -f"
