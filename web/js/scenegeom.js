// Sahne yardımcıları (scene.js'ten ayrıldı): yönelim matrisleri, oskülatör konik örnekleme.
import * as THREE from 'three';
import { sub, scale, dot, cross, norm, unit } from './vec3.js';
import { elements } from './engine.js';

export const SUN_I = 1.6;                       // tonlamadan önce Güneş aydınlığı (Ay, araç, arazi)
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

// Gezegenin Güneş merkezli anlık (oskülatör) elipsi, n nokta (Güneş'e göre, km). İlk ve son nokta gezegenin kendisidir: örnekleme günberiden başlasaydı kirişler
// gezegenin açığından geçerdi (Mars 6.000, Neptün 160.000, Plüton 187.000 km). Çizen, noktaları Güneş'in o anki konumuna taşır.
// Yenileme aralığı (s): bu sürede gezegen ilk kirişten yarıçapının çok altında ayrılır (en çok Merkür: 0,3 R).
export const ORBIT_REFRESH = 1800;
export function orbitRing(r, v, mu, n = 361) {
  const { e, p, evec, h } = elements(r, v, mu), W = unit(h), P = unit(e > 1e-8 ? evec : r), Q = cross(W, P);
  const nu0 = Math.atan2(r[0] * Q[0] + r[1] * Q[1] + r[2] * Q[2], r[0] * P[0] + r[1] * P[1] + r[2] * P[2]), out = [];
  for (let i = 0; i < n; i++) {
    const nu = nu0 + (2 * Math.PI * i) / (n - 1), rr = p / (1 + e * Math.cos(nu)), a = rr * Math.cos(nu), b = rr * Math.sin(nu);
    out.push([P[0] * a + Q[0] * b, P[1] * a + Q[1] * b, P[2] * a + Q[2] * b]);
  }
  return out;
}
