// roket kabuğuna eklenen dış parçalar: kablo kanalı, besleme borusu, kanat, ızgara kanat, katlanmış iniş ayağı, kurtarma kulesinin kafesi.
// Tanımlar lib/roketCizim/'dedir. Yerel eksen: +Z dışarı, +X yana, +Y yukarı; a: gövde çevresindeki açı (derece, 0 = +Z), r: eksenden uzaklık (m).
import { skinGeo, ogive } from './lathe.js';

const RAD = Math.PI / 180, tek = (x) => (Array.isArray(x) ? x : [x]);
const nokta = (THREE, [a, r, y]) => new THREE.Vector3(r * Math.sin(a * RAD), y, r * Math.cos(a * RAD));

// iki nokta arasında ince çubuk
function cubuk(THREE, p, q, cap) {
  const g = new THREE.CylinderGeometry(cap / 2, cap / 2, p.distanceTo(q), 8), yon = q.clone().sub(p).normalize();
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), yon)).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
}
// silindire sarılı yama: alttan üste genişliği (derece) değişebilir; kenarları kapalı
function yama(THREE, { r, y, w, k = 0.05 }) {
  const nx = 10, r1 = (Array.isArray(r) ? r[1] : r) + k, r0 = (Array.isArray(r) ? r[0] : r) + k, pos = [], idx = [];
  const sira = [[0, -k * 1.2], [0, 0], [1, 0], [1, -k * 1.2]];
  for (const [s, ic] of sira) for (let i = -1; i <= nx + 1; i++) {
    const u = Math.min(1, Math.max(0, i / nx)) - 0.5, kenar = i < 0 || i > nx ? -k * 1.2 : 0, a = u * (w[0] + (w[1] - w[0]) * s) * RAD, q = r0 + (r1 - r0) * s + Math.min(ic, kenar);
    pos.push(q * Math.sin(a), y[0] + (y[1] - y[0]) * s, q * Math.cos(a));
  }
  const n = nx + 3;
  for (let j = 0; j < 3; j++) for (let i = 0; i < n - 1; i++) { const p = j * n + i; idx.push(p, p + 1, p + n, p + 1, p + n + 1, p + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const d = g.toNonIndexed(); d.computeVertexNormals(); g.dispose(); return d;
}
function levha(THREE, p, k) {                                               // [r, y] çokgeni: eksenden geçen düzlemde levha
  const s = new THREE.Shape(p.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.ExtrudeGeometry(s, { depth: k, bevelEnabled: false }).translate(0, 0, -k / 2).rotateY(-Math.PI / 2);
}

// tür → geometriler (yerel eksende). boru ve kafes gövde ekseninde kurulur
const TUR = {
  kutu: (THREE, { r, y, w, k }) => [new THREE.BoxGeometry(w, y[1] - y[0], k).translate(0, (y[0] + y[1]) / 2, r + k / 2)],
  kabuk: (THREE, e) => [yama(THREE, e)],
  kanat: (THREE, { p, k }) => [levha(THREE, p, k)],
  // yan çubuk gövdeler: iticiler, küçük motorlar; ogiv: burnu küt ogiv olan silindir [yarıçap, boy, burun boyu]
  donel: (THREE, { p, ogiv, r, y, egim = 0 }) => [skinGeo(THREE, ogiv ? [[0, 0], [ogiv[0], 0], ...ogive(ogiv[0], ogiv[2]).map(([q, h]) => [q, ogiv[1] - ogiv[2] + h])] : p, 0, 24).rotateX(egim * RAD).translate(0, y, r)],
  // ızgara kanat: çerçeve ve kafes; kat: gövdeye yatık, değilse dışarı açık
  izgara(THREE, { r, y, w, h, kat, n = 6 }) {
    const t = w * 0.035, k = w * 0.1, L = [];
    for (let i = 0; i <= n; i++) L.push(new THREE.BoxGeometry(t, h, k).translate(-w / 2 + (w * i) / n, 0, 0));
    const m = Math.round((n * h) / w); for (let i = 0; i <= m; i++) L.push(new THREE.BoxGeometry(w, t, k).translate(0, -h / 2 + (h * i) / m, 0));
    return L.map((g) => (kat ? g.translate(0, y, r + k) : g.rotateX(Math.PI / 2).translate(0, y, r + h / 2 + k)));
  },
};
const EKSENDE = {
  boru(THREE, { yol, cap }) {
    const P = yol.map((n) => nokta(THREE, n));
    return [...P.slice(1).map((q, i) => cubuk(THREE, P[i], q, cap)), ...P.slice(1, -1).map((q) => new THREE.SphereGeometry(cap / 2, 10, 8).translate(q.x, q.y, q.z))];
  },
  kafes(THREE, { y, r, n = 4, cap, kat = 2, k = 45 }) {                       // kat: çapraz sıra sayısı
    const L = [], uc = (s, i) => nokta(THREE, [k + (i * 360) / n, r[0] + (r[1] - r[0]) * s, y[0] + (y[1] - y[0]) * s]);
    for (let i = 0; i < n; i++) {
      L.push(cubuk(THREE, uc(0, i), uc(1, i), cap));
      for (let j = 0; j < kat; j++) L.push(cubuk(THREE, uc(j / kat, i), uc((j + 1) / kat, i + 1), cap * 0.6), cubuk(THREE, uc(j / kat, i), uc(j / kat, i + 1), cap * 0.6));
    }
    return L;
  },
};
export const EK_TURLERI = [...Object.keys(TUR), ...Object.keys(EKSENDE)];

// ek tanımlarını ağlara çevirir. y0: parçanın tabanı; koy(ağ, tanım) çağıranın grubuna ekler. Aynı görünümlü ekler tek malzemeyi paylaşır
export function ekleriKur(THREE, ekler, koy) {
  const M = {};
  for (const e of ekler) {
    const [p, m] = e.yz || [0.55, 0.05], mat = (M[`${e.c}|${p}|${m}|${e.parca || ''}`] ||= new THREE.MeshStandardMaterial({ color: e.c, roughness: p, metalness: m, side: THREE.DoubleSide }));
    if (EKSENDE[e.t]) { for (const g of EKSENDE[e.t](THREE, e)) koy(new THREE.Mesh(g, mat), e); continue; }
    const G = TUR[e.t](THREE, e);
    for (const a of tek(e.a)) for (const g of G) { const x = new THREE.Mesh(g, mat); x.rotation.y = a * RAD; koy(x, e); }
  }
  return Object.values(M);
}
