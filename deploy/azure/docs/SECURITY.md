# Security, secrets and permissions

## Summary of credentials

| Credential | Where it lives | Used by | Scope (least privilege) | Required? |
|---|---|---|---|---|
| `GITHUB_TOKEN` (automatic) | GitHub Actions | `azure-launch.yml` | `permissions: contents: read` (set in the workflow) | automatic |
| `LS19_VERI_TOKEN` **repository secret** (already exists, used by `site-veri.yml`) | GitHub → Settings → Secrets → Actions | `azure-launch.yml` build + CI smoke test | fine-grained PAT, only `yazicmert/LS19-data`, Contents: Read-only | optional for the build (see below) |
| `NEXT_PUBLIC_LS19_URL` **repository variable** | GitHub → Settings → Variables → Actions | build (compiled into the client) | not a secret | optional (default `https://ls19.lookstar19.org`) |
| **VM deploy token** | VM: `/etc/lookstar19/github-token` (root 0600) | `deploy.sh` (timer) | fine-grained PAT, only `yazicmert/LS19`, **Actions: Read-only** (Metadata: Read-only is added automatically) | **required** |
| **VM data token** `LS19_VERI_TOKEN` | VM: `/etc/lookstar19/lookstar19.env` (root 0600, read by systemd, passed to the app) | Next.js at runtime | fine-grained PAT, only `yazicmert/LS19-data`, **Contents: Read-only** | **required** for live satellite data |
| Cloudflare tunnel token | VM: inside the `cloudflared` service unit (installed by `cloudflared service install`) | cloudflared | one tunnel | required for public traffic |

No SSH key, Azure credential, publish profile or VM address is stored in GitHub. GitHub never connects to the VM.
**No new GitHub secret is needed** for this deployment.

### Why the default `GITHUB_TOKEN` is not enough

- `LS19-data` is a separate private repository; the workflow's `GITHUB_TOKEN` cannot read it. The existing
  `LS19_VERI_TOKEN` secret is the credential for it (unchanged).
- The VM is outside GitHub Actions and has no `GITHUB_TOKEN`. To list workflow runs and download artifacts of
  `yazicmert/LS19` (private or not, artifact downloads always need authentication) it needs its own token with
  **Actions: Read**. It does not need Contents (it never reads code), and it has no write permission of any kind.

### Build time vs. runtime for `LS19_VERI_TOKEN`

| Phase | What reads LS19-data | Without the token |
|---|---|---|
| **Build** (`npm run build` in `azure-launch.yml`) | nothing in `next build` itself; the CI smoke test exercises `/api/sat` and satellite pages | build succeeds; the smoke test runs with `--no-sat` and skips those checks |
| **Weekly data refresh** (`site-veri.yml`, unchanged) | `site/scripts/uydular.mjs` (active-satellite counts written into `site/data/*.json`) | falls back to the previous week's counts |
| **Runtime on the VM** | `lib/satcat-live.js` (`/api/sat`, `/[lang]/sat/[norad]`, satellite catalogue; cached 1 h in memory) and `lib/launch-objects.js` (objects deployed by a launch, on `/[lang]/launches/[id]`) | those parts show no live orbital data or error states; the rest of the site works |

So the token **must** be on the VM; in GitHub it is only an optional improvement (already present).

## Creating the tokens (exact steps)

### 1. VM deploy token (`yazicmert/LS19`, Actions: Read-only)

1. GitHub → avatar → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** →
   **Generate new token**.
2. Token name: `lookstar19-vm-deploy`. Expiration: 90 days or more (set a calendar reminder; see rotation below).
3. Resource owner: `yazicmert`. Repository access: **Only select repositories** → `yazicmert/LS19`.
4. Permissions → Repository permissions → **Actions: Read-only**. Leave everything else at *No access*
   (Metadata: Read-only is forced on by GitHub).
5. Generate, copy the value, and on the VM:

```bash
sudo /opt/lookstar19/bin/setsecret.sh github-token
```

The script reads the value without echoing it, checks the format, calls
`GET /repos/yazicmert/LS19/actions/artifacts?per_page=1` with it, and only writes `/etc/lookstar19/github-token` (root,
0600) if GitHub accepts it.

### 2. VM data token (`yazicmert/LS19-data`, Contents: Read-only)

You may reuse the token you already have in the `LS19_VERI_TOKEN` repository secret if it has exactly this scope, or
create a separate one (recommended, so the VM and GitHub can be rotated independently):

1. Same page → **Generate new token**. Name `lookstar19-vm-data`.
2. Repository access: **Only select repositories** → `yazicmert/LS19-data`.
3. Repository permissions → **Contents: Read-only**. Nothing else.
4. On the VM:

```bash
sudo /opt/lookstar19/bin/setsecret.sh veri-token
```

It checks access to `GET /repos/yazicmert/LS19-data`, writes `LS19_VERI_TOKEN=` into `/etc/lookstar19/lookstar19.env`
(root 0600). Apply it with `sudo systemctl restart lookstar19`.

### 3. If the organisation requires approval for fine-grained tokens

Approve them under the owner's *Settings → Personal access tokens → Pending requests*. Until approved, the API answers
404/403 and `setsecret.sh` refuses to store the token.

### Rotation

Create the new token, run the same `setsecret.sh` command (it overwrites), confirm with
`sudo /opt/lookstar19/bin/deploy.sh --status` and `sudo /opt/lookstar19/bin/healthcheck.sh`, then delete the old token
on GitHub. An expired deploy token only stops new deploys (the site keeps running); `monitor.sh` reports the failed
deploy service. An expired data token makes live satellite data fail (`monitor.sh` warns about `/api/sat`).

## How the VM protects what it deploys

The VM only installs a release that passes every check, in this order (`deploy.sh`):

1. The run is from `azure-launch.yml`, branch `main`, event `push` or `workflow_dispatch`, conclusion `success`, and
   both the run's repository and head repository are `yazicmert/LS19`. Fork PRs and other branches never qualify.
2. Artifact name is `lookstar19-site-<head_sha>`, not expired, below the size limit, and there is enough disk.
3. Download over HTTPS with the token; the token is **not** forwarded on the redirect to blob storage (curl drops the
   `Authorization` header on cross-host redirects; verified in tests).
4. SHA-256 of the zip equals the `digest` GitHub recorded at upload time.
5. The zip contains exactly the three expected files.
6. The archive matches its `.sha256` file.
7. `RELEASE.json` names the same commit, repository and run id as the API.
8. The archive listing has no symlinks, hard links, devices, FIFOs, absolute paths or `..` components.
9. Extraction into a fresh `releases/.incoming-<sha>`, then structural validation (server entry, manifests, static
   chunks, models, Next runtime, no `.env*` file), and the `RELEASE.json` inside the tree is byte-identical to the
   outer one.
10. Ownership: everything `root:root`, read-only for the app user; only `.next/cache`, `.next/server/route-cache` and the
    prerender directories under `.next/server/app` (which ISR rewrites) are owned by `lookstar19`.

What this protects against: a corrupted or truncated download, a swapped artifact, path-traversal archives, an
artifact from a fork/PR build, accidental secrets in the bundle, and a compromised app process modifying its own code.
What it does not protect against: someone who can push to `main` or edit the workflow on `main`. Protect `main` with a
branch ruleset (require PRs / status checks) if other people get write access.

## Runtime hardening

- `lookstar19.service` runs as the system user `lookstar19` (no shell, no home, no sudo), binds `127.0.0.1:3000`,
  `NoNewPrivileges`, empty capability set, `ProtectSystem=strict` (whole filesystem read-only except
  `/opt/lookstar19/releases`, where file ownership limits writes to the cache dirs), `ProtectHome`, `PrivateTmp`,
  `PrivateDevices`, kernel/cgroup/clock/hostname protection, `RestrictNamespaces`, `RestrictSUIDSGID`,
  `SystemCallFilter=@system-service`, address families limited to IPv4/IPv6/Unix/Netlink, `UMask=0027`.
  `MemoryDenyWriteExecute` is deliberately **not** set: V8's JIT needs writable+executable memory.
- The env file is root-only; systemd reads it and passes the values to the process, so the app user cannot read the file
  itself. (The process can see its own environment; that is unavoidable for any runtime secret.)
- nginx listens only on `127.0.0.1:8080`; unknown `Host` headers get `444` (connection closed). Real client IPs come from
  `CF-Connecting-IP`, trusted only from the local cloudflared connection. Per-IP rate and connection limits apply to
  tunnel traffic.
- The deploy service runs as root (it must restart a unit and set file ownership) but with `ProtectSystem=strict`, write
  access only to `/opt/lookstar19`, low CPU/IO priority, and it executes nothing from the downloaded release; it only
  copies, verifies and extracts it.
- journald is capped at 300 MB and the app never logs tokens (the scripts never print them either).

## Network

- NSG: keep only **SSH (22) from your admin IP**. Do **not** add 80/443: the tunnel is outbound-only. If 80/443 rules
  exist from earlier experiments, remove them after the tunnel works.
- Outbound HTTPS is needed to: `api.github.com`, the artifact blob host (`*.blob.core.windows.net`, also
  `productionresultssa*.blob.core.windows.net`), `raw.githubusercontent.com` (LS19-data), `ll.thespacedevs.com` (LL2),
  `ssd-api.jpl.nasa.gov` (JPL), Cloudflare (`*.argotunnel.com`, `*.cloudflare.com`), Ubuntu mirrors.
- `ufw` is optional; if you enable it, allow `OpenSSH` first (`sudo ufw allow OpenSSH`) and nothing else inbound.

## Things this deployment deliberately does not do

- No self-hosted GitHub runner on the VM (it would need ~1 GiB itself and gives GitHub code execution on the VM).
- No SSH from GitHub Actions (no private key in GitHub, no need to open SSH beyond your IP).
- No Azure service principal, publish profile, Key Vault, Load Balancer, Application Gateway or public IP for the web.
- No secrets in the repository, the artifact, or `NEXT_PUBLIC_*` variables.
