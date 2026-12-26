// Görev grafikleri için hafif çizgi grafiği (ui.js'ten ayrıldı): tek seri, isteğe bağlı log ölçek, tema renkleri, kare başına en çok bir çizim.
import { fmt } from './format.js';
import { UNIT } from './i18n.js';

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
    if (!W || !H) return;
    // yeni örnek, boyut, imleç ya da renk değişmedikçe yeniden çizilmez (HUD her 100 ms'de çağırır)
    const C = this.colors(), n0 = this.x.length, sig = `${n0}:${n0 ? this.x[n0 - 1] : ''}:${n0 ? this.y[n0 - 1] : ''}:${W}x${H}:${dpr}:${this.hover}:${this.isaret.map((q) => q.x).join()}:${C.sig}`;
    if (sig === this._sig) return; this._sig = sig;
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);                        // tuval boyu tam sayıdır: kesirli oranda (%125 ölçek) karşılaştırma hiç tutmaz, tuval her çizimde yeniden ayrılırdı
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const ink2 = C.ink2, grid = C.grid, ser = C.ser;
    const R = 12, T = 22, B = 22; let L = 60;
    g.font = '12px system-ui, sans-serif'; g.fillStyle = ink2; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillText(`${this.title} (${this.unit})`, L, 14);
    const n = this.x.length; if (n < 2) return;
    const x0 = this.x[0], x1 = this.x[n - 1] || x0 + 1;
    const fy = this.log ? (v) => Math.log10(Math.max(v, 1e-3)) : (v) => v;
    let ymin = Infinity, ymax = -Infinity; let son = -1; this.y.forEach((v, i) => { if (!Number.isFinite(v)) return; const f = fy(v); ymin = Math.min(ymin, f); ymax = Math.max(ymax, f); son = i; });       // sonlu olmayan örnek ölçeğe girmez, üstünden çizgi çekilmez
    if (son < 0) return;
    if (this.log) { ymin = Math.floor(ymin); ymax = Math.ceil(ymax); } else { ymin = 0; ymax = ymax * 1.08 || 1; }
    const us = 10 ** Math.floor(Math.log10(ymax / 4 || 1)), adim = us * [1, 2, 5, 10].find((q) => q * us >= ymax / 5);          // doğrusal eksende yuvarlak bölme (1, 2, 5 × 10ⁿ)
    const ticks = this.log ? Array.from({ length: ymax - ymin + 1 }, (_, i) => ymin + i) : Array.from({ length: Math.floor(ymax / adim + 1e-9) + 1 }, (_, i) => i * adim);
    const etiket = (f) => { if (!this.log) return fmt(f, Math.max(0, -Math.floor(Math.log10(adim) + 1e-9))); const v = 10 ** f; return fmt(v, v < 1 ? -Math.round(f) : 0); };       // log ölçekte 0,001 … 1.000.000: aynı sayı biçimi
    L = Math.max(L, ...ticks.map((f) => g.measureText(etiket(f)).width + 10));                       // geniş etiket (1.000.000) solda kesilmesin
    const px = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), py = (f) => T + (1 - (f - ymin) / (ymax - ymin || 1)) * (H - T - B);
    // ızgara + eksen etiketleri
    g.strokeStyle = grid; g.lineWidth = 1; g.fillStyle = ink2; g.textAlign = 'right';
    for (const f of ticks) {
      const y = Math.round(py(f)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke();
      g.fillText(etiket(f), L - 6, y + 4);
    }
    g.textAlign = 'center';
    // saat ekseni: yuvarlak adımlar (1, 2, 5 × 10ⁿ), yazılar birbirine değmeyecek kadar seyrek
    const yuvarlak = (a) => { const u = 10 ** Math.floor(Math.log10(a) + 1e-9); return u * [1, 2, 5, 10].find((q) => q * u >= a * (1 - 1e-9)); };
    const span = x1 - x0 || 1, saat = (v, a) => fmt(v, Math.max(0, -Math.floor(Math.log10(a) + 1e-9))) + ' ' + UNIT.h; let ax = yuvarlak(span / 5);
    while (ax < span && g.measureText(saat(x1, ax)).width * 1.5 > (ax / span) * (W - L - R)) ax = yuvarlak(ax * 1.01);
    for (let k = Math.ceil(x0 / ax - 1e-9) || 0; k * ax <= x1 + 1e-9 * span; k++) { const s = saat(k * ax, ax); g.fillText(s, Math.min(px(k * ax), W - 2 - g.measureText(s).width / 2), H - 6); }
    // seri
    g.strokeStyle = ser; g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath();
    // bir piksel sütununa düşen örneklerden ilki, en küçüğü, en büyüğü ve sonuncusu çizilir: doruk kaybolmaz, binlerce örnek çizilmez
    const gec = this.isaret.filter((q) => q.x > x0 && q.x <= x1), dolu = (i) => Number.isFinite(this.y[i]), koy = (i, bas) => { const X = px(this.x[i]), Y = py(fy(this.y[i])); if (bas) g.moveTo(X, Y); else g.lineTo(X, Y); }; let j0 = 0, kalem = false;
    for (let i = 0; i < n;) {
      if (!dolu(i)) { kalem = false; i++; continue; }
      while (j0 < gec.length && this.x[i] >= gec[j0].x) { j0++; kalem = false; }
      const sut = Math.floor(px(this.x[i])), bit = j0 < gec.length ? gec[j0].x : Infinity; let j = i, lo = i, hi = i;
      while (j + 1 < n && dolu(j + 1) && this.x[j + 1] < bit && Math.floor(px(this.x[j + 1])) === sut) { j++; if (this.y[j] < this.y[lo]) lo = j; if (this.y[j] > this.y[hi]) hi = j; }
      let once = -1; for (const k of [i, Math.min(lo, hi), Math.max(lo, hi), j]) { if (k === once) continue; koy(k, !kalem); kalem = true; once = k; }
      if (i === j && !(j + 1 < n && dolu(j + 1) && this.x[j + 1] < bit)) g.lineTo(px(this.x[i]) + 0.01, py(fy(this.y[i])));       // iki kopukluk arasında tek örnek: nokta
      i = j + 1;
    }
    g.stroke();
    g.strokeStyle = ink2; g.fillStyle = ink2; g.lineWidth = 1;
    let onceki = L + g.measureText(`${this.title} (${this.unit})`).width + 8;                                // adlar başlık satırında: eğriyi örtmez
    for (const q of gec) {
      const X = Math.round(px(q.x)) + 0.5, wq = g.measureText(q.ad).width, sag = X + 4 + wq <= W - R, xa = sag ? X + 4 : X - 4 - wq;
      g.beginPath(); g.moveTo(X, T); g.lineTo(X, H - B); g.stroke();
      if (xa > onceki) { g.textAlign = 'left'; g.fillText(q.ad, xa, 14); onceki = xa + wq + 6; }                // üst üste binen ad yazılmaz
    }
    // uç noktası
    const lx = px(this.x[son]), ly = py(fy(this.y[son]));
    g.fillStyle = C.s1; g.beginPath(); g.arc(lx, ly, 6, 0, 7); g.fill();
    g.fillStyle = ser; g.beginPath(); g.arc(lx, ly, 4, 0, 7); g.fill();
    // çapraz imleç + araç ipucu
    if (this.hover != null && this.hover >= L && this.hover <= W - R) {
      const xv = x0 + ((this.hover - L) / (W - L - R)) * (x1 - x0);
      let a = 0, b = n - 1; while (a < b) { const m = (a + b) >> 1; if (this.x[m] < xv) a = m + 1; else b = m; }       // en yakın örnek (ikili arama)
      let j = a && xv - this.x[a - 1] < this.x[a] - xv ? a - 1 : a; for (let d = 1; !Number.isFinite(this.y[j]); d++) j = Number.isFinite(this.y[a - d]) ? a - d : Number.isFinite(this.y[a + d]) ? a + d : j;
      const X = px(this.x[j]); g.strokeStyle = ink2; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(X) + 0.5, T); g.lineTo(Math.round(X) + 0.5, H - B); g.stroke();
      const val = this.y[j], lab = `${fmt(val, val < 10 ? 3 : 0)} ${this.unit}`, sub = `T+${fmt(this.x[j], 2)} ${UNIT.h}`;
      g.font = '600 12px system-ui, sans-serif'; const w = Math.max(g.measureText(lab).width, g.measureText(sub).width) + 16;
      const bx = Math.min(W - R - w, Math.max(L, X + 8)), by = T + 4;
      g.fillStyle = C.s2; g.fillRect(bx, by, w, 38);
      g.fillStyle = C.ink; g.textAlign = 'left'; g.fillText(lab, bx + 8, by + 16);
      g.font = '12px system-ui, sans-serif'; g.fillStyle = ink2; g.fillText(sub, bx + 8, by + 31);
    }
  }
}
