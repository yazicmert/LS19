// Uydu iş parçacığı: CelesTrak GP (OMM) kayıtlarından SGP4 ile konum/hız, TEME -> ICRF (IAU 2006/2000A)
import * as S from '../lib/satellite.esm.js';
import * as EO from './earth.js';
import { familyOf, grupOf } from './satfamilies.js';
import { modelFor } from './satcatalog.js';
import { SatVeri, araVakti } from './satveri.js';
import { epochMs, tabloYaz } from './gpdata.js';
import { yanitla } from './iscisoru.js';

let recs = [], eoGeldi = null, an = null, anT = 0;
const eoVar = new Promise((r) => { eoGeldi = r; });
const veri = new SatVeri();
// kayıt → satrec: SGP4 kurulumu işin en uzun bölümüdür; liste büyürken ve operatör verisi katılırken değişmeyen kayıt yeniden kurulmaz
const kurulu = new WeakMap();
const satrecOf = (o) => { let r = kurulu.get(o); if (r === undefined) { try { r = S.json2satrec(o); } catch (e) { r = null; } if (r && r.error) r = null; kurulu.set(o, r); } return r; };

// iletiler (satlayer.js): eo (Dünya yönelimi) · oku / sup → { type: 'yanit', s, … } (s: soru numarası; hata: ileti) · birak · kur → 'loaded' · prop → 'pos'
// an: { t, utcMs, jdTT } ekranın saati (eo, prop iletilerinde)
onmessage = (e) => {
  const d = e.data; if (d.an) { an = d.an; anT = performance.now(); }
  if (d.cmd === 'eo') { EO.loadEarthOrientation(d.eo); eoGeldi(); return; }
  if (d.cmd === 'oku' || d.cmd === 'sup') {
    const soz = veri[d.cmd](d, araKur()), y = yanitla(d.s, soz);
    // ilk liste sorulmadan kurulur (ana iş parçacığı o sırada dokularla meşgul) ve konumlarıyla gitsin diye Dünya yönelimi beklenir
    if (d.ilk) Promise.all([soz, eoVar]).then(([r]) => { const k = veri.kur({ gp: r.no }); if (k) yolla(k, { no: 0 }); }, () => { /* hata yanıtta */ });
    return y;
  }
  if (d.cmd === 'birak') { veri.birak(d.no); return; }
  if (d.cmd === 'kur') { const k = veri.kur(d); if (k) yolla(k, { no: d.no }); return; }
  if (d.cmd === 'prop') { const k = konumlar(an); postMessage({ type: 'pos', id: d.id, ...k }, [k.pos.buffer, k.vel.buffer]); }
};
// liste inerken: yeni kayıtların SGP4'ü kurulur, vakti gelince (satveri.js araVakti) kurulmuş olanlar gösterilir
function araKur() {
  let n = 0, son = 0, sure = 0;
  return (omm) => {
    son = son || performance.now();                                         // süre ilk veriyle başlar
    while (n < omm.length) {
      satrecOf(omm[n++]); const t = n % 64 ? 0 : performance.now(); if (!t || !araVakti(t - son, sure)) continue;
      yolla({ omm: omm.slice(0, n), ayni: true }, { no: 0, yarim: true }); son = performance.now(); sure = son - t;
    }
  };
}
// listeyi kur ve şimdiki konumlarıyla yolla: noktalar ikinci bir gidiş dönüş beklemeden çizilir
function yolla(k, ek) {
  recs = []; const groups = [], names = [], ids = [], epochs = [], fams = [], models = [], famAd = new Map();
  for (const o of k.omm) {
    const sr = satrecOf(o); if (!sr) continue;
    const f = familyOf(o), m = modelFor(o.NORAD_CAT_ID, o.OBJECT_NAME, +o.MEAN_MOTION); if (!famAd.has(f)) famAd.set(f, famAd.size);
    if (m) models.push([recs.length, m.key]);
    recs.push(sr); groups.push(grupOf(o)); names.push(String(o.OBJECT_NAME || 'NORAD ' + o.NORAD_CAT_ID).replace(/\n/g, ' ')); ids.push(o.NORAD_CAT_ID); fams.push(famAd.get(f));
    epochs.push(epochMs(o));
  }
  epochs.sort((a, b) => a - b);
  const transfer = [], tablo = tabloYaz(k.omm, transfer), ham = k.ham ? tabloYaz(k.ham, transfer) : null, g = Uint8Array.from(groups), fi = Uint8Array.from(fams); transfer.push(g.buffer, fi.buffer);
  const s = (performance.now() - anT) / 1000, konum = an ? konumlar({ t: an.t + s, utcMs: an.utcMs + 1000 * s, jdTT: an.jdTT + s / 86400 }) : null; if (konum) transfer.push(konum.pos.buffer, konum.vel.buffer);
  // names: tek metin, fams: aile sırası, models: yalnız gerçek 3B modeli olanlar ([sıra, anahtar]): on binlerce metnin kopyalanması ana iş parçacığını tutmasın
  postMessage({ type: 'loaded', ...ek, n: recs.length, groups: g, names: names.join('\n'), ids, fams: fi, famAd: [...famAd.keys()], models, epochMs: epochs[Math.floor(epochs.length / 2)] || 0,
    tablo: { n: tablo.n, cols: tablo.cols }, ham: ham && { n: ham.n, cols: ham.cols }, ayni: k.ayni, konum }, transfer);
}
// bütün listenin ICRF konumu ve hızı ({ t, utcMs, jdTT } anında)
function konumlar({ t, utcMs, jdTT }) {
  const n = recs.length, pos = new Float32Array(3 * n), vel = new Float32Array(3 * n), date = new Date(utcMs);
  const M = EO.temeToIcrf(jdTT);                         // TEME -> GCRS: NPBᵀ · R3(−eqeq) (satlayer.js icrfOf ile aynı)
  for (let i = 0; i < n; i++) {
    let pv = null;
    try { pv = S.propagate(recs[i], date); } catch (err) { pv = null; }
    const p = pv && pv.position, v = pv && pv.velocity;
    if (!p || !Number.isFinite(p.x)) { pos[3 * i] = pos[3 * i + 1] = pos[3 * i + 2] = NaN; continue; }
    for (let k = 0; k < 3; k++) {
      pos[3 * i + k] = M[k][0] * p.x + M[k][1] * p.y + M[k][2] * p.z;
      vel[3 * i + k] = M[k][0] * v.x + M[k][1] * v.y + M[k][2] * v.z;
    }
  }
  return { t, pos, vel };
}
