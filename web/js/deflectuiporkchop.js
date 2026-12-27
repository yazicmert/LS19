// Önleme görevinin fırlatma penceresi grafiği: yatayda fırlatma günü, düşeyde uçuş süresi, renkte B-düzlemi kayması (deflectuiwindow.js çizdirir).
import { fmt } from './format.js';
import { etToISO, kmEksen } from './labtext.js';

const DAY = 86400, YAZI = '#9aa3b2';
const DURAK = [[0, [112, 88, 190]], [0.55, [230, 90, 60]], [1, [255, 236, 150]]];
// mor → turuncu → sarı (en koyusu da boş zeminden 3:1 ayrılır); t: 0…1
function renk(t) {
  let k = 0; while (k < DURAK.length - 2 && t > DURAK[k + 1][0]) k++;
  const [t0, c0] = DURAK[k], [t1, c1] = DURAK[k + 1], f = (t - t0) / (t1 - t0);
  return `rgb(${c0.map((x, i) => Math.round(x + (c1[i] - x) * f)).join(',')})`;
}
function enBuyuk(dizi) {
  let mx = 0; for (const v of dizi) if (v > mx) mx = v;
  return mx;
}

// P: { g, w, h } (deflectuidraw.js prepTuval), r: pencere sonucu (deflectwork.js). Döner: çizim alanının yerleşimi (porkHucre)
export function drawPorkchop(P, r) {
  const { g, w, h } = P, L = 40, R = 6, T = 24, B = 50, W = w - L - R, H = h - T - B, mx = enBuyuk(r.shift);
  const cw = W / r.nL, ch = H / r.nT;
  // renk: kayma, örgünün kendi aralığında (en büyüğün 1/1000'i → en büyük) logaritmik
  const c = { g, r, w, h, L, T, B, W, H, cw, ch, mx, lo: Math.log10(mx / 1000), x: (i) => L + i * cw, y: (j) => h - B - j * ch };
  g.fillStyle = '#0d1118'; g.fillRect(L, T, W, H);
  hucreler(c);
  if (mx >= r.bE) kurtaranBolge(c);
  g.strokeStyle = '#3a4150'; g.strokeRect(L, T, W, H);
  eksenler(c);
  if (r.best) enIyi(c, r.best);
  if (mx > 0) renkOlcegi(c);
  return { L, R, T, B, w, h };
}
// hücrelerin dolaşımı: is(i, j, kayma)
function hucrelerde(r, is) {
  for (let i = 0; i < r.nL; i++) for (let j = 0; j < r.nT; j++) is(i, j, r.shift[i * r.nT + j]);
}
function hucreler({ g, r, cw, ch, lo, x, y }) {
  hucrelerde(r, (i, j, v) => {
    if (!Number.isFinite(v)) return;
    g.fillStyle = renk(Math.max(0, Math.min(1, (Math.log10(v) - lo) / 3)));
    g.fillRect(x(i), y(j + 1), Math.ceil(cw), Math.ceil(ch));
  });
}
// yakalama yarıçapını aşan (Dünya'yı kurtaran) bölgenin sınırı (hücreler 1 pikselden ince olabilir): dışı beyaz, içi koyu çizgi; açık sarı hücrelerin yanında da seçilir
function kurtaranBolge({ g, r, cw, ch, x, y }) {
  const ic = (a, b) => a >= 0 && a < r.nL && b >= 0 && b < r.nT && r.shift[a * r.nT + b] >= r.bE, X = Math.ceil(cw), Y = Math.ceil(ch);
  for (const [renkS, d] of [['#0d1118', 0], ['#ffffff', 1]]) {
    g.fillStyle = renkS;
    hucrelerde(r, (i, j) => {
      if (!ic(i, j)) return;
      const x0 = x(i), y0 = y(j + 1);
      if (!ic(i - 1, j)) g.fillRect(x0 - d, y0, 1, Y);
      if (!ic(i + 1, j)) g.fillRect(x0 + cw - 1 + d, y0, 1, Y);
      if (!ic(i, j + 1)) g.fillRect(x0, y0 - d, X, 1);
      if (!ic(i, j - 1)) g.fillRect(x0, y0 + ch - 1 + d, X, 1);
    });
  }
}
function eksenler({ g, r, w, h, B, x, y }) {
  g.fillStyle = YAZI; g.fillText('uçuş süresi (gün) ↑ · fırlatma günü →', 6, 12);
  for (let j = 0; j < r.nT; j += Math.max(1, Math.round(r.nT / 5))) g.fillText(fmt((r.j0 + j) * r.h / DAY, 0), 4, y(j) - 2);
  const kisa = r.nL * r.h / DAY < 150; let sonX = -Infinity;                      // kısa pencerede ay adı yinelenirdi: gün de yazılır
  for (let i = 0; i < r.nL; i += Math.max(1, Math.round(r.nL / (kisa ? 3 : 4)))) {
    const s = etToISO(r.L0 + i * r.h, false).slice(0, kisa ? 10 : 7), b = g.measureText(s).width, sol = Math.min(x(i), w - b - 2);
    if (sol > sonX + 5) { g.fillText(s, sol, h - B + 13); sonX = sol + b; }
  }
}
function enIyi({ g, x, y }, b) {
  g.strokeStyle = '#5ee7ff'; g.lineWidth = 2; g.beginPath(); g.arc(x(b.i + 0.5), y(b.j + 0.5), 6, 0, 7); g.stroke(); g.lineWidth = 1;
}
// renk ölçeği: 10'un kuvvetleri ve (aralıktaysa) yakalama yarıçapı bE; üst üste binecek yazı atlanır
function renkOlcegi({ g, r, w, h, L, W, mx, lo }) {
  const by = h - 30, bx = (v) => L + (Math.log10(v) - lo) / 3 * W, dolu = [];
  const yer = (yazi, x) => { const tw = g.measureText(yazi).width, q = Math.min(Math.max(x - tw / 2, L), w - tw - 2); return [q, q + tw]; };
  const yaz = (yazi, [q, son]) => { g.fillText(yazi, q, h - 7); dolu.push([q - 6, son + 6]); };
  for (let k = 0; k < 60; k++) { g.fillStyle = renk((k + 0.5) / 60); g.fillRect(L + k * W / 60, by, Math.ceil(W / 60), 7); }
  g.fillStyle = YAZI; g.fillText('kayma', 4, by + 7);
  if (r.bE >= 10 ** lo && r.bE <= mx) { const x = bx(r.bE); g.fillStyle = '#ffffff'; g.fillRect(x - 1, by - 2, 2, 11); yaz('bE', yer('bE', x)); }
  g.fillStyle = YAZI;
  for (let e = Math.ceil(lo); 10 ** e <= mx; e++) {
    const x = bx(10 ** e), yazi = kmEksen(10 ** e), k = yer(yazi, x);
    g.fillRect(x, by + 7, 1, 3);
    if (!dolu.some((d) => k[0] < d[1] && k[1] > d[0])) yaz(yazi, k);
  }
}

// işaretçinin (e) altındaki hücre { i, j }; çizim alanının dışındaysa null. G: drawPorkchop'un döndürdüğü yerleşim, q: tuvalin ekrandaki yeri
export function porkHucre(r, G, q, e) {
  const i = Math.floor((e.clientX - q.left - G.L) / (G.w - G.L - G.R) * r.nL), j = Math.floor((G.h - G.B - (e.clientY - q.top)) / (G.h - G.T - G.B) * r.nT);
  return i >= 0 && i < r.nL && j >= 0 && j < r.nT ? { i, j } : null;
}
