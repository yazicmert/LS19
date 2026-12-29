// Sahnedeki çizgiler (yörünge, iz, eksen): tek kurucu ve tek yazıcı. Noktalar km, sahne kameraya göredir: çıkarma işlemcide çift duyarlıkla yapılır
// (float32'de 10⁸ km uzaktaki yörünge titrerdi), ekran kartına yalnız dolu bölüm yollanır (iz tamponu 40.000 nokta, ~480 KB).
import * as THREE from 'three';

export function cizgiYap(kok, nokta, renk, { opak = 1, gorunur = true, derinlikYaz = true } = {}) {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(nokta * 3), 3)); g.setDrawRange(0, 0);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: renk, transparent: opak < 1, opacity: opak, depthWrite: derinlikYaz, toneMapped: false }));
  l.frustumCulled = false; l.visible = gorunur; kok.add(l); return l;
}
// ilk n nokta diziye yazıldı: çizilsin
export function cizgiDolu(l, n) {
  const a = l.geometry.attributes.position; l.geometry.setDrawRange(0, n);
  a.clearUpdateRanges(); a.addUpdateRange(0, n * 3); a.needsUpdate = true;
}
// noktalar: [[x, y, z], …], kay kadar taşınmış, eye'dan bakılan
export function cizgiYaz(l, noktalar, kay = [0, 0, 0], eye = [0, 0, 0]) {
  const a = l.geometry.attributes.position.array, n = Math.min(noktalar.length, a.length / 3), x = kay[0] - eye[0], y = kay[1] - eye[1], z = kay[2] - eye[2];
  for (let i = 0; i < n; i++) { const q = noktalar[i]; a[3 * i] = q[0] + x; a[3 * i + 1] = q[1] + y; a[3 * i + 2] = q[2] + z; }
  cizgiDolu(l, n);
}
// birlikte taşınan, sahnenin üstüne çizilen çizgilerin kümesi (deney anlatımları)
export function cizgiKumesi(scene) { const g = new THREE.Group(); g.renderOrder = 3; scene.add(g); return g; }
export function cizgiKumesiSil(g) {
  g.removeFromParent(); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
