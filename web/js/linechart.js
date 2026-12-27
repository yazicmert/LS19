// Görev grafikleri için hafif çizgi grafiği (ui.js'ten ayrıldı): tek seri, isteğe bağlı log ölçek, tema renkleri, kare başına en çok bir çizim.
import { fmt } from './format.js';
import { UNIT } from './i18n.js';

const KENAR = { sag: 12, ust: 22, alt: 22, sol: 60 }, YAZI = '12px system-ui, sans-serif';

// ------------------------------------------------------------------ eksen hesabı
// a'dan küçük olmayan en küçük yuvarlak adım (1, 2, 5 × 10ⁿ)
const yuvarlak = (a) => { const u = 10 ** Math.floor(Math.log10(a) + 1e-9); return u * [1, 2, 5, 10].find((q) => q * u >= a * (1 - 1e-9)); };
// adım a ise gereken ondalık basamak
const ondalik = (a) => Math.max(0, -Math.floor(Math.log10(a) + 1e-9));

// düşey eksen: sınırlar, bölmeler ve yazıları; f() değeri eksene çevirir (log ölçekte log₁₀). Sonlu olmayan örnek ölçeğe girmez; hiç sonlu örnek yoksa null
function valueAxis(y, log) {
  const f = log ? (v) => Math.log10(Math.max(v, 1e-3)) : (v) => v;
  let min = Infinity, max = -Infinity;
  for (const v of y) if (Number.isFinite(v)) { min = Math.min(min, f(v)); max = Math.max(max, f(v)); }
  if (min === Infinity) return null;
  if (log) {
    min = Math.floor(min); max = Math.ceil(max);
    const ticks = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    return { f, min, max, ticks, yaz: (k) => { const v = 10 ** k; return fmt(v, v < 1 ? -Math.round(k) : 0); } };       // log ölçekte 0,001 … 1.000.000: aynı sayı biçimi
  }
  max = max * 1.08 || 1;
  const us = 10 ** Math.floor(Math.log10(max / 4 || 1)), adim = us * [1, 2, 5, 10].find((q) => q * us >= max / 5);
  const ticks = Array.from({ length: Math.floor(max / adim + 1e-9) + 1 }, (_, i) => i * adim);
  return { f, min: 0, max, ticks, yaz: (k) => fmt(k, ondalik(adim)) };
}
// x dizisinde xv'ye en yakın, değeri sonlu örnek (ikili arama)
function nearest(x, y, xv) {
  let a = 0, b = x.length - 1;
  while (a < b) { const m = (a + b) >> 1; if (x[m] < xv) a = m + 1; else b = m; }
  let j = a && xv - x[a - 1] < x[a] - xv ? a - 1 : a;
  for (let d = 1; !Number.isFinite(y[j]); d++) j = Number.isFinite(y[a - d]) ? a - d : Number.isFinite(y[a + d]) ? a + d : j;
  return j;
}

const cizgi = (g, xa, ya, xb, yb) => { g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke(); };

// ------------------------------------------------------------------ çizgi grafiği (tek seri, çapraz imleçli)
export class LineChart {
  constructor(canvas, title, unit, log) {
    this.c = canvas; this.title = title; this.unit = unit; this.log = log; this.x = []; this.y = []; this.hover = null; this.isaret = [];
    canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); this.hover = e.clientX - r.left; this.redraw(); });
    canvas.addEventListener('pointerleave', () => { this.hover = null; this.redraw(); });
  }
  // isaret: [{ x, ad }] tanımın değiştiği anlar (merkez cisim): ince dikey çizgi ve adı; eğri orada kesilir
  set(x, y, isaret = []) { this.x = x; this.y = y; this.isaret = isaret; }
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
    if (!W || !H || !this.changed(W, H, dpr)) return;
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);                        // tuval boyu tam sayıdır: kesirli oranda (%125 ölçek) karşılaştırma hiç tutmaz, tuval her çizimde yeniden ayrılırdı
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.font = YAZI; g.fillStyle = this.colors().ink2; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillText(this.baslik, KENAR.sol, 14);
    const A = this.x.length < 2 ? null : this.axes(g, W, H);
    if (!A) return;
    const gec = this.isaret.filter((q) => q.x > A.x0 && q.x <= A.x1);               // görünen çerçeve geçişleri
    this.drawValueAxis(g, A); this.drawTimeAxis(g, A, H);
    this.drawSeries(g, A, gec.map((q) => q.x)); this.drawMarks(g, A, gec);
    this.drawLast(g, A); this.drawHover(g, A);
  }
  get baslik() { return `${this.title} (${this.unit})`; }
  // yeni örnek, boyut, imleç ya da renk değişmedikçe yeniden çizilmez (HUD her 100 ms'de çağırır)
  changed(W, H, dpr) {
    const son = this.x.length - 1, bas = son < 0 ? ':' : `${this.x[son]}:${this.y[son]}`;
    const sig = `${son}:${bas}:${W}x${H}:${dpr}:${this.hover}:${this.isaret.map((q) => q.x).join()}:${this.colors().sig}`;
    if (sig === this._sig) return false;
    this._sig = sig; return true;
  }
  // çizim alanı (sol, sag, ust, alt) ve veriden piksele dönüşümler
  axes(g, W, H) {
    const V = valueAxis(this.y, this.log); if (!V) return null;
    const x0 = this.x[0], x1 = this.x[this.x.length - 1] || x0 + 1, sag = W - KENAR.sag, ust = KENAR.ust, alt = H - KENAR.alt;
    const sol = Math.max(KENAR.sol, ...V.ticks.map((f) => g.measureText(V.yaz(f)).width + 10));                       // geniş etiket (1.000.000) solda kesilmesin
    const px = (v) => sol + ((v - x0) / (x1 - x0 || 1)) * (W - sol - KENAR.sag), pf = (f) => ust + (1 - (f - V.min) / (V.max - V.min || 1)) * (H - ust - KENAR.alt);
    return { V, W, x0, x1, sol, sag, ust, alt, en: W - sol - KENAR.sag, px, pf, py: (v) => pf(V.f(v)) };
  }
  // ızgara + eksen etiketleri
  drawValueAxis(g, { V, sol, sag, pf }) {
    const C = this.colors();
    g.strokeStyle = C.grid; g.lineWidth = 1; g.fillStyle = C.ink2; g.textAlign = 'right';
    for (const f of V.ticks) {
      const y = Math.round(pf(f)) + 0.5;
      cizgi(g, sol, y, sag, y);
      g.fillText(V.yaz(f), sol - 6, y + 4);
    }
  }
  // saat ekseni: yuvarlak adımlar, yazılar birbirine değmeyecek kadar seyrek
  drawTimeAxis(g, { W, x0, x1, en, px }, H) {
    const span = x1 - x0 || 1, saat = (v, a) => fmt(v, ondalik(a)) + ' ' + UNIT.h;
    let a = yuvarlak(span / 5);
    while (a < span && g.measureText(saat(x1, a)).width * 1.5 > (a / span) * en) a = yuvarlak(a * 1.01);
    g.textAlign = 'center';
    for (let k = Math.ceil(x0 / a - 1e-9) || 0; k * a <= x1 + 1e-9 * span; k++) {
      const s = saat(k * a, a);
      g.fillText(s, Math.min(px(k * a), W - 2 - g.measureText(s).width / 2), H - 6);
    }
  }
  // Seri: bir piksel sütununa düşen örneklerden ilki, en küçüğü, en büyüğü ve sonuncusu çizilir (doruk kaybolmaz, binlerce örnek çizilmez).
  // Eğri kesik[] anlarında (tanım değişir) ve sonlu olmayan örnekte kopar.
  drawSeries(g, { px, py }, kesik) {
    const { x, y } = this, dolu = (i) => i < x.length && Number.isFinite(y[i]);
    g.strokeStyle = this.colors().ser; g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath();
    let kopuk = true, k = 0;
    for (let i = 0; i < x.length;) {
      if (!dolu(i)) { kopuk = true; i++; continue; }
      while (k < kesik.length && x[i] >= kesik[k]) { k++; kopuk = true; }
      const bit = k < kesik.length ? kesik[k] : Infinity, surer = (j) => dolu(j) && x[j] < bit, sutun = Math.floor(px(x[i]));
      let j = i, lo = i, hi = i;
      while (surer(j + 1) && Math.floor(px(x[j + 1])) === sutun) { j++; if (y[j] < y[lo]) lo = j; if (y[j] > y[hi]) hi = j; }
      for (const n of new Set([i, Math.min(lo, hi), Math.max(lo, hi), j])) {
        if (kopuk) g.moveTo(px(x[n]), py(y[n])); else g.lineTo(px(x[n]), py(y[n]));
        kopuk = false;
      }
      if (i === j && !surer(j + 1)) g.lineTo(px(x[i]) + 0.01, py(y[i]));       // iki kopukluk arasında tek örnek: nokta
      i = j + 1;
    }
    g.stroke();
  }
  // çerçeve geçişleri: ince dikey çizgi; adlar başlık satırındadır (eğriyi örtmez), üst üste binen ad yazılmaz
  drawMarks(g, { px, sol, sag, ust, alt }, gec) {
    const C = this.colors();
    g.strokeStyle = C.ink2; g.fillStyle = C.ink2; g.lineWidth = 1;
    let onceki = sol + g.measureText(this.baslik).width + 8;
    for (const q of gec) {
      const X = Math.round(px(q.x)) + 0.5, w = g.measureText(q.ad).width, xa = X + 4 + w <= sag ? X + 4 : X - 4 - w;
      cizgi(g, X, ust, X, alt);
      if (xa > onceki) { g.textAlign = 'left'; g.fillText(q.ad, xa, 14); onceki = xa + w + 6; }
    }
  }
  // son örneğin noktası
  drawLast(g, { px, py }) {
    const C = this.colors(); let son = this.y.length - 1;
    while (!Number.isFinite(this.y[son])) son--;
    for (const [r, renk] of [[6, C.s1], [4, C.ser]]) { g.fillStyle = renk; g.beginPath(); g.arc(px(this.x[son]), py(this.y[son]), r, 0, 7); g.fill(); }
  }
  // çapraz imleç + araç ipucu
  drawHover(g, { x0, x1, px, en, sol, sag, ust, alt }) {
    if (this.hover == null || this.hover < sol || this.hover > sag) return;
    const C = this.colors(), j = nearest(this.x, this.y, x0 + ((this.hover - sol) / en) * (x1 - x0)), X = px(this.x[j]), val = this.y[j];
    g.strokeStyle = C.ink2; g.lineWidth = 1; cizgi(g, Math.round(X) + 0.5, ust, Math.round(X) + 0.5, alt);
    const lab = `${fmt(val, val < 10 ? 3 : 0)} ${this.unit}`, sub = `T+${fmt(this.x[j], 2)} ${UNIT.h}`;
    g.font = '600 ' + YAZI;
    const w = Math.max(g.measureText(lab).width, g.measureText(sub).width) + 16, bx = Math.min(sag - w, Math.max(sol, X + 8)), by = ust + 4;
    g.fillStyle = C.s2; g.fillRect(bx, by, w, 38);
    g.fillStyle = C.ink; g.textAlign = 'left'; g.fillText(lab, bx + 8, by + 16);
    g.font = YAZI; g.fillStyle = C.ink2; g.fillText(sub, bx + 8, by + 31);
  }
}
