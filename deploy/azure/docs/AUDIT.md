# Repository audit and design decisions

Scope: `site/` (lookstar19.org). The simulator (`web/`, root `api/`, `ls19.lookstar19.org`) was read only to understand
shared files; nothing of it is deployed or changed here.

## 1. What the site needs at runtime

| Concern | Finding | Consequence for Azure |
|---|---|---|
| Rendering | App Router; mostly SSG via `generateStaticParams`, ISR on `[lang]` (1800 s), launches (1800 s), satellites (21600 s), asteroids and `sb/[des]` (86400 s); a few dynamic routes | needs the Node server (not a static export) and a writable ISR cache |
| API routes | `/api/missions`, `/api/sb`, `/api/sat`, `/search.json`; public JSON with `s-maxage` headers | served by Next; Cloudflare may cache `/api/*` by origin headers (`cloudflare/README.md`) |
| Runtime filesystem reads in app code | none: data JSON under `site/data/` is imported (bundled at build); fonts come from `next/font` at build | standalone output contains everything; no shared data directory needed |
| Writes by Next 16 at runtime | `.next/server/route-cache` (ISR route cache), `.next/server/app/**` (revalidated prerenders), `.next/cache` (fetch cache, images) | only these are writable by the service user (`prepare_release_perms` in `lib.sh`); found by running the server read-only and watching for `EACCES` |
| 3D models | `public/models/**` (GLB, ~51 MB) downloaded at build from GitHub Releases with SHA-256 checks (`varliklar.json`, `tools/varliklar.mjs`); `web/models/lander.glb` copied | built in CI, shipped in the release, served by nginx from disk with `model/gltf-binary` |
| WASM | meshopt decoder via dynamic import of `three/addons/libs/meshopt_decoder.module.js` (inlined WASM); CSP has `'wasm-unsafe-eval'` | nothing to configure; smoke test follows JS chunks to confirm the WASM chunk is served; browser test confirmed instantiation |
| Images | `next/image` not used; `sharp` present as an optional Next dependency | glibc `sharp` kept; musl and wasm variants excluded from the trace (−28 MB) |
| i18n | `/[lang]` segment (`en`, `tr`), `/` → `/en` redirect in `next.config.mjs` | unchanged; verified both languages and the redirect |
| Security headers | CSP and others set in `next.config.mjs` `headers()` | passed through by nginx unchanged; nginx adds only `X-Robots-Tag` on non-canonical hosts |
| Telemetry | Next telemetry | disabled in CI and the service (`NEXT_TELEMETRY_DISABLED=1`) |

## 2. External data sources

| Source | Used by | When | Credentials | Notes on the VM |
|---|---|---|---|---|
| CelesTrak GP mirror in private `yazicmert/LS19-data` (`raw.githubusercontent.com`) | `lib/satcat-live.js` (1 h in-memory cache), `lib/launch-objects.js` (per launch render), `scripts/uydular.mjs` (weekly) | runtime + weekly workflow | `LS19_VERI_TOKEN` (Contents: Read on LS19-data) | **required on the VM**; ~7 MB per fetch |
| CelesTrak directly | not used at runtime (the code comments note cloud IPs get blocked) | — | — | confirmed: CelesTrak refused requests from the test environment's cloud IP, so the mirror design is necessary on Azure too |
| Launch Library 2 (`ll.thespacedevs.com`) | launches pages | runtime, ISR 1800 s | none (free tier: 15 req/h per IP) | the VM has one IP for all requests (Vercel spread requests over many); see limitations |
| JPL SBDB (`ssd-api.jpl.nasa.gov`) | `/api/sb`, `/[lang]/sb/[des]` | runtime | none | verified working (e.g. `group=neo` returned 43,490 objects) |
| GCAT (planet4589.org) | `scripts/uydular.mjs` | weekly workflow only | none | not used on the VM |
| GitHub Releases (model assets) | `tools/varliklar.mjs` | build | none (public) | CI only |
| Vercel Blob | root `api/` (simulator) only | — | — | **not used by `site/`**; nothing to migrate |

## 3. Vercel-specific behaviour

| Item | Finding | Action |
|---|---|---|
| `site/vercel.json` | framework, install/build commands, `ignoreCommand`, disables deploys of the `data` branch | left unchanged; irrelevant to Azure |
| `VERCEL_ENV` in `app/robots.js` | disallows crawling on preview deployments | on Azure `VERCEL_ENV` is unset → production robots (correct). Non-canonical hosts (the tunnel test hostname) get `X-Robots-Tag: noindex, nofollow` from nginx instead |
| Vercel CDN caching of `s-maxage` responses | Vercel's edge honoured the API routes' `s-maxage` | reproduced with an opt-in Cloudflare cache rule for `/api/*`; static assets cached by rule 1 |
| Vercel image optimisation | not used | — |
| Vercel cron / edge functions / middleware | none in `site/` | — |
| Env vars on Vercel | `LS19_VERI_TOKEN` (runtime); `NEXT_PUBLIC_LS19_URL` optional | runtime token goes to `/etc/lookstar19/lookstar19.env`; `NEXT_PUBLIC_*` comes from GitHub variables at build |
| Preview deployments per PR | Vercel feature | stay on Vercel; Azure deploys `main` only |
| Scheduled workflows (`site-veri.yml` weekly, `varliklar.yml`, `modeller.yml`, `gecmis.yml`, `gezegen-varliklari.yml`) | open data/asset PRs; do not deploy | unchanged; merging their PRs triggers an Azure build like any push |

## 4. `output: 'standalone'` evaluation

Tested by building both ways and running the standalone server as a non-root user from a read-only release.

- **Kept working:** all API routes, ISR (verified writes to the route cache after revalidation), dynamic rendering,
  redirects, headers, GLB models, WASM, i18n, live JPL calls, satellite data from the mirror.
- **Size:** release 173 MB (standalone server 107 MB after excluding unused sharp variants, plus static chunks and
  `public/`) vs. 486 MB of `node_modules` + 244 MB `.next` for a classic `next start`. Compressed artifact 63–66 MB.
- **Memory:** the standalone server is the same Next server; no difference in RSS was expected or seen.
- **Gated:** enabled only when `LS19_STANDALONE=1` (set in `azure-launch.yml`). Without it, `next.config.mjs` yields the
  same config keys as before, so Vercel builds are unaffected; verified by building without the variable (no
  `.next/standalone` produced) and by `web/test/test_site.js`.
- `compress: false` in standalone mode: nginx does gzip, so Node does not spend CPU compressing.
- `cacheMaxMemorySize` set from `LS19_CACHE_MEM_MB` (16 MB in CI): Next's in-memory ISR cache defaults to 50 MB on top
  of the on-disk cache; on a 1 GiB machine the disk copy is enough.

## 5. Design decisions and reasons

| Decision | Why | Alternatives rejected |
|---|---|---|
| Build on GitHub-hosted runners, ship an artifact | `next build` + `npm ci` do not fit beside the live site in 836 MiB; runners are free for this use | building on the VM (explicitly forbidden, would OOM); self-hosted runner (RAM, and gives GitHub code execution on the VM) |
| **Pull** from the VM (systemd timer polling the GitHub API) | no inbound access needed, no SSH key in GitHub, SSH stays restricted to the admin IP, works behind NAT/tunnel | push over SSH from Actions (needs SSH open to GitHub's IP ranges + a private key secret); webhooks (need an inbound endpoint) |
| Artifact (7 days) rather than GitHub Release assets | private, automatically expiring, digest recorded by GitHub, no release clutter | releases (public in a public repo, permanent); a container registry (needs Docker on a 1 GiB VM) |
| Verification chain (digest → file list → SHA-256 → RELEASE.json → listing → structure) | defends against corruption, artifact mix-ups, fork builds, path traversal, secrets in the bundle | trusting the HTTPS download alone |
| Versioned releases + atomic symlink + auto-rollback | instant switch and rollback; a failed release never stays live | in-place `git pull && build` (slow, unsafe, needs build tools) |
| Single Node process, restart on deploy (**not** zero-downtime) | two processes (~340–390 MB each under load) do not fit; honest about the few seconds of 503 per deploy | blue/green on two ports (memory), socket activation hand-over (Next does not support it) |
| Maintenance page (503 + `Retry-After`) and static assets from disk during restart | visitors and crawlers see a controlled, retryable answer; open pages keep loading chunks | raw 502 |
| nginx in front of Node, on 127.0.0.1 | static files without Node, gzip, real client IP, rate limits, maintenance page, `www` redirect, host filtering; nginx is already installed | cloudflared → Node directly (no static offload, no maintenance page, no limits) |
| Cloudflare Tunnel | no inbound ports, free TLS, CDN, hides the VM IP | public IP + certbot (opens 80/443), Azure LB / App Gateway (paid, forbidden) |
| `--max-old-space-size=256`, `MemoryHigh=450M`, `MemoryMax=650M` | from measurements (`RESOURCES.md`): 128/192 crashed, 224+ passed; limits sit above the measured peak | untested limits (forbidden); V8 default (ignores cgroups) |
| `Restart=always` with `RestartSteps`/`RestartMaxDelaySec` and `StartLimitBurst=5/600s` | recovers from crashes without a tight restart loop | `Restart=on-failure` with fixed 1 s delay |
| No database, Redis, Docker, Kubernetes | the site has no state beyond the ISR cache | — |
| HOLD file, failed markers, run-number ordering, `flock` | no concurrent deploys, no out-of-order deploys, no retry loops on a bad build, rollbacks stick | — |
| Local monitoring with a timer + journald | zero extra services or cost; readable with `journalctl -t lookstar19-monitor` | Azure Monitor agent (RAM, possible cost), Prometheus stack (RAM) |

## 6. Known limitations

1. **Downtime per deploy:** one restart, measured 2–3 s in the test environment; expect a few seconds on the VM.
   Visitors get the 503 maintenance page that refreshes itself.
2. **Launch Library 2 rate limit:** 15 requests per hour per IP, and the VM has a single IP. Vercel's functions ran from
   many IPs. Heavy crawling of launch-detail pages that are not in the ISR cache can hit 429; those renders then show
   the page's error/fallback state until the next revalidation. Cloudflare caching and the 1800 s ISR window limit the
   impact; an LL2 API key (paid tier) or longer `revalidate` would remove it.
3. **`lib/launch-objects.js`** downloads the full 7 MB GP file for each uncached launch-detail render (memory spike,
   outbound traffic). Left as is because application code was out of scope; see `RESOURCES.md` for the fix idea.
4. **ISR cache is per release:** each deploy starts with an empty cache (like each Vercel deployment). The first visits
   after a deploy render on demand.
5. **Route-cache growth:** grows with the number of crawled pages; trimmed daily above 2 GB by the maintain timer.
6. **Burstable CPU:** sustained high traffic exhausts B-series CPU credits; the VM is then held at its baseline.
   `monitor.sh` shows steal time.
7. **Next.js duplicate `Location` header** on some redirects: nginx logs a warning and passes one; harmless.
8. **`workflow_dispatch` needs the workflow on the default branch**, so nothing builds until this branch is merged.
9. **Not verified on the real VM:** systemd sandboxing (the test environment had no systemd as PID 1; units passed
   `systemd-analyze verify`), real Cloudflare, B2ats CPU and swap behaviour, the real LS19-data token, real GitHub
   artifact downloads (a local GitHub API mock with the same responses was used).

## 7. Test summary (test environment)

| Test | Result |
|---|---|
| `node web/test/test_site.js` with the `next.config.mjs` change | passed |
| Full repository suite (`npm test`: 82 tests, 87 jobs), `npm run lint`, `node tools/varliklar.mjs indir` | all passed |
| Default build without `LS19_STANDALONE` (Vercel path) | passed, no standalone output |
| Standalone build + `package.sh` + `smoke.mjs` (CI path) | passed |
| Linux production smoke via nginx: 71 fixed checks + 300 sitemap URLs | all passed, 0 × 5xx, 76 req/s |
| Memory-constrained load test (480 MB cgroup, 2000 pages, concurrency 10) | 256 MB heap passed, peak RSS 386 MB |
| Browser (Chromium): TR/EN pages, launches, catalogues, asteroid and satellite 3D pages (canvas, WASM, GLB) | 0 console errors, 0 × 429, 0 × 5xx |
| Deploy E2E with GitHub API mock: first deploy, no-op, decoy runs ignored, broken release auto-rollback, 9 tamper cases rejected, manual rollback + HOLD, explicit `--sha`, out-of-order refusal, pruning, `--file`, `--dry-run`; after the security review: token sent on stdin (not forwarded to the blob host), `--force` on the live release, rollback to an unhealthy release returns to the live one | all behaved as designed |
| Release permissions after the security review: ISR writes as the app user; rename/overwrite of `page.js`, prerendered HTML and `server.js` as the app user | 60 cache files written, 0 permission errors; all tamper attempts refused |
| Release secret scan logic (planted fake token vs. clean archive) | match detected / clean passed |
| nginx: static from disk, cache headers, gzip, `www` 301, unknown host 444, maintenance 503, previous-release chunks, rate limits | all behaved as designed |
