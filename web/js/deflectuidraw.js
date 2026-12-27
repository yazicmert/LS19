// Asteroit saptırma grafiklerinin tuval yardımcıları (B-düzlemi, itki anı eğrisi, fırlatma penceresi).
// tuvali cihaz çözünürlüğünde hazırlar (CSS pikseliyle çizilir); gizliyse (kapalı adım ya da katlanmış ayrıntı) null: görünür olunca ResizeObserver yeniden çizer
export function prepTuval(c) {
  const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return null;
  c.width = w * dpr; c.height = h * dpr;
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  g.font = '11px system-ui, sans-serif';
  return { g, w, h };
}
export function cizgi(g, a, b, renk) {
  if (renk) g.strokeStyle = renk;
  g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
}
export function nokta(g, p, r, renk) {
  g.fillStyle = renk; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
}
export function kesikCember(g, p, r, renk) {
  g.setLineDash([4, 4]); g.strokeStyle = renk; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.stroke(); g.setLineDash([]);
}
// grafiğin adı sol üstte; dar tuvalde kısası
export function baslik(g, uzun, kisa, w) { g.fillText(g.measureText(uzun).width <= w - 8 ? uzun : kisa, 6, 12); }
