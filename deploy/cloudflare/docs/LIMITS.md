# Free plan: verified limits, measurements, request budget, feasibility

## Official limits (retrieved from developers.cloudflare.com on 2026-12-21)

| Limit | Value | Source page | How this deployment stays within it |
|---|---|---|---|
| Workers Free requests | 100,000/day per account, reset 00:00 UTC; Pages Functions count toward it | `/workers/platform/limits/`, `/pages/functions/pricing/` | Only `/api/*` invokes the Function (`_routes.json`); `/api/yapilandirma` is static |
| Static asset requests | free and unlimited when no Function is invoked | `/pages/functions/pricing/` | all of `dist/` except `/api/*` |
| CPU time | 10 ms per HTTP request (Free) | `/workers/platform/limits/` | no parsing or compression of large data in the Function; large bodies streamed, not buffered |
| Memory | 128 MB per isolate, shared by its concurrent requests | `/workers/platform/limits/` | in-isolate cache capped at 32 MiB (8 MiB per entry); large bodies never buffered |
| Subrequests | 50 per request (Free) | `/workers/platform/limits/` | at most ≈ 6 per request (e.g. mirror, mirror meta, CelesTrak fallback, Cache API reads/writes) |
| Request body | 100 MB (Free zone plan) | `/workers/platform/limits/` | archive model ≤ 40 MB |
| Pages files | 20,000 per site (Free) | `/pages/platform/limits/` | 1,149 files; build fails above 20,000 |
| Pages file size | 25 MiB per asset | `/pages/platform/limits/` | largest 11.08 MiB; build fails above 25 MiB |
| Builds | 500/month, 1 concurrent, 20 min timeout (Free) | `/pages/platform/limits/` | build watch paths; local build ≈ 3 s after assets; asset download dominates |
| `_headers` | 100 rules, 2,000 chars per line | `/pages/platform/limits/` | 24 rules generated; checked by the build |
| `_routes.json` | ≥ 1 include, ≤ 100 rules, ≤ 100 chars each | `/pages/functions/routing/` | 1 include, 1 exclude |
| `_headers` vs Functions | `_headers` is **not** applied to Function responses | `/pages/configuration/headers/` | Functions set their own `nosniff`/`Referrer-Policy`/cache headers |
| Duplicate header rules | values joined with a comma | `/pages/configuration/headers/` | no two rules set the same header on one path |
| Cache API | per data centre, not replicated; works for Pages Functions on custom domains **and** `*.pages.dev` | `/workers/runtime-apis/cache/` | not used as a global rate limiter (see "Upstream rules") |
| Fail open/closed | configurable on Workers Free when the daily allowance is exhausted | `/pages/functions/routing/` | choose **Fail open** |
| Deployments kept | 100 most recent + current production; others 30 days | `/pages/platform/limits/` | rollback window |
| Node in build image v3 | default 22.23.4 (`NODE_VERSION`, `.node-version`) | `/pages/configuration/build-image/` | `.node-version` pins 22.23.4 |
| Durable Objects | available on Workers Free (SQLite backend only) | `/durable-objects/platform/pricing/` | not used (see below) |
| R2 free tier | 10 GB-month, 1M Class A, 10M Class B, free egress | `/r2/pricing/` | archive optional, quota 8 GB |
| WAF rate limiting (Free) | 1 rule, 10 s period, IP counting | `/waf/rate-limiting-rules/` | recommended for `/api/arsiv/y/` only |

Not activated: Workers Paid, R2, Durable Objects, KV, Logpush, Argo, or any other paid service.

## Asset inventory

Output of `node deploy/cloudflare/build.mjs` (full list with SHA-256 and MIME: `.cikti/envanter.json` / `.md`, also
uploaded by `cf-dogrula.yml` as artifact `cloudflare-envanter-<sha>`):

- **1,149 files, 236.5 MiB.** By size: textures 92.9 MiB, models 73.6, data 46.3, lib 10.2, js 6.4 (incl. source maps), gok 6.1.
- **Largest:** `textures/earth_clouds.jpg` 11.08 MiB, `textures/moon_height.png` 8.55, `lib/occt/occt-import-js.wasm` 7.25,
  `textures/moon_color.jpg` 7.21, `textures/earth_clouds.webp` 6.34.
- **599 release assets** re-verified against `varliklar.json` SHA-256 in `dist/` (the copies are byte-identical; the WASM
  is compared byte for byte in the workerd test).
- **Oversized-file report:** no published file exceeds 25 MiB. The only file in `web/` over the limit,
  `data/de440s.bsp` (31.2 MiB), is a JPL kernel the browser never loads (ephemeris comes from `data/eph/v1/*.bin`
  chunks, 37 MiB in 302 files of ≤ 0.2 MiB). It is excluded, so no splitting, streaming or quality reduction is needed. Textures, KTX2, GLB and WASM are published unchanged.
- MIME types verified on the local Pages server: `.wasm` application/wasm, `.glb` model/gltf-binary, `.ktx2` image/ktx2,
  `.glb.gz`/`damit/*.bin.gz` application/gzip **without** `Content-Encoding` (the browser decompresses them with
  `DecompressionStream`), `.bin` application/octet-stream, JSON/JS/CSS/HTML with charset. Text responses are
  compressed by the edge; `/index.html` 308-redirects to `/` (query kept), `/yapimci.html` to `/yapimci` (Pages default).
- Caching (same as `vercel.json`): `data/eph/*` immutable 1 year; other `data/*` 7 days + 30 days SWR; textures/models/gok 1 day + 30 days SWR;
  `lib/*` 1 day + 7 days SWR; HTML/JS/CSS revalidate (Pages default `max-age=0, must-revalidate` with ETag).

## Measurements

Two kinds of measurement, both **local** (this container, Node 22.23.5, workerd 1.20261217.1 via Wrangler 4.176.2).
Neither is a Cloudflare measurement.

### 1. Function code CPU (V8, isolated)

The Function's own JavaScript, called directly in Node with upstreams answered from memory. This is the closest
local proxy for billed Workers CPU time. Median / p95 / max over 30–500 calls:

| Path | median | p95 | max |
|---|---:|---:|---:|
| `/api/surum` | 0.016 ms | 0.043 ms | 2.9 ms |
| `/api/gp` active, Cache API hit (7 MB streamed) | 3.3 ms | 10.1 ms | 12.0 ms |
| `/api/gp` active, miss (mirror → 7 MB streamed + cache tee) | 4.6 ms | 10.7 ms | 15.0 ms |
| ↳ baseline: Node building a 7 MB `Response` in the mock (not Function work) | 3.0 ms | 7.5 ms | |
| `/api/supgp` hit | 0.035 ms | 0.2 ms | 3.4 ms |
| `/api/asteroids` hit | 0.037 ms | 0.09 ms | 2.4 ms |
| `/api/asteroids` miss (manifest + gzip stream) | 0.10 ms | 0.5 ms | 5.5 ms |
| `/api/sentry` hit | 0.023 ms | 0.09 ms | 3.3 ms |
| `/api/launches` hit | 0.025 ms | 0.4 ms | 8.3 ms |
| `/api/sbdb` hit / miss | 0.016 / 0.059 ms | 0.6 / 0.2 ms | 7.8 / 2.2 ms |
| invalid parameter (400) | 0.007 ms | 0.011 ms | 0.27 ms |

The large-list numbers are dominated by the Node mock itself (baseline row); the Function's own share is
≈ 0.3–1.6 ms at the median. Maxima include Node GC pauses. Before this design, buffering the 7 MB list cost
≈ 10 ms median / 20 ms p95 on a miss. That measurement is why large bodies are now streamed.

### 2. Whole local runtime (workerd process CPU per request)

`/proc` CPU of the local `workerd` process: Function, the local HTTP server, the asset server and Wrangler's
simulated Cache API/R2, all together. These are upper bounds, not billed CPU. Even a static `index.html` shows 9 ms here:

| Request | process CPU / request |
|---|---:|
| static `index.html` | 9.2 ms |
| static 11 MB texture | 22.5 ms |
| `/api/surum` | 5.1 ms |
| `/api/asteroids`, `/api/launches` (cached) | 4.5 ms |
| `/api/sbdb` cached / miss | 5.3 / 13.5 ms |
| `/api/gp` active cached, client accepts gzip | 223 ms (local runtime gzips 7 MB in-process) |
| `/api/gp` active cached, `identity` | 16.5 ms |
| `/api/gp` miss, `identity` (stream + tee + simulated cache write) | 130 ms |

workerd RSS (whole process incl. simulators): ≈ 530 MB. This is not the 128 MB isolate limit, which can only be
observed on Cloudflare (`Exceeded memory limit` in Functions → Metrics).

### 3. Real Cloudflare preview (2026-12-22, external measurements only)

Measured from outside on `ls19-test.lookstar19.org` (commit `d52f4c6`, data centres BOS, ATL, CMH):

- All endpoints, invalid parameters, security headers and unpublished paths behaved as specified. Active list: 16,948
  unique objects, 7.15 MB raw, about 1.27 MB on the wire (Brotli at the edge).
- About 130 requests for the active list, hits and misses, returned no 1102 (CPU limit) error. This is **not** proof of staying under
  10 ms: Cloudflare tolerates occasional overruns, and billed CPU is only visible in Functions → Metrics.
- Headless Chromium, live sky: 23 Function calls, 16,948 satellites and 55,990 asteroids, no page errors.
- **Defect found:** GitHub answers HTTP 429 to Cloudflare's shared egress IPs, so a data centre with a cold cache (CMH)
  returned 503 for `/api/asteroids`. Fixed: the build copies the public `cf-veri` files to `dist/hazir/`
  (`veri/kopyala.mjs`) and the Function serves them when the Release is unreachable (`X-LS19-Onbellek: derleme`).
  The fallback is as old as the last deployment; `X-LS19-T` carries the real time of the data.
- CelesTrak often rejects Cloudflare (HTTP 522). Only `/api/gp?catnr=` depends on it; the timeout is now 4 s, after
  which the browser asks CelesTrak itself.

### 4. Billed CPU from Functions → Metrics (2026-12-22, commits `d52f4c6` and `8fd2ef0`)

The dashboard labels the axis "ms" but the values are microseconds (a 2,115 ms median is impossible for responses that
arrive in 0.2 s). 821 requests, mostly automated tests:

| | P50 | P75 | P99 | P99.9 |
|---|---:|---:|---:|---:|
| CPU | 2.1 ms | 3.5 ms | **119 ms** | **320 ms** |

`Exceeded CPU Time Limits` 0, `Exceeded Memory` 0, `Internal` 22 (cause not identified). No request was
rejected, but only because the runtime tolerates occasional overruns: the tail was far above the 10 ms limit.

Cause, isolated in workerd with a 7 MB body (whole-process CPU per request, empty request 3 ms): a stream wrapped or
read in JavaScript costs about 100 ms, a native pass-through 10 ms. The first-byte check wrapped every upstream stream.
Fix: bodies are no longer inspected in JavaScript (validation uses status and headers), and the mirror is fetched gzipped
and sent to the client without decompression. The cache copy is stored decompressed, because reading back a gzipped
entry differs between local workerd and Cloudflare: commit `56470a8` stored it gzipped, passed locally, and served
undecodable SupGP responses on the real preview. Active list, cache miss, gzip client (whole local process, single sample,
10 ms clock): 330-370 ms before, 80 ms after, which includes decompressing and writing the cache copy.
`run.mjs` compares the bytes for hits and misses and fails above 200 ms. **The billed CPU of the fixed version still has to be
read from Metrics; Free-plan compatibility is not established until then.**

CPU after the fix (`09dc881`, dashboard, 2026-12-22 01:29 UTC, one-minute bucket that holds the test traffic): P50 1.2 ms,
P75 1.8 ms, P99 = P99.9 12.5 ms. The later minutes with light browsing stayed at or below about 4.5 ms (read off the chart).
The sample is small.

### 5. Automatic `Link` header (found on the real preview)

Pages turns `<link rel="modulepreload">` tags into a `Link` response header. With the files already in the browser cache,
those modules are processed before the import map in the HTML is parsed, `three` cannot be resolved and the page stays on
"Loading textures". It happened after switching the language, which reloads the page, and can affect any reload.
`_headers` therefore contains `! Link`. The tags in the HTML still preload the modules. Local wrangler does not generate
this header, so only a test against a real deployment can reproduce the failure.

### What must be measured on Cloudflare before claiming Free-plan compatibility

1. **CPU time per invocation** for `/api/gp?group=active` (hit and miss) and `/api/supgp`: Workers & Pages → ls19
   → Functions → Metrics (CPU time percentiles), or Workers Logs (invocation log shows CPU and wall time). It is
   not documented whether edge compression of a 7 MB Function response, or the runtime's work while streaming
   it, counts toward the 10 ms. This is the one open risk.
2. `Exceeded CPU limit` / `Exceeded memory limit` counts in **Errors by outcome** after a day of preview traffic.
3. Requests per day (Functions → Metrics) against the budget below.

If (1) shows the active list over budget, the fallback is ready in the code structure: publish the active list as a
second prebuilt file from a workflow that holds the token, *in a private place* (not the public `cf-veri` release:
the mirror must not be redistributed). That needs an R2 bucket (approval) and is therefore not done here.

## Request budget

Measured per page load in headless Chromium against the local Pages server (Canlı Gökyüzü):

| Calls on load | Count |
|---|---:|
| `/api/surum` | 1 |
| `/api/gp?group=active` | 1 |
| `/api/supgp?file=…` (11 files) | 11 |
| `/api/asteroids` (neo, mb) | 2 |
| `/api/sentry`, `/api/launches` | 2 |
| `/api/horizons` (Moon satellites) | 6 |
| **total** | **23** |

An open tab then polls `/api/surum` every 10 min (6/h) and reloads a layer when its bucket changes: GP every 2 h
(12 calls), launches every 30 min (1 call), asteroids/Sentry daily (3 calls). An hour with the tab open therefore costs
23 + 6 (`surum`) + 2 (launches) + 6 (GP, on average) = **37 calls**; each clicked asteroid adds 1. Browser caching
(`max-age` + `?v=`) makes a reload within 10 minutes nearly free. The default page (laboratory, Moon mission) starts no
`/api/*` call (measured: 0 for `?mode=lab&exp=ay`) until the sky view or an experiment on the sky engine is opened.

| Scenario | Function requests/day |
|---|---:|
| 1,000 sky sessions of 1 h × 37 | 37,000 |
| 2,700 sky sessions of 1 h, or 4,300 that leave within 10 minutes | ≈ 100,000: at the Free limit |
| Static traffic (any amount) | 0 |

Feasibility: comfortable up to ≈ 2,000 one-hour sky sessions/day. Beyond that, the cheapest reduction is client-side: fetch
the 11 SupGP files as one bundle (−10 calls per load). Not changed here, to keep the browser code as it is. With
**Fail open**, exceeding the allowance degrades to the existing browser fallbacks rather than an error page.

## Upstream rules across a global network

| Source | Rule | How it is respected |
|---|---|---|
| CelesTrak | same group not more often than every 2 h | the private mirror is refreshed centrally every 2 h; Functions read the mirror (GitHub), not CelesTrak. Direct CelesTrak only if the mirror fails **and** the data centre's copy is older than 2 h; a failed download is not repeated for 30 min, and a 403/429 stops every CelesTrak request of that data centre for 30 min. Per-object `catnr` lookups: 2 h cache |
| JPL SSD | no concurrent requests, identified User-Agent | asteroid sets, Sentry and the six Horizons tables that every sky visit of a day asks for: one GitHub Actions job, strictly sequential with 1.5 s spacing (12 Horizons queries a day in total instead of 6 per data centre). Live sbdb (a clicked asteroid) and Horizons for other dates: serial per isolate, cached 24 h/12 h. Fully global serialisation of these small queries would need a Durable Object (free on Workers Free, but a separate Worker project); not built: the volume is a few requests per data centre per day |
| Launch Library 2 | 15 requests/hour/IP anonymous | never called from Workers; 2 requests per run, at most 8/h, from GitHub Actions |
| RocketLaunch.Live | attribution | `kaynak` kept in the catalogue; fallback only |

Attribution is preserved in every body (`kaynak`) and in `X-LS19-Kaynak`.

## Blockers and open items

1. **Pages project not created yet** (needs the account owner; nothing was deployed from this session, which has no
   Cloudflare credentials). Steps: `README.md`.
2. **CPU of the 7 MB satellite list on real Cloudflare not measured** (see above). Do not call the deployment
   Free-plan compatible until Functions → Metrics confirms it on the preview.
3. `cf-veri` release must exist before asteroids work (the first one is created by hand before the merge, see README).
4. `LS19_VERI_TOKEN` must be set as an encrypted secret; without it the satellite catalogue depends on CelesTrak
   accepting Cloudflare IPs.
5. R2 archive off until approved (`R2.md`).
6. `ls19.lookstar19.org` custom domain: only after preview validation and explicit approval.
