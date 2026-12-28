// Yüklenmiş modelin (glb.js) sahne hesabı: düğümlerin dünya matrisleri, kopyalı ve kemikli ağlar, sınır kutusu. Tarayıcı gerektirmez.
// Kullanan: cizer.js, izleyici.js. Sınama: test_model3b.mjs.
import { dizi, ornekler } from './glb.js';

// 4×4 matrisler sütun sıralı Float64Array
export const carp = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[4 * c + r] += a[4 * k + r] * b[4 * c + k]; return o; };
export const yerlestir = ([x, y, z] = [0, 0, 0], [a, b, c, d] = [0, 0, 0, 1], [i, j, k] = [1, 1, 1]) => Float64Array.of(
  (1 - 2 * (b * b + c * c)) * i, 2 * (a * b + c * d) * i, 2 * (a * c - b * d) * i, 0, 2 * (a * b - c * d) * j, (1 - 2 * (a * a + c * c)) * j, 2 * (b * c + a * d) * j, 0,
  2 * (a * c + b * d) * k, 2 * (b * c - a * d) * k, (1 - 2 * (a * a + b * b)) * k, 0, x, y, z, 1);
const nokta = (M, x, y, z) => [0, 1, 2].map((k) => M[k] * x + M[4 + k] * y + M[8 + k] * z + M[12 + k]);
// Kemikli ağ duruş hâlinde sabitlenir (animasyon oynatılmaz): her köşe kemiklerinin ağırlıklı ortalamasıyla dünya eksenlerine taşınır
function kemikli(m, s, A, D) {
  const ters = dizi(m, s.inverseBindMatrices), K = s.joints.map((j, k) => carp(D[j], Float64Array.from({ length: 16 }, (_, q) => ters.oku(k, q)))), P = dizi(m, A.POSITION), N = dizi(m, A.NORMAL), J = dizi(m, A.JOINTS_0), W = dizi(m, A.WEIGHTS_0);
  const yer = new Float32Array(3 * P.adet), dik = new Float32Array(3 * P.adet);
  for (let i = 0; i < P.adet; i++) {
    const M = new Float64Array(16); for (let k = 0; k < 4; k++) { const w = W.oku(i, k), B = K[J.dizi[J.ofset + i * J.adim + k]]; if (w) for (let q = 0; q < 16; q++) M[q] += w * B[q]; }
    yer.set(nokta(M, P.oku(i, 0), P.oku(i, 1), P.oku(i, 2)), 3 * i); M[12] = M[13] = M[14] = 0; const d = nokta(M, N.oku(i, 0), N.oku(i, 1), N.oku(i, 2)), l = Math.hypot(...d) || 1; dik.set(d.map((v) => v / l), 3 * i);
  }
  return { yer, dik };
}
// sahnenin düğümleri → [{ p: ağ parçası, M: dünya matrisi, deri }]
export function parcalar(m) {
  const { J } = m, L = [], D = [];
  const gez = (i, ust) => {
    const d = J.nodes[i], M = D[i] = carp(ust, d.matrix ? Float64Array.from(d.matrix) : yerlestir(d.translation, d.rotation, d.scale)), o = ornekler(d);
    if (d.mesh !== undefined) {
      const Y = !o ? [M] : Array.from({ length: J.accessors[Object.values(o)[0]].count }, (_, n) => carp(M, yerlestir(...['TRANSLATION', 'ROTATION', 'SCALE'].map((k) => { if (o[k] === undefined) return undefined; const a = dizi(m, o[k]); return Array.from({ length: a.boyut }, (_, q) => a.oku(n, q)); }))));
      for (const p of J.meshes[d.mesh].primitives) for (const y of Y) L.push({ p, M: y, deri: d.skin });
    }
    for (const c of d.children || []) gez(c, M);
  };
  for (const i of J.scenes[J.scene || 0].nodes) gez(i, yerlestir());
  for (const x of L) if (x.deri !== undefined) { x.kemik = kemikli(m, J.skins[x.deri], x.p.attributes, D); x.M = yerlestir(); }
  return L;
}
// dünya eksenlerindeki sınır kutusu: her parçanın kendi kutusunun sekiz köşesinden
export function sinir(m, L) {
  const a = [Infinity, Infinity, Infinity], b = a.map((v) => -v), ekle = (q) => { for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], q[k]); b[k] = Math.max(b[k], q[k]); } };
  for (const { p, M, kemik } of L) {
    if (kemik) { for (let i = 0; i < kemik.yer.length; i += 3) ekle(kemik.yer.subarray(i, i + 3)); continue; }
    const s = m.J.accessors[p.attributes.POSITION], d = dizi(m, p.attributes.POSITION).bol; for (let k = 0; k < 8; k++) ekle(nokta(M, ...[0, 1, 2].map((e) => (k >> e & 1 ? s.max : s.min)[e] / d)));
  }
  return { orta: a.map((v, k) => (v + b[k]) / 2), boy: a.map((v, k) => b[k] - v) };
}
