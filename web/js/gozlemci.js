// Yerden bakış (Gözlemci kipi): zemin, ufuk çizgisi ve yönler, gökyüzünün rengi, bakış yönü. Güneş, Ay, gezegen ve uydu konumları ortaktır (skyview.js, satlayer.js);
// zemin en son çizilir ve ufkun altındaki her şeyi örter.
import * as THREE from 'three';
import * as E from './engine.js';
import { cizgiYap, cizgiYaz } from './cizgi.js';
import { compass16, t } from './i18n.js';
import { fmt, fmtEksi } from './format.js';
import { add, sub, scale, dot, cross, unit } from './vec3.js';

const D2R = Math.PI / 180, R = 1000, YON = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k * 45), CEVRE = Array.from({ length: 97 }, (_, k) => k * 3.75);
const gecis = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };          // a'da 0, b'de 1, yumuşak

function kur(w) {
  const kure = (alt, renk, o) => { const m = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 16, 0, 2 * Math.PI, alt ? Math.PI / 2 : 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: renk, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, ...o })); m.frustumCulled = false; w.scene.add(m); return m; };
  const zemin = kure(true, 0, {}), mavi = kure(false, 0x24406e, { blending: THREE.AdditiveBlending });
  zemin.renderOrder = 20; mavi.renderOrder = -9.5;
  const ufuk = cizgiYap(w.scene, CEVRE.length, 0x9fb4cc, { opak: 0.55, derinlikYaz: false }); ufuk.material.depthTest = false; ufuk.renderOrder = 21;
  YON.forEach((az, k) => { w.labels['dir' + k] = w.addLabel('lbl lbl-dir' + (k % 2 ? '' : ' ana'), compass16(az)); });
  return { zemin, mavi, ufuk, atmK: w.atm.material.uniforms.atmK.value };
}
// w: World; o: gözlemcinin yeri { eye, up, east } ya da null (başka kamera). Dönüş: Güneş'in ufuktan yüksekliği (°)
export function yerCiz(w, o, sun) {
  const Y = w.yer || (o ? w.yer = kur(w) : null); if (!Y) return 0;
  const atmK = w.atm.material.uniforms.atmK;
  Y.zemin.visible = Y.mavi.visible = Y.ufuk.visible = !!o; w.earth.visible = !o;
  if (!o) { atmK.value = Y.atmK; w.atm.visible = true; YON.forEach((_, k) => w.placeLabel('dir' + k, null, false)); return 0; }
  const kuzey = cross(o.up, o.east), yon = (az) => add(scale(kuzey, R * Math.cos(az * D2R)), scale(o.east, R * Math.sin(az * D2R)));
  const se = Math.asin(Math.max(-1, Math.min(1, dot(unit(sub(sun, o.eye)), o.up)))) / D2R;
  // gökyüzü: uzaydan görülen atmosferin aynısı (bodyshaders.js FS_ATM), kamera tabanında. Güneş battıkça pozlama açılır, gözün karanlığa alışması gibi.
  // Tek saçılmalı hesapta çok kez saçılan ışığın mavisi yoktur (alacakaranlıkta tepe, gündüz ufuk): o pay ayrı ve soluk bir kubbedir. Gezegen işaretleri göğün önünde kalır
  w.atm.visible = se > -18; w.atm.renderOrder = -9.2; w.atm.position.set(...scale(o.up, -(E.R_E + 0.05)));
  atmK.value = Y.atmK * 1.6 * Math.exp(3.4 * gecis(-se, -8, 9));
  Y.mavi.material.opacity = gecis(se, -14, -3) * (1 - 0.35 * gecis(se, 0, 10));
  const g = gecis(se, -10, 12); Y.zemin.material.color.setRGB(0.007 + 0.036 * g, 0.009 + 0.044 * g, 0.013 + 0.034 * g);
  for (const m of [Y.zemin, Y.mavi]) m.quaternion.setFromUnitVectors(m.up, new THREE.Vector3(...o.up));
  cizgiYaz(Y.ufuk, CEVRE.map(yon));
  YON.forEach((az, k) => w.placeLabel('dir' + k, add(o.eye, yon(az)), true, -25));
  return se;
}
// bakış yönünü çevir (sürükleme ve ok tuşları); hedef izleme bırakılır
export function bakisCevir(cam, dAz, dEl) { cam.lookFn = null; cam.az += dAz; cam.el = Math.max(-0.25, Math.min(1.56, cam.el + dEl)); }
export const bakisMetni = (cam) => { const az = ((cam.az / D2R) % 360 + 360) % 360; return t('Bakış: {0} {1}° · yükseklik {2}°', compass16(az), fmt(Math.round(az) % 360), fmtEksi(cam.el / D2R)); };
