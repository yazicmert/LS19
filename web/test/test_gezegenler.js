// Gezegenlerin çizilen yörüngesi ve IAU yönelimi (js/gezegen3b/veri.js, scenegeom.js orbitRing): yörünge elipsi gezegenin içinden geçer ve DE440'ın sonraki konumlarıyla örtüşür;
// kutup ve başlangıç meridyeni IAU WGCCRE 2015'in bağımsız uygulamasıyla (NAIF CSPICE, aynı katsayılarla metin çekirdeği) uyumludur.
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { SPKKernel } from '../js/jplkernel.js';
import { BODIES } from '../js/ephem.js';
import { check, enCok, bitir, cekirdekler, fark, uzunluk } from './denetim.js';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three');
const { PLANETS, PLANET_VIS, planetQuaternion } = await import('../js/gezegen3b/veri.js'), { orbitRing, ORBIT_REFRESH } = await import('../js/scenegeom.js');

const spk = new SPKKernel(cekirdekler().spk), GUNES = BODIES[0].gm;
const parca = (p, a, b) => { const ab = fark(b, a), ap = fark(p, a), k = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / uzunluk(ab) ** 2)); return uzunluk(ap.map((x, i) => x - k * ab[i])); };
const cizgiye = (p, L) => { let m = Infinity; for (let i = 1; i < L.length; i++) m = Math.min(m, parca(p, L[i - 1], L[i])); return m; };
const et0 = 845000000;                                                  // 2026 Ekim
for (const i of [1, 2, 5, 6, 7, 8, 9, 10]) {
  const id = BODIES[i].id, mu = GUNES + BODIES[i].gm, du = (et) => { const [p, v] = spk.ssb(id, et), [s, w] = spk.ssb(10, et); return [fark(p, s), fark(v, w)]; };
  const L = orbitRing(...du(et0), mu), R = PLANETS[i].R;
  check(`${BODIES[i].name}: 361 nokta, kapalı elips`, L.length === 361 && uzunluk(fark(L[0], L[360])) < 1);
  enCok(`${BODIES[i].name}: çizgi gezegene (yenileme aralığı boyunca) en çok`, Math.max(cizgiye(du(et0)[0], L), cizgiye(du(et0 + ORBIT_REFRESH)[0], L)) / R, 0.35, 'yarıçap');
}
// Mars bir tam tur: anlık elips ile DE440'ın gerçek yolu (öteki gezegenlerin bozması ~1e-3)
{ const du = (et) => { const [p, v] = spk.ssb(4, et), [s, w] = spk.ssb(10, et); return [fark(p, s), fark(v, w)]; }, L = orbitRing(...du(et0), GUNES + BODIES[5].gm); let m = 0;
  for (let k = 0; k < 60; k++) { const p = du(et0 + k * 687 / 60 * 86400)[0]; m = Math.max(m, cizgiye(p, L) / uzunluk(p)); }
  enCok('Mars: elipsin gerçek yoldan bir turdaki en büyük bağıl sapması', m, 1e-3); }
// CSPICE pxform(IAU gövde → J2000) ile (0°, 0°) boylamı ve kutup; et = 845000000 ve −4e9 (1873)
const SPICE = [
  [1, 845000000, [-0.2662833, -0.8611913, -0.4329466], [0.0913097, -0.4696811, 0.8781015]],
  [1, -4000000000, [-0.9834811, -0.1809123, 0.0059778], [0.0917003, -0.4694875, 0.8781643]],
  [2, 845000000, [0.2618089, 0.8914889, 0.3697347], [0.0186908, -0.3877088, 0.9215924]],
  [2, -4000000000, [0.9640787, -0.2372801, -0.1193749], [0.0186908, -0.3877088, 0.9215924]],
  [5, 845000000, [-0.0606254, 0.8750573, 0.4802075], [0.446125, -0.4066117, 0.79727]],
  [5, -4000000000, [-0.6971537, -0.7164212, 0.0267844], [0.4463145, -0.4044675, 0.798254]],
  [6, 845000000, [-0.8996182, -0.3883295, -0.1997179], [-0.0146149, -0.4303268, 0.9025548]],
  [6, -4000000000, [0.6345185, 0.693622, 0.3409909], [-0.0145419, -0.4303877, 0.902527]],
  [7, 845000000, [0.0156678, 0.9970729, -0.0748345], [0.0855053, 0.0732335, 0.9936426]],
  [7, -4000000000, [-0.2583075, -0.9615692, 0.0930697], [0.0853538, 0.0732465, 0.9936547]],
  [8, 845000000, [-0.7998298, 0.3210782, -0.5071303], [-0.2119996, -0.9415592, -0.2617681]],
  [8, -4000000000, [0.4386302, -0.3310362, 0.8354751], [-0.2119996, -0.9415592, -0.2617681]],
  [9, 845000000, [0.5753062, -0.4233179, -0.6998748], [0.3604077, -0.6369188, 0.6814989]],
  [9, -4000000000, [-0.1042946, -0.7536753, -0.6489192], [0.349749, -0.6385947, 0.6854724]],
  [10, 845000000, [-0.7285178, -0.6452128, 0.2301351], [-0.6779679, 0.7272097, -0.1073573]],
  [10, -4000000000, [0.6865528, 0.5742217, -0.4459986], [-0.6779679, 0.7272097, -0.1073573]]];
for (const [i, et, x, z] of SPICE) {
  const q = planetQuaternion(PLANETS[i], PLANET_VIS[i], et), f = (e, b) => { const v = new THREE.Vector3(...e).applyQuaternion(q); return Math.hypot(v.x - b[0], v.y - b[1], v.z - b[2]) * 180 / Math.PI; };
  enCok(`${BODIES[i].name} et ${et}: başlangıç meridyeni ve kutup`, Math.max(f([1, 0, 0], x), f([0, 0, 1], z)), 1e-4, '°');
}
// Plüton: bütün küre haritası (eski pluto.jpg yarı siyahtı ve 180° dönüktü: Sputnik Planitia Charon'a bakan yüzde görünüyordu)
check("Plüton dokusu bütün küre haritası (gok/gezegen/pluto.webp) ve paketteki dosya", PLANET_VIS[10].tex === 'gok/gezegen/pluto.webp' && readFileSync(new URL('../../varliklar.json', import.meta.url), 'utf8').includes('"web/gok/gezegen/pluto.webp"'));
bitir('test_gezegenler', 34);
