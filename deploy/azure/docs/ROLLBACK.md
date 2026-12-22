# Rollback

Three levels, from fastest to broadest. All commands run on the VM as `azureuser` with `sudo`.

## 0. Automatic rollback (no action needed)

Every deploy waits up to 120 s for the new release to be healthy (process running from the new directory, `/en` and
`/tr` render, `/api/missions` answers, `/robots.txt`). If it is not, `deploy.sh`:

1. marks the commit as failed (`/opt/lookstar19/shared/state/failed/<sha>`), so the timer does not retry it,
2. switches `current` back to the previous release and restarts,
3. checks the old release is healthy again, removes the failed release directory, and exits with an error.

If the deploy itself is interrupted in the middle (reboot, out of memory), `shared/state/pending.json` stays behind and the next
timer run finishes the check or the rollback. A build whose contents are rejected (checksum, structure) is marked as failed too.

See what happened:

```bash
journalctl -u lookstar19-deploy -n 80 --no-pager
```

```bash
sudo /opt/lookstar19/bin/deploy.sh --status
```

The next good commit on `main` deploys normally. To retry a failed commit anyway (e.g. after fixing a runtime secret):

```bash
sudo /opt/lookstar19/bin/deploy.sh --sha <full-sha> --force
```

## 1. Roll back to a release that is still on disk (seconds)

```bash
sudo /opt/lookstar19/bin/rollback.sh --list
```

```bash
sudo /opt/lookstar19/bin/rollback.sh
```

Without `--to` it goes to `previous`. A specific release:

```bash
sudo /opt/lookstar19/bin/rollback.sh --to <sha>
```

What it does: takes the deploy lock, validates the target release, switches `current` atomically, restarts, waits for
health, marks the release you left as failed, and **puts automatic deploys on hold** so the timer does not immediately
re-deploy the newest build. If the target release does not become healthy, the script switches back to the release that
was live and exits with an error, so a bad rollback target never leaves the site down. Downtime is one restart (a few seconds; nginx shows the 503 maintenance page meanwhile).

When a fixed commit is on `main` and built:

```bash
sudo /opt/lookstar19/bin/deploy.sh --unhold
```

```bash
sudo systemctl start lookstar19-deploy.service
```

`rollback.sh --no-hold` skips the hold (only useful if the newer commit is already marked failed).

## 2. Deploy an older build that is no longer on disk (about a minute)

Only 3 releases are kept on disk, but GitHub keeps artifacts for 7 days (`retention-days: 7`). Pick the commit from the
Actions tab (a green *Azure launch* run), then:

```bash
sudo /opt/lookstar19/bin/deploy.sh --sha <full-sha>
```

It goes through the same verification and health check, and sets the hold (explicit deploys are pins). Release `--unhold`
when you are done. If the artifact has expired, re-run that commit's workflow (*Actions → run → Re-run all jobs*), or
revert the change on `main` (preferred: `git revert`, push, normal deploy).

Emergency deploy from a file (e.g. downloaded on your laptop and copied with `scp`):

```bash
sudo /opt/lookstar19/bin/deploy.sh --file /home/azureuser/lookstar19-site-<sha>.tar.zst --sha <full-sha>
```

The `.sha256` file from the same artifact must sit next to the archive; put its `RELEASE.json` there too, so the commit
recorded inside the build is checked against `--sha`.

## 3. Send traffic back to Vercel (DNS, minutes)

Vercel stays deployed throughout the migration, so this is always available while the Vercel project exists:

1. Cloudflare → Zero Trust → Networks → Tunnels → your tunnel → **Public Hostname** → delete the `lookstar19.org`
   (and `www`) public hostnames. This removes the tunnel's CNAME records.
2. Cloudflare → DNS → Records → re-create the records you noted before the cutover (see `cloudflare/README.md`,
   step 6): typically `A lookstar19.org 76.76.21.21` and `CNAME www cname.vercel-dns.com`, with the proxy status you had.
3. Check with `curl -sI https://lookstar19.org/en | grep -i -E 'server|x-vercel'`.

Cloudflare-proxied records change within seconds; DNS-only records follow the TTL.

## 4. Remove the Azure setup entirely (non-destructive to the repo clone)

Only if you decide not to use Azure:

```bash
sudo systemctl disable --now lookstar19-deploy.timer lookstar19-monitor.timer lookstar19-maintain.timer lookstar19.service
```

```bash
sudo rm /etc/nginx/sites-enabled/lookstar19.conf
```

```bash
sudo systemctl reload nginx
```

`/opt/lookstar19` and `/etc/lookstar19` can then be deleted by hand; nothing else on the VM was changed apart from the
journald and sysctl drop-ins (`/etc/systemd/journald.conf.d/lookstar19.conf`, `/etc/sysctl.d/60-lookstar19.conf`) and
the nginx proxy snippet (`/etc/nginx/snippets/lookstar19-proxy.conf`); nginx's default site symlink was removed
and can be restored with `sudo ln -s ../sites-available/default /etc/nginx/sites-enabled/default`.

## Checklist after any rollback

```bash
sudo /opt/lookstar19/bin/healthcheck.sh --nginx
```

```bash
sudo /opt/lookstar19/bin/healthcheck.sh --url https://lookstar19.org
```

```bash
sudo /opt/lookstar19/bin/monitor.sh
```

If Cloudflare caches static assets (cache rule 1), no purge is needed: asset URLs are content-hashed, and nginx serves
the `previous` release's `/_next/static` too, so browsers holding pages from either release keep working.
