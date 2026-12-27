// Uydu arama, fareyle seçme ve bilgi kartı (satlayer.js'ten ayrıldı; SatLayer'a karıştırılır).
import * as E from './engine.js';
import * as EO from './earth.js';
import * as PS from './passes.js';
import { ekranaIzdusum } from './noktabulutu.js';
import { fold } from './arama.js';
import { modelFor } from './satmodels.js';
import { FAMILIES } from './satfamilies.js';
import { SAT_GROUPS } from './satgroups.js';
import { loadHist, dataVersion, decayOf } from './decayhist.js';
import { fmt } from './format.js';

// katalogdaki adı (HST, CSS, CXO) halkın bildiği addan farklı olanlar (arama.js fold biçiminde)
const BILINEN = { 'uluslararasi uzay istasyonu': 25544, 'international space station': 25544, tiangong: 48274, hubble: 20580, chandra: 25867, fermi: 33053 };
const ARAMA_ENCOK = 12;
const AY_YARICAP_PX = 14;                                  // Ay uydusunun işaretine bu kadar yakın tıklama sayılır (piksel)
const GUN_MS = 86400000;

// kameraya göre (x, y, z)'deki uydu Dünya'nın arkasında mı. C: Dünya merkezi kameraya göre (km)
const R2 = (E.R_E + 30) ** 2;
function dunyaArdinda(C, x, y, z) {
  const L = Math.hypot(x, y, z), s0 = (C[0] * x + C[1] * y + C[2] * z) / L, d2 = C[0] * C[0] + C[1] * C[1] + C[2] * C[2] - s0 * s0;
  return s0 > 0 && d2 < R2 && s0 - Math.sqrt(R2 - d2) < L;
}
function yorungeTuru({ perigee, periodMin, ecc }, a) {
  if (perigee > 30000) return Math.abs(periodMin - 1436) < 30 ? 'yer eşzamanlı (GEO)' : 'yüksek';
  if (ecc > 0.25) return 'yüksek eliptik (HEO)';
  return a - E.R_E > 2000 ? 'orta (MEO)' : 'alçak (LEO)';
}
function kaynakAdi(o) {
  if (!o._sup) return o._extra ? 'CelesTrak GP (tek kayıt, etkin listede değil)' : 'CelesTrak GP';
  const rms = o._sup.rms != null ? `, RMS ${fmt(+o._sup.rms, 3)} km` : '';
  return `CelesTrak SupGP (${o._sup.src || o._sup.file}${rms})`;
}

export class SatInfo {
  // en çok ARAMA_ENCOK sıra: tam NORAD numarası en başta (adında aynı rakamlar geçen uydular onu listeden düşürmesin), bilinen adlar, katalog adları
  search(q) {
    const s = fold(q).trim(), out = [];
    if (!this.names || !s) return out;
    if (!this.katli || this.katli.names !== this.names) this.katli = { names: this.names, ad: this.names.map(fold) };
    const ekle = (i) => { if (i >= 0 && !out.includes(i)) out.push(i); };
    if (/^\d+$/.test(s)) ekle(this.indexOf(+s));
    if (s.length > 2) for (const [ad, id] of Object.entries(BILINEN)) if (ad.includes(s)) ekle(this.indexOf(id));
    for (let i = 0; i < this.n && out.length < ARAMA_ENCOK; i++) if (this.katli.ad[i].includes(s)) ekle(i);
    return out;
  }
  // fareyle tıklama: ekranda en yakın (Dünya'nın arkasında kalmayan) uydu
  pick(mx, my, camera, eye, canvas, t, radiusPx = 11) {
    const out = [], C = [-eye[0], -eye[1], -eye[2]];
    this.yakindakiler({ mx, my, camera, eye, canvas, merkez: [0, 0, 0], t, yaricap: radiusPx }, (i, d2, x, y, z) => {
      if (!dunyaArdinda(C, x, y, z)) out.push({ kind: 'sat', i, d2, dist: Math.hypot(x, y, z) });
    });
    const ekran = ekranaIzdusum(camera, canvas);
    for (const m of this.moonSats) {
      const q = m.sprite && m.cur && m.geo ? ekran(m.geo[0] - eye[0], m.geo[1] - eye[1], m.geo[2] - eye[2]) : null;
      const d2 = q ? (q[0] - mx) ** 2 + (q[1] - my) ** 2 : Infinity;
      if (d2 <= AY_YARICAP_PX ** 2) out.push({ kind: 'msat', m, d2, dist: 0 });
    }
    out.sort((a, b) => a.d2 - b.d2 || a.dist - b.dist);
    return out[0] || null;
  }
  // seçili uydunun kısa bilgisi
  selInfo(t) {
    if (this.sel < 0 || !this.selRec || !this.selOmm) return null;
    const s = PS.stateAt(this.selRec, E.utcMsFromT(t));
    if (!s) return null;
    const o = this.selOmm;
    return { name: this.names[this.sel], id: this.ids[this.sel], alt: s.alt, v: s.speed, periodMin: 1440 / o.MEAN_MOTION, inc: +o.INCLINATION, ecc: +o.ECCENTRICITY, epoch: o.EPOCH };
  }
  // yeniden giriş tahmini: Çarpma sekmesiyle aynı hesap (geçmiş eğimiyle kalibrasyon dahil; decayhist.js). Kart sık yenilendiği için kayıt ve geçmiş
  // değişmedikçe sonuç saklanır; geçmiş ve F10.7 dosyaları ilk kartta istenir, inince tahmin kendiliğinden güncellenir.
  decayFor(o) {
    loadHist();
    const c = this._decay;
    if (c && c.o === o && c.v === dataVersion()) return c.r;
    const r = decayOf(o, Date.now(), false).r;
    this._decay = { o, v: dataVersion(), r };
    return r;
  }
  // tıklanan uydunun ayrıntıları (SGP4, o anki durum + ortalama öğeler)
  satDetails(i, t) {
    const id = this.ids[i], o = this.recordOf(id), sr = o && this.satrec(id);
    if (!sr) return null;
    const st = PS.stateAt(sr, E.utcMsFromT(t));
    const n = (+o.MEAN_MOTION) * 2 * Math.PI / 86400, a = Math.cbrt(E.MU_E / (n * n)), ecc = +o.ECCENTRICITY;
    const out = { name: o.OBJECT_NAME, norad: o.NORAD_CAT_ID, cospar: o.OBJECT_ID, group: SAT_GROUPS[this.groups[i]].name,
      periodMin: 1440 / o.MEAN_MOTION, inc: +o.INCLINATION, ecc, perigee: a * (1 - ecc) - E.R_E, apogee: a * (1 + ecc) - E.R_E,
      epochAgeDays: (E.utcMsFromT(t) - Date.parse(o.EPOCH + 'Z')) / GUN_MS, launchYear: (o.OBJECT_ID || '').slice(0, 4),
      decay: this.decayFor(this.gpRecord(id) || o), model: modelFor(o.NORAD_CAT_ID, o.OBJECT_NAME, +o.MEAN_MOTION),
      family: FAMILIES[this.famKeys && this.famKeys[i]] || null, source: kaynakAdi(o) };
    // takip listesiyle aynı hesap: WGS-84 elipsoidine göre irtifa, enlem ve boylam; Dünya'nın gölgesi
    if (st) { out.alt = st.alt; out.speed = st.speed; out.lat = st.lat; out.lon = st.lon; out.sunlit = st.sunlit; out.pos = E.mv(EO.temeToIcrf(E.jdTdb(t)), st.eci); }
    out.orbitType = yorungeTuru(out, a);
    return out;
  }
}
