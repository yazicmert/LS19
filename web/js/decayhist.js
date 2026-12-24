// Geçmiş yörünge özeti (web/data/gecmis.json; tools/gecmis_derle.mjs) ve onunla kalibre edilmiş yeniden giriş tahmini.
// Çarpma sekmesi (impactui.js) ile uydu bilgi kartı (satlayer.js) aynı işlevi kullanır: aynı uydu için iki yerde aynı tarih çıkar.
// Dosya (~1,7 MB) ilk gerektiğinde indirilir; inene kadar tahmin geçmişsiz, yalnız B* / MEAN_MOTION_DOT ile yapılır (süreler belirgin uzar: arayüz bunu
// söyler, histEksik). İnemeyen dosya sonraki isteklerde, en erken 1 dk arayla yeniden denenir.
// Aynı anda aylık F10.7 tablosu da (web/data/f107.json, ~6 kB; tools/uzay_havasi.mjs) yüklenir: Güneş aktivitesi gözlenen ve CelesTrak'ın tahmin ettiği
// değerlerle hesaplanır; inemezse impact.js ortalama çevrim biçimini kullanır.
import { assessSat, histRow, calibHist, confWithHistory, setSolarTable } from './impact.js';

let rows = new Map(), version = 0;
// adres modülün kendi yerine göre (js/ → data/): ana iş parçacığında ve bozunma iş parçacığında (decaywork.js) aynı dosya
const getJson = (u) => fetch(new URL('../' + u, import.meta.url).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const TEKRAR_MS = 60e3;
const DOSYA = {
  gecmis: { yol: 'data/gecmis.json', uygun: (j) => !!(j && j.sats), kur: () => { rows = new Map(); } },
  f107: { yol: 'data/f107.json', uygun: (j) => setSolarTable(j), kur() {} },                 // setSolarTable: uygunsa tabloyu kurar ve true döner
};
let suren = null, sonDeneme = -Infinity;
// eldeki geçmiş verisiyle (yoksa null) çözülür; eksik dosya varsa ve son denemenin üstünden süre geçtiyse yalnız onu ister
export function loadHist() {
  const eksik = Object.values(DOSYA).filter((d) => !d.veri);
  if (suren || !eksik.length || Date.now() - sonDeneme < TEKRAR_MS) return suren || Promise.resolve(histData());
  sonDeneme = Date.now();
  suren = Promise.all(eksik.map(async (d) => { const j = await getJson(d.yol); if (d.uygun(j)) { d.veri = j; d.kur(); version++; } })).then(() => { suren = null; return histData(); });
  return suren;
}
export const histEksik = () => ({ gecmis: !DOSYA.gecmis.veri, f107: !DOSYA.f107.veri });
// yüklenen veri değiştikçe artar (bilgi kartı önbelleği için)
export const dataVersion = () => version;
export const histData = () => DOSYA.gecmis.veri || null;
// NORAD no (ve dış merkezlik) -> geçmiş özeti (+ sınıf); veri yoksa null
export function histOf(id, e = 0) {
  const data = histData(); if (!data) return null;
  let h = rows.get(+id);
  if (h === undefined) { const r = data.sats[id]; h = r ? histRow(r, Date.now(), e) : null; rows.set(+id, h); }
  return h;
}
// o: GP kaydı -> { h, r }: geçmiş özeti ve (serbest bozunuyorsa geçmiş eğimiyle kalibre edilmiş) tahmin
export function decayOf(o, nowMs = Date.now(), withCurve = false) {
  const h = histOf(+o.NORAD_CAT_ID, +o.ECCENTRICITY || 0);
  const r = assessSat(o, nowMs, withCurve, calibHist(h));
  if (r.conf) r.conf = confWithHistory(r.conf, h);
  return { h, r };
}
