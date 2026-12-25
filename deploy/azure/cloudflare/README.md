# Cloudflare Tunnel for lookstar19.org

The tunnel replaces every inbound port. `cloudflared` on the VM makes **outbound** connections to Cloudflare and carries
requests for `lookstar19.org` to nginx on `127.0.0.1:8080`. The Azure NSG keeps only SSH from your IP. No public HTTP
or HTTPS port, no Azure load balancer, no Application Gateway, no public IP needed for the web traffic.

```
browser ──HTTPS──▶ Cloudflare edge (TLS, cache, WAF) ──tunnel (outbound from VM)──▶ cloudflared ─▶ nginx 127.0.0.1:8080 ─▶ Next.js 127.0.0.1:3000
```

> **Nothing here changes production DNS until step 6.** The Vercel deployment stays live while you test Azure on a
> separate test hostname.

## 0. Prerequisite: the zone must be on Cloudflare

Tunnel public hostnames only work for domains whose DNS is managed by Cloudflare (full setup: nameservers at Cloudflare).

- Cloudflare Dashboard → **Websites**: if `lookstar19.org` is listed and **Active**, continue.
- If it is not: **Add a site** → `lookstar19.org` → Free plan → let Cloudflare import the records → **compare every
  imported record with your current DNS provider** (apex and `www` pointing to Vercel, `ls19` for the simulator, MX/TXT
  records) → only then change the nameservers at your registrar. Importing the existing Vercel records unchanged keeps
  production on Vercel. Keep those records **DNS only** (grey cloud) for now if Vercel serves them, as Vercel recommends.

## 1. Create the tunnel (dashboard-managed)

1. Cloudflare Dashboard → **Zero Trust** (one-time: choose a team name, the Free plan, no card needed for Free) →
   **Networks → Tunnels** → **Create a tunnel**.
2. Connector type: **Cloudflared** → name: `lookstar19-azure` → **Save tunnel**.
3. Environment: **Debian**, architecture **64-bit**. The page shows install commands that contain the tunnel token
   (`eyJ…`). **Do not paste the token into chat, tickets or the repository.** Use it only on the VM (step 2).

## 2. Install cloudflared on the VM (systemd, token stored root-only)

On the VM:

```bash
# Cloudflare's apt repository (signed), then the package
sudo mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt-get update && sudo apt-get install -y cloudflared
```

```bash
# Install the systemd service with the token. Leading space + HISTCONTROL keeps the token out of bash history.
export HISTCONTROL=ignorespace
 sudo cloudflared service install <PASTE_TUNNEL_TOKEN_HERE>
```

`cloudflared service install` creates `/etc/systemd/system/cloudflared.service` (enabled, starts at boot, restarts on
failure). The token is the tunnel credential: it is readable by root only. To rotate it later: Zero Trust → Tunnels →
`lookstar19-azure` → **Refresh token**, then `sudo cloudflared service uninstall && sudo cloudflared service install <new token>`.

Check it:

```bash
systemctl status cloudflared --no-pager
journalctl -u cloudflared -n 30 --no-pager       # expect "Registered tunnel connection" (×4 by default)
```

The dashboard shows the tunnel as **Healthy**. Memory use of cloudflared is typically 20–40 MB (estimate; check with
`systemctl status cloudflared`).

Optional, to save memory and connections on the 1 GiB VM: Zero Trust → Tunnels → lookstar19-azure → **Edit**: nothing
needs changing; the defaults (QUIC, 4 connections to 2 data centres) are fine.

## 3. Add a TEST public hostname (does not touch the apex)

Zero Trust → Networks → Tunnels → `lookstar19-azure` → **Public Hostname** → **Add a public hostname**:

| Field | Value |
|---|---|
| Subdomain | `azure-test` (any unused name) |
| Domain | `lookstar19.org` |
| Path | *(empty)* |
| Service type | `HTTP` |
| URL | `127.0.0.1:8080` |

**Additional application settings → HTTP Settings → HTTP Host Header:** leave empty (nginx receives
`azure-test.lookstar19.org`; its config accepts any `*.lookstar19.org` and marks non-canonical hosts `noindex`).

This creates a *new* proxied CNAME `azure-test` → `<tunnel-id>.cfargotunnel.com`. It does not modify the apex or `www`.

Optional but recommended while testing: Zero Trust → **Access → Applications → Add → Self-hosted** for
`azure-test.lookstar19.org`, policy "Allow – emails – your address". The test site is then private.

Now test end to end from your computer:

```bash
curl -sI https://azure-test.lookstar19.org/en | head -20
```

and on the VM:

```bash
sudo /opt/lookstar19/bin/healthcheck.sh --nginx --url https://azure-test.lookstar19.org
node /opt/lookstar19/bin/smoke.mjs --base https://azure-test.lookstar19.org --sample 100 --concurrency 2 --no-live
```

(If Access protects the test hostname, run the smoke test on the VM against `http://127.0.0.1:8080 --host lookstar19.org`
instead.)

## 4. Cache rules (static assets at the edge, nothing dynamic)

The Azure VM's outbound traffic is the scarce resource (treat 15 GB/month as the budget). Static assets are ~90 % of the
bytes of a page view with 3D models, so they must be served by Cloudflare's cache.

What Cloudflare does **by default**: caches `.js`, `.css`, `.jpg`, `.png`, `.webp`, `.svg` and similar by extension;
does **not** cache HTML, JSON, or `.glb`. Default behaviour already never caches HTML pages, so dynamic pages and ISR
behave exactly as the origin decides.

Dashboard → `lookstar19.org` → **Caching → Cache Rules → Create rule** (Free plan allows 10):

**Rule 1 — "lookstar19 static assets"**

- When incoming requests match: **Custom filter expression** → *Edit expression*:
  ```
  (http.host eq "lookstar19.org" and (starts_with(http.request.uri.path, "/_next/static/") or starts_with(http.request.uri.path, "/models/") or starts_with(http.request.uri.path, "/tex/") or starts_with(http.request.uri.path, "/gok/") or starts_with(http.request.uri.path, "/disk/") or starts_with(http.request.uri.path, "/yol/") or starts_with(http.request.uri.path, "/geo/") or starts_with(http.request.uri.path, "/mini/")))
  ```
- Cache eligibility: **Eligible for cache**
- Edge TTL: **Use cache-control header if present, bypass cache if not**
- Browser TTL: **Respect origin TTL**
- Serve stale content while revalidating: on (default)

The origin already sends: `/_next/static/*` → `public, max-age=31536000, immutable` (hashed file names, safe forever);
`/models/`, `/tex/`, `/gok/`, `/disk/` → one day with long `stale-while-revalidate`; `/yol/`, `/geo/`, `/mini/` → one hour.

**Rule 2 — "lookstar19 API (public data, origin TTL)"** *(recommended)*

The three API routes return public, non-personal JSON with explicit CDN lifetimes (`/api/sat`: `s-maxage=1800`,
`/api/sb` and `/api/missions`: `s-maxage=86400`). That is how Vercel's CDN served them; replicating it keeps the JPL
proxy queue and the VM idle for repeated searches.

- Expression: `(http.host eq "lookstar19.org" and starts_with(http.request.uri.path, "/api/"))`
- Cache eligibility: **Eligible for cache**; Edge TTL: **Use cache-control header if present, bypass cache if not**;
  Browser TTL: **Respect origin TTL**. The query string is part of the cache key by default (keep it).
- Errors are sent with `Cache-Control: no-store` by the app, so a failed upstream call is not cached.

**HTML pages: leave uncached at the edge (default).** Next.js varies page responses by the `RSC`, `Next-Router-*`
request headers. Cloudflare ignores `Vary`, so caching HTML URLs could serve a React Server Component payload to a
browser expecting HTML. ISR on the VM already serves pages from its own cache in milliseconds; edge-caching HTML is an
optional later optimisation (see `../docs/RESOURCES.md`, "Further savings") and should only be done with a rule that
excludes requests carrying an `RSC` header.

**Never cache (no rule needed, documented for clarity):** there are no cookies, logins or user-specific responses
anywhere in the site; no request body is accepted. If such features are ever added, add a Cache Rule
"Bypass cache" for them first.

## 5. Zone settings that matter for this site

Dashboard → `lookstar19.org`:

| Setting | Where | Value | Why |
|---|---|---|---|
| SSL/TLS encryption mode | SSL/TLS → Overview | **Full** | Tunnel traffic is encrypted by the tunnel itself; *Full* keeps the Vercel records working too |
| Always Use HTTPS | SSL/TLS → Edge Certificates | **On** | |
| Minimum TLS Version | SSL/TLS → Edge Certificates | **1.2** | |
| HSTS | SSL/TLS → Edge Certificates | enable **after** cutover is stable (start with max-age 1 month, no preload) | hard to undo |
| Brotli / compression | Speed | default (on) | nginx sends gzip; Cloudflare recompresses for browsers |
| Rocket Loader | Speed → Optimization | **Off** | rewrites `<script>` tags; conflicts with the CSP and React hydration |
| Email Address Obfuscation | Scrape Shield | **Off** | injects a script and rewrites HTML |
| Automatic HTTPS Rewrites | SSL/TLS → Edge Certificates | On (harmless) | |
| Browser Integrity Check | Security → Settings | On (default) | |
| Bot Fight Mode | Security → Bots | optional; if on, verify `/api/*` calls from the site still work | can challenge XHR |

`www.lookstar19.org` → apex: either keep `www` routed through the tunnel (nginx answers `301 https://lookstar19.org…`),
or create **Rules → Redirect Rules → Single Redirect**: *hostname equals `www.lookstar19.org`* → dynamic
`concat("https://lookstar19.org", http.request.uri.path)`, status **301**, preserve query string. The redirect rule
answers at the edge without reaching the VM (recommended).

## 6. Production cutover (manual, only after every check in `../docs/MIGRATION.md` passes)

1. Zero Trust → Tunnels → `lookstar19-azure` → Public Hostname → **Add a public hostname**: subdomain *(empty)*,
   domain `lookstar19.org`, service `HTTP` `127.0.0.1:8080`.
   If Cloudflare reports that a record already exists, first go to DNS → Records, note the current apex record
   (it points to Vercel; write the value down for rollback) and delete it, then add the public hostname again.
   This creates the proxied CNAME `lookstar19.org` → `<tunnel-id>.cfargotunnel.com` (CNAME flattening at the apex).
2. Add `www` the same way (or the redirect rule above; then `www` needs a proxied DNS record, e.g. CNAME `www` →
   `lookstar19.org`, proxied).
3. Verify: `curl -sI https://lookstar19.org/en` shows `server: cloudflare` and **no** `x-vercel-*` headers.
4. In Vercel: keep the project, but remove `lookstar19.org`/`www` from the project's Domains only after Azure has served
   traffic without problems for a few days. Until then Vercel is the instant rollback (step 7).

## 7. DNS rollback to Vercel (if Azure misbehaves after cutover)

DNS → Records → edit the apex record back to the value you noted (Vercel: `A 76.76.21.21` or the CNAME Vercel showed),
proxy status as it was before. With Cloudflare as the DNS provider this takes effect within a minute or two (proxied
records have no client-side TTL). The tunnel can stay; it simply receives no apex traffic.

## Troubleshooting

| Symptom | Check |
|---|---|
| Cloudflare error 1033 | `systemctl status cloudflared`; the tunnel is down or the token was rotated |
| Cloudflare 502 "Bad gateway" | nginx down: `systemctl status nginx`; `curl -I -H 'Host: lookstar19.org' http://127.0.0.1:8080/en` |
| lookstar19 "restarting" page (503) | Next.js down/restarting: `systemctl status lookstar19`, `journalctl -u lookstar19 -n 100` |
| 429 for real users | raise `rate`/`burst` in `/etc/nginx/sites-available/lookstar19.conf` (`ls19_nav`, `ls19_pf`), then `sudo systemctl restart nginx` |
| Stale asset after deploy | static paths are cached by URL; hashed `/_next/static` never goes stale. For `/models` etc. purge in Caching → Configuration → Custom Purge |
