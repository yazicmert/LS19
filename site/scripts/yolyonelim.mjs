// görev yolu sahnelerinin çevresi (yollar.mjs kullanır): büyük uyduların yörüngeleri, cismin dönüşü ve Güneş'in yönü. Alınamayan kayıt eskisinden korunur
import { soeRows } from './horizons.mjs';
import { DAY, finiteSun } from './yolkesit.mjs';
import { SPIN } from './yolcisim.mjs';
import { span } from './yolsorgu.mjs';

// gezegen sahnelerinde büyük uyduların oskülatör öğeleri (2010-01-01, gezegenin ekvator düzlemi). n (derece/gün) ortalama dönemden:
// Horizons'un oskülatör N'si derece/saniyedir ve on yıllar içinde uyduyu yörüngede kaydırır
export async function moonOrbits(hz, { CODE, isSmall, moonOf, sizeOf }, old) {
  const moons = {};
  for (const [place, code] of Object.entries(CODE)) {
    if (!place.includes('/') || isSmall(place)) continue;
    const [p, m] = place.split('/');
    try {
      const res = await hz({ COMMAND: `'${code}'`, CENTER: `'500@${CODE[p]}'`, EPHEM_TYPE: 'ELEMENTS', CSV_FORMAT: 'YES', REF_PLANE: "'BODY EQUATOR'", START_TIME: "'2010-01-01'", STOP_TIME: "'2010-01-02'", STEP_SIZE: "'1'" });
      // JDTDB, Calendar, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR
      const row = soeRows(res, [2, 4, 5, 6, 8, 9, 11])[0], { R } = sizeOf(p), mo = moonOf(place);
      (moons[p] ||= []).push({ slug: m, name: mo.name, r: mo.r / R, e: +row[2], i: +row[4], om: +row[5], w: +row[6], n: 360 / Math.abs(mo.P), ma: +row[9], a: +row[11] / R, epoch: '2010-01-01' });
    } catch (e) {
      const prev = old?.moons[p]?.find((x) => x.slug === m); if (prev) (moons[p] ||= []).push(prev);
      console.warn(`uydu ${place}: ${e.message}${prev ? ' (önceki kayıt korundu)' : ''}`);
    }
  }
  return moons;
}

const YEARLY = { START_TIME: "'1958-01-01'", STOP_TIME: "'2030-01-01'", STEP_SIZE: "'72'" };
const unit = (q) => { const r = Math.hypot(q.x, q.y, q.z); return [q.t, ...[q.x, q.y, q.z].map((u) => Math.round((u / r) * 1e4) / 1e4)]; };
// Güneş'in yönü: yıllık örnekler (1958–2030) yalnız yavaş değişen yön için yeter: Merkür'ün yılı 88 gün, yakın-Dünya asteroitlerinin bir yıl kadar. Her
// yolun kendi zaman aralığında (windows) sık örnek (en çok 4 günde bir, aralık başına ≤ 200) eklenir; sahne ışığı o anlarda doğru
async function sunDirections(place, yearly, windows, sunFrom, oldSun) {
  const sun = yearly.map(unit);
  for (const [a, b] of windows) {
    if (!(b > a)) continue;
    const n = Math.max(2, Math.min(200, Math.ceil((b - a) / (4 * DAY))));
    try { sun.push(...(await sunFrom(place, span(a, b + 60000, n))).map(unit)); }
    catch (e) {                                                        // önceki dosyanın bu aralıktaki örnekleri kalır
      sun.push(...(oldSun || []).filter((q) => q[0] >= a && q[0] <= b && !yearly.some((y) => y.t === q[0])));
      console.warn(`Güneş ${place}: ${e.message}`);
    }
  }
  return finiteSun(sun.sort((p, q) => p[0] - q[0]));
}
// dönme açısı her yıllık örnekte Horizons'tan ölçülür: Güneş'ten bakışın cisim üstündeki noktası (gözlemci altı boylam; Horizons düz yönde dönenlerde
// batı, ters dönenlerde ve Ay'da doğu boylamı verir) ile Güneş'in ekvator çerçevesindeki açısından W = α☉ − λ☉. Böylece sallanma terimleri
// (Mimas, Tethys) de hesaba girer
async function spinAngles(hz, place, code, yearly) {
  const o = await hz({ COMMAND: `'${code}'`, CENTER: "'500@10'", EPHEM_TYPE: 'OBSERVER', QUANTITIES: "'14'", CSV_FORMAT: 'YES', ...YEARLY });
  const lons = soeRows(o, []).map((c) => +c.filter(Boolean)[1]);       // gözlemci tablosunda boş işaret sütunları var: dolu ikinci alan boylam
  if (lons.length !== yearly.length || !lons.every(Number.isFinite)) throw new Error('gözlemci altı boylam okunamadı');
  const east = SPIN[place] < 0 || place === 'moon';
  return yearly.map((q, k) => {
    const lt = (Math.hypot(q.x, q.y, q.z) / 299792.458) * 1000, alpha = (Math.atan2(q.y, q.x) * 180) / Math.PI, lonE = east ? lons[k] : 360 - lons[k];
    return [Math.round(q.t - lt), Math.round((((alpha - lonE) % 360) + 360) % 360 * 100) / 100];
  });
}
// cismin yönelimi { wd: dönme hızı (derece/gün), w: [[t, açı]], sun: [[t, x, y, z]] }; kaydı da alınamazsa undefined
export async function orientation(place, { hz, sunFrom, table, windows, old }) {
  const oldSun = finiteSun(old && old.sun); let yearly = null, sun;
  try { yearly = await sunFrom(place, YEARLY); sun = await sunDirections(place, yearly, windows, sunFrom, oldSun); }
  catch (e) { sun = oldSun; console.warn(`Güneş ${place}: ${e.message}${sun ? ' (önceki örnekler korundu)' : ' (ışık yönü yok)'}`); }
  // küçük cisimler: dönme dönemi SBDB'den (gerçek); ekseni ekliptiğin kuzeyi, başlangıç açısı temsilî (cismin kutbu ve evresi bilinmiyor sayılır)
  const sb = table.smallOf(place);
  if (sb && sb.rot > 0) return { wd: Math.round((8640 / sb.rot) * 1e4) / 1e4, w: [[Date.UTC(2000, 0, 1), 0]], sun, approx: true };
  if (SPIN[place] == null) return { wd: null, w: null, sun };
  try {
    if (!yearly) throw new Error('Güneş yönü alınamadı');
    return { wd: SPIN[place], w: await spinAngles(hz, place, table.CODE[place], yearly), sun };
  } catch (e) {
    console.warn(`yönelim ${place}: ${e.message}${old ? ' (önceki kayıt korundu)' : ''}`);
    return old ? { ...old, sun } : undefined;
  }
}
