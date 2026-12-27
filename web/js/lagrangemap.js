// Lagrange deneyinin haritası: dönen çerçevede cisimler, denge noktaları, yasak bölge, deney yolu ve halo yörüngesi (lagrangeui.js çizdirir).
import * as G from './lagrange.js';
import { COL, cizgi, yaz, yol, yuvarlak } from './lagrangedraw.js';
import { fmt } from './format.js';
import { t } from './i18n.js';

const EKSEN = { xy: [0, 1], xz: [0, 2], yz: [1, 2] };

// ---------------------------------------------------------------- pencere (boyutsuz)
// noktaları içeren kutunun ortası ve kenarları
function kutu(pts, ax) {
  const lo = ax.map((a) => Math.min(...pts.map((v) => v[a]))), hi = ax.map((a) => Math.max(...pts.map((v) => v[a])));
  return { cx: 0.5 * (lo[0] + hi[0]), cy: 0.5 * (lo[1] + hi[1]), en: hi[0] - lo[0], boy: hi[1] - lo[1] };
}
// halo: yörünge ve Ay birlikte, sığacak kadar yakın
function haloPenceresi({ S, halo }, ax, w, h) {
  const { cx, cy, en, boy } = kutu([...halo.pts, [1 - S.mu, 0, 0]], ax);
  return { cx, cy, half: 0.6 * Math.max(en, boy * w / (h - 16), 0.02) };
}
// nokta ve deneyin bütün yolu; deney yoksa noktanın yakını
function noktaPenceresi({ S, P, st, deney }, ax, w, h) {
  const p = P.find((v) => v.id === st.point), { cx, cy, en, boy } = kutu([[p.x, p.y, 0], ...(deney ? deney.pts : [])], ax);
  const half = deney ? 0.62 * Math.max(en * Math.min(1, (h - 40) / w), boy, 1e-9) * (h - 16) / (h - 40) : 1.5 * G.nearRadius(P, S.mu);
  return { cx, cy, half };
}
// bütün sistem ya da küçük cismin yakını (L1–L2 aralığının 1,6 katı)
function pencere(o, proj, w, h) {
  const { S: { mu }, P, view, halo, st } = o;
  if (view === 'point' && halo) return haloPenceresi(o, EKSEN[proj], w, h);
  if (view === 'point' && st.step !== 4) return noktaPenceresi(o, EKSEN[proj], w, h);
  if (view !== 'near') return { cx: 0, cy: 0, half: 1.25 };
  const g1 = 1 - mu - P[0].x, g2 = P[1].x - (1 - mu);
  return { cx: proj === 'yz' ? 0 : 1 - mu + 0.5 * (g2 - g1), cy: 0, half: 1.6 * Math.max(g1, g2) };
}
function izdusum({ halo, deney, st }) {
  if (halo) return st.proj;
  return deney && deney.girdi.dir === 'z' ? 'xz' : 'xy';                          // düzleme dik hata üstten görünmez: yandan
}
// çizim bağlamı: tuval, izdüşüm, ölçek (s: piksel/birim), X ve Y: boyutsuz konum → piksel, view: görünen aralık
function olcekle({ g, w, h }, o) {
  const proj = izdusum(o), [ax, ay] = EKSEN[proj], { cx, cy, half } = pencere(o, proj, w, h);
  const s = Math.min(w, h - 16) / 2 / half, ox = w / 2, oy = h / 2 + 6;
  return {
    g, w, h, proj, s,
    X: (q) => ox + (q[ax] - cx) * s, Y: (q) => oy - (q[ay] - cy) * s,
    view: { x0: cx - (w / 2) / s, x1: cx + (w / 2) / s, y0: cy - (h / 2 - 6) / s, y1: cy + (h / 2 + 6) / s },
    adlar: [], buyuk: false,                     // adlar en son, çizgilerin üstüne; buyuk: cisim gerçek ölçekten büyük çizildi
  };
}
const disarida = ({ w, h }, x, y, pay) => x < -pay || x > w + pay || y < -pay || y > h + pay;

// ---------------------------------------------------------------- çizim parçaları
// Yasak bölge (Enerji adımı): 2Ω < C. Izgara (3 CSS pikseli) satır satır ardışık hücre dizileri fillRect ile çizilir. Piksel yazımı (putImageData / ImageData) yok:
// her cihaz pikselini dolaşmak telefonda ~30 ms/çizimdi; küçük maske tuvali + putImageData ise GPU sürecinde tek bir piksel yazımına dönüşüp
// arkada WebGL çizilirken (yazılım çiziminde) GPU'yu 12–41 sn tutuyordu. fillRect yalnız vektör komutu gönderir.
function yasakBolge({ g, w, h, view }, Cj, mu) {
  const n = Math.ceil(w / 3), m = Math.ceil(h / 3), grid = G.forbiddenGrid(Cj, mu, view, n, m), [r0, g0, b0, a0] = COL.forb, cw = w / n, ch = h / m;
  g.fillStyle = `rgba(${r0},${g0},${b0},${(a0 / 255).toFixed(3)})`; g.beginPath();
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    if (!grid[j * n + i]) continue;
    let k = i;
    while (k + 1 < n && grid[j * n + k + 1]) k++;
    g.rect(i * cw, j * ch, (k - i + 1) * cw, ch); i = k;
  }
  g.fill();
}
// gerçek ölçekte, en az 3 piksel (büyütülmüşse ölçeğin yanında yazılır)
function cisim(M, S, pos, { R, name }, col) {
  const { g } = M, q = [pos, 0, 0], px = M.X(q), py = M.Y(q), R0 = R / S.L_km * M.s;
  if (disarida(M, px, py, 20 + R0)) return;
  if (R0 < 3) M.buyuk = true;
  g.fillStyle = col; g.beginPath(); g.arc(px, py, Math.max(3, R0), 0, 7); g.fill();
  M.adlar.push([t(name), px + 6, py + 14]);
}
function cisimler(M, S) {
  if (M.proj === 'yz') { cisim(M, S, 0, S.p2, COL.p2); return; }
  const gunes = S.id === 'se';
  cisim(M, S, -S.mu, S.p1, gunes ? COL.p1 : COL.p1e);
  cisim(M, S, 1 - S.mu, S.p2, gunes ? COL.p1e : COL.p2);
}
// önden bakışta noktalar Ay'ın üstüne düşer; yandan bakışta yalnız seçili nokta (L4 ile L5 üst üste düşer)
function noktaCizilir(p, proj, { deney, st }) {
  if (proj === 'yz') return false;
  if (proj === 'xy') return true;
  return deney ? p.id === st.point : p.y === 0;
}
// kararsız çarpı, kararlı halka (renk tek başına anlam taşımaz)
function noktaIsareti(g, px, py, kararli, secili) {
  g.beginPath();
  if (kararli) g.arc(px, py, 4, 0, 7);
  else { g.moveTo(px - 4, py - 4); g.lineTo(px + 4, py + 4); g.moveTo(px + 4, py - 4); g.lineTo(px - 4, py + 4); }
  g.stroke();
  if (secili) { g.beginPath(); g.arc(px, py, 8, 0, 7); g.stroke(); }
}
function noktalar(M, o) {
  const { g, X, Y } = M, { P, st } = o;
  const dar = Math.abs(X([P[1].x, 0, 0]) - X([P[0].x, 0, 0])) < 40;              // Güneş–Dünya bütün sistemde L1 ve L2 üst üste: L1'in adı solda
  for (const p of P) {
    const q = [p.x, p.y, 0], px = X(q), py = Y(q), kararli = p.lin.stable, col = kararli ? COL.good : COL.bad, secili = st.step === 3 && p.id === st.point;
    if (disarida(M, px, py, 10) || !noktaCizilir(p, M.proj, o)) continue;
    g.strokeStyle = g.fillStyle = col; g.lineWidth = secili ? 2 : 1.2;
    noktaIsareti(g, px, py, kararli, secili);
    M.adlar.push([p.id, p.id === 'L1' && dar ? px - 6 - g.measureText(p.id).width : px + 6, py - 6, col]);
    g.lineWidth = 1;
  }
}
function deneyYolu({ g, X, Y }, { pts }) {
  yol(g, pts.length, (k) => [X(pts[k]), Y(pts[k])], COL.path, 1.3);
  const e = pts[pts.length - 1];
  g.fillStyle = COL.path; g.beginPath(); g.arc(X(e), Y(e), 3, 0, 7); g.fill();
}
// yuvarlak uzunluk, en çok 90 piksel
function olcekCubugu({ g, h, s, buyuk }, S) {
  const km = yuvarlak(90 * S.L_km / s), cubuk = km / S.L_km * s, ty = h - 6;
  g.strokeStyle = COL.text; g.beginPath();
  g.moveTo(6, ty - 7); g.lineTo(6, ty); g.lineTo(6 + cubuk, ty); g.lineTo(6 + cubuk, ty - 7); g.stroke();
  const uzunluk = km >= 1e6 ? t('{0} milyon km', fmt(km / 1e6)) : G.fmtKm(km);
  yaz(g, uzunluk + (buyuk ? ' · ' + t('cisimler büyütülmüş') : ''), 12 + cubuk, ty);
}

// cv: prepCanvas sonucu · o: { S, P (sistem ve denge noktaları), st (arayüz durumu), view ('all' | 'near' | 'point'), halo, deney (yoksa null) }
export function drawMap(cv, o) {
  const M = olcekle(cv, o), { g, w, proj, X, Y } = M, { S, st, halo, deney } = o;
  if (st.step === 2 && proj === 'xy') yasakBolge(M, st.Cj, S.mu);
  g.strokeStyle = COL.grid;
  cizgi(g, 0, Y([0, 0, 0]), w, Y([0, 0, 0]));
  cisimler(M, S);
  noktalar(M, o);
  if (deney) deneyYolu(M, deney);
  if (halo) yol(g, halo.pts.length, (k) => [X(halo.pts[k]), Y(halo.pts[k])], COL.halo, 1.5, true);
  for (const a of M.adlar) yaz(g, ...a);
  yaz(g, t('Dönen çerçeve · {0}', { xy: t('üstten (x–y)'), xz: t('yandan (x–z)'), yz: t('önden (y–z)') }[proj]), 6, 12);
  olcekCubugu(M, S);
}
