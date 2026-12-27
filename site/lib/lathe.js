// dönel gövde yardımcıları (roket kabuğu ve iç parçaları ortak kullanır). Kesit noktaları [yarıçap, yükseklik]
export const ellipse = (r, h, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = ((i / n) * Math.PI) / 2; return [r * Math.cos(t), h * Math.sin(t)]; }); // (r,0) → (0,h)

// ucu küt teğet ogiv: r tabandaki yarıçap, len boy, tip uçtaki kürenin yarıçapı; silindirle teğet birleşir, ucu tam 'len' yüksekliğinde
export function ogive(r, len, tip = 0.28 * r, n = 18) {
  const rho = (r * r + len * len) / (2 * r), side = (y) => Math.sqrt(Math.max(rho * rho - y * y, 0)) + r - rho;
  const x0 = len - Math.sqrt((rho - tip) ** 2 - (rho - r) ** 2);             // küre merkezinin sivri uçtan uzaklığı
  const rt = (tip * (rho - r)) / (rho - tip), yt = len - x0 + Math.sqrt(tip * tip - rt * rt), top = len - x0 + tip;
  const body = Array.from({ length: n + 1 }, (_, i) => { const y = (yt * i) / n; return [side(y), y]; });
  const a0 = Math.acos(Math.min(1, rt / tip)), cap = Array.from({ length: 6 }, (_, i) => { const a = a0 + ((Math.PI / 2 - a0) * (i + 1)) / 6; return [tip * Math.cos(a), len - x0 + tip * Math.sin(a)]; });
  return [...body, ...cap].map(([x, y]) => [Math.max(x, 0), (y * len) / top]);
}
// silindirin üstünde sivrilen burun: boyun 'body' payı silindir, kalanı burun
export const nosed = (r, l, body) => [[r, 0], ...ogive(r, l * (1 - body)).map(([x, y]) => [x, l * body + y])];
// cut > 0 ise kesit açıklığı (radyan) +Z yönüne bakar (LatheGeometry'de açı 0 = +Z)
export function latheGeo(THREE, pts, cut = 0, seg = 48, rMin = 1e-4) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, rMin), y)), seg, cut / 2, Math.PI * 2 - cut);
}

// kesit parçalarının dış normalleri ve sıraları: kırık köşede (> 25°) sıra ikiye ayrılır, böylece kenar keskin görünür
function skinRows(pts) {
  const N = pts.slice(1).map(([r, y], k) => { const dr = r - pts[k][0], dy = y - pts[k][1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; });
  const mean = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const joint = (k) => (k > 0 && k < N.length && N[k - 1][0] * N[k][0] + N[k - 1][1] * N[k][1] > 0.906 ? mean(N[k - 1], N[k]) : null);
  return N.flatMap((n, k) => [{ p: pts[k], n: joint(k) || n }, { p: pts[k + 1], n: joint(k + 1) || n }]);
}
// dış kabuk: keskin kenarlı dönel yüzey. Doku koordinatı gerçek konumdan: u açı (0 = +Z, sağa artar), v yükseklik (0 taban, 1 tepe)
export function skinGeo(THREE, pts, cut = 0, seg = 64) {
  const rows = skinRows(pts.filter((p, k) => !k || Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) > 1e-5));
  const ys = pts.map((p) => p[1]), y0 = Math.min(...ys), h = Math.max(...ys) - y0 || 1, pos = [], nor = [], uv = [], idx = [], w = seg + 1;
  for (const { p: [r, y], n } of rows) {
    for (let i = 0; i < w; i++) {
      const a = cut / 2 + ((Math.PI * 2 - cut) * i) / seg, s = Math.sin(a), c = Math.cos(a);
      pos.push(r * s, y, r * c); nor.push(n[0] * s, n[1], n[0] * c); uv.push(a / (Math.PI * 2), (y - y0) / h);
    }
  }
  for (let j = 0; j < rows.length; j += 2) {
    for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + w; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g.setIndex(idx);
}
