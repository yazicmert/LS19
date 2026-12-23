// Küre ağının dizileri (saf, three'siz): scenegeom.js sphereGeometry ve kurework.js (iş parçacığı) aynı kodu kullanır; sınama: test/test_kurelod.js
import { patchIndex, patchTable } from './bodyband.js';

// izgara: doku koordinatı ve üçgen dizini de üretilsin (yarıçaptan bağımsız; aynı ızgaralı kürelerde paylaşılır)
// patch: [pr, pc] verilirse dizin ufuk yamaları sırasında (bodyband.js patchIndex) ve yama tablosu (patches)
export function kureDizileri(R, nLon, nLat, izgara = true, patch = null) {
  // dizin sayısı kesin bilinir (kutup şeritlerinde tek üçgen): düz tipli dizi, ara JS dizisi (3 milyon eleman) ve boyut dönüşümü yok
  const n = (nLon + 1) * (nLat + 1), pos = new Float32Array(n * 3), uv = izgara ? new Float32Array(n * 2) : null, idx = izgara ? new (n > 65535 ? Uint32Array : Uint16Array)(6 * nLon * (nLat - 1)) : null;
  const cx = new Float64Array(nLon + 1), sx = new Float64Array(nLon + 1);                  // boylam kosinüs/sinüsü satırdan satıra aynı
  for (let k = 0; k <= nLon; k++) { const lon = -Math.PI + (k / nLon) * 2 * Math.PI; cx[k] = Math.cos(lon); sx[k] = Math.sin(lon); }
  let i = 0;
  for (let j = 0; j <= nLat; j++) {
    const v = j / nLat, lat = -Math.PI / 2 + v * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let k = 0; k <= nLon; k++) {
      pos[i * 3] = R * cl * cx[k]; pos[i * 3 + 1] = R * cl * sx[k]; pos[i * 3 + 2] = R * sl;
      if (uv) { uv[i * 2] = k / nLon; uv[i * 2 + 1] = v; }
      i++;
    }
  }
  let q = 0;
  if (idx && patch) patchIndex(nLon, nLat, patch[0], patch[1], idx);
  else if (idx) for (let j = 0; j < nLat; j++) for (let k = 0; k < nLon; k++) {
    const a = j * (nLon + 1) + k, b = a + 1, c = a + nLon + 1, d = c + 1;
    if (j > 0) { idx[q++] = a; idx[q++] = b; idx[q++] = d; }
    if (j < nLat - 1) { idx[q++] = a; idx[q++] = d; idx[q++] = c; }
  }
  return { pos, uv, idx, patches: idx && patch ? patchTable(nLon, nLat, patch[0], patch[1]) : null, sinir: sinirKuresi(pos) };
}
// sınır küresi [x, y, z, r]: three'nin computeBoundingSphere'i gibi (kutunun ortası, en uzak nokta)
export function sinirKuresi(p) {
  const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = p[i + k]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; }
  const x = (a[0] + b[0]) * 0.5, y = (a[1] + b[1]) * 0.5, z = (a[2] + b[2]) * 0.5; let m = 0;
  for (let i = 0; i < p.length; i += 3) { const dx = x - p[i], dy = y - p[i + 1], dz = z - p[i + 2], d = dx * dx + dy * dy + dz * dz; if (d > m) m = d; }
  return [x, y, z, Math.sqrt(m)];
}
