// İniş seyrüseferi örnekleme ve süzgeç denetimleri. Tam uçuşlar test_landnav.js içinde.
import assert from 'node:assert/strict';
import { LandNav, NAV } from '../js/landnav.js';
import { rng } from '../js/random.js';

const Rf = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const rs = [0, 0, 1738], vrel = [0, 0, 0], a = [0.001, 0.002, 0.002];
const obs = { Rf, h: 1000, vrel };
function setup(options = {}, epoch = 0) {
  const nav = new LandNav({ seed: 7, alt: { drop: 0 }, vel: { drop: 0 }, trn: { drop: 0 }, ...options });
  nav.init(epoch, rs, vrel, Rf);
  return nav;
}

// Bir sensörü kapatınca diğer sensörlere atanan gürültü değişmemeli.
// Ölçümün durum düzeltmesini ayırarak aynı gerçek durum ve aynı kestirim üzerinden karşılaştır.
function readings(options) {
  const nav = setup(options), measurements = [];
  nav.scalar = (row, y) => { measurements.push(y); return { ok: true }; };
  for (let i = 1; i <= 3; i++) {
    nav.propagate(2 * i, a, rs);
    nav.measure(2 * i, { ...obs, h: i === 1 ? 1200 : 800 });
  }
  return { measurements, imu: nav.e };
}
{
  const all = readings({});
  const drop = readings({ faults: [{ sensor: 'alt', drop: true, above: 1000 }] });
  assert.deepEqual(drop.imu, all.imu);
  assert.deepEqual(drop.measurements, all.measurements.slice(1));
  const noCamera = readings({ trn: false });
  assert.deepEqual(noCamera.imu, all.imu);
  assert.deepEqual(noCamera.measurements, all.measurements.filter((_, i) => i % 7 < 4));
  assert.notDeepEqual(readings({ seed: 0 }).imu, readings({ seed: 1 }).imu);
  assert.notEqual(rng(0).normal(), rng(1).normal());
}
{
  const nav = setup({}, 70500);
  for (let i = 0; i <= 100; i++) {
    const t = 70500 + i * 0.3;
    nav.measure(t, obs);
    nav.measure(t, obs);
    assert.equal(nav.st.vel.n, 3 * Math.floor((i * 0.3 + 1e-9) / NAV.DT));
  }
  nav.measure(70540, obs);
  assert.equal(nav.st.vel.n, 16 * 3); // atlanan çağrılar aynı ölçümü çoğaltmaz
  nav.init(70500, rs, vrel, Rf);
  const fresh = setup({}, 70500);
  for (const key of ['e', 'P', 'st', 'ev', 'ba', 'mu', 'bAlt']) assert.deepEqual(nav[key], fresh[key]);
  nav.propagate(70501, a, rs); fresh.propagate(70501, a, rs);
  assert.deepEqual(nav.e, fresh.e);
}
{
  const nav = setup({ trn: false, vel: { hOn: 0 }, alt: { bias: 0, drop: 0, sigRel: 0, sig0: 0.01 },
    faults: [{ sensor: 'alt', bias: 3000 }, { sensor: 'alt', drop: true, below: 900 }] });
  for (let i = 1; i < NAV.PERSIST; i++) nav.measure(i * NAV.DT, obs);
  nav.measure(NAV.PERSIST * NAV.DT, { ...obs, h: 800 });
  nav.measure((NAV.PERSIST + 1) * NAV.DT, obs);
  assert.equal(nav.st.alt.ys.length, 1);
  assert.equal(nav.st.alt.dead, false);
  assert.equal(nav.st.alt.nRej, NAV.PERSIST);
}
{
  const nav = setup({ imu: { mis: 0, noise: 0 } }), before = nav.e.slice();
  nav.propagate(10, vrel, rs, 0);
  for (let i = 0; i < 3; i++) {
    const expected = before[i] + 10 * before[i + 3] + 50 * nav.ba[i];
    assert.ok(Math.abs(nav.e[i] - expected) < 1e-11);
  }
  const state = nav.e.slice(), P = nav.P.map((row) => row.slice());
  for (const [y, variance] of [[0, 0], [1, -1], [NaN, 1]]) {
    assert.equal(nav.scalar([0, 0, 0, 0, 0, 0], y, variance).ok, false);
  }
  assert.deepEqual(nav.e, state);
  assert.deepEqual(nav.P, P);
}
{
  // Tam 6×6 matris çarpımıyla bağımsız karşılaştırma. Çapraz terimleri sıfır olmayan P.
  const nav = setup({ imu: { bias: 0, noise: 0 } });
  nav.scalar([0.3, 0, 0.6, 0.4, 0.1, 0.2], 0.2, 1);
  const phi = nav.P.map((row, i) => row.map((_, j) => (i === j ? 1 : j === i + 3 ? 2 : 0)));
  const transpose = (m) => m[0].map((_, j) => m.map((row) => row[j]));
  const multiply = (m, n) => m.map((row) => transpose(n).map((col) => row.reduce((s, x, k) => s + x * col[k], 0)));
  const expected = multiply(multiply(phi, nav.P), transpose(phi));
  nav.covProp(2);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    assert.ok(Math.abs(nav.P[i][j] - expected[i][j]) < 1e-10);
    assert.equal(nav.P[i][j], nav.P[j][i]);
  }
}
console.log('TAMAM — sensör bağımsızlığı, ölçüm saati, yeniden başlatma, hata yayılımı ve kovaryans');
