// görev yollarının saf yardımcıları (yollar.mjs kullanır; ağ yok, Node'da sınanır: web/test/test_site.js)
export const DAY = 86400000;
// GCAT olaylarından kapalı yörüngeler: aracın kendisinin (who = ana araç; o yerde kendi olayı yoksa hepsinin) uzak noktası olan her evresi. Durum kodu
// değil uzak nokta belirler: yörüngede ölen (D), taşınan (OE) ya da terk edilen (R) araç da yörüngededir. Ayrılan parça (REL) ve iniş evreleri (L, AL …) sayılmaz
export function closedEvents(events, place, main) {
  const ev = events.filter((e) => e.at === place), own = ev.filter((e) => e.who === main);
  return (own.length ? own : ev).filter((e) => e.apo > 0 && !/^(REL|L|AL|TX|N)/.test(e.s || ''));
}
export const period = (rp, ra, GM) => { const a = (rp + ra) / 2; return a > 0 ? 2 * Math.PI * Math.sqrt((a * a * a) / GM) * 1000 : null; };   // ms
// yakın geçiş penceresi: n örnek, en yakın noktadaki (r km) dairesel turun en çok 1/40'ı aralıkla alınabilmeli; uzunsa en yakın geçişin (tm) çevresine,
// iniş varsa inişten önceye daralır. Yoksa cismin çevresinde dönen araçta örnekler turları atlar ve çizgi cismin içinden geçer
export function flybyWindow(s0, s1, tm, r, GM, { n = 1500, landed = null } = {}) {
  const uzun = (n / 40) * 2 * Math.PI * Math.sqrt((r * r * r) / GM) * 1000;
  if (s1 - s0 <= uzun) return [s0, s1];
  return landed ? [s1 - uzun, s1] : [Math.max(s0, tm - uzun / 2), Math.min(s1, tm + uzun / 2)];
}
// kesitteki doğru parçalarından iki ucu dışarıda (1,02 R) olup cismin içinden (0,9 R) geçenlerin payı; p: [x, y, z, …] yarıçap birimi
export function chordShare(p) {
  let n = 0, say = 0;
  for (let i = 0; i + 5 < p.length; i += 3) {
    const a = [p[i], p[i + 1], p[i + 2]], d = [p[i + 3] - a[0], p[i + 4] - a[1], p[i + 5] - a[2]], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1; say++;
    const u = Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / L2));
    if (Math.hypot(...a.map((x, k) => x + u * d[k])) < 0.9 && Math.hypot(...a) > 1.02 && Math.hypot(p[i + 3], p[i + 4], p[i + 5]) > 1.02) n++;
  }
  return say ? n / say : 0;
}
export const KIRIS = 0.02;                                                      // bundan çoğu: yol seyrek örneklenmiş, çizilemez
export const broken = (segs) => segs.some((s) => chordShare(s.p) > KIRIS);
// şematik öğeler (GCAT): son kapalı yörünge (yoksa iniş öncesi yörünge) ya da en yakın geçiş (hiperbol: GCAT'te uzak nokta eksi; yoksa e = 1,5)
export function schematic(events, place, R, main) {
  const ev = events.filter((e) => e.at === place), orb = closedEvents(events, place, main).pop() || ev.filter((e) => e.apo > 0 && e.peri != null && !/^(REL|R)/.test(e.s || '')).pop();
  if (orb) { const rp = R + orb.peri, ra = R + orb.apo; return { type: 'ell', rp: rp / R, e: (ra - rp) / (ra + rp), inc: orb.inc ?? 0, t: orb.d }; }
  const fly = ev.filter((e) => e.s === 'EN' && e.peri != null).sort((x, y) => x.peri - y.peri)[0];
  if (fly) { const rp = R + fly.peri; let e = 1.5; if (fly.apo < 0) { const a = (rp + (R + fly.apo)) / 2; if (a < 0) e = 1 - rp / a; } return { type: 'hyp', rp: rp / R, e: Math.min(e, 50), inc: fly.inc ?? 0, t: fly.d }; }
  return null;
}
// Güneş yönü örnekleri [[t, x, y, z]]: yalnız sonlu olanlar; hiç yoksa null (sahne kendi ışığında kalır)
export const finiteSun = (sun) => { const s = (sun || []).filter((q) => q.length === 4 && q.every(Number.isFinite)); return s.length ? s : null; };
