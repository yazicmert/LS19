// Köşe normali onarımı: indirgenmiş kaynak modellerin çoğunda keskin kenarın iki yanı tek köşeyi (ve ortalanmış tek normali) paylaşır; düz panel ve kapaklar
// kara, beyaz üçgenlere bölünmüş görünür (UUİ'nin radyatörleri). Normali yüzünden 45°'den çok sapan köşe kenarda ayrılır: her yan, aralarında 45°'den az açı
// olan komşu yüzlerin ortalamasını alır. Yer, doku ve üçgen sayısı değişmez; çizim ek iş yapmaz. İş parçacığında çalışır (isci.js). Sınama: test_model3b.js.
import { dizi } from './glb.js';

const ESIK = 0.7;                                                            // cos 45°; sekiz kenarlı silindirin komşu yüzleri aynı öbekte kalır
function parcaOnar(m, p) {
  const { J, B } = m, P = dizi(m, p.attributes.POSITION), N = dizi(m, p.attributes.NORMAL), I = dizi(m, p.indices), n = I.adet / 3, F = new Float32Array(3 * n), D = new Float32Array(3 * n), kose = (i) => I.dizi[I.ofset + i];
  let yon = 0;                                                               // köşe sırası bütün parçada ters olabilir (Hinode, SDO)
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [0, 1, 2].map((j) => kose(3 * t + j)), u = [0, 1, 2].map((k) => P.oku(b, k) - P.oku(a, k)), v = [0, 1, 2].map((k) => P.oku(c, k) - P.oku(a, k));
    const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...g) || 1;
    for (let k = 0; k < 3; k++) { F[3 * t + k] = g[k]; const x = g[k] / l; for (let j = 0; j < 3; j++) D[3 * t + j] += x * N.oku(kose(3 * t + j), k); }
    yon += (D[3 * t] + D[3 * t + 1] + D[3 * t + 2]) * l;
  }
  const kotu = new Uint8Array(P.adet), bas = new Uint32Array(P.adet + 1), yer = new Uint32Array(3 * n); let say = 0;
  for (let t = 0; t < n; t++) {
    const d = D.subarray(3 * t, 3 * t + 3), s = d[0] + d[1] + d[2], isaret = Math.abs(s) > 1.5 ? Math.sign(s) : yon < 0 ? -1 : 1; let k = 0;
    for (let j = 0; j < 3; j++) { F[3 * t + j] *= isaret; bas[kose(3 * t + j) + 1]++; if (d[j] * isaret < ESIK) kotu[kose(3 * t + j)] = k = 1; } say += k;
  }
  if (say < 0.01 * n) return null;
  for (let i = 0; i < P.adet; i++) bas[i + 1] += bas[i];                      // köşe → üçgenleri
  const dolu = bas.slice(); for (let i = 0; i < 3 * n; i++) yer[dolu[kose(i)]++] = (i / 3) | 0;
  const X = new Uint32Array(3 * n), ek = [], ekN = [], tek = new Map(), aci = (a, b) => { let d = 0, x = 0, y = 0; for (let k = 0; k < 3; k++) { const p1 = F[3 * a + k], q = F[3 * b + k]; d += p1 * q; x += p1 * p1; y += q * q; } return d > ESIK * Math.sqrt(x * y); };
  for (let i = 0; i < 3 * n; i++) {
    const v = X[i] = kose(i), t = (i / 3) | 0; if (!kotu[v]) continue;
    const s = [...F.subarray(3 * t, 3 * t + 3)];
    if (bas[v + 1] - bas[v] < 64) for (let q = bas[v]; q < bas[v + 1]; q++) if (yer[q] !== t && aci(t, yer[q])) for (let k = 0; k < 3; k++) s[k] += F[3 * yer[q] + k];      // yüzlerce yüzün buluştuğu göbekte (kapak ortası) yüzün kendi normali
    const l = Math.hypot(...s); if (!l) continue; const y = s.map((x) => Math.round(x / l * 127)), ad = `${v},${y}`;
    if (!tek.has(ad)) { tek.set(ad, P.adet + ek.length); ek.push(v); ekN.push(s.map((x) => x / l)); } X[i] = tek.get(ad);
  }
  // yeni bölümler: eski köşeler, ardından ayrılanlar. Aynı bölümü paylaşan nitelikler (iç içe dizi) birlikte taşınır
  const bol = new Map(), attributes = {}, ekle = (veri, ek1) => { J.bufferViews.push(ek1); B[J.bufferViews.length - 1] = veri; return J.bufferViews.length - 1; };
  for (const [ad, i] of Object.entries(p.attributes)) {
    const a = J.accessors[i], d = dizi(m, i), e = d.dizi.BYTES_PER_ELEMENT, adim = d.adim * e, ofset = a.byteOffset || 0, ilk = ofset - ofset % adim, anahtar = `${a.bufferView},${ilk}`;
    if (!bol.has(anahtar)) {
      const E = B[a.bufferView], U = new Uint8Array((P.adet + ek.length) * adim); U.set(E.subarray(ilk, Math.min(E.length, ilk + P.adet * adim)));
      ek.forEach((v, k) => U.copyWithin((P.adet + k) * adim, v * adim, (v + 1) * adim)); bol.set(anahtar, ekle(U, { ...J.bufferViews[a.bufferView], byteStride: adim, extensions: undefined }));
    }
    attributes[ad] = J.accessors.push({ ...a, bufferView: bol.get(anahtar), byteOffset: ofset % adim, count: P.adet + ek.length }) - 1;
  }
  const Y = dizi(m, attributes.NORMAL); ekN.forEach((s, k) => s.forEach((x, j) => { const v = x * Y.bol; Y.dizi[Y.ofset + (P.adet + k) * Y.adim + j] = Y.bol > 1 ? Math.round(v) : v; }));
  const buyuk = P.adet + ek.length > 65535, U = buyuk ? X : Uint16Array.from(X), v = ekle(new Uint8Array(U.buffer), {});
  return { attributes, indices: J.accessors.push({ ...J.accessors[p.indices], bufferView: v, byteOffset: 0, componentType: buyuk ? 5125 : 5123 }) - 1 };
}
export function normalOnar(m) {
  const tek = new Map();
  for (const g of m.J.meshes) for (const p of g.primitives) {
    if (p.attributes.NORMAL === undefined || p.indices === undefined) continue;
    const ad = JSON.stringify([p.attributes, p.indices]); if (!tek.has(ad)) tek.set(ad, parcaOnar(m, p)); Object.assign(p, tek.get(ad));
  }
  return m;
}
