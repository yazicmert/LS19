// Aracın 3B modelleri: NASA glTF dosyalarının indirilmesi, gelene dek duran yer tutucular ve Ay yörünge kademesinin çizimi. Durum tutmaz; hangi modelin
// nerede durduğunu arac.js bilir. Alevler ve iticiler motorlar.js'te, gerçek roketlerin üst kademeleri roket.js'te.
import * as THREE from 'three';
import { mergeByMaterial } from './birlestir.js';
import { modelIndir } from '../temel3b/index.js';

const KM = 0.001;                        // m -> km
// model malzemelerinin PBR değerleri [metalik, pürüzlülük] (kaynak: NASA modellerindeki Maya "blinn" malzemeleri, adlarıyla)
const PBR = {
  lander: { 'blinn1SG.002': [0.55, 0.36], 'blinn4SG.002': [0.4, 0.4], 'blinn5SG.002': [0.35, 0.5], 'blinn2SG.002': [0.4, 0.42], 'blinn6SG.001': [0.1, 0.6], 'initialShadingGr.001': [0.45, 0.4],
    'blinn9SG.001': [0.55, 0.38], 'blinn3SG.001': [0.4, 0.4], 'blinn7SG.002': [0.05, 0.45], 'blinn8SG.001': [0.4, 0.4], 'blinn12SG.001': [0.4, 0.4], 'blinn10SG.001': [0.55, 0.36] },
  orb: { 'blinn2SG': [0.4, 0.45], 'blinn11SG': [0.05, 0.5], 'blinn4SG': [0.4, 0.42], 'blinn13SG': [0.3, 0.5], 'apollohorns_blin': [0.6, 0.34] },
  stage: { 'blinn1SG': [0.0, 0.42], 'blinn2SG': [0.05, 0.6], 'blinn5SG': [0.25, 0.5] } };
// model dosyalarının yerleşim sayıları (glTF sahne extras'ı: çan çıkışı z/yarıçap, iticiler halkası z/yarıçap, len: kademe boyu; m). Modeller ertelenince
// (vehicleFirst) alevler ve iticiler bu sayılarla kurulur; model gelince aynı değerleri yazar (test_texplan.js dosyalarla karşılaştırır)
export const MODEL_PLACE = { lander: { exitZ: -2.65, exitR: 0.4, rcsZ: -0.26, rcsR: 1.5 }, stage: { exitZ: -8.96, exitR: 0.92, rcsZ: -7, rcsR: 2.15 }, orb: { exitZ: -6.19, exitR: 1.09, len: 4.55, rcsZ: -1.3, rcsR: 1.95 } };
export const MODEL_KINDS = Object.keys(MODEL_PLACE);

const golgeli = (g) => g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
// grubun model yuvası: dosyadan gelen (ya da yer tutan) parça; alevler ve iticiler onun kardeşleridir
export const yuva = (g) => (g ? g.children.find((c) => c.userData.modelSlot) : null);
// dosya yoksa basit yedek geometri
function yerTutucu(kind) {
  const lander = kind === 'lander', g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: lander ? 0xc8a24a : 0xdadde2, metalness: 0.6, roughness: 0.4 });
  const m = new THREE.Mesh(lander ? new THREE.CylinderGeometry(1.6, 1.8, 3.2, 16) : new THREE.CylinderGeometry(1.6, 1.6, 12, 16), mat);
  m.rotation.x = Math.PI / 2; if (!lander) m.position.z = -8;
  m.userData.modelSlot = m.userData.yerTutucu = true;              // model gelince yerine geçer (Arac.modelleriKoy)
  g.add(m); g.scale.setScalar(KM); golgeli(g);
  return g;
}

// istenen türlerin modelleri → { tür: sahne } (inmeyen tür yok)
export async function modelleriIndir(base, kinds, tick = () => {}) {
  const M = {};
  await Promise.all(kinds.map((k) => modelIndir(`${base}models/${k}.glb`, { oncelik: 2 })
    .then((g) => { M[k] = g; tick(`${k}.glb`); }, () => tick(k + ' (yok)'))));
  return M;
}
// Araç modeli hazırla: glTF Y-yukarı → gövde çerçevesi (z itki ekseni, motor çanı −z), birim metre (grup ölçeği 1e-3). Modeller NASA'nın resmî Apollo modellerinden üretilir (tools/apollo_modelleri.mjs):
// iniş aracı ← LM, Ay yörünge kademesi ← hizmet modülü, TLI kademesi ← Saturn V S-IVB. scene3 yoksa yer tutucu.
// Dönüş: { grup, yer }; yer: dosyanın extras'ındaki (userData) yerleşim sayıları (çan çıkışı, iticiler halkası, kademe boyu)
export function aracModeli(scene3, kind) {
  if (!scene3) return { grup: yerTutucu(kind), yer: {} };
  const g = new THREE.Group(), inner = new THREE.Group();
  inner.rotation.x = Math.PI / 2; inner.add(scene3); inner.userData.modelSlot = true;   // glTF Y-yukarı -> gövde Z-yukarı
  g.add(inner); g.scale.setScalar(KM);
  golgeli(scene3);
  // kaynak modeller Maya "blinn" malzemeleri (metalik yok): folyo ve metal yüzeylere ortam yansıması için PBR değeri verilir
  const pbr = PBR[kind] || {};
  scene3.traverse((o) => { const m = o.isMesh && o.material, t = m && pbr[m.name]; if (t) { m.metalness = t[0]; m.roughness = t[1]; } });
  mergeByMaterial(scene3);               // yüzlerce küçük ağ → malzeme başına bir ağ (çizim çağrısı ve gölge geçişi yükü)
  const u = scene3.userData || {}, yer = {};
  for (const k of ['exitZ', 'exitR', 'len', 'rcsZ', 'rcsR']) if (typeof u[k] === 'number') yer[k] = u[k];
  return { grup: g, yer };
}

// Ay yörünge kademesi (iki kademeli iniş aracı): beyaz boyalı yakıt tankı, altın MLI kuşağı, titanyum halkalar, niyobyum motor çanı; birimler metre (grup ölçeği 1e-3).
// Kademe iniş aracının altına oturur (üst yüzü yerel z = 0), motor çanı en altta (egzoz −z). orbExitZ: çan çıkışı (m).
export function yorungeKademesi() {
  const g = new THREE.Group(), M = (o) => new THREE.MeshStandardMaterial(o);
  const white = M({ color: 0xe9e9e4, metalness: 0.0, roughness: 0.55 }), gold = M({ color: 0xc9983a, metalness: 1.0, roughness: 0.32 });
  const ti = M({ color: 0x9b9ea3, metalness: 1.0, roughness: 0.35 }), dark = M({ color: 0x3b3d42, metalness: 0.2, roughness: 0.6 });
  const nb = M({ color: 0x6c6a6e, metalness: 1.0, roughness: 0.42, side: THREE.DoubleSide });
  const cyl = (r0, r1, h, mat, z, open = false) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 48, 1, open), mat);
    o.rotation.x = Math.PI / 2; o.position.z = z; g.add(o);
  };
  cyl(1.5, 1.5, 0.14, ti, -0.07);                                   // üst bağlantı halkası
  cyl(1.45, 1.45, 2.0, white, -1.14);                               // tank gövdesi
  cyl(1.47, 1.47, 0.55, gold, -1.14);                               // MLI kuşağı
  cyl(1.5, 1.5, 0.14, ti, -2.21);                                   // alt halka
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.45, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), white);
  dome.rotation.x = -Math.PI / 2; dome.scale.set(1, 0.4, 1); dome.position.z = -2.28; g.add(dome);          // alt kubbe (−z'ye doğru)
  cyl(0.33, 0.85, 1.0, nb, -2.78, true);                            // motor çanı
  for (let i = 0; i < 4; i++) {                                     // RCS blokları
    const a = i * Math.PI / 2, b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.3), dark);
    b.position.set(1.56 * Math.cos(a), 1.56 * Math.sin(a), -0.5); b.rotation.z = a; g.add(b);
  }
  golgeli(g); g.scale.setScalar(KM);
  return { grup: g, yer: { exitZ: -3.28, exitR: 0.85, len: 3.4, rcsZ: -1.2, rcsR: 1.7 } };
}
