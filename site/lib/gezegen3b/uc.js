// Gezegenin Three.js ağları: cismi başka nesnelerle birlikte gösteren sahneler için (görev yolları, trajectoryScene3d.js). Tek başına küre index.js'te, Three.js'siz çizilir.
// Bütün dokular planetosentrik enlemli, eşdikdörtgen (tools/model/gezegen_doku.py).

// elipsoit: SphereGeometry'nin köşeleri aynı planetosentrik enlemde yüzeye çekilir (doku satırı enlemde kalır), normaller elipsoidin
export function ellipsoid(THREE, { eq = 1, pol = 1 } = {}, w = 128, h = 96) {
  const g = new THREE.SphereGeometry(1, w, h); if (eq === pol && eq === 1) return g;
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 / Math.hypot(Math.hypot(x, z) / eq, y / pol), k = Math.hypot(x / eq ** 2, y / pol ** 2, z / eq ** 2);
    p.setXYZ(i, x * r, y * r, z * r); n.setXYZ(i, x / eq ** 2 / k, y / pol ** 2 / k, z / eq ** 2 / k);
  }
  return g;
}
// halka düzlemi xz'de, u içten dışa doğrusal
export function ringGeometry(THREE, [r0, r1]) {
  const g = new THREE.RingGeometry(r0, r1, 180, 1), uv = g.attributes.uv, p = g.attributes.position;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (Math.hypot(p.getX(k), p.getY(k)) - r0) / (r1 - r0), 0.5);
  return g.rotateX(-Math.PI / 2);
}
