// dönel gövde yardımcıları (roket kabuğu ve iç parçaları ortak kullanır). Kesit noktaları [yarıçap, yükseklik]
export const ellipse = (r, h, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = ((i / n) * Math.PI) / 2; return [r * Math.cos(t), h * Math.sin(t)]; }); // (r,0) → (0,h)
export const ogive = (r, len, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const s = i / n; return [r * Math.sqrt(Math.max(1 - s * s, 0)) * (1 - 0.06 * s), len * s]; });
// silindirin üstünde sivrilen burun: boyun 'body' payı silindir, kalanı burun
export const nosed = (r, l, body) => [[r, 0], [r, l * body], ...ogive(r, l * (1 - body)).map(([x, y]) => [x, l * body + y])];
// cut > 0 ise kesit açıklığı (radyan) +Z yönüne bakar (LatheGeometry'de açı 0 = +Z)
export function latheGeo(THREE, pts, cut = 0, seg = 48, rMin = 1e-4) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, rMin), y)), seg, cut / 2, Math.PI * 2 - cut);
}
