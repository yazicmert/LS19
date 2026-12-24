// Görev grafikleri için hafif çizgi grafiği (ui.js'ten ayrıldı): tek seri, isteğe bağlı log ölçek, tema renkleri, kare başına en çok bir çizim.
// Tuval yazılarının ortak yardımcıları da buradadır (yazSigdir, yazYer, guzelAdim, usKm): öteki grafikler (saptırma, çarpma, Lagrange, dağılım, geçiş) kullanır.
import { fmt } from './format.js';
import { UNIT } from './i18n.js';

// yazıyı tuvalin içinde tutar (sola dayalı): secenek en uzundan kısaya metinler, sığan ilk metin yazılır; hiçbiri sığmazsa sonuncusu. Döner: yazının kutusu
export function yazSigdir(g, secenek, x, y, W) {
  const L = Array.isArray(secenek) ? secenek : [secenek]; g.textAlign = 'left';
  let txt = L[L.length - 1], w = g.measureText(txt).width;
  for (const s of L) { const q = g.measureText(s).width; if (q <= W - 4 - Math.min(x, 6)) { txt = s; w = q; break; } }
  const X = Math.max(2, Math.min(x, W - w - 2)); g.fillText(txt, X, y); return [X, y - 9, X + w, y + 2];
}
// nokta etiketi: adaylardan [x, y, sola?] ilk boş yere yazar (sola: yazı x'te biter; dolu: önceki yazıların kutuları); hiçbiri boş değilse en az örtene
export function yazYer(g, txt, adaylar, dolu, W, H) {
  const w = g.measureText(txt).width; let en = null; g.textAlign = 'left';
  for (const [x, y, sola] of adaylar) {
    const X = Math.max(2, Math.min(sola ? x - w : x, W - w - 2)), Y = Math.max(11, Math.min(y, H - 3)), k = [X, Y - 9, X + w, Y + 2];
    const ort = dolu.reduce((s, d) => s + Math.max(0, Math.min(d[2], k[2]) - Math.max(d[0], k[0]) + 2) * Math.max(0, Math.min(d[3], k[3]) - Math.max(d[1], k[1]) + 1), 0);
    if (!en || ort < en.ort) en = { ort, k }; if (!ort) break;
  }
  g.fillText(txt, en.k[0], en.k[3] - 2); dolu.push(en.k);
}
// eksen adımı: aralığı en çok n parçaya bölen 1–2–5 dizisinden sayı ve onu eksiksiz yazan basamak sayısı
export function guzelAdim(aralik, n) {
  if (!(aralik > 0)) return { adim: 1, basamak: 0 };
  const ham = aralik / n, us = Math.floor(Math.log10(ham) + 1e-9), m = ham / 10 ** us, k = m <= 1.0001 ? 1 : m <= 2.0001 ? 2 : m <= 5.0001 ? 5 : 10;
  return { adim: k * 10 ** us, basamak: Math.max(0, -(k === 10 ? us + 1 : us)) };
}
// log eksende 10ᵏ km: küçük ve büyükte üslü (0,01 km, 1.000 km, 10⁴ km, 10⁻³ km)
const UST = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export const us10 = (k) => (k >= -2 && k <= 3 ? fmt(10 ** k, Math.max(0, -k)) : '10' + [...String(k)].map((c) => UST[c]).join('')), usKm = (k) => us10(k) + ' km';

// ------------------------------------------------------------------ çizgi grafiği (tek seri, çapraz imleçli)
export class LineChart {
  constructor(canvas, title, unit, log) {
    this.c = canvas; this.title = title; this.unit = unit; this.log = log; this.x = []; this.y = []; this.hover = null;
    canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); this.hover = e.clientX - r.left; this.redraw(); });
    canvas.addEventListener('pointerleave', () => { this.hover = null; this.redraw(); });
  }
  set(x, y) { this.x = x; this.y = y; }
  redraw() { if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = 0; this.draw(); }); }      // imleç olayları (yüksek hızlı fare) kare başına tek çizime indirgenir
  // tema renkleri: getComputedStyle stil hesabını zorlar; renkler 1 sn önbelleklenir (tema değişimi yine görünür)
  colors() {
    const now = performance.now();
    if (!this._cols || now - this._colT > 1000) {
      const cs = getComputedStyle(document.documentElement), g = (n) => cs.getPropertyValue(n).trim();
      const cols = { ink2: g('--text-secondary'), grid: g('--grid'), ser: g('--series-1'), s1: g('--surface-1'), s2: g('--surface-2'), ink: g('--text-primary') };
      cols.sig = Object.values(cols).join('|'); this._cols = cols; this._colT = now;
    }
    return this._cols;
  }
  draw() {
    const c = this.c, dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return;
    // yeni örnek, boyut, imleç ya da renk değişmedikçe yeniden çizilmez (HUD her 100 ms'de çağırır)
    const C = this.colors(), n0 = this.x.length, sig = `${n0}:${n0 ? this.x[n0 - 1] : ''}:${n0 ? this.y[n0 - 1] : ''}:${W}x${H}:${dpr}:${this.hover}:${C.sig}`;
    if (sig === this._sig) return; this._sig = sig;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr); if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const ink2 = C.ink2, grid = C.grid, ser = C.ser;
    const R = 12, T = 22, B = 22, X = this.x, Y = this.y, n = X.length;
    g.font = '12px system-ui, sans-serif'; g.fillStyle = ink2; g.textBaseline = 'alphabetic';
    // sonlu olmayan değer = kopukluk (irtifanın başvurusu değişti ya da örnek yok): ölçeğe girmez, üstünden çizgi çekilmez
    const fy = this.log ? (v) => Math.log10(Math.max(v, 1e-3)) : (v) => v;
    let ymin = Infinity, ymax = -Infinity, son = -1;
    for (let i = 0; i < n; i++) if (Number.isFinite(Y[i])) { const f = fy(Y[i]); if (f < ymin) ymin = f; if (f > ymax) ymax = f; son = i; }
    if (n < 2 || son < 0) { yazSigdir(g, `${this.title} (${this.unit})`, 6, 14, W); return; }
    // dikey eksen: logaritmikte onluklar, doğrusalda sıfırdan başlayan 1–2–5 adımları
    let ticks, yaz;
    if (this.log) { ymin = Math.floor(ymin); ymax = Math.max(ymin + 1, Math.ceil(ymax)); ticks = Array.from({ length: ymax - ymin + 1 }, (_, i) => ymin + i); yaz = (f) => fmt(10 ** f, Math.max(0, -f)); }
    else {
      ymin = Math.min(0, ymin); ymax = ymax > ymin ? ymin + (ymax - ymin) * 1.08 : ymin + 1; const q = guzelAdim(ymax - ymin, 5); ticks = [];
      for (let k = Math.ceil(ymin / q.adim) || 0; k * q.adim <= ymax; k++) ticks.push(k * q.adim); yaz = (f) => fmt(f, q.basamak);
    }
    const etiket = ticks.map(yaz), L = Math.ceil(Math.max(28, ...etiket.map((s) => g.measureText(s).width))) + 10;
    g.textAlign = 'left'; g.fillText(`${this.title} (${this.unit})`, Math.min(L, 60), 14);
    const x0 = X[0], x1 = X[n - 1] > x0 ? X[n - 1] : x0 + 1;
    const px = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R), py = (f) => T + (1 - (f - ymin) / (ymax - ymin)) * (H - T - B);
    // ızgara + eksen etiketleri
    g.strokeStyle = grid; g.lineWidth = 1; g.fillStyle = ink2; g.textAlign = 'right';
    ticks.forEach((f, k) => { const y = Math.round(py(f)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); g.fillText(etiket[k], L - 6, y + 4); });
    // zaman ekseni: yazılar birbirine değmeyecek kadar 1–2–5 adımı
    let ax = guzelAdim(x1 - x0, 5); const xYaz = (v) => fmt(v, ax.basamak) + ' ' + UNIT.h;
    while (ax.adim < x1 - x0 && g.measureText(xYaz(x1)).width + 10 > (ax.adim / (x1 - x0)) * (W - L - R)) ax = guzelAdim(ax.adim * 1.9, 1);
    g.textAlign = 'left';
    for (let k = Math.ceil(x0 / ax.adim - 1e-9) || 0; k * ax.adim <= x1 * (1 + 1e-12); k++) { const v = k * ax.adim, s = xYaz(v), w = g.measureText(s).width; g.fillText(s, Math.min(px(v) - w / 2, W - w - 2), H - 6); }
    // seri: bir piksel sütununa düşen örneklerden ilki, en küçüğü, en büyüğü ve sonuncusu çizilir (doruklar kaybolmaz, binlerce örnek çizilmez)
    g.strokeStyle = ser; g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath();
    let kalem = false; const git = (i) => { const a = px(X[i]), b = py(fy(Y[i])); if (kalem) g.lineTo(a, b); else { g.moveTo(a, b); kalem = true; } };
    for (let i = 0; i < n;) {
      if (!Number.isFinite(Y[i])) { kalem = false; i++; continue; }
      const sut = Math.floor(px(X[i])); let j = i, lo = i, hi = i;
      while (j + 1 < n && Number.isFinite(Y[j + 1]) && Math.floor(px(X[j + 1])) === sut) { j++; if (Y[j] < Y[lo]) lo = j; if (Y[j] > Y[hi]) hi = j; }
      for (const k of [i, Math.min(lo, hi), Math.max(lo, hi), j].filter((v, q, a) => !q || v !== a[q - 1])) git(k);
      if (i === j && (j + 1 >= n || !Number.isFinite(Y[j + 1])) && (i === 0 || !Number.isFinite(Y[i - 1]))) g.lineTo(px(X[i]) + 0.01, py(fy(Y[i])));        // iki kopukluk arasında tek örnek: nokta
      i = j + 1;
    }
    g.stroke();
    // uç noktası
    const lx = px(X[son]), ly = py(fy(Y[son]));
    g.fillStyle = C.s1; g.beginPath(); g.arc(lx, ly, 6, 0, 7); g.fill();
    g.fillStyle = ser; g.beginPath(); g.arc(lx, ly, 4, 0, 7); g.fill();
    // çapraz imleç + araç ipucu: imlece en yakın örnek
    if (this.hover != null && this.hover >= L && this.hover <= W - R) {
      const xv = x0 + ((this.hover - L) / (W - L - R)) * (x1 - x0);
      let a = 0, b = n - 1; while (a < b) { const m = (a + b) >> 1; if (X[m] < xv) a = m + 1; else b = m; }
      let j = -1; for (let d = 0; d < n && j < 0; d++) { const s = a - 1 - d, u = a + d, sv = s >= 0 && Number.isFinite(Y[s]), uv = u < n && Number.isFinite(Y[u]); if (sv || uv) j = sv && (!uv || xv - X[s] < X[u] - xv) ? s : u; }
      const hx = px(X[j]); g.strokeStyle = ink2; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(hx) + 0.5, T); g.lineTo(Math.round(hx) + 0.5, H - B); g.stroke();
      const val = Y[j], lab = `${fmt(val, val < 10 ? 3 : 0)} ${this.unit}`, sub = `T+${fmt(X[j], 2)} ${UNIT.h}`;
      g.font = '600 12px system-ui, sans-serif'; const w = Math.max(g.measureText(lab).width, g.measureText(sub).width) + 16;
      const bx = hx + 8 + w > W - R ? Math.max(2, hx - 8 - w) : hx + 8, by = T + 4;
      g.fillStyle = C.s2; g.fillRect(bx, by, w, 38);
      g.fillStyle = C.ink; g.textAlign = 'left'; g.fillText(lab, bx + 8, by + 16);
      g.font = '12px system-ui, sans-serif'; g.fillStyle = ink2; g.fillText(sub, bx + 8, by + 31);
    }
  }
}
