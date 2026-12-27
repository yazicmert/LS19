// Saptırma sonucu, B-düzlemi: Dünya, yakalama dairesi, nominal ve saptırılmış geçiş noktası, belirsizlik elipsleri, rezonans çemberleri; küçük ve büyük
// kaymalar için yakın plan kutuları. Çizdiren: deflectuiresult.js.
import { AU, R_E } from './deflect.js';
import { circlesInView } from './keyhole.js';
import { ellipse } from './uncert.js';
import { kmText, etiketYeri } from './labtext.js';
import { baslik, cizgi, kesikCember, nokta } from './deflectuidraw.js';

const RENK = { yazi: '#9aa3b2', izgara: '#2b313c', yakalama: '#e66767', dunya: '#2f6fbf', nominal: '#d8dde6', sapan: '#ff8a3d', rezonans: 'rgba(200, 170, 255, .9)' };
const cevre = ([x, y], r) => [x - r, y - r, x + r, y + r];

// P: { g, w, h } (prepTuval), r: sonuç, p: onu veren ayarlar, mc: belirsizlik örneklemesi (yoksa null)
export function drawBplane({ g, w, h }, r, p, mc) {
  const c = yerlesim(g, w, h, r, p, mc), { cx, cy, a, b, s, bE, dolu } = c;
  zemin(c);
  // etiketler en son, birbirine ve noktalara değmeyecek yerlere yazılır (etiketYeri); yakın plan kutuları önce yer ayırır
  const rez = r.enc && !p.hypo ? rezonanslar(c, r.enc) : [];
  if (mc && mc.SB && !p.hypo) elipsler(c, ellipse(mc.SB));
  if (mc) itkiAraligi(c, mc.kQ);
  g.lineWidth = 1.5; cizgi(g, a, b, RENK.sapan); g.lineWidth = 1;
  nokta(g, a, 4, RENK.nominal); nokta(g, b, 4, RENK.sapan);
  if (c.dB * s < 14) kaymaYakinPlan(c);                          // kayma ölçekte görünmüyor
  const kucuk = bE * s < 12;                                     // büyük kaymada Dünya ve yakalama dairesi piksel altında kalır
  if (kucuk) dunyaYakinPlan(c);
  const yaz = (tx, x, y, renk, zorunlu) => {
    const q = etiketYeri(dolu, x, y, g.measureText(tx).width, w, h, zorunlu);
    if (q) { g.fillStyle = renk; g.fillText(tx, q.x, q.y); }
  };
  yaz('saptırılmış', b[0], b[1], RENK.sapan, true);
  yaz(p.hypo ? 'çarpma noktası (varsayım)' : 'nominal', a[0], a[1], RENK.nominal, true);
  if (!kucuk) yaz('yakalama yarıçapı', cx + bE * s * 0.72, cy - bE * s * 0.72, RENK.yakalama, false);
  for (const [tx, x, y] of rez) if (x > 4 && x < w - 4 && y > 20 && y < h - 4) yaz(tx, x, y, RENK.rezonans, false);
}
// ölçek ve noktalar: n0 nominal, n1 saptırılmış (km, ξ–ζ); a, b aynı noktalar pikselde; dolu: etiketlerin kaçınacağı kutular
function yerlesim(g, w, h, r, p, mc) {
  const n0 = p.hypo ? [0, 0] : [r.b0.xi, r.b0.zeta], kaymis = (k) => [n0[0] + k * r.dXi, n0[1] + k * r.dZeta], n1 = kaymis(1), n2 = kaymis(mc ? mc.kQ[2] : 1);
  const bE = r.b0.bE, ext = Math.max(bE * 1.4, ...[...n0, ...n1, ...n2].map(Math.abs)) * 1.15;
  const cx = w / 2, cy = h / 2 + 6, s = Math.min(w, h - 24) / 2 / ext, P = (q) => [cx + q[0] * s, cy - q[1] * s], a = P(n0), b = P(n1);
  const dolu = [[0, 0, w, 15], [w - 14, cy - 14, w, cy], [cx + 3, 16, cx + 13, 28], cevre(a, 5), cevre(b, 5)];
  return { g, w, h, cx, cy, s, P, ext, n0, n1, a, b, kaymis, bE, dB: Math.hypot(r.dXi, r.dZeta), dolu, BW: Math.min(120, w * 0.42) };
}
function zemin({ g, w, h, cx, cy, ext, s, bE }) {
  g.strokeStyle = RENK.izgara; g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); g.moveTo(cx, 16); g.lineTo(cx, h); g.stroke();
  g.fillStyle = RENK.yazi; g.fillText('ξ', w - 12, cy - 4); g.fillText('ζ', cx + 5, 26);
  baslik(g, `Dünya'ya göre geçiş noktası (ölçek ±${kmText(ext)})`, `±${kmText(ext)}`, w);
  kesikCember(g, [cx, cy], bE * s, RENK.yakalama);
  nokta(g, [cx, cy], Math.max(2, R_E * s), RENK.dunya);
}
// rezonans çemberleri (keyhole.js; Valsecchi vd. 2003) → etiketler [yazı, x, y]: nominal noktaya en yakın yerde
function rezonanslar({ g, w, h, cx, cy, s, ext, a }, enc) {
  const rez = [];
  g.save(); g.beginPath(); g.rect(0, 16, w, h - 16); g.clip();
  g.setLineDash([3, 4]); g.strokeStyle = 'rgba(180, 140, 255, .55)'; g.fillStyle = RENK.rezonans;
  for (const C of circlesInView(enc, 0, 0, ext / AU, 30, 8)) {
    const cy2 = cy - C.D * AU * s, rr = C.R * AU * s; if (rr > 50 * w) continue;
    g.beginPath(); g.arc(cx, cy2, rr, 0, 2 * Math.PI); g.stroke();
    const ang = Math.atan2(-(a[1] - cy2), a[0] - cx);
    rez.push([`${C.k}:${C.h}`, cx + rr * Math.cos(-ang), cy2 + rr * Math.sin(-ang)]);
  }
  g.setLineDash([]); g.restore();
  return rez;
}
// yörünge belirsizliği: 1σ ve 3σ elipsleri, nominal ve saptırılmış noktada
function elipsler({ g, a, b, s }, e) {
  for (const [c, renk] of [[a, RENK.nominal], [b, RENK.sapan]]) for (const k of [1, 3]) {
    g.strokeStyle = renk; g.globalAlpha = k === 1 ? 0.7 : 0.35;
    g.beginPath(); g.ellipse(c[0], c[1], Math.max(1, k * e.s1 * s), Math.max(1, k * e.s2 * s), -e.ang, 0, 2 * Math.PI); g.stroke();
  }
  g.globalAlpha = 1;
}
// itkinin belirsizliği: %5–95 kayma aralığı
function itkiAraligi({ g, P, kaymis }, kQ) {
  g.lineWidth = 6; g.lineCap = 'round';
  cizgi(g, P(kaymis(kQ[0])), P(kaymis(kQ[2])), 'rgba(255, 138, 61, .45)');
  g.lineCap = 'butt';
}
function kutu({ g, BW, dolu }, bx, by) {
  dolu.push([bx, by, bx + BW, by + BW]);
  g.fillStyle = 'rgba(12,15,21,0.92)'; g.strokeStyle = '#3a4150'; g.fillRect(bx, by, BW, BW); g.strokeRect(bx, by, BW, BW);
}
// sağ altta kaymanın kendisi, büyütülmüş
function kaymaYakinPlan(c) {
  const { g, w, h, n0, n1, dB, BW } = c, bx = w - BW - 6, by = h - BW - 6, m = [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2], s = BW / 2 / (Math.max(dB, 1e-6) * 0.9);
  const Q = (q) => [bx + BW / 2 + (q[0] - m[0]) * s, by + BW / 2 - (q[1] - m[1]) * s], a = Q(n0), b = Q(n1);
  kutu(c, bx, by);
  cizgi(g, a, b, RENK.sapan); nokta(g, a, 3.5, RENK.nominal); nokta(g, b, 3.5, RENK.sapan);
  g.fillStyle = RENK.yazi; g.fillText(`yakın plan: ${kmText(dB)}`, bx + 4, by + 12);
}
// Dünya ve yakalama dairesi ayrı yakın planda: sol alt; kayma doğrultusu o köşedeyse sol üst
function dunyaYakinPlan(c) {
  const { g, h, n0, n1, b, bE, BW } = c, alt = !(b[0] < BW + 14 && b[1] > h - BW - 14), bx = 6, by = alt ? h - BW - 6 : 20;
  const s = BW / 2 / (bE * 1.3), o = [bx + BW / 2, by + BW / 2 + 6], Q = (q) => [o[0] + q[0] * s * 0.94, o[1] - q[1] * s * 0.94], a3 = Q(n0);
  kutu(c, bx, by);
  g.save(); g.beginPath(); g.rect(bx, by, BW, BW); g.clip();
  nokta(g, o, R_E * s, RENK.dunya); kesikCember(g, o, bE * s * 0.94, RENK.yakalama);
  cizgi(g, a3, Q(n1), RENK.sapan); nokta(g, a3, 3.5, RENK.nominal);
  g.restore();
  g.fillStyle = 'rgba(12,15,21,0.85)'; g.fillRect(bx + 1, by + 1, BW - 2, 15);
  g.fillStyle = RENK.yazi; g.fillText(`Dünya · bE ${kmText(bE)}`, bx + 4, by + 12);
}
