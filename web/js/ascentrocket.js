// Kalkış sahnesindeki roketin değerleri ve kopyası (ascentview.js'ten ayrıldı): türe göre ölçüler, yakıta göre alev renkleri, kesme düzlemli model kopyası.
import * as THREE from 'three';

export const KM = 0.001;                 // m -> km
// kalkış alevinin renkleri (sıcak çekirdek, soğuk dış, ışıma): gazyağı turuncu, katı yakıt (alüminyum) beyaz-sarı, hidrolox soluk mavi, metan (BE-4) mavi-turuncu
const PLUME_COL = {
  kerolox: [new THREE.Color(2.6, 1.7, 0.9), new THREE.Color(0.7, 0.32, 0.12), new THREE.Color(1.7, 1.0, 0.5)],
  solid: [new THREE.Color(3.2, 2.8, 2.2), new THREE.Color(0.9, 0.6, 0.35), new THREE.Color(2.0, 1.7, 1.2)],
  hydrolox: [new THREE.Color(1.9, 2.2, 3.2), new THREE.Color(0.12, 0.24, 1.3), new THREE.Color(0.8, 1.0, 1.7)],
  methalox: [new THREE.Color(2.0, 2.0, 2.8), new THREE.Color(0.5, 0.3, 0.9), new THREE.Color(1.1, 1.0, 1.6)],
};
export const alevRengi = (yakit) => PLUME_COL[yakit] || PLUME_COL.kerolox;
// kalkış anındaki alevin boyu (çan yarıçapı × kat)
export const alevBoyu = (yakit) => ({ solid: 26, hydrolox: 15 })[yakit] || 22;

// roket türüne göre: alev, motor çanlarının toplu yarıçapı (m); govde, gövde yarıçapı (m; araç üstü kameranın yeri); buyuk, kalkış bulutu tam ölçekte
const OLCU = {
  saturnv: { alev: 4.5, govde: 5.05, buyuk: true },
  sls: { alev: 4.0, govde: 4.2, buyuk: true },
  fh: { alev: 5.0, govde: 1.83, buyuk: true },
  f9: { alev: 1.7, govde: 1.83 },
  vulcan: { alev: 2.4, govde: 2.7 },
  generic: { alev: 1.7, govde: 2.0 },
};
export const roketOlcusu = (lv) => OLCU[lv] || OLCU.generic;

// modelin kesme düzlemli kopyası (kendi malzemeleriyle), gövde çerçevesinde (+z itki ekseni) ve km ölçeğinde. nPlanes: 1 (kalan yığın: alt sınır) ya da 2 (ayrılan kademe: alt, üst)
export function kesikKopya(src, nPlanes) {
  const model = src.clone(true), planes = Array.from({ length: nPlanes }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const kes = (m) => Object.assign(m.clone(), { clippingPlanes: planes, side: THREE.DoubleSide });
  model.traverse((o) => {
    if (!o.isMesh) return;
    const M = [].concat(o.material).map(kes);
    for (const m of M) m.userData.ortak = false;
    o.material = M.length === 1 ? M[0] : M;
  });
  const inner = new THREE.Group(), root = new THREE.Group();
  inner.rotation.x = Math.PI / 2; inner.add(model);
  root.add(inner); root.scale.setScalar(KM);
  return { root, inner, model, planes };
}
