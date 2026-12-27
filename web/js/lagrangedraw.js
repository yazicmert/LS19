// Lagrange deneyinin tuval yardımcıları: renkler, yazı, çizgi ve yuvarlak eksen değerleri (lagrangemap.js harita, lagrangedist.js uzaklık grafiği).
export const COL = { grid: '#2b313c', text: '#9aa3b2', p1: '#f2c94c', p1e: '#2f6fbf', p2: '#c9ced6', bad: '#ff8a3d', good: '#34d399', path: '#60a5fa', halo: '#b48cff', forb: [148, 163, 184, 70] };

// tuvali cihaz çözünürlüğünde hazırlar (CSS pikseliyle çizilir); görünmüyorsa null
export function prepCanvas(c) {
  const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return null;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = '11px system-ui, sans-serif';
  return { g, w, h };
}
// harita ve grafik yazısı: koyu kenarlı, çizgilerin üstünde de okunur
export function yaz(g, s, x, y, col = COL.text) {
  g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = '#10141b';
  g.strokeText(s, x, y);
  g.lineWidth = 1; g.fillStyle = col;
  g.fillText(s, x, y);
}
export function cizgi(g, x0, y0, x1, y1) {
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}
// n noktalı yol; at(k) → [x, y] (piksel)
export function yol(g, n, at, col, kalinlik, kapali = false) {
  g.strokeStyle = col; g.lineWidth = kalinlik; g.beginPath();
  for (let k = 0; k < n; k++) {
    const [x, y] = at(k);
    if (k) g.lineTo(x, y); else g.moveTo(x, y);
  }
  if (kapali) g.closePath();
  g.stroke(); g.lineWidth = 1;
}

// x'i aşmayan en büyük 1, 2, 5 × 10ⁿ
export function yuvarlak(x) {
  const b = 10 ** Math.floor(Math.log10(x));
  return b * [5, 2, 1].find((m) => m * b <= x);
}
// zaman ekseninin yuvarlak günleri (1, 2, 5 × 10ⁿ aralıkla, en çok 5)
export function gunCizgileri(T) {
  const a = T / 4, b = 10 ** Math.floor(Math.log10(a)), d = b * [1, 2, 5, 10].find((m) => m * b >= a);
  return Array.from({ length: Math.floor(T / d) }, (_, k) => +((k + 1) * d).toPrecision(6));
}
