// Yerden bakış (Gözlemci kipi): zemin, ufuk çizgisi ve yönler, gökyüzünün rengi, bakış yönü. Güneş, Ay, gezegen ve uydu konumları ortaktır (skyview.js, satlayer.js);
// zemin en son çizilir ve ufkun altındaki her şeyi örter.
import * as THREE from 'three';
import * as E from './engine.js';
import { cizgiYap, cizgiYaz } from './temel3b/index.js';
import { compass16, isEn, t } from './i18n.js';
import { fmt, fmtEksi } from './format.js';
import { add, sub, scale, dot, cross, unit, mv } from './vec3.js';
import { geodeticFromEcf } from './geo.js';
import { GozlemYeri, wxSummary } from './kalkis3b/index.js';
import { yarimKubbe } from './gezegen3b/index.js';
import { canliHava } from './weather.js';

const D2R = Math.PI / 180, R = 1000, YON = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k * 45), CEVRE = Array.from({ length: 97 }, (_, k) => k * 3.75);
const gecis = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };          // a'da 0, b'de 1, yumuşak

const BEKLE_MS = 60000, KUTUP = 84;                                           // başka kameraya geçince yer bu kadar saklanır; harita karoları kutuplara ulaşmaz
// gözlemcinin yeri: konum değişince yenisi yüklenir, bakılmıyorsa bir süre sonra bırakılır (bellek)
function yeriTut(w, yer) {
  const Y = w.gozlemYeri;
  if (Y && yer && Y.yer.lat === yer.lat && Y.yer.lon === yer.lon) { clearTimeout(w.yerSil); w.yerSil = 0; return Y; }
  const birak = () => { clearTimeout(w.yerSil); w.yerSil = 0; if (w.gozlemYeri) w.gozlemYeri.birak(); w.gozlemYeri = null; };
  if (!yer) { if (Y && !w.yerSil) { Y.gizle(); w.yerSil = setTimeout(birak, BEKLE_MS); } return null; }
  birak();
  return Math.abs(yer.lat) > KUTUP ? null : (w.gozlemYeri = new GozlemYeri(w.scene, { lat: yer.lat, lon: yer.lon }, { havaAl: canliHava, bilgi: w.yerBilgi }));
}
function kur(w) {
  const zemin = yarimKubbe(w.scene, { R, renk: 0, alt: true, sira: 20 }), mavi = yarimKubbe(w.scene, { R, renk: 0x24406e, sira: -9.5 });
  const ufuk = cizgiYap(w.scene, CEVRE.length, 0x9fb4cc, { opak: 0.55, derinlikYaz: false }); ufuk.material.depthTest = false; ufuk.renderOrder = 21;
  YON.forEach((az, k) => { w.labels['dir' + k] = w.addLabel('lbl lbl-dir' + (k % 2 ? '' : ' ana'), compass16(az)); });
  return { zemin, mavi, ufuk, atmK: w.atm.material.uniforms.atmK.value };
}
// w: World; o: gözlemcinin yeri { eye, up, east, yer: { lat, lon } } ya da null (başka kamera). Dönüş: Güneş'in ufuktan yüksekliği (°)
export function yerCiz(w, o, sun) {
  const Y = w.yer || (o ? w.yer = kur(w) : null); if (!Y) return 0;
  const atmK = w.atm.material.uniforms.atmK;
  Y.zemin.visible = Y.mavi.visible = Y.ufuk.visible = !!o; w.earth.visible = !o;
  if (!o) { yeriTut(w, null); atmK.value = Y.atmK; w.atm.visible = true; YON.forEach((_, k) => w.placeLabel('dir' + k, null, false)); return 0; }
  const kuzey = cross(o.up, o.east), yon = (az) => add(scale(kuzey, R * Math.cos(az * D2R)), scale(o.east, R * Math.sin(az * D2R)));
  const se = Math.asin(Math.max(-1, Math.min(1, dot(unit(sub(sun, o.eye)), o.up)))) / D2R;
  // gökyüzü: uzaydan görülen atmosferin aynısı (gezegen3b/bodyshaders.js FS_ATM), kamera tabanında. Güneş battıkça pozlama açılır, gözün karanlığa alışması gibi.
  // Tek saçılmalı hesapta çok kez saçılan ışığın mavisi yoktur (alacakaranlıkta tepe, gündüz ufuk): o pay ayrı ve soluk bir kubbedir. Gezegen işaretleri göğün önünde kalır
  w.atm.visible = se > -18; w.atm.renderOrder = -9.2; w.atm.position.set(...scale(o.up, -(E.R_E + 0.05)));
  atmK.value = Y.atmK * 1.6 * Math.exp(3.4 * gecis(-se, -8, 9));
  Y.mavi.material.opacity = gecis(se, -14, -3) * (1 - 0.35 * gecis(se, 0, 10));
  const g = gecis(se, -10, 12); Y.zemin.material.color.setRGB(0.007 + 0.036 * g, 0.009 + 0.044 * g, 0.013 + 0.034 * g);
  // gerçek yer: zemin, binalar, bulutlar. Kapalı havada gökyüzü söner; temsilî zemin ve ufuk çizgisi yalnız görüntü gelene dek
  const G = o.yer ? yeriTut(w, o.yer) : null, D = G ? 0.35 + 0.65 * G.kare(w, o, unit(sub(sun, o.eye)), se) : 1;
  atmK.value *= D; Y.mavi.material.opacity *= D; if (G && G.hazir) Y.zemin.visible = Y.ufuk.visible = false;
  for (const m of [Y.zemin, Y.mavi]) m.quaternion.setFromUnitVectors(m.up, new THREE.Vector3(...o.up));
  cizgiYaz(Y.ufuk, CEVRE.map(yon));
  YON.forEach((az, k) => w.placeLabel('dir' + k, add(o.eye, yon(az)), true, -25));
  return se;
}
// ekrandaki nokta (−1…1) → Dünya'daki enlem ve boylam (°) ya da null. Harita kürede yer merkezinden gerçek yöndedir (tracker.obsIcrf)
export function dunyaNoktasi({ camera, earth }, x, y, M) {
  const d = unit(camera.position.clone().set(x, y, 0.5).unproject(camera).sub(camera.position).toArray()), c = earth.position.toArray(), b = dot(d, c), k = b * b - dot(c, c) + E.R_E * E.R_E;
  if (k < 0 || b <= 0) return null;
  const u = mv(M, unit(sub(scale(d, b - Math.sqrt(k)), c))), f = geodeticFromEcf(scale(u, E.R_E));
  return { lat: f.lat, lon: f.lon };
}
// bakış yönünü çevir (sürükleme ve ok tuşları); hedef izleme bırakılır
export function bakisCevir(cam, dAz, dEl) { cam.lookFn = null; cam.az += dAz; cam.el = Math.max(-0.25, Math.min(1.56, cam.el + dEl)); }
// künye: canlı hava, gözün yüksekliği, kaynaklar
export function yerNotlari(w) {
  if (!w.gozlemYeri) return [];
  const { hava, sicak, havaYok, goz, kaynaklar, zeminYok } = w.gozlemYeri.durum;
  let s = havaYok ? t('Hava durumu alınamadı') : t('Hava durumu bekleniyor…');
  if (hava) s = wxSummary(hava, isEn) + (Number.isFinite(sicak) ? ` · ${fmt(sicak, 0)}\u00a0°C` : '');
  return [s, kaynaklar.length ? t('Yerden {0} m · {1}', fmt(goz, 0), kaynaklar.join(' · ')) : zeminYok ? t('Zemin görüntüsü alınamadı') : t('Zemin yükleniyor…')];
}
export const bakisMetni = (cam) => { const az = ((cam.az / D2R) % 360 + 360) % 360; return t('Bakış: {0} {1}° · yükseklik {2}°', compass16(az), fmt(Math.round(az) % 360), fmtEksi(cam.el / D2R)); };
