// Çarpma riski listeleri (saf; arayüz: impactui.js): yeniden giriş adayı uyduların süzgeci ve JPL Sentry satırları.
import { YEAR } from './impactconst.js';
import { hepsiVar } from './arama.js';
import { ageYears } from './impactrecord.js';

// ---------------------------------------------------------------- uydu süzgeci
const DAY_MS = 864e5, REENTRY_STALE_MS = 5 * DAY_MS;
const klassOf = (x) => (x.h ? x.h.ctl.klass : null);

// res: [{ o, id, h, r }] · ctl: 'hist' | en az yaş (yıl; 0 = tümü) · group: 'all' | grup no · groupOf: id -> grup no (0 = istasyonlar)
export function selectSats(res, { now = Date.now(), ctl = 0, group = 'all', horizonDays = Infinity, q = '', groupOf = () => undefined } = {}) {
  const byHist = ctl === 'hist', minAge = byHist ? 0 : +ctl || 0, Q = String(q).trim();
  const days = (x) => (x.r.reentryMs - now) / DAY_MS;
  // perijesi 120 km altına inmiş cismin öğeleri birkaç günden eskiyse cisim çoktan inmiştir
  const isAlive = (x) => (x.r.durum === 'reentry' ? now - x.r.epochMs < REENTRY_STALE_MS : days(x) > 0);
  const isOld = (x) => {
    const age = groupOf(x.id) !== 0 ? ageYears(x.o, now) : null;
    return age != null && age >= minAge;
  };
  const inGroup = (x) => group === 'all' || groupOf(x.id) === +group;
  const matches = (x) => !Q || String(x.id) === Q || hepsiVar(x.o.OBJECT_NAME, Q);

  const all = res.filter((x) => x.r.durum === 'decaying' || x.r.durum === 'reentry'), alive = all.filter(isAlive);
  let live = alive, nKept = 0;
  if (byHist) live = alive.filter((x) => klassOf(x) === 'free');
  else if (minAge > 0) {
    const old = alive.filter(isOld);
    live = old.filter((x) => klassOf(x) !== 'kept');
    nKept = old.length - live.length;
  }
  const sel = live.filter((x) => inGroup(x) && days(x) <= horizonDays && matches(x)).sort((a, b) => a.r.reentryMs - b.r.reentryMs);
  const within = (yil) => live.filter((x) => days(x) <= yil * YEAR).length;
  return { sel, live, alive, byHist, minAge, stale: all.length - alive.length, nKept, n1: within(1), n5: within(5), nHigh: res.filter((x) => x.r.durum === 'high').length };
}

// Yakıtı bilmediğimizden, bir uydunun yeniden girişi ancak görev süreci bittikten sonra anlamlıdır; FCC'nin 5 yıl kuralı (görev sonu + 5 yıl) uyarınca
// görev sonu fırlatmadan sonraki tipik ömürle (~5 yıl) yaklaştırılır: yaş ≥ MISSION_PLUS + 5 -> kontrolsüz aday. Kesin görev sonu tarihi geçmiş yörünge verisiyle bulunabilir.
const MISSION_PLUS = 5;
export function controlNote(age, isStation = false) {
  if (isStation) return 'kontrollü (istasyon): yörünge düzenli yükseltilir';
  if (age == null) return 'bilinmiyor (fırlatma yılı yok)';
  const a = Math.round(age);
  if (age < 5) return `genç (${a} yıl): büyük olasılıkla görevde ve manevra yapar; tahmin yalnız "manevra yapılmazsa" senaryosudur`;
  if (age < 2 * MISSION_PLUS) return `orta yaşlı (${a} yıl): görev ömrü dolmuş olabilir, durum belirsiz`;
  return `yaşlı (${a} yıl): görev süreci + ${MISSION_PLUS} yıl dolmuş olabilir; kontrolsüz yeniden giriş adayı`;
}

// ---------------------------------------------------------------- JPL Sentry
// sanal çarpıcılar: olasılık ve olası yıllar. Bilinen kesin çarpma yoktur.
const kalanYil = (y0, y1, nowYear) => (y1 < nowYear ? -1 : Math.max(0, y0 - nowYear));       // −1: son olası yıl da geçti
function sentryRow(des, s, nowYear) {
  const m = /(\d{4})\D+(\d{4})/.exec(s.range || ''), y0 = m ? +m[1] : null, y1 = m ? +m[2] : null;
  return {
    des, ip: +s.ip, ps: +s.ps, ts: s.ts == null ? null : String(s.ts), y0, y1, n: s.n, D: s.D, vinf: s.vinf, last_obs: s.last_obs,
    inYears: y0 == null ? null : kalanYil(y0, y1, nowYear), odds: s.ip > 0 ? Math.round(1 / s.ip) : null,
  };
}
// map: des -> { ip, ps, ts, range:'2064-2064', n, D, vinf } -> satırlar (yıl bilgisiyle). ts null: Torino ölçeği uygulanmaz (JPL yalnız 100 yıl içindeki olasılıklar için verir)
export const sentryRows = (map, nowYear = new Date().getUTCFullYear()) => [...map].map(([des, s]) => sentryRow(des, s, nowYear));

// olası çarpma yılına kalan süre (inYears −1: son olası yıl da geçti, liste henüz yenilenmedi); yıl bilinmiyorsa null
export function yilYazi({ inYears: n }) {
  if (n == null) return null;
  if (n < 0) return 'geçti';
  return n === 0 ? 'bu yıl' : `${`${n} yıl`} sonra`;
}

// numaralı ama adsız asteroitlerin geçici adı (JPL listesi yalnız numarayı taşır; 1950 DA bu adla bilinir ve aranır)
const GECICI_AD = { 29075: '1950 DA' };
export const asteroitAdi = (des, etiket = des) => (GECICI_AD[des] && etiket === String(des) ? `${des} (${GECICI_AD[des]})` : etiket);
