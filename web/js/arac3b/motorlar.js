// Aracın motor alevleri ve RCS iticileri: kademenin alevi (yakıtına göre renk), gimbal ve iticilerin 6-DOF görev oranıyla yanması. Plümler (etki3b) model
// grubunun içindedir: birimler metre (grup ölçeği 1e-3). Hangi kademenin yandığını arac.js söyler.
import * as THREE from 'three';
import { makePlume, plumeGeometry, setPlume, motorAlevi } from '../etki3b/index.js';

const KM = 0.001;                        // m -> km
const C = (r, g, b) => new THREE.Color(r, g, b);
// TLI kademesinin yakıtına göre alev: hidrolox (LH2/LOX) soluk mavi, kerolox (RP-1/LOX) turuncu
const YAKIT = {
  hydrolox: { hot: [1.9, 2.2, 3.2], cool: [0.12, 0.24, 1.3], glow: [0.8, 1.0, 1.7], diamonds: 0.12 },
  kerolox: { hot: [2.6, 1.7, 0.9], cool: [0.7, 0.32, 0.12], glow: [1.7, 1.0, 0.5], diamonds: 0.2 },
};
const INIS_YAKITI = { hot: [2.6, 2.0, 1.2], cool: [0.35, 0.45, 1.5], glow: [1.4, 1.0, 0.6] };          // iniş aracı ve Ay yörünge kademesi
const renkler = (Y) => [C(...Y.hot), C(...Y.cool)];
// RCS iticileri: [eksen, işaret, konum, püskürtme yönü]; R: halkanın yarıçapı (m)
const rcsDefs = (R) => [
  [0, 1, [0, R, 0], [0, 0, -1]], [0, 1, [0, -R, 0], [0, 0, 1]], [0, -1, [0, R, 0], [0, 0, 1]], [0, -1, [0, -R, 0], [0, 0, -1]],
  [1, 1, [R, 0, 0], [0, 0, 1]], [1, 1, [-R, 0, 0], [0, 0, -1]], [1, -1, [R, 0, 0], [0, 0, -1]], [1, -1, [-R, 0, 0], [0, 0, 1]],
  [2, 1, [R, 0, 0], [0, -1, 0]], [2, 1, [-R, 0, 0], [0, 1, 0]], [2, -1, [R, 0, 0], [0, 1, 0]], [2, -1, [-R, 0, 0], [0, -1, 0]]];

const RCS_AG = plumeGeometry(0.11, 1.7, 2.2);          // ortak geometri: yanma ekseni −z, setFromUnitVectors ile püskürtme yönüne döner
const ASAGI = new THREE.Vector3(0, 0, -1), _yon = new THREE.Vector3();

// ex: çan çıkışı { exitZ, exitR } (m)
export const inisAlevi = (parent, ex) => motorAlevi(parent, ex, 10, ...renkler(INIS_YAKITI), 0.7, { widen: 1.9, diamonds: 0.35, kS: 3.2 }, C(...INIS_YAKITI.glow), 4.5);
export const yorungeAlevi = (parent, ex) => motorAlevi(parent, ex, 13, ...renkler(INIS_YAKITI), 0.65, { widen: 1.8, kS: 3.2 }, C(...INIS_YAKITI.glow), 4.2);
// TLI kademesinin alevleri: motor başına bir tane (engines: [x, y], m)
export function kademeAlevleri(parent, ex, yakit = 'hydrolox', engines = [[0, 0]]) {
  const Y = YAKIT[yakit === 'kerolox' ? 'kerolox' : 'hydrolox'];
  return engines.map(([x, y]) => {
    const f = motorAlevi(parent, ex, 24, ...renkler(Y), 0.8, { widen: 1.9, diamonds: Y.diamonds, kS: 3.0 }, C(...Y.glow), 4.2);
    f.position.x = x; f.position.y = y;
    return f;
  });
}
// alevleri (ve iticileri) GPU'dan at; iticilerin geometrisi ortaktır, kalır
export function alevleriAt(alevler) {
  for (const f of alevler) {
    f.material.dispose();
    if (f.geometry !== RCS_AG) f.geometry.dispose();
    if (f.userData.glow) f.userData.glow.material.dispose();
  }
}
// gimbal: alev (−z yönünde uzanır) motorun gövdeye göre sapmasıyla (g: x, y teğet) döner
export function gimbal(alev, g) {
  if (!g) alev.quaternion.identity();
  else alev.quaternion.setFromUnitVectors(ASAGI, _yon.set(-g[0], -g[1], -1).normalize());
}
// RCS iticileri (6-DOF): gövde çerçevesinde (z, yarıçap; m) dört sıralı çift grubu; her eksen/işaret için iki duman (tork çifti). Fizikteki RCS görev oranı (x.att.duty) ile birebir yanar:
//   τx>0: +y sıradaki jet −z yönünde, −y sıradaki +z yönünde püskürtür (kuvvet +z / −z); τy>0: +x'te +z, −x'te −z püskürtme (kuvvet −z / +z); τz>0: +x'te −y, −x'te +y püskürtme (teğetsel).
export function iticiler(z, R) {
  const grp = new THREE.Group(); grp.scale.setScalar(KM); grp.position.set(0, 0, z * KM); grp.visible = false;
  const jets = rcsDefs(R).map(([axis, sign, pos, dir]) => {
    const m = makePlume(0.11, 1.7, C(2.4, 2.8, 3.6), C(0.45, 0.65, 1.8), 0.9, { diamonds: 0, kS: 1.4 }, RCS_AG);
    m.position.set(...pos); m.quaternion.setFromUnitVectors(ASAGI, new THREE.Vector3(...dir));
    m.visible = false; grp.add(m);
    return { m, axis, sign };
  });
  return { grp, jets };
}
// iticileri fizikteki görev oranıyla yak (duty: [x, y, z], −1..1)
export function iticileriYak({ jets }, duty) {
  for (const j of jets) { const d = duty ? duty[j.axis] * j.sign : 0; setPlume(j.m, d > 0.02 ? Math.min(1, d) : 0); }
}
