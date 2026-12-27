// 2) Ay yolu: görev motorunun N-cisim yörüngesi, JPL'in gezegen konumlarıyla barisentrik çözülen bağımsız yolla karşılaştırılır.
import * as E from '../web/js/engine.js';
import { makeLive } from '../web/js/live.js';
import { BODIES } from '../web/js/ephem.js';
import { truePoleFast } from '../web/js/earth.js';
import { quantile } from '../web/js/mcstats.js';
import { baslik, satir, bitir, say, sec, jpl, json, gbs, boy, topla, ic, carp, ayCekimi, ayDonus } from './ortak.mjs';

baslik('2) Dünya–Ay–Güneş N-cisim yolu', 'motorun Dünya\'dan Ay\'a yolu, bağımsız çözümden Ay\'a varışta on metreler ölçeğinde ayrılır; farkın kaynağı adım boyudur, kuvvetler aynıdır.',
  'rastgele Ay yolları. Motor: Dünya merkezli, 5. mertebe, kendi tümlediği gök cisimleri. Bağımsız: Güneş sistemi kütle merkezli, 16. mertebe,\n        gök cisimleri doğrudan JPL DE440 dosyasından, Ay çekimi ayrı kodla.');

const { spk, pck, eo } = jpl(), t0 = json('designs_default.json').tStart, K = makeLive(spk, pck, eo, t0), et = (t) => K.et0 + t - t0;
const GM = Object.fromEntries(BODIES.map((b) => [b.id, b.gm])), C2 = 299792.458 ** 2, J2 = 1.0826267e-3 * 1.5 * GM[399] * 6378.1363 ** 2;

// Eylemsiz çerçeve: başlangıçta Dünya ile aynı yerde ve hızda, sonra düz gider (barisentrikten yalnız sabit hızla farklı: hareket denklemi aynı, yuvarlama hatası küçük)
const [D0, V0] = K.spk.ssb(399, et(t0)), cisim = (id, t) => {
  const e = et(t), [R, V] = K.spk.ssb(id, e), W = topla(V, V0, -1);
  return [topla(topla(topla(R, D0, -1), V0, K.et0 - e), W, t - t0 - (e - K.et0)), W];   // son terim: J2000'den sayılan saniyenin yuvarlama payı (10⁻⁷ s; Dünya bu sürede 3 mm gider)
};
// eylemsiz ivme: 11 noktasal kütle + Dünya J2 + Ay'ın küresel harmonikleri + Güneş'in görelilik (1PN) terimi
function turev(t, y) {
  const r = y.slice(0, 3), v = y.slice(3), a = [0, 0, 0], ekle = (b, k = 1) => { a[0] += k * b[0]; a[1] += k * b[1]; a[2] += k * b[2]; };
  for (const { id } of BODIES) {
    const [R, V] = cisim(id, t), d = topla(r, R, -1), n = boy(d);
    if (id === 301 && n < 150000) { const D = ayDonus(K.pck.angles(et(t))[0]); ekle(D.ters(ayCekimi(D.duz(d), GM[301], n < 6000 ? 60 : n < 20000 ? 12 : 4))); continue; }
    ekle(d, -GM[id] / n ** 3);
    if (id === 399) { const p = truePoleFast(E.jdTdb(t)), z = ic(d, p), k = J2 / n ** 5; ekle(d, k * (5 * z * z / (n * n) - 1)); ekle(p, -2 * k * z); }
    if (id === 10) { const w = topla(v, V, -1), k = GM[10] / (C2 * n ** 3); ekle(d, k * (4 * GM[10] / n - ic(w, w))); ekle(w, 4 * k * ic(d, w)); }
  }
  return [...v, ...a];
}

// rastgele Ay yolu: 185 km'de, Ay'ın 3,5–4,5 gün sonraki yerinin karşısından, Ay uzaklığına yetişen hızla
let tohum = 7; const u = () => { tohum = (tohum * 48271) % 2147483647; return tohum / 2147483647; };
function yol() {
  const T = 86400 * (3.5 + u()), m = E.moonPos(t0 + T), d = boy(m), x = m.map((c) => -c / d), n0 = carp(m, E.moonVel(t0 + T)), n = n0.map((c) => c / boy(n0)), q = carp(n, x), eg = 0.6 * (u() - 0.5), on = 0.3 * (u() - 0.5);
  const s = topla(q.map((c) => c * Math.cos(eg)), n, Math.sin(eg)), e = topla(x.map((c) => c * Math.cos(on)), s, Math.sin(on)), g = topla(s.map((c) => c * Math.cos(on)), x, -Math.sin(on));
  const r = E.R_E + 185, a = (r + d * (1 + 0.15 * u())) / 2; return { r: e.map((c) => c * r), v: g.map((c) => c * Math.sqrt(GM[399] * (2 / r - 1 / a))) };
}

const n = sec(2, 200, 3000), nInce = sec(1, 10, 50), an = ['1. gün', '3. gün', "Ay'a varış"], fark = [[], [], []], ince = []; let enYakin = Infinity, enUzak = 0;
for (let i = 0; i < n; i++) {
  const { r, v } = yol(), motor = (hmax) => new E.Propagator(new E.State(t0, r, v, 'N'), E.dummyVehicle(), hmax, 1, { nbody: true }), P = motor(1800);
  let y = [...r, ...v], t = t0, enAz = Infinity;
  const git = (son, her) => { ({ t, y } = gbs(turev, y, t, son, { tol: 1e-6, olcek: (k) => (k < 3 ? 1 : 1e-3), h: 60, hmax: 20000, her })); };
  const olc = (Q, h) => { Q.runUntil(t); h.push(boy(topla(Q.s.r, topla(y, cisim(399, t)[0], -1), -1)) * 1000); };
  git(t0 + 86400); olc(P, fark[0]);
  git(t0 + 3 * 86400); olc(P, fark[1]); if (i < nInce) olc(motor(20), ince);
  git(t0 + 8 * 86400, (tt, yy) => { const d = boy(topla(yy, cisim(301, tt)[0], -1)); const son = d > enAz || d < 10000; enAz = Math.min(d, enAz); return son; }); olc(P, fark[2]);   // varış: 10.000 km'nin içi ya da en yakın an
  enYakin = Math.min(enYakin, enAz); enUzak = Math.max(enUzak, enAz);
  if (i < 5) console.log(`yol ${i + 1}: Ay'a varış ${say(enAz, 0).padStart(6)} km'de; fark ${fark.map((h) => say(h[i])).join(' / ')} m (${an.join(' / ')})`);
}
console.log(`… toplam ${n} yol; Ay'a varış uzaklıkları ${say(enYakin, 0)} – ${say(enUzak, 0)} km\n`);
const yaz = (ad, h, sinir) => satir(ad, `${say(quantile(h, 0.5))} / ${say(Math.max(...h))} m`, `en büyük ${sinir} m`, Math.max(...h) < sinir);
fark.forEach((h, i) => yaz(`${an[i]}: medyan / en büyük fark`, h, [5, 20, 100][i])); yaz(`3. gün, motor adımı en çok 20 s (${ince.length} yol)`, ince, 2);
bitir();
