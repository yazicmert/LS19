# Physics checks: run them on your own computer

*[Türkçe, with full explanations and expected output](README.md)*

These five calculations are too heavy for a web page, so the site links here instead. The scripts import the same modules the site runs (`web/js/`) and compare them with a separately written solution, a closed-form theory or a flight record. They are numerical checks, not mathematical proofs. Output is in Turkish; `TAMAM` / `UYGUN` means passed, `UYMUYOR` means outside the limit (exit code 1).

## Setup

You need Node.js 20 or newer ([nodejs.org](https://nodejs.org), or `winget install OpenJS.NodeJS.LTS` on Windows, `brew install node` on macOS). No Python and no `npm ci`. Check it in a new terminal:

```bash
node -v
```

Get the code (without Git: [download the ZIP](https://github.com/yazicmert/LS19/archive/refs/heads/main.zip), unpack it and `cd LS19-main`):

```bash
git clone --depth 1 https://github.com/yazicmert/LS19.git
```

```bash
cd LS19
```

Download the JPL data that scripts 2, 3 and 5 need (44 MB):

```bash
node tools/varliklar.mjs indir --grup cekirdek
```

## The checks

Times were measured with 2 cores on a machine that was also doing other work. Scripts 3, 4 and 5 use every core; set `LS19_CEKIRDEK` to limit them. Add `--uzun` for a longer run.

**1. Integrator** (1 s, no data). Order 5.18 measured (5 expected). The published Arenstorf orbit closes to 0.02 m. In low Earth orbit the error is 0.29 m after 3 hours but grows to 771 m after 5 days.

```bash
node ispat/1-cozucu.mjs
```

**2. Earth–Moon–Sun N-body path** (8 s). 200 random lunar transfers against a 16th-order solution in an inertial frame that reads body positions directly from JPL DE440. Median difference 1.7 m after one day, 9 m after three, 15 m at the Moon. With engine steps capped at 20 s it is 0.6 m after three days, so the gap comes from step size, not forces.

```bash
node ispat/2-nbody.mjs
```

**3. Low lunar orbit lifetime** (40 s). At 10° inclination, circular orbits at 30, 50 and 100 km hit the Moon after 3.2, 4.8 and 12.0 days; an independent gravity code and solver agree within 15 minutes. With a smooth Moon the 30 km orbit survives 30 days. The Apollo 16 subsatellite's node is not in our sources, so it is scanned; every trial crashes, after 30 to 48 days, and the real lifetime (35.0 days) falls inside that range. The range is wide, so this is not a day-by-day prediction. The subsatellites' orbit heights and inclinations come from a search summary of NASA SP-4029; we could not open the page itself. The Apollo 15 subsatellite does not crash in 60 days; over a year (`--uzun`) it dips to 7 km but still does not crash.

```bash
node ispat/3-alcak-yorunge.mjs
```

**4. Station-keeping at Lagrange points** (40 s, no data). 4,000 runs at each of three points. Mean yearly Δv and its spread match a theory derived again without the site's formula, within 0.3% and 2%.

```bash
node ispat/4-lagrange.mjs
```

**5. Lunar landing** (80 s). One landing is flown again from its thrust record with separate equations: 0.01 m apart at engine stop after 394 s. Then 100 missions with random cut-off and navigation errors: 100 land, so the 95% lower bound on success is 96%.

```bash
node ispat/5-inis.mjs
```

## What this does not show

Agreement here does not mean a real spacecraft would do the same. Solar radiation pressure, engine failures, terrain and propellant slosh are not modelled, and the error sizes are assumptions. Both sides also share the body masses, the JPL file reader and the GRAIL coefficient table; those have their own tests in `web/test/`.
