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
// örneklenmiş yolda (pts: [{x, y, z}] km) iki ucu dışarıda olup cismin içinden geçen ilk doğru parçasının başı; yoksa −1. Haftalarca alçalan varışta
// (Danuri, SLIM) örnek aralığı alçak turdan uzundur: yol bu noktada kesilir, yakalanma görünür, alçak turlar bilim kesitinde kalır
export function kirisAt(pts, R) {
  for (let i = 0; i + 1 < pts.length; i++) if (chordShare([pts[i], pts[i + 1]].flatMap((q) => [q.x / R, q.y / R, q.z / R])) > 0) return i;
  return -1;
}
// basık yörüngede (Juno: 53 günlük tur, en yakın geçiş 1,06 R) yalnız yakın geçişler seyrek kalır: cisme 0,97 R'den çok giren her aralık sor(t0, t1) ile
// sık örneklenip araya konur. Çoksa (alçak turlar) dokunulmaz, çağıran pencereyi kısaltır. sor yanıt vermezse aralık olduğu gibi kalır
export async function siklastir(pts, R, sor, enCok = 8) {
  const girer = (a, b) => { const d = [b.x - a.x, b.y - a.y, b.z - a.z], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, u = Math.max(0, Math.min(1, -(a.x * d[0] + a.y * d[1] + a.z * d[2]) / L2)), r = (q) => Math.hypot(q.x, q.y, q.z);
    return Math.hypot(a.x + u * d[0], a.y + u * d[1], a.z + u * d[2]) < 0.97 * R && r(a) > 1.02 * R && r(b) > 1.02 * R; };
  const J = []; for (let i = 0; i + 1 < pts.length; i++) if (girer(pts[i], pts[i + 1])) J.push(i);
  if (!J.length || J.length > enCok) return pts;
  const out = pts.slice();
  for (const i of J.reverse()) { const a = pts[i], b = pts[i + 1], ara = ((await sor(a.t, b.t)) || []).filter((q) => q.t > a.t && q.t < b.t); out.splice(i + 1, 0, ...ara); }
  return out;
}
// geçişler: EN tek geçiş; yeni kayıtlarda EO/EAO (sonraki karşılaşmaya gitti). Uzak noktası artı olan EO kapalı yörüngedir, geçiş değil
export const isPass = (e) => (e.s === 'EN' || (/^(EO|EAO)$/.test(e.s || '') && !(e.apo > 0))) && e.peri != null && !e.plan;
export const closestPass = (events, place) => events.filter((e) => e.at === place && isPass(e)).sort((x, y) => x.peri - y.peri)[0] || null;
// yol olayı göstermiyor: geçiş yolu cisme GCAT'in kaydettiği en yakın mesafenin 3 katından çok yaklaşmıyor (Nozomi–Mars 4,3 milyon km; Galileo–Io'da
// yüzlerce gün içinde seçilen başka bir geçiş). Merkezden, yarıçap birimiyle
export const minR = (p) => { let m = Infinity; for (let i = 0; i + 2 < p.length; i += 3) m = Math.min(m, Math.hypot(p[i], p[i + 1], p[i + 2])); return m; };
export const wide = (segs, R, closeKm) => closeKm != null && Math.min(...segs.map((s) => minR(s.p))) > 3 * (1 + closeKm / R);
// varış kesiti yakalanmadan önce bitiyor (2001 Mars Odyssey: GCAT evresi etki alanına girişte başlar): son nokta en yakını ve hâlâ ilk yörüngenin çok dışında
export const early = (seg, R, apoKm) => { const p = seg.p, m = minR(p); return Math.hypot(...p.slice(-3)) <= m * 1.01 && m > 3 * (1 + apoKm / R); };
// şematik öğeler (GCAT): son kapalı yörünge ya da en yakın geçiş (hiperbol: GCAT'te uzak nokta eksi; yoksa e = 1,5). Önce ana aracın kendi kaydı, yoksa
// öteki parçalarınki (Viking 1'de yörünge aracı). Yakın noktası yüzeyde ya da altında olan evre iniş yoludur, yörünge diye çizilmez
export function schematic(events, place, R, main) {
  const ev = events.filter((e) => e.at === place), own = ev.filter((e) => e.who === main), last = (l) => closedEvents(l, place, null).filter((e) => e.peri > 0).pop();
  const o1 = last(own), f1 = o1 ? null : closestPass(own, place), orb = o1 || (f1 ? null : last(ev)), fly = f1 || closestPass(ev, place);
  if (orb) { const rp = R + orb.peri, ra = R + orb.apo; return { type: 'ell', rp: rp / R, e: (ra - rp) / (ra + rp), inc: orb.inc ?? 0, t: orb.d }; }
  if (fly) { const rp = R + fly.peri; let e = 1.5; if (fly.apo < 0) { const a = (rp + (R + fly.apo)) / 2; if (a < 0) e = 1 - rp / a; } return { type: 'hyp', rp: rp / R, e: Math.min(e, 50), inc: fly.inc ?? 0, t: fly.d }; }
  return null;
}
// Güneş yönü örnekleri [[t, x, y, z]]: yalnız sonlu olanlar; hiç yoksa null (sahne kendi ışığında kalır)
export const finiteSun = (sun) => { const s = (sun || []).filter((q) => q.length === 4 && q.every(Number.isFinite)); return s.length ? s : null; };
