import fs from 'fs';
import assert from 'node:assert/strict';
import * as EO from '../js/earth.js';
import { tOfUtcMs } from '../js/live.js';
import * as E from '../js/engine.js';
E.loadEphemeris(JSON.parse(fs.readFileSync(new URL('../data/rocsim_eph_2026Q4.json', import.meta.url))));
const R = JSON.parse(fs.readFileSync(new URL('./ref_engine.json', import.meta.url)));
const md = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
const mmd = (A, B) => Math.max(...A.map((r, i) => md(r, B[i])));
R.ts.forEach((t, i) => {
  assert.ok(md(E.moonPos(t), R.moon[i]) < 1e-8 && md(E.moonVel(t), R.moonv[i]) < 1e-12, 'Ay efemerisi');
  assert.ok(md(E.sunPos(t), R.sun[i]) < 1e-6, 'Güneş efemerisi');
  assert.ok(mmd(E.moonIcrfToMe(t), R.me[i]) < 1e-10 && mmd(E.earthIcrfToItrf(t), R.itrf[i]) < 1e-12, 'ICRF dönüşümleri');
});
assert.ok(md(E.accel(1200000, [7000, 1000, 500], 'E'), R.accE) < 1e-14, 'Dünya merkezli ivme');
// ref_engine, GRAIL eklenmeden önceki J2/C22 kuvvet modeliyle üretilmiştir.
const degree = E.OPTS.moonGravDeg;
E.OPTS.moonGravDeg = 0;
assert.ok(md(E.accel(1434000, [1200, -900, 700], 'M'), R.accM) < 1e-14, 'Ay merkezli ivme, J2/C22');
E.OPTS.moonGravDeg = degree;
assert.equal(E.utcString(1451718.0653762019), R.utc);
const st = new E.State(1100000.0, [-20000.0, 150000.0, 80000.0], [-0.8, 0.6, 0.35], 'E');
const P = new E.Propagator(st, E.dummyVehicle(), 1800.0);
const t0 = performance.now();
P.runUntil(1100000.0 + 3 * 86400);
console.log('coast', (performance.now() - t0).toFixed(1), 'ms', P.s.central, R.coast.central, 'dr km', md(P.s.r, R.coast.r).toExponential(3), 'dv', md(P.s.v, R.coast.v).toExponential(3));

assert.equal(P.s.central, R.coast.central);
assert.ok(md(P.s.r, R.coast.r) < 1e-6 && md(P.s.v, R.coast.v) < 1e-9, 'üç günlük süzülme referansı');

// Zamandan bağımsız kütleçekim alanında (v, h) → (−v, −h) aynı konuma götürür.
// 100 km irtifada geri adım da ileri adımla aynı GRAIL değerlendirmesini kullanmalı.
{
  const ep = E.provider(), epoch = 1300000;
  E.setProvider({ ...ep, moonPos: () => ep.moonPos(epoch), sunPos: () => ep.sunPos(epoch),
    moonIcrfToPa: () => ep.moonIcrfToPa(epoch) });
  const s = new E.State(epoch, [1830, 120, -15], [-0.3, 0.8, 1.4], 'M');
  const reverse = new E.State(epoch, s.r, E.scale(s.v, -1), 'M');
  for (const h of [1, 2, 15]) {
    const [r, v] = E.dopriStep(s, h), [rr, vv] = E.dopriStep(reverse, -h);
    assert.ok(md(r, rr) < 1e-12 && md(v, E.scale(vv, -1)) < 1e-14, 'Ay yörüngesinde adım simetrisi, h = ' + h);
  }
}

// UTC gece yarısından hemen önceki 1 Unix saniyesi, artık saniye eklenince 2 TT saniyesi sürer.
const data = JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url)));
EO.loadEarthOrientation(data);
E.setProvider(null);
const midnight = Date.parse('2017-01-01T00:00:00Z'), t = tOfUtcMs(midnight);
E.setProvider(E.liveProvider(null, EO, {}));             // dönüşümler efemeris sorgulamamalı
for (const jd of data.leap_jd) {
  const ms = (jd - 2440587.5) * 86400000, after = E.tFromUtcMs(ms);
  assert.ok(Math.abs(after - E.tFromUtcMs(ms - 1000) - 2) < 0.0001);
  for (const u of [ms - 100, ms, ms + 100]) {
    assert.equal(tOfUtcMs(u), E.tFromUtcMs(u));
    assert.ok(Math.abs(E.utcMsFromT(tOfUtcMs(u)) - u) < 0.1, 'UTC gidiş-dönüş < 0,1 ms');
  }
}
assert.equal(E.utcString(t - 1.1), '2016-12-31 23:59:59.9 UTC');
assert.equal(E.utcString(t - 0.5), '2016-12-31 23:59:60.5 UTC');
assert.equal(E.utcString(t - 0.01), '2017-01-01 00:00:00.0 UTC');
assert.equal(E.utcString(t + 59.99), '2017-01-01 00:01:00.0 UTC');
console.log('TAMAM UTC ↔ TT, ' + data.leap_jd.length + ' artık saniye ve yuvarlama');
