// görev yolları sahnesinin hesapları (saf; three gerekmez): şematik yol, uydu konumu, kürenin dönmesi, Güneş'in yönü, yol kesitleri, oynatma planı.
// Uzunluk birimi cismin yarıçapı, zaman ms (Unix)
export const D2R = Math.PI / 180, DAYMS = 86400000;
// cismin ekvator çerçevesi (x, y ekvatorda, z kuzey) → three (y yukarı)
export const toV = (x, y, z) => [x, z, -y];
// şematik yol: ν boyunca noktalar, zaman Kepler'in ikinci yasasıyla (dt ∝ r² dν); düğüm açısı araç kimliğinden (temsilî)
function schemPath(el, id) {
  const e = el.e, p = el.rp * (1 + e), hyp = el.type === 'hyp', rLim = Math.max(40, 3 * el.rp);
  const nuMax = hyp ? Math.min(Math.acos(-1 / e) * 0.985, Math.acos(Math.max(-1, Math.min(1, (p / rLim - 1) / e)))) : Math.PI;   // hiperbol: r ≤ rLim
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const om = (h % 360) * D2R, w = ((h >> 9) % 360) * D2R, inc = (el.inc || 0) * D2R, N = 360, pts = [], ts = [];
  let acc = 0;
  for (let k = 0; k <= N; k++) {
    const nu = -nuMax + (2 * nuMax * k) / N, r = p / (1 + e * Math.cos(nu)), u = nu + w;
    const x = r * (Math.cos(om) * Math.cos(u) - Math.sin(om) * Math.sin(u) * Math.cos(inc)), y = r * (Math.sin(om) * Math.cos(u) + Math.cos(om) * Math.sin(u) * Math.cos(inc)), z = r * Math.sin(u) * Math.sin(inc);
    if (k) acc += r * r; pts.push(...toV(x, y, z)); ts.push(acc);
  }
  return { pts, ts: ts.map((v) => v / acc) };
}
// uydu konumu (Kepler; öğeler gezegenin ekvator düzleminde, derece ve derece/gün)
export function moonPos(m, tMs) {
  const d = (tMs - Date.parse(m.epoch)) / DAYMS, M = ((m.ma + m.n * d) % 360) * D2R;
  let E = M; for (let k = 0; k < 8; k++) E -= (E - m.e * Math.sin(E) - M) / (1 - m.e * Math.cos(E));
  const nu = 2 * Math.atan2(Math.sqrt(1 + m.e) * Math.sin(E / 2), Math.sqrt(1 - m.e) * Math.cos(E / 2)), r = m.a * (1 - m.e * Math.cos(E));
  const u = nu + m.w * D2R, om = m.om * D2R, i = m.i * D2R;
  return toV(r * (Math.cos(om) * Math.cos(u) - Math.sin(om) * Math.sin(u) * Math.cos(i)), r * (Math.sin(om) * Math.cos(u) + Math.cos(om) * Math.sin(u) * Math.cos(i)), r * Math.sin(u) * Math.sin(i));
}
// dönme açısı (derece): son ankrajdan dönme hızıyla; ankraj yoksa null (küre dönmez)
export function spinAt(rot, t) {
  if (!rot || !rot.w || !rot.w.length || rot.wd == null) return null;
  let k = 0; while (k < rot.w.length - 1 && rot.w[k + 1][0] <= t) k++;
  return rot.w[k][1] + (rot.wd * (t - rot.w[k][0])) / DAYMS;
}
// Güneş'in yönü (birim vektör, ekvator çerçevesi): yıllık örnekler arasında doğrusal
export function sunAt(sun, t) {
  if (!sun || !sun.length) return null;
  let k = 0; while (k < sun.length - 2 && sun[k + 1][0] <= t) k++;
  const a = sun[k], b = sun[Math.min(k + 1, sun.length - 1)], u = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0;
  const v = [1, 2, 3].map((i) => a[i] + u * (b[i] - a[i])), r = Math.hypot(...v) || 1; return v.map((x) => x / r);
}

// bir aracın yol kesitleri: { kind, pts (three ekseninde x, y, z), ts (ms), real }. d: Horizons dosyası; yoksa GCAT öğelerinden şematik
export function segmentsOf(track, d) {
  if (d && d.seg) return d.seg.map((s) => realSegment(s));
  if (!track.el) return [];
  const { pts, ts } = schemPath(track.el, track.id), t0 = Date.parse(track.el.t || track.arrive || '2000-01-01');
  return [{ kind: 'arrive', pts, ts: ts.map((x) => t0 + x * 3 * DAYMS), real: false }];
}
function realSegment({ kind, t0, t, p }) {
  const start = Date.parse(t0), pts = [];
  for (let k = 0; k < p.length; k += 3) pts.push(...toV(p[k], p[k + 1], p[k + 2]));
  return { kind, pts, ts: t.map((min) => start + min * 60000), real: true };
}
// kesitin uzaklık özeti. r80: kamera çerçevesi; tMin: en yakın an; open: açık yol (iniş ya da geçip giden)
export function segmentStats({ kind, pts, ts }) {
  const r = []; for (let i = 0; i < pts.length; i += 3) r.push(Math.hypot(pts[i], pts[i + 1], pts[i + 2]));
  const sorted = [...r].sort((a, b) => a - b), rmin = sorted[0], rmax = sorted[sorted.length - 1], first = r[0], last = r[r.length - 1];
  const open = kind !== 'science' && (last < 1.1 || (first > 0.6 * rmax && last > 0.6 * rmax));
  return { n: r.length, rmin, rmax, r80: sorted[Math.floor(sorted.length * 0.8)], tMin: ts[r.indexOf(rmin)], open };
}
// sahne boyutu: yolların ve uyduların çoğunu kapsayan uzaklık (en uzak %90, en az 2,4 yarıçap). Üst sınır 60 yarıçap; bir aracın en yakın
// geçişi bundan uzaksa (küçük cisimlerde yüzlerce yarıçap) o geçişin üç katı
export function sceneSpan(objs, moons) {
  const far = [...objs.flatMap((o) => o.segs.map((s) => s.rmax)), ...moons.map((m) => m.a * (1 + m.e))].sort((a, b) => a - b);
  const nearMax = Math.max(0, ...objs.map((o) => Math.min(...o.segs.map((s) => s.rmin))));
  return Math.min(Math.max(60, 3 * nearMax), Math.max(2.4, far[Math.floor(far.length * 0.9)] || 3));
}
// oynatma planı: kesitler sırayla; a–b: çizildiği saniyeler. slow (tek araç): her biri 16 sn; değilse 2,2 sn, aralar sıkıştırılmış
export function playPlan(objs, slow) {
  const plan = []; let t = 0;
  for (const o of objs) for (const s of o.segs) {
    const b = t + (slow ? 16 : 2.2);
    plan.push({ o, s, a: t, b }); t = b + (slow ? 0.6 : 0.25);
  }
  return { plan, total: t };
}
// t anındaki yer: i − 1 ile i. örnek arasında doğrusal
export function pointAt({ pts, ts }, i, t) {
  const a = ts[i - 1], b = ts[i], u = b > a ? (t - a) / (b - a) : 0, k = 3 * i;
  return [k, k + 1, k + 2].map((q) => pts[q - 3] + u * (pts[q] - pts[q - 3]));
}
