// Sahne yardımcıları (scene.js'ten ayrıldı): küre geometrisi, yönelim matrisleri, ışıltı/halka dokuları, oskülatör konik örnekleme.
import * as THREE from 'three';
import { sub, scale, dot, cross, norm, unit } from './vec3.js';
import { kureDizileri } from './kureag.js';

export const SUN_I = 1.6;                       // tonlamadan önce Güneş aydınlığı (Ay, araç, arazi)

// like: aynı ızgaralı başka bir küre (sphereGeometry). Doku koordinatları ve üçgen dizini yarıçaptan bağımsızdır: onunkiler paylaşılır, yalnız konumlar
// hesaplanır (Dünya ve Ay 1024×512: dizin 12,6 MB + uv 4,2 MB bir kez; ekran kartında da tek arabellek, three öznitelik nesnesine göre arabellek tutar)
// patch: [pr, pc] verilirse dizin ufuk yamaları sırasında (bodyband.js patchIndex; userData.patches: yama tablosu). like ile paylaşılır.
// hazir: iş parçacığında üretilmiş diziler (kureag.js kureDizileri; kurework.js): verilirse burada hesap yapılmaz
export function sphereGeometry(R, nLon, nLat, like = null, patch = null, hazir = null) {
  const sh = like && like.userData.grid === `${nLon}x${nLat}` && !!like.userData.patches === !!patch ? like : null;
  const h = hazir && (sh || hazir.idx) ? hazir : kureDizileri(R, nLon, nLat, !sh, patch), g = new THREE.BufferGeometry(), s = h.sinir;
  g.setAttribute('position', new THREE.BufferAttribute(h.pos, 3));
  g.setAttribute('uv', sh ? sh.getAttribute('uv') : new THREE.BufferAttribute(h.uv, 2));
  g.setIndex(sh ? sh.index : new THREE.BufferAttribute(h.idx, 1));
  g.userData.grid = `${nLon}x${nLat}`;
  if (patch) g.userData.patches = sh ? sh.userData.patches : h.patches;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]);
  return g;
}
// Ayrıntı düzeyi seçimi: düzey 0 en ince, n − 1 en kaba; err(k) k düzeyinin ekrandaki en kötü hatası (piksel). Hatası eşiğin altında kalan en kaba düzey seçilir;
// şimdikinden kabaya geçmek için inn (0,2), şimdiki ya da daha ince düzeyde kalmak için out (0,3) yeter: histerezis bandı, eşikte titreme olmaz. Hiçbiri olmazsa 0.
// boylamı n dilimli küre ağının en büyük kiriş hatası (km) ve s km'lik sapmanın ekranda en kötü boyu (piksel): h görünür yüzeye en kısa uzaklık (km),
// fov dikey görüş açısı (derece), height piksel; görüntü köşesinde piksel/radyan büyür. Yüzeyde/içeride (h ≤ 0) ya da sayı değilse sonsuz
export const chordSag = (R, n) => R * (1 - Math.cos(Math.SQRT2 * Math.PI / n));
export function screenErr(h, s, { fov, aspect, height }) {
  const t2 = Math.tan(fov * Math.PI / 360) ** 2;
  return h > 0 ? s * (height / 2 / Math.sqrt(t2) * (1 + t2 * (1 + aspect * aspect))) / h : Infinity;
}
export function pickLod(cur, n, err, inn, out) {
  for (let k = n - 1; k >= 1; k--) if (err(k) <= (k > cur ? inn : out)) return k;
  return 0;
}
// ekran kartına yüklenince JS'teki kopyayı bırak (Dünya/Ay küreleri: bir daha okunmaz ve yazılmaz; bağlam kaybında sayfa yenilenir: scene.js webglcontextrestored).
// Sınırlar ve sayılar (boundingSphere, count) kurulurken hesaplandığı için korunur. Paylaşılan öznitelik bir kez yüklenir, bir kez bırakılır.
const released = new WeakSet();
export function releaseAfterUpload(g) {
  for (const a of [...Object.values(g.attributes), g.index]) if (a && !released.has(a)) { released.add(a); a.onUpload(function () { this.array = null; }); }
  return g;
}
export const m3ToQuat = (M) => {            // satır matrisi (ICRF sütunları) -> THREE.Quaternion; M: yerel -> ICRF
  const m = new THREE.Matrix4().set(M[0][0], M[0][1], M[0][2], 0, M[1][0], M[1][1], M[1][2], 0, M[2][0], M[2][1], M[2][2], 0, 0, 0, 0, 1);
  return new THREE.Quaternion().setFromRotationMatrix(m);
};
export function bodyMatrix(z, ref) {       // z ekseni verilen, x ref'e yakın: yerel -> ICRF (sütunlar x,y,z)
  z = unit(z); let x = sub(ref, scale(z, dot(ref, z)));
  if (norm(x) < 1e-6) x = cross(z, [0, 0, 1]);
  x = unit(x); const y = cross(z, x);
  return [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]];
}
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.55)')); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function ringTexture(size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.strokeStyle = 'white'; g.lineWidth = size * 0.1; g.beginPath(); g.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'white'; g.beginPath(); g.arc(size / 2, size / 2, size * 0.12, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function unit3(a) { const u = unit(a); return new THREE.Vector3(u[0], u[1], u[2]); }

// oskülatör konik noktaları (merkeze göre): her nokta için f(i, x, y, z) çağrılır (ara dizi yok); döner: nokta sayısı n
export function conicEach(el, r, mu, rMax, n, f) {
  const e = el.e, p = el.p, W = unit(el.h);
  const Pv = e > 1e-8 ? scale(el.evec, 1 / e) : unit(r), Qv = cross(W, Pv);
  let nu0, nu1;
  if (e < 1 && p / (1 - e) <= rMax) { nu0 = 0; nu1 = 2 * Math.PI; }
  else {
    let lim = Math.acos(Math.max(-1, Math.min(1, (p / rMax - 1) / e)));
    if (e >= 1) lim = Math.min(lim, Math.acos(-1 / e) - 1e-3);
    nu0 = -lim; nu1 = lim;
  }
  for (let i = 0; i < n; i++) {
    const nu = nu0 + ((nu1 - nu0) * i) / (n - 1), rr = p / (1 + e * Math.cos(nu)), a = rr * Math.cos(nu), b = rr * Math.sin(nu);
    f(i, Pv[0] * a + Qv[0] * b, Pv[1] * a + Qv[1] * b, Pv[2] * a + Qv[2] * b);
  }
  return n;
}
export function conicPoints(el, r, mu, rMax, n) {
  const out = []; conicEach(el, r, mu, rMax, n, (i, x, y, z) => out.push([x, y, z])); return out;
}
