# Resource usage: measured vs. estimated

**Measured** numbers come from the test environment used to build this deployment: Ubuntu 24.04 container, 4 vCPU,
16 GB RAM, no swap, Node 22, nginx 1.24.0, the production build of this commit run from a root-owned release as the
non-root service user, memory-capped with a cgroup where stated. **Estimated** numbers are for the real
Standard_B2ats_v2 VM (2 vCPU burstable, 1 GiB, 836 MiB visible, 2 GiB swap) and have **not** been measured there; check
them with `monitor.sh` after the first deploy.

## Memory

| Component | Measured (test env) | Estimate on the VM |
|---|---|---|
| Next.js, idle after start | RSS 133–142 MB | similar |
| after first page renders | 175–185 MB | similar |
| after satellite data loaded (7 MB GP file → ~17k records in memory, 1 h cache) | 283–300 MB | similar |
| under load, 2000 sitemap pages at concurrency 10, `--max-old-space-size=256` | peak 386 MB, settles ~340 MB | 340–390 MB; brief swap use possible |
| same load, heap unlimited (V8 default) | up to 497 MB | V8 default heap on 836 MiB RAM ≈ 200–260 MB (estimate) |
| nginx (master + 2 workers) | 2.4 MB + ~5–6 MB/worker | ~15 MB |
| cloudflared | not measured (no tunnel in test env) | 20–40 MB (typical) |
| deploy run (curl, unzip, zstd, tar) | short-lived, < 30 MB | < 30 MB for ~1 min every deploy |
| Ubuntu + systemd + journald + sshd + Azure agent | n/a | 250–350 MB (VM showed ~566 MiB free at idle before this setup) |

**Heap limit choice (measured in a 480 MB cgroup):**

| `--max-old-space-size` | Result |
|---|---|
| 128 MB | crashed (V8 heap OOM) at 400 pages, concurrency 6 |
| 192 MB | crashed at concurrency 6; survived sequential traffic (RSS 289 MB) |
| 224 MB | passed 2000 pages at concurrency 10, peak RSS 354 MB |
| **256 MB (chosen)** | passed 2000 pages at concurrency 10, peak RSS 386 MB, 62 req/s, p95 214 ms |
| 320 MB | passed, peak RSS 420 MB |

256 MB gives one step of headroom above the smallest passing value without letting the heap grow into the OS's memory.

**systemd limits** (`lookstar19.service`): `MemoryHigh=450M` (above the measured 386 MB peak; the kernel starts
reclaiming/swapping the service there instead of killing it), `MemoryMax=650M` (hard stop well below RAM+swap so a leak
cannot take SSH and the OS down with it), `OOMPolicy=stop` plus `Restart=always` with back-off. These values are
derived from the measurements above; they were exercised in a cgroup in the test environment, not on the VM itself.
If `monitor.sh` reports the service near `MemoryHigh` regularly on the VM, raise `MemoryHigh` (e.g. 500M) before
touching the heap.

**Budget on the VM (estimate):** OS 300 MB + Next 340–390 MB + nginx 15 MB + cloudflared 30 MB ≈ 690–735 MB of 836 MiB.
Normal traffic fits in RAM; bursts (crawler storms, first satellite-data load right after a restart) can push ~50–100 MB
into swap. `vm.swappiness=10` keeps the kernel from swapping the app out pre-emptively. This is why **two Node processes
cannot run side by side** (blue/green), and why builds never run on the VM (the build needs `node_modules` of 486 MB plus a multi-process
build; it would compete with the live site for the same 836 MiB).

## CPU

- Measured: 62–76 req/s on 4 vCPU for server-rendered pages (mostly ISR-cached after first hit). Static assets are
  served by nginx from disk and by Cloudflare's cache, not by Node.
- Estimate on B2ats_v2: 20–35 req/s for uncached renders. The VM earns CPU credits at a 20 % baseline per vCPU;
  sustained 100 % drains credits and the VM is throttled to baseline. `monitor.sh` reports CPU and **steal** time; steal
  rising above ~20 % means credits are exhausted. Cloudflare caching of static assets (cache rule 1) is the main lever.
- A deploy costs ~10–20 s of CPU (unzip + zstd + tar) at low priority (`Nice=10`, idle IO class, `CPUWeight=20`).

## Disk

| Item | Measured size |
|---|---|
| artifact download (zip of `.tar.zst`) | 63–66 MB |
| one extracted release | 173 MB |
| 3 releases kept + one being installed | ~700 MB peak |
| ISR route cache | starts at 0, grows with crawling; trimmed daily above 2 GB (`LS19_ROUTE_CACHE_MAX_MB`) |
| journald | capped at 300 MB, keeps 2 GB free |

The 64 GB disk has ~57 GB free; disk is not a constraint. `deploy.sh` refuses to download unless free space exceeds 4× the
artifact size plus 300 MB.

## Network

- Outbound per deploy: ~65 MB from GitHub (only when there is a new successful build on `main`).
- Polling: one small API request every ~5 min (~300 requests/day; GitHub allows 5000/h per token).
- Satellite data: 7 MB from `raw.githubusercontent.com` at most once per hour for the satellite catalogue cache, plus
  7 MB per uncached launch-detail render (see "Known limitations" in `AUDIT.md`).
- Inbound bandwidth to Azure is free; outbound from Azure is free up to 100 GB/month on most offers, and Cloudflare
  serves cached assets without touching the VM. Measured gzip sizes: `/en` 40 KB, `/tr` 41 KB, typical section pages
  6–20 KB, API answers 2.6–7.8 KB, first-load JS of `/en` 278 KB, `bennu.glb` 554 KB, all satellite models together 26 MB.

## GitHub Actions minutes and storage

- `azure-launch.yml`: measured locally ~42 s for a cold build and ~7.5 s warm; on a GitHub runner expect 4–7 minutes
  in total (checkout, `npm ci`, models, build, packaging, smoke test).
- Artifact storage: ~65 MB per run, kept 7 days, uploaded without re-compression (`compression-level: 0`).
- `concurrency` cancels superseded runs on `main`, so a burst of pushes builds once.

## Further savings, if ever needed

1. Cloudflare cache rule for HTML (not done: pages vary by RSC headers; needs care to avoid serving RSC payloads as HTML).
2. Lower `--max-old-space-size` to 224 (passed the same load test, peak 354 MB) at the cost of headroom.
3. Raise `revalidate` on pages that call LL2/JPL to reduce outbound calls and CPU.
4. Make `lib/launch-objects.js` reuse the in-memory catalogue from `lib/satcat-live.js` instead of downloading 7 MB per
   render (app change; not done, because this task does not change application behaviour).
5. Disable unused Ubuntu services (snapd, ModemManager, multipathd) to free 30–80 MB, after checking you do not use them.
