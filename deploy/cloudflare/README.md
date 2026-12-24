# LS19 simulator on Cloudflare Pages + Pages Functions

Production deployment of the **simulator** (`web/`, `ls19.lookstar19.org`) to Cloudflare Pages with same-origin Pages
Functions for `/api/*`. It replaces the Vercel deployment. The main site (`site/`, `lookstar19.org`, Azure VM + Cloudflare Tunnel)
is **not** part of this and is not touched.

```
 git push (main / PR branch)
   └─▶ Cloudflare Pages build (root deploy/cloudflare, Node 22.23.4)            GitHub Actions
         npm ci → varliklar indir --site (SHA-256) → build.mjs                   ├─ cf-dogrula.yml: same build + workerd tests (PRs)
         ├─ dist/  static: HTML/JS/CSS (minified copy), textures, KTX2, GLB,    └─ cf-veri.yml: JPL (daily) + launch catalogue (15 min tries)
         │         WASM, ephemeris chunks · _headers · _routes.json · 404.html         → GitHub Release "cf-veri" (gzip, content-hashed)
         └─ functions/api/[[yol]].js  →  src/ (Workers runtime, no Node APIs)
                                             │
 browser ─▶ Cloudflare edge ─┬─ static (free, unlimited, never invokes a Function)
                             └─ /api/* ─▶ Pages Function (Workers Free: 100k req/day, 10 ms CPU)
                                           ├─ gp, supgp: private LS19-data mirror (LS19_VERI_TOKEN secret), raw bytes, 2 h cache
                                           ├─ asteroids, sentry, launches: prebuilt "cf-veri" files, passed through gzip'd
                                           ├─ sbdb, horizons, gp?catnr: live, validated, cached, JPL serialised per isolate
                                           └─ arsiv: optional R2 (off until explicitly enabled)
```

All scientific computation (physics engine, Clarabel WASM solver, orbit propagation, Three.js rendering, mission
calculations) stays in the browser. Functions only proxy, cache and pass through bytes.

## Files

Created:

| Path | What it is |
|---|---|
| `deploy/cloudflare/wrangler.toml` | Pages config: `pages_build_output_dir = "dist"`, compatibility date, non-secret vars, R2 block (commented out) |
| `deploy/cloudflare/.node-version` | Pins Node 22.23.4 in the Pages build image (same as CI) |
| `deploy/cloudflare/build.mjs` | Reproducible build: verify assets → copy `web/` → `dist/` with exclusions → minify copy → `_headers`, `_routes.json`, `api/yapilandirma`, `404.html` → limits/secret scan → inventory |
| `deploy/cloudflare/functions/api/[[yol]].js` | The only Pages Function (catch-all for `/api/*`) |
| `deploy/cloudflare/src/yonlendir.js` | Router: known endpoints only, 404 otherwise, 405 for wrong methods |
| `deploy/cloudflare/src/uclar.js` | Endpoints (gp, supgp, asteroids, sentry, launches, sbdb, horizons, surum, durum) |
| `deploy/cloudflare/src/arsiv.js` | "Kendi uydum" archive on R2 (upload via Function, quotas, read-only model serving) |
| `deploy/cloudflare/src/onbellek.js` | Memory LRU → Cache API → loader for small bodies; streaming Cache API path (never buffered) for the 7 MB satellite list and prebuilt sets; request coalescing; stale fallback |
| `deploy/cloudflare/src/kaynak.js` | Upstream fetch: identifying User-Agent, timeouts, retries, JPL serial queue, no parsing; streaming variant for large bodies |
| `deploy/cloudflare/src/firlatma.js` | Launch calendar while the LL2 catalogue is stale: next 5 from RocketLaunch.Live, the rest from the catalogue at hand |
| `deploy/cloudflare/src/yanit.js` | Response builders (no-store on errors, security headers, pre-gzipped passthrough) |
| `deploy/cloudflare/src/ortam.js` | Runtime bindings → config (`LS19_VERI_TOKEN`, `LS19_ARSIV`, `ARSIV`, …) |
| `deploy/cloudflare/veri/kopyala.mjs` | Build step: copies the public `cf-veri` files to `dist/hazir/` as the Function's fallback |
| `deploy/cloudflare/veri/yayimla.mjs` | Data publisher (GitHub Actions): JPL SBDB/Sentry + launch catalogue → gzip + manifest |
| `deploy/cloudflare/test/run.mjs`, `sahte-kaynak.mjs`, `package.json` | Integration tests in workerd (`wrangler pages dev`) with a fake upstream; benchmarks; headless Chromium |
| `deploy/cloudflare/docs/AUDIT.md` | Vercel dependency audit and API compatibility report |
| `deploy/cloudflare/docs/LIMITS.md` | Verified Free-plan limits, asset inventory, CPU/memory benchmarks, request budget, feasibility and blockers |
| `deploy/cloudflare/docs/R2.md` | Archive design, costs, setup, retention, abuse protection |
| `api/_ortak.js` | Platform-neutral constants, validation and transforms shared by Vercel, Cloudflare and the publisher |
| `.github/workflows/cf-dogrula.yml` | CI validation of the Cloudflare build (path-filtered) |
| `.github/workflows/cf-veri.yml` | Scheduled data publisher → Release `cf-veri` |

Modified:

| Path | Change |
|---|---|
| `api/_lib.js` | Re-exports `api/_ortak.js` instead of defining the shared parts itself (same exports, Vercel behaviour unchanged) |
| `api/asteroids.js`, `api/horizons.js`, `api/sentry.js`, `api/surum.js` | Use the shared helpers (same output; `web/test/test_api.js` passes) |
| `web/js/usersat.js` | Archive upload: new `r2` mode (PUT to the same-origin Function); Vercel Blob modes unchanged |
| `web/js/usersart.js` | `arsivAdresi` also accepts this site's own `/api/arsiv/d/…` model URLs (same origin only); Vercel URLs still accepted |
| `eslint.config.mjs` | Lint `deploy/cloudflare` with Workers/Node globals; ignore build output |

Unchanged: `vercel.json`, `package.json`, all existing workflows, `web/sunucu.py`, `site/`, `deploy/azure/`, DNS.

## Pages project settings (dashboard)

Workers & Pages → Create → Pages → **Connect to Git** → `yazicmert/LS19`. Native Git integration is used: it gives
preview deployments per branch/PR, rollbacks and build watch paths with no deploy token in GitHub.

| Setting | Value |
|---|---|
| Project name | `ls19` (gives `ls19.pages.dev`; must match `name` in `wrangler.toml`) |
| Production branch | `main` |
| Framework preset | None |
| Root directory (advanced) | `deploy/cloudflare` |
| Build command | `cd ../.. && npm ci && node tools/varliklar.mjs indir --site && node deploy/cloudflare/build.mjs` |
| Build output directory | `dist` (read from `wrangler.toml` `pages_build_output_dir`) |
| Build system version | 3 (default Node 22.23.4; `.node-version` pins it) |

Then, in **Settings**:

1. **Build → Build watch paths**. Include: `web/*`, `api/*`, `deploy/cloudflare/*`, `tools/varliklar.mjs`,
   `tools/kucult.mjs`, `tools/occt_kopyala.mjs`, `varliklar.json`, `package.json`, `package-lock.json`. Exclude: `site/*`,
   `deploy/azure/*`. Changes to `site/` or Azure files then do not rebuild the simulator (500 builds/month on Free).
2. **Build → Branch control**. Production: `main`, automatic deployments on. Preview: *Custom branches*, exclude `data`
   (any non-code branches). Release uploads by `cf-veri.yml` are not commits and never trigger builds.
3. **Variables and Secrets → Add → Secret (Encrypt)** `LS19_VERI_TOKEN` for **Production** (and Preview if previews
   should read the mirror). Or from a trusted machine:
   `npx wrangler pages secret put LS19_VERI_TOKEN --project-name ls19`. Non-secret variables live in `wrangler.toml`
   (the file is the source of truth; the dashboard shows them read-only).
4. **Runtime → Fail open / closed**: **Fail open**. If the daily Functions allowance runs out, static assets keep
   serving and `/api/*` fails; the browser then falls back to its own direct sources (CelesTrak, LL2) where it can.
5. Optional build variable `LS19_GOOGLE_3D_KEY` (Google Photorealistic 3D Tiles browser key, HTTP-referrer
   restricted). It is written into the static `/api/yapilandirma` and is meant to reach the browser. Leave unset to keep that layer off.

### `LS19_VERI_TOKEN` (exact permissions)

A **fine-grained personal access token** owned by the LS19-data repository owner:

- Resource owner: `yazicmert`. Repository access: **Only select repositories → `yazicmert/LS19-data`**.
- Repository permissions: **Contents: Read-only**. Metadata: Read-only (mandatory, implied). Nothing else.
- Expiration: the shortest you are willing to rotate (e.g. 90 days). Rotate by setting the new value as the secret, then revoking the old token.

Where it is used: only inside the Function, only in the `Authorization` header of requests to
`raw.githubusercontent.com/yazicmert/LS19-data/data/…` (`src/uclar.js` → `src/kaynak.js`). It is never in client JS,
build output (`build.mjs` scans `dist/` for it and for token patterns and fails the build), GitHub artifacts,
logs, or repository files. `/api/durum` reports only `veri_jetonu: true/false`. The tests assert all of this
(see `docs/LIMITS.md`). Without the secret, `gp` and `supgp` fall back to CelesTrak directly; CelesTrak blocks
many cloud IPs, so the satellite catalogue may be unavailable server-side and the browser then tries CelesTrak itself.

## Custom domain: browser cache setting

On a custom domain the zone's *Browser Cache TTL* (default 4 hours) overrides the shorter `max-age=0, must-revalidate`
that Pages sends for JS and CSS, so after a deployment a browser can mix new HTML with old modules for up to 4 hours.
`*.pages.dev` is not affected. Add one Cache Rule (Caching → Cache Rules), limited to the simulator's hostname so that
`lookstar19.org` is untouched: *If* Hostname equals `ls19.lookstar19.org` → *Browser TTL*: Respect origin TTL.
Check: `curl -sI https://<host>/js/app.js` must show `max-age=0`.

`pages.dev` is reported to be blocked in Turkey. To test a branch from there, attach a test hostname to the project and
point its proxied CNAME at the branch alias (`<branch>.ls19.pages.dev`). A test hostname does not get the
`X-Robots-Tag: noindex` that `pages.dev` previews get; remove it after testing.

## First deployment (preview only)

1. Merge nothing yet. Create the Pages project as above. The first build of the PR branch produces a preview at
   `https://<branch>.ls19.pages.dev` (previews get `X-Robots-Tag: noindex` automatically).
2. Create the `cf-veri` data release once. GitHub only offers *Run workflow* (and runs schedules) for workflows that
   exist on the default branch, so before the merge run the publisher from a trusted machine with `gh` signed in:

   ```bash
   node deploy/cloudflare/veri/yayimla.mjs /tmp/cf-veri
   ```

   ```bash
   gh release create cf-veri --repo yazicmert/LS19 --latest=false --title "Cloudflare hazır veri" --notes "Otomatik: .github/workflows/cf-veri.yml" /tmp/cf-veri/*
   ```

   After the merge, `cf-veri.yml` keeps it fresh: every run renews the launches and whichever daily JPL set is older than 20 h,
   so a schedule that GitHub drops is made up by the next run. (GitHub turns schedules off after 60 days without a commit in a public repository.) Without this release,
   `/api/asteroids` answers 503 (no live fallback: transforming tens of thousands of rows in a Function would break
   the 10 ms CPU limit), `/api/sentry` falls back to live JPL, `/api/launches` to RocketLaunch.Live.
3. Check the preview:
   - `curl -s https://<preview>/api/durum` shows `veri_jetonu: true`, all `hazir_veri` sets, ages in seconds
   - `curl -sI https://<preview>/api/gp?group=active` returns 200, with `X-LS19-Kaynak: CelesTrak%20(2%20saatlik%20kopya)`
   - In the browser, test Canlı Gökyüzü (satellites, asteroids, launches), the Ay görevi, TR/EN, and a GLB/STEP upload (local).
   - Workers & Pages → ls19 → **Functions → Metrics**: median/p99 CPU time per invocation, errors, requests per day.
4. Step-by-step move and rollback plan: [docs/TASIMA.md](docs/TASIMA.md). Only after validation **and explicit approval**: Custom domains → Add `ls19.lookstar19.org`. The zone is on the same
   account, so Pages creates the proxied CNAME itself. That is the only DNS change, and it is not done by this PR.
   Vercel stays configured until then and can serve as the fallback.

## Preview deployments and rollback

- Every push to a non-production branch (unless excluded) builds a preview with its own URL. Preview and
  production share `wrangler.toml` vars; secrets are set per environment.
- **Rollback:** Workers & Pages → ls19 → Deployments → ⋯ on an earlier production deployment → *Rollback to this
  deployment*. Instant, no rebuild. Targets: any successful production deployment not yet deleted (100 most recent are
  always kept; others for 30 days).
- **Disable Functions quickly:** set `LS19_ARSIV = "0"` (archive) in `wrangler.toml`, or roll back. To take the simulator
  off Cloudflare entirely, remove the custom domain. Vercel is untouched by this PR.
- **Data rollback:** `cf-veri` keeps the previous generation of each set. Re-run the workflow, or delete the newest
  `manifest.json`-referenced file and re-upload the previous manifest.

## Local development and tests

```bash
npm ci && node tools/varliklar.mjs indir --site && node deploy/cloudflare/build.mjs
```

```bash
cd deploy/cloudflare/test && npm ci && node run.mjs --tarayici
```

`run.mjs` starts a fake upstream (real fixture responses from `web/test/fixtures`), runs the publisher against it,
starts `wrangler pages dev` (workerd) with `LS19_TEST_UPSTREAM` pointing to it, and checks static serving, every API
endpoint, validation, caching, coalescing, JPL serialisation, upstream failures, secret isolation, the R2 archive and
the app in headless Chromium. `LS19_TEST_UPSTREAM` must never be set in Cloudflare; `/api/durum` shows it if it is.
