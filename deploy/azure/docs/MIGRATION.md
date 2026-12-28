# Vercel → Azure migration checklist

Vercel stays live and authoritative for `lookstar19.org` until every box below is ticked. Nothing in this repository
changes DNS; the cutover is a manual Cloudflare step you do at the end.

## Phase 1: build pipeline (GitHub)

- [ ] This branch is merged into `main` (the workflow only runs from `main`; `workflow_dispatch` needs the file on the
      default branch).
- [ ] Actions → **Azure launch (lookstar19 build)** → green run. The summary shows the release size and the smoke-test
      result; the artifact `lookstar19-site-<sha>` is listed.
- [ ] Vercel still builds and serves `main` as before (the Azure-specific config is only active with `LS19_STANDALONE=1`,
      which Vercel never sets).
- [ ] The existing workflows (`denetim`, `site-veri`, `varliklar`, `modeller`, `gecmis`, `gezegen-varliklari`) are
      unchanged and still green.

## Phase 2: VM (SSH)

- [ ] `sudo deploy/azure/bootstrap.sh --check` prints no `FAIL`.
- [ ] `sudo deploy/azure/bootstrap.sh` finishes with `bootstrap complete`.
- [ ] Both tokens stored (`setsecret.sh github-token`, `setsecret.sh veri-token`), see `SECURITY.md`.
- [ ] `sudo systemctl enable --now lookstar19-deploy.timer` and a first manual run:
      `sudo systemctl start lookstar19-deploy.service` → journal ends with `deploy of <sha> succeeded`.
- [ ] `sudo /opt/lookstar19/bin/healthcheck.sh --nginx` → `HEALTHY`.
- [ ] `node /opt/lookstar19/bin/smoke.mjs --base http://127.0.0.1:8080 --host lookstar19.org --sample 100 --concurrency 2`
      → all fixed checks pass, 0 × 5xx in the sample.
- [ ] `sudo /opt/lookstar19/bin/monitor.sh` → `OK`, memory figures in line with `RESOURCES.md`; write them down.
- [ ] `sudo reboot`, wait 3 minutes, reconnect: `healthcheck.sh --nginx` is healthy again without intervention.

## Phase 3: Cloudflare test hostname (no production impact)

- [ ] Tunnel created and connector **HEALTHY** (`cloudflare/README.md` steps 1–2).
- [ ] Test hostname (e.g. `azure-test.lookstar19.org`) → `http://127.0.0.1:8080` works in a browser
      (`cloudflare/README.md` step 3). It answers with `X-Robots-Tag: noindex, nofollow`, so search engines ignore it.
- [ ] Cache rules and zone settings applied (steps 4–5).

Functional checks on the test hostname, in a normal browser with DevTools open (Console and Network):

| Area | Pages | Expect |
|---|---|---|
| Languages | `/`, `/en`, `/tr` | `/` → `/en`; both render; language switch works |
| Launches | `/en/launches`, one launch detail, `/tr/launches` | upcoming list from LL2; detail page renders; deployed objects shown where available |
| Dynamic routes | `/en/sat/25544`, `/tr/sb/433`, `/en/missions/1958-eta` | 200, data present |
| Catalogues | `/en/satellites`, `/en/asteroids`, `/en/missions`, `/tr/rockets` | lists, filters and search work |
| 3D models | `/en/asteroids/bennu`, `/en/satellites/59588`, a planet page | canvas renders, GLB 200 in Network, no console errors |
| Model decoder | same pages | models appear, no CSP error (plain JavaScript decoder, no WebAssembly) |
| APIs | `/api/missions?find=apollo`, `/api/sb?find=apo`, `/api/sat?…` | JSON 200 |
| SEO | `/robots.txt`, `/sitemap.xml` | the robots file points to `https://lookstar19.org/sitemap.xml` |
| Headers | any page | CSP, `X-Frame-Options`, `Referrer-Policy`, etc. as on Vercel |
| ISR | a launch page twice, > 30 min apart | content refreshes (journal shows no errors) |

Compare with Vercel side by side: `https://lookstar19.org/...` vs `https://azure-test.lookstar19.org/...`.

- [ ] Rate limiting does not affect normal browsing (no 429 in the Network tab while clicking through quickly).
- [ ] A deploy during browsing shows the maintenance page for a few seconds at most, then recovers by itself.
- [ ] A rollback was rehearsed once (`rollback.sh`, then `deploy.sh --unhold`), see `ROLLBACK.md`.

## Phase 4: cutover

- [ ] Note down the current DNS records for `lookstar19.org` and `www` (screenshot) for the DNS rollback.
- [ ] Pick a quiet hour. `cloudflare/README.md` step 6: add `lookstar19.org` (and `www`) as public hostnames of the
      tunnel; Cloudflare replaces the Vercel records with tunnel CNAMEs.
- [ ] `curl -sI https://lookstar19.org/en` → no `x-vercel-*` headers; `cf-ray` present; 200.
- [ ] `curl -sI https://www.lookstar19.org/en` → 301 to `https://lookstar19.org/en`.
- [ ] `sudo /opt/lookstar19/bin/healthcheck.sh --url https://lookstar19.org` → healthy.
- [ ] Watch `journalctl -u lookstar19 -f` and `monitor.sh` for an hour; check again the next day (steal time, swap,
      `NRestarts`).

## Phase 5: after a stable week

- [ ] Optionally enable HSTS in Cloudflare (`cloudflare/README.md`, zone settings).
- [ ] Decide what to do with the Vercel project: keep it as a warm fallback (free, still builds on push), or disconnect
      the Git integration. Do not delete it until you are sure you do not need the DNS rollback path.
- [ ] Delete the test hostname from the tunnel if no longer needed.
- [ ] Set a reminder to rotate the two VM tokens before they expire.

## What changes for day-to-day work

- Merging to `main` still deploys automatically; it now reaches the VM within ~5 minutes of the workflow finishing
  (polling interval) instead of Vercel's build.
- Preview deployments for PRs remain on Vercel (if you keep the project); Azure only runs `main`.
- Weekly data PRs (`site-veri.yml`) work as before; merging them triggers a normal Azure build and deploy.
