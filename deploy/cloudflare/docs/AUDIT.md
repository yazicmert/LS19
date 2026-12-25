# Repository audit: Vercel dependencies and API compatibility

Audited: `web/`, `api/`, `web/sunucu.py`, `vercel.json`, `package.json`, `varliklar.json`, `tools/varliklar.mjs`,
`tools/kucult.mjs`, all workflows, the LS19-data integration, Vercel Blob and the custom satellite upload.
State: `main` at `33bd2aa` (2026-12-21).

## Vercel-specific dependencies and how each is migrated

| # | Dependency | Where | Cloudflare replacement |
|---|---|---|---|
| 1 | `vercel.json` `installCommand`/`buildCommand`/`outputDirectory: web` | root | Pages build command + `deploy/cloudflare/build.mjs`, output `deploy/cloudflare/dist` (a filtered copy, not all of `web/`) |
| 2 | `kucult.mjs --yerinde` refuses to run unless `VERCEL=1` | `tools/kucult.mjs` | Not used: `build.mjs` runs `kucult.mjs <dist>`, which minifies the copy and leaves sources untouched (same esbuild rules and surface check) |
| 3 | `vercel.json` `headers` (Cache-Control per folder, `nosniff`, `Referrer-Policy`) | root | Generated `dist/_headers`, same durations. No two rules set the same header: Pages joins duplicates with a comma (verified in docs). Adds `X-Frame-Options: SAMEORIGIN`, a restrictive CSP for framing/base/object only, `Permissions-Policy` |
| 4 | Vercel serverless functions `api/*.js` (Node runtime, `maxDuration: 60`) | `api/` | One Pages Function `functions/api/[[yol]].js` → `src/`. `_routes.json` invokes it only for `/api/*` |
| 5 | `node:zlib` `gzipSync` in every response | `api/_lib.js send()` | No compression in the Function: Cloudflare compresses at the edge. Prebuilt data is gzipped in GitHub Actions and passed through (`Content-Encoding: gzip`, `encodeBody: 'manual'`) |
| 6 | `Buffer` | `api/_lib.js send()` | `TextEncoder`/`ArrayBuffer`/streams |
| 7 | `process.env` (`LS19_VERI_TOKEN`, `LS19_DATA_RAW`, `LS19_ARSIV`, Blob keys) | `api/_lib.js`, `api/arsiv.js` | `context.env` bindings (`src/ortam.js`). Secret: `LS19_VERI_TOKEN`. Vars: `wrangler.toml` |
| 8 | Vercel CDN `s-maxage` + `CDN-Cache-Control` as a *shared* cache keyed by `?v=` | `api/_lib.js send()` | Cache API per data centre + in-isolate LRU; browser `max-age` (the `?v=` bucket keeps reloads correct). Not global, so the rate-limited sources moved to a central publisher (below) |
| 9 | Per-process JPL serial queue (`jplSerial`) assumes one long-lived process | `api/_lib.js` | Kept per isolate for the small live queries (sbdb, horizons). Heavy JPL queries (asteroid sets, Sentry) run **sequentially in one GitHub Actions job** (`veri/yayimla.mjs`) |
| 10 | CelesTrak direct + private mirror fallback per request | `api/_lib.js celestrakOrMirror` | Mirror first when the token is set (the mirror is refreshed every 2 h centrally, which respects CelesTrak's rule regardless of how many data centres ask). CelesTrak direct only as fallback, cached 2 h per data centre |
| 11 | Launch Library 2 queried per Vercel region every 30 min | `api/launches.js` | Workers never call LL2: shared egress IPs would exhaust the anonymous 15/hour/IP limit. Catalogue built in GitHub Actions (up to 4 runs/h); Function falls back to RocketLaunch.Live, then the browser asks LL2 itself (existing client behaviour) |
| 12 | `fmt=col` column transform of the 7 MB OMM list (`ommColumns`) | `api/gp.js` | Not done in the Function (parse + transform of 7 MB > 10 ms CPU). Raw OMM array streamed; `web/js/gpdata.js ommFromColumns` already accepts arrays (line 64). Transfer: 1.07 MB vs 0.74 MB gzip |
| 13 | `@vercel/blob` (`handleUpload`, `handleUploadPresigned`, `issueSignedToken`) + `web/lib/vercel-blob-client.esm.js` | `api/arsiv.js`, `web/js/usersat.js` | `src/arsiv.js` on R2 (optional, off by default); upload goes through the Function (PUT, streamed into R2). Client `r2` mode. See `R2.md` |
| 14 | Share links accept only `*.public.blob.vercel-storage.com` | `web/js/usersart.js arsivAdresi` | Also accepts this site's own `/api/arsiv/d/arsiv/<id>/model-<16>.<ext>` (same origin only). Vercel URLs still accepted (old links keep working while the store exists) |
| 15 | `git.deploymentEnabled.data: false` | `vercel.json` | Pages *Branch control*: exclude the `data` branch from previews |
| 16 | `/api/yapilandirma`, `/api/durum` exist only in `sunucu.py` (404 on Vercel) | `web/sunucu.py` | `/api/yapilandirma` is a static file generated at build time (no Function call); `/api/durum` is an operational status endpoint (no secret values) |
| 17 | Vercel environment `VERCEL_ENV` in archive diagnostics | `api/arsiv.js` | `denetim.ortam: 'cloudflare'` |

Not Vercel-specific and unchanged: `tools/varliklar.mjs` (GitHub Release `varliklar`, SHA-256 per file; the build
re-verifies the copies in `dist/`), `occt-import-js` (npm, copied to `web/lib/occt` by postinstall), all browser code.

Kept intact for Vercel compatibility: `vercel.json`, `api/*.js` (the shared parts moved to `api/_ortak.js` and are
re-exported by `api/_lib.js`; `web/test/test_api.js`, `test_gpdata.js` and `test_producer.js` pass unchanged), `web/sunucu.py`.

## LS19-data (private mirror) and distribution restrictions

- The mirror (`yazicmert/LS19-data`, branch `data`) is read only at runtime by the Function with the encrypted
  secret `LS19_VERI_TOKEN`, exactly as on Vercel. Its contents are never written to the build output, a release, an
  artifact or a log. The data publisher (`cf-veri.yml`) does **not** read it.
- The Function serves the same thing the Vercel function served (`/api/gp`, `/api/supgp` responses), no more. It
  exposes no listing, no file names beyond the fixed set, and no raw-path proxy: only the 12 GP groups and 11 SupGP
  files are accepted.
- Producer of the mirror: a workflow in the private LS19-data repository (not visible from this repository); it is unchanged.

## Excluded from the public build

125 files (46.7 MiB) of `web/` are not published (Vercel published all of `web/`):

| Excluded | Files | Why |
|---|---:|---|
| `test/**` | 117 | development tests and fixtures (3.1 MiB) |
| `data/de440s.bsp`, `data/moon_pa_de440_200625.bpc` | 2 | JPL kernels (31.2 + 12.3 MiB), used by tests/tools only (`site: false` in `varliklar.mjs`); `de440s.bsp` is the only file over 25 MiB |
| `sunucu.py`, `__pycache__/` | 2 | local Python server |
| `baslat.bat`, `baslat.command` | 2 | local launchers |
| `package.json`, `BENIOKU.md` | 2 | local tooling/readme |
| `data/cache/`, dotfiles | 0 here | local live-data cache, editor files |

The build fails if any of these appear in `dist/`, or if any text file contains a token pattern
(`ghp_`, `github_pat_`, `gh[ousr]_`, private keys) or the value of `LS19_VERI_TOKEN`/`GITHUB_TOKEN`/`CLOUDFLARE_API_TOKEN` present in the build environment.

## API compatibility report

Validation rules come from one module (`api/_ortak.js`) used by Vercel, Cloudflare and the publisher. Every row is
checked by `deploy/cloudflare/test/run.mjs` in workerd.

| Endpoint | Parameters and validation (unchanged) | Status codes | Body | Cloudflare source | Difference from Vercel |
|---|---|---|---|---|---|
| `/api/gp?group=` | group ∈ 12 names, default `active` | 200, 400, 503 | OMM JSON array | private mirror (`gp_active.json`) when token set, else CelesTrak; streamed | `fmt=col` returns the raw array (client accepts both); `X-LS19-Kaynak`, `X-LS19-T` (time of the data, ms) |
| `/api/gp?catnr=` | `^\d{1,6}$`, ≥ 1 | 200, 400, 404 `{hata:'güncel yörünge verisi yok'}`, 503 | OMM array | CelesTrak, 2 h cache | none |
| `/api/supgp?file=` | file ∈ 11 names | 200, 400, 503 | OMM array | mirror `sup_<f>.json`, else CelesTrak | none (`SupGP · …` source header kept) |
| `/api/asteroids?set=` | `neo` \| `mb` | 200, 400, 503 | `{set, aciklama, kaynak, t, n, cols}` | prebuilt (`cf-veri`), gzip passthrough; build-time copy if GitHub refuses | data age up to 24 h + publish delay (Vercel: same 24 h bucket). No live fallback |
| `/api/sentry` | none | 200, 503 | `{kaynak, t, n, data}` | prebuilt; live JPL fallback | none |
| `/api/launches` | none | 200, 503 | `{kod, kaynak, t, yaklasan, gecmis}` | prebuilt LL2 (up to 4 runs/h, GitHub skips many); older than 6 h: the next 5 launches from RocketLaunch.Live joined with the rest of an LL2 catalogue of at most 3 days (`kod: 'rll'`) | Workers never query LL2 |
| `/api/sbdb?des=` | `^[A-Za-z0-9 ()/'\-]{1,40}$` | 200, 400, 503 | JPL response as is | live, cached 24 h, serial per isolate | none |
| `/api/horizons` | cmd ∈ 6 targets; dates `^\d{4}-\d\d-\d\d( \d\d:\d\d)?$`; step `^\d{1,3}[mhd]$` | 200, 400, 503 | `{cmd, ad, satirlar}` or `{cmd, hata}` | today's sky query prebuilt; anything else live, cached 12 h, range-retry logic shared | none |
| `/api/surum` | none | 200 | `{mod:'bulut', simdi, denetim_s, kaynaklar}` | computed | none |
| `/api/arsiv` | GET | 200 | `{acik, surum, kip, denetim}` | env + R2 binding | `kip: 'r2'` or `null`; `denetim.depo` instead of `anahtar` |
| `/api/arsiv/y/<yol>` | PUT, see `R2.md` | 201, 400, 403, 405, 411, 413, 415, 503, 507 | `{url, pathname, contentType}` | R2 | new (replaces Blob token issuing) |
| `/api/arsiv/d/<key>` | GET, model keys only | 200, 404, 503 | model bytes | R2 + Cache API | new |
| `/api/yapilandirma` | none | 200 | `{}` or `{g3dKey}` | static file | was 404 on Vercel |
| `/api/durum` | none | 200 | configuration flags (booleans), data ages | computed | was 404 on Vercel |
| anything else under `/api/` | n/a | 404 `{hata}`; non-GET on data endpoints 405 | | | Vercel returned its own 404 |

Common rules: errors are `{hata: "…"}` with `Cache-Control: no-store` (never cached at any layer); successful
responses carry a browser `max-age` (the client's `?v=<bucket>` changes the URL when data changes); upstream errors
fall back to a stale copy (`X-LS19-Bayat: 1`) up to 3 days (CelesTrak) / 7 days (JPL) / 30 days (prebuilt files);
no endpoint builds an upstream URL from unvalidated input (no open proxy). No CAPTCHA or bot challenge is added.
