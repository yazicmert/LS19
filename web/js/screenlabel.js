// Dünya konumundaki bir noktaya HTML etiketi yerleştirir (kamera görüş alanı dışındaysa gizler). Uydu, asteroit ve takip katmanları ortak kullanır.
// p ve eye aynı (ICRF, km) çerçevede; sahne kameraya göre konumlandığı için nokta p − eye olarak izdüşürülür. dy: etiketin noktanın ne kadar üstünde duracağı (px).
import * as THREE from 'three';

const v = new THREE.Vector3();
// p, kameradan bakınca merkez c'deki R yarıçaplı kürenin ardında mı. Kamera kürenin yüzeyindeyse (yerden bakış; elipsoit küreden alçakta kalabilir): ufkun altında mı
export function ortulu(p, eye, c = [0, 0, 0], R = 6378) {
  const e = [eye[0] - c[0], eye[1] - c[1], eye[2] - c[2]], d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], ed = e[0] * d[0] + e[1] * d[1] + e[2] * d[2];
  if (Math.hypot(...e) <= R * 1.001) return ed < 0;
  const u = Math.max(0, Math.min(1, -ed / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1)));
  return Math.hypot(e[0] + u * d[0], e[1] + u * d[1], e[2] + u * d[2]) < R * 0.998;
}
export function placeScreenLabel(el, p, eye, camera, canvas, dy = 12) {
  v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]).project(camera);
  if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { el.style.display = 'none'; return; }
  el.style.display = 'block'; el.style.transform = `translate(${((v.x + 1) / 2) * canvas.clientWidth}px, ${((1 - v.y) / 2) * canvas.clientHeight - dy}px) translate(-50%, -100%)`;
}
