// Uydu iş parçacığı: CelesTrak GP (OMM) kayıtlarından SGP4 ile konum/hız, TEME -> ICRF (IAU 2006/2000A)
import * as S from '../lib/satellite.esm.js';
import * as EO from './earth.js';
import { familyOf } from './satfamilies.js';
import { modelFor } from './satcatalog.js';
import { SatVeri } from './satveri.js';
import { tabloYaz } from './gpdata.js';
import { yanitla } from './iscisoru.js';

let recs = [], eoLoaded = false;
const veri = new SatVeri();

// grup: 0 istasyon, 1 Starlink, 2 OneWeb, 3 GNSS, 4 yer sabit (GEO), 5 diğer
function classify(o) {
  const n = o.OBJECT_NAME || '', mm = +o.MEAN_MOTION;
  if (/^(ISS|CSS|TIANHE|TIANGONG|WENTIAN|MENGTIAN)\b/.test(n)) return 0;
  if (/^STARLINK/.test(n)) return 1;
  if (/^ONEWEB/.test(n)) return 2;
  if (/NAVSTAR|GPS|GLONASS|GALILEO|BEIDOU|QZS|IRNSS|NAVIC/.test(n) || (mm > 1.7 && mm < 2.3 && +o.ECCENTRICITY < 0.05)) return 3;
  if (mm > 0.95 && mm < 1.05 && +o.ECCENTRICITY < 0.05) return 4;
  return 5;
}
// TEME -> GCRS: r = NPBᵀ · R3(−eqeq) · r_TEME (earth.js temeToIcrf; takip listesi ve "Gökte izle" de aynı dönüşümü kullanır)
const temeToIcrf = EO.temeToIcrf;

// iletiler (satlayer.js): oku / sup → { type: 'yanit', s, … } (s: soru numarası; hata: ileti) · birak · kur → 'loaded' · prop → 'pos'
onmessage = (e) => {
  const d = e.data;
  if (d.cmd === 'oku' || d.cmd === 'sup') return yanitla(d.s, veri[d.cmd](d));
  if (d.cmd === 'birak') { veri.birak(d.no); return; }
  if (d.cmd === 'kur') {
    if (!eoLoaded && d.eo) { EO.loadEarthOrientation(d.eo); eoLoaded = true; }
    const k = veri.kur(d); if (!k) return;
    recs = []; const groups = [], names = [], ids = [], epochs = [], fams = [], models = [], famAd = new Map();
    for (const o of k.omm) {
      try {
        const sr = S.json2satrec(o);
        if (!sr || sr.error) continue;
        const f = familyOf(o), m = modelFor(o.NORAD_CAT_ID, o.OBJECT_NAME); if (!famAd.has(f)) famAd.set(f, famAd.size);
        if (m) models.push([recs.length, m.key]);
        recs.push(sr); groups.push(classify(o)); names.push(String(o.OBJECT_NAME || 'NORAD ' + o.NORAD_CAT_ID).replace(/\n/g, ' ')); ids.push(o.NORAD_CAT_ID); fams.push(famAd.get(f));
        epochs.push(Date.parse(o.EPOCH + 'Z'));
      } catch (err) { /* bozuk kayıt */ }
    }
    epochs.sort((a, b) => a - b);
    const transfer = [], tablo = tabloYaz(k.omm, transfer), ham = k.ham ? tabloYaz(k.ham, transfer) : null, g = Uint8Array.from(groups), fi = Uint8Array.from(fams); transfer.push(g.buffer, fi.buffer);
    // names: tek metin, fams: aile sırası, models: yalnız gerçek 3B modeli olanlar ([sıra, anahtar]): on binlerce metnin kopyalanması ana iş parçacığını tutmasın
    postMessage({ type: 'loaded', no: d.no, n: recs.length, groups: g, names: names.join('\n'), ids, fams: fi, famAd: [...famAd.keys()], models, epochMs: epochs[Math.floor(epochs.length / 2)] || 0,
      tablo: { n: tablo.n, cols: tablo.cols }, ham: ham && { n: ham.n, cols: ham.cols }, ayni: k.ayni, sup: k.sup }, transfer);
    return;
  }
  if (d.cmd === 'prop') {
    const n = recs.length, pos = new Float32Array(3 * n), vel = new Float32Array(3 * n), date = new Date(d.utcMs);
    const M = temeToIcrf(d.jdTT);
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
    postMessage({ type: 'pos', id: d.id, t: d.t, pos, vel }, [pos.buffer, vel.buffer]);
  }
};
