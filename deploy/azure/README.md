# lookstar19.org on the Azure VM

Production deployment of the **site** (`site/`, Next.js 16) to the existing Azure for Students VM `lookstar19org`
(Standard_B2ats_v2, 2 vCPU, 1 GiB RAM, Ubuntu 24.04, Spain Central). The simulator (`web/`, `ls19.lookstar19.org`) is
**not** part of this; it stays where it is.

```
GitHub push to main ─▶ GitHub Actions (ubuntu-24.04, x86-64)                   Azure VM (no inbound web ports)
                       npm ci → site tests → models (sha256)                   ┌───────────────────────────────────────────┐
                       → next build (standalone) → package                     │ lookstar19-deploy.timer (every 5 min)       │
                       → boot + smoke test → artifact (7 days)  ◀──HTTPS pull──│  deploy.sh: verify → extract → switch →    │
                                                                               │  restart → health check → (auto rollback)  │
                                                                               │                                             │
 browser ─HTTPS─▶ Cloudflare edge (TLS, static cache) ◀──outbound tunnel───────│ cloudflared → nginx 127.0.0.1:8080          │
                                                                               │   static assets from disk, rest proxied →   │
                                                                               │ lookstar19.service: node server.js :3000    │
                                                                               └───────────────────────────────────────────┘
```

- **Builds never run on the VM.** GitHub-hosted runners build, test and package; the VM downloads a verified archive.
- **Nothing listens publicly.** Next.js listens on `127.0.0.1:3000`, nginx on `127.0.0.1:8080`, and Cloudflare reaches
  nginx through an outbound tunnel. The NSG keeps only SSH from your IP. GitHub never connects to the VM.
- **Vercel keeps working unchanged** until you switch DNS. The Azure build is opt-in (`LS19_STANDALONE=1`).

## Files

| Path | What it is |
|---|---|
| `../../.github/workflows/azure-launch.yml` | CI: build, test, package, smoke-test, upload artifact `lookstar19-site-<sha>` |
| `ci/package.sh` | CI: turns `.next/standalone` + `.next/static` + `public/` into `lookstar19-site-<sha>.tar.zst` + SHA-256 + `RELEASE.json` |
| `bootstrap.sh` | VM: one-time (repeatable) setup: user, directories, scripts, units, nginx, journald, sysctl |
| `deploy.sh` | VM: pull-based deployer (timer), also manual deploys, hold/unhold, status |
| `rollback.sh` | VM: switch back to an earlier release on disk |
| `healthcheck.sh` | VM: service + release + pages + API (+ nginx, + public URL) |
| `monitor.sh` | VM: memory, swap, CPU/steal, disk, process, HTTP, API, version, recent errors; daily cache trim |
| `setsecret.sh` | VM: store a token without it touching shell history; verifies it against GitHub |
| `lib.sh` | shared shell functions |
| `systemd/` | `lookstar19.service`, `lookstar19-deploy.{service,timer}`, `lookstar19-monitor.{service,timer}`, `lookstar19-maintain.{service,timer}` |
| `nginx/` | site config, proxy snippet, maintenance page |
| `cloudflare/README.md` | tunnel creation, cache rules, zone settings, DNS cutover and DNS rollback |
| `env.example`, `deploy.env.example` | templates for `/etc/lookstar19/lookstar19.env` (runtime) and `/etc/lookstar19/deploy.env` |
| `tools/smoke.mjs` | smoke/load test: fixed checks + sitemap sample (used in CI and on the VM) |
| `docs/SECURITY.md` | secrets, tokens, permissions, threat model |
| `docs/ROLLBACK.md` | rollback procedures (release, hold, DNS) |
| `docs/RESOURCES.md` | measured and estimated memory, CPU, disk, bandwidth |
| `docs/MIGRATION.md` | Vercel → Azure checklist and validation |
| `docs/AUDIT.md` | repository audit: runtime behaviour, credentials, Vercel-specific parts, design decisions |

VM layout after bootstrap:

```
/opt/lookstar19/
  releases/<sha>/            one directory per commit (root-owned; only the ISR cache dirs are writable by the app)
  current  -> releases/<sha> the live release (atomic symlink switch)
  previous -> releases/<sha> the one before (rollback target; nginx also serves its old /_next/static chunks)
  shared/state/              deployed.json, pending.json, history.log, HOLD, failed/<sha>, deploy.lock
  shared/maintenance/        page nginx shows while Next.js restarts
  bin/                       installed copies of the scripts above
  tmp/                       download staging (same filesystem as releases/, cleaned automatically)
/etc/lookstar19/
  lookstar19.env             runtime env (LS19_VERI_TOKEN), root 0600
  deploy.env                 deploy settings, root 0600
  github-token               token used to read runs and download artifacts, root 0600
```

## One-time setup

### A. GitHub (in the browser)

1. Merge this branch into `main`. A `workflow_dispatch` button only appears once the workflow file is on the default
   branch, and the VM deploys only builds from `main`.
2. Nothing new is required in repository secrets. The existing `LS19_VERI_TOKEN` secret (used by `site-veri.yml`) is
   reused, optionally, for live data at build time. Details: `docs/SECURITY.md`.
3. Create the **deploy token** for the VM (fine-grained PAT, *Only select repositories* → `yazicmert/LS19`,
   *Repository permissions → Actions: Read-only*; nothing else). Steps: `docs/SECURITY.md`.
4. Create (or reuse) the **data token** for the VM (fine-grained PAT, `yazicmert/LS19-data` only,
   *Contents: Read-only*).
5. Actions → **Azure launch (lookstar19 build)**. Pull requests already run it as validation (no artifact). The merge
   push to `main` builds the deployable artifact, or press **Run workflow** on `main`. Wait for a green run on `main`.

### B. On the VM (SSH as azureuser)

```bash
cd /home/azureuser/LS19
git fetch origin main
git checkout main
git pull --ff-only origin main
```

```bash
sudo deploy/azure/bootstrap.sh --check
```

```bash
sudo deploy/azure/bootstrap.sh
```

```bash
sudo /opt/lookstar19/bin/setsecret.sh github-token
```

```bash
sudo /opt/lookstar19/bin/setsecret.sh veri-token
```

```bash
sudo systemctl enable --now lookstar19-deploy.timer
```

```bash
sudo systemctl start lookstar19-deploy.service
```

```bash
journalctl -u lookstar19-deploy -n 60 --no-pager
```

```bash
sudo /opt/lookstar19/bin/healthcheck.sh --nginx
```

```bash
sudo /opt/lookstar19/bin/monitor.sh
```

```bash
node /opt/lookstar19/bin/smoke.mjs --base http://127.0.0.1:8080 --host lookstar19.org --sample 100 --concurrency 2
```

Expected: the deploy log ends with `deploy of <sha> succeeded`, the health check prints `HEALTHY`, and the smoke test
reports all fixed checks passed and no 5xx.

To look at the site from your own computer before any DNS change, open an SSH tunnel and browse `http://localhost:8080/en`:

```bash
ssh -L 8080:127.0.0.1:8080 azureuser@<VM-public-IP>
```

The CSP's `upgrade-insecure-requests` makes the browser request sub-resources over https, so through a plain-http SSH
tunnel some assets may fail in the browser; use the Cloudflare test hostname for a full visual check.

### C. Cloudflare Tunnel

Follow `cloudflare/README.md`: steps 1–5 (tunnel, test hostname, cache rules, zone settings). DNS cutover (step 6)
happens only after `docs/MIGRATION.md` is complete.

## Day-to-day

| Task | Command |
|---|---|
| What is live? | `sudo /opt/lookstar19/bin/deploy.sh --status` |
| Deploy now instead of waiting ≤5 min | `sudo systemctl start lookstar19-deploy.service` |
| Watch a deploy | `journalctl -u lookstar19-deploy -f` |
| App logs | `journalctl -u lookstar19 -f` (errors in the last hour: `journalctl -u lookstar19 --since -1h -p warning`) |
| Health | `sudo /opt/lookstar19/bin/healthcheck.sh --nginx` |
| Resources | `sudo /opt/lookstar19/bin/monitor.sh` · history: `journalctl -t lookstar19-monitor --since today` |
| Pause / resume automatic deploys | `sudo /opt/lookstar19/bin/deploy.sh --hold "reason"` · `--unhold` |
| Roll back | `sudo /opt/lookstar19/bin/rollback.sh` (see `docs/ROLLBACK.md`) |
| Deploy a specific commit | `sudo /opt/lookstar19/bin/deploy.sh --sha <40-char sha>` (pins: holds automatic deploys) |
| Retry a build marked failed | `sudo /opt/lookstar19/bin/deploy.sh --sha <sha> --force` |
| Restart the app | `sudo systemctl restart lookstar19` |
| Update scripts/units/nginx after `git pull` | `sudo deploy/azure/bootstrap.sh` (never overwrites `/etc/lookstar19/*`) |

### What a deploy does

1. Asks the GitHub API for the newest successful `azure-launch.yml` run on `main` whose event is `push` or
   `workflow_dispatch` and whose head repository is `yazicmert/LS19` (pull-request and fork runs are never deployable).
2. Skips if that commit is live, was marked failed, is older than the deployed run, or deploys are on hold.
3. Downloads the artifact (the API redirects to short-lived blob storage; the token is not forwarded there), checks
   GitHub's artifact digest, the exact file list, the archive's SHA-256, and that `RELEASE.json` names this commit,
   this repository and this run.
4. Rejects archives with links, device files, absolute or `..` paths; extracts into `releases/.incoming-<sha>`; checks
   the release structure (server, manifests, static chunks, models, Next.js runtime, no `.env`); sets ownership so only
   the ISR cache directories are writable by the app; renames it to `releases/<sha>`.
5. Switches `current` atomically (rename of a symlink), restarts `lookstar19.service`, and waits up to 120 s for: the
   process running from the new release directory, `/en` and `/tr` rendering, `/api/missions` answering, `/robots.txt`.
6. On failure: marks the commit failed, switches back, restarts, re-checks, and exits non-zero (visible in the journal and
   to `monitor.sh`). On success: records the deploy and keeps 3 releases on disk (live, previous, one more).

**Downtime:** the VM cannot safely run two Next.js processes (two ~300–390 MB processes do not fit in 836 MiB alongside
the OS), so a deploy restarts the single process. During the restart (measured 2–3 s in the test environment; expect a
few seconds on the B-series CPU) nginx answers **503 with `Retry-After`** and a self-refreshing page; static assets keep
being served from disk and Cloudflare's cache. This is a short, controlled outage per deploy, not zero-downtime.

## Notes

- `NEXT_PUBLIC_*` variables are compiled into the build: set `NEXT_PUBLIC_LS19_URL` as a GitHub Actions **variable** if
  it ever needs to differ from `https://ls19.lookstar19.org`, not on the VM.
- Data freshness is unchanged from Vercel: weekly data refreshes still arrive as PRs (`site-veri.yml`) and reach the VM
  when merged; live data (Launch Library 2, JPL, the CelesTrak mirror) is fetched at runtime with the same ISR intervals.
- The ISR cache lives inside each release directory, so a new release starts with a fresh cache, as each Vercel
  deployment does. The daily maintenance timer trims it above 2 GB (configurable).
