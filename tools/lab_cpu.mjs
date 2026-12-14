// node tools/lab_cpu.mjs [web/js dizini] — duvar saati yerine sürecin kullandığı CPU.
// Karşılaştırma için önceki sürümün JS dizini de verilebilir. Testlerde süre eşiği yoktur.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const base = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + '/') : new URL('../web/js/', import.meta.url);
const G = await import(new URL('lagrange.js', base));
const { selectSats } = await import(new URL('impact.js', base));
const now = Date.UTC(2026, 11, 14);
const view = { x0: -1.8, x1: 1.8, y0: -1.1, y1: 1.1 }, mu = G.SYSTEMS.em.mu;
const catalog = Array.from({ length: 17000 }, (_, i) => ({
  id: i + 1,
  r: { durum: i % 9 === 0 ? 'high' : 'decaying', reentryMs: now + ((i * 433) % 7000 - 40) * 864e5 },
  o: { OBJECT_ID: (1990 + i % 37) + '-004A', OBJECT_NAME: 'SAT ' + i },
}));

function measure(name, count, operation, expected) {
  const times = [];
  for (let round = 0; round < 7; round++) {
    const start = process.cpuUsage();
    let sum = 0;
    for (let i = 0; i < count; i++) sum += operation(i);
    const { user, system } = process.cpuUsage(start);
    times.push((user + system) / 1000);
    assert.equal(sum, expected);
  }
  console.log(name, times.sort((a, b) => a - b)[3], 'ms (medyan CPU)');
}

const grid = G.EnergyGrid ? new G.EnergyGrid() : null;
measure('180 enerji haritası (220 × 120)', 180, (i) => {
  const C = 2.9 + i / 500;
  const mask = grid ? grid.mask(C, mu, view, 220, 120) : G.forbiddenGrid(C, mu, view, 220, 120);
  let sum = 0;
  for (const cell of mask) sum += cell;
  return sum;
}, 949050);

measure('60 arama (17.000 uydu)', 60, (i) => {
  const a = selectSats(catalog, { now, ctl: '10', q: 'SAT ' + i % 10, groupOf: (id) => id % 12 });
  return a.n1 + a.n5 + a.sel.length + a.alive.length + a.nHigh;
}, 1261374);

// 100 tohum × 3 güdüm. Yalnız her yeni uçuşun ardından özetin hazırlanmasını ölçer.
const stats = await import(new URL('mcstats.js', base));
const methods = ['opt', 'free', 'zem'];
const flights = Array.from({ length: 100 }, (_, i) => methods.map((landing) => ({
  seed: i + 1, landing, prop: 300 + Math.sin(i + 1), miss: (i + 1) % 8, vh: 0.3, vz: -1.7,
  dvTotal: 5001 + i, grade: 'ok', ok: true, mcc: (i + 1) % 2,
}))).flat();
measure('300 karşılaştırma özeti', 1, () => {
  const series = stats.TrialSeries ? new stats.TrialSeries(methods) : null;
  let sum = 0;
  for (let i = 0; i < flights.length; i++) {
    let summary;
    if (series) {
      series.add(flights[i]);
      summary = series.snapshot();
    } else {
      const runs = flights.slice(0, i + 1);
      stats.summarize(runs);
      summary = stats.compareGuidance(runs);
    }
    sum += summary.rows.reduce((n, row) => n + row.s.n, 0) + (summary.paired.free?.dProp?.[1] || 0);
  }
  return sum;
}, 45150);

// Aynı fizik ve ölçüm zamanlarıyla yalnız iniş seyrüseferini ölç. Araç dinamiği dahil değildir.
const { LandNav } = await import(new URL('landnav.js', base));
const Rf = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], rs = [0, 0, 1738], a = [0.001, 0.002, 0.002];
const observation = { Rf, h: 1000, vrel: [0, 0, 0] };
measure('180.000 IMU adımı ve 9.000 ölçüm döngüsü', 30, (i) => {
  const nav = new LandNav({ seed: i + 1, vel: { drop: 0 } });
  nav.init(0, rs, observation.vrel, Rf);
  for (let step = 1; step <= 6000; step++) {
    const t = step / 10;
    nav.propagate(t, a, rs);
    if (step % 20 === 0) nav.measure(t, observation);
  }
  assert.ok(nav.e.every(Number.isFinite) && nav.P.every((row) => row.every(Number.isFinite)));
  return nav.st.vel.n / 3;
}, 9000);
