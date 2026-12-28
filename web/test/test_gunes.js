// 3B Güneş (js/gezegen3b/gunes.js, veri.js 0 numaralı gövde): görünen boyu, ışımadan diske kesintisiz geçiş, IAU dönmesi (Meeus'un örneğiyle), ardında kalan gezegen, seçme.
import { register } from 'node:module';
import { check, enCok, bitir } from './denetim.js';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three');
const { gunesOlcu } = await import('../js/gezegen3b/gunes.js'), { SkyPlanets } = await import('../js/skyplanets.js');
const { PLANETS, PLANET_VIS, planetQuaternion } = await import('../js/gezegen3b/veri.js');
const AU = 149597870.7, R = PLANETS[0].R, D = Math.PI / 180;

// boy: 1 AB'den açısal yarıçap 959,2″ (695.700 km); yakında ufuk açısı
enCok('1 AB uzaktan yarıçap (959,2″)', Math.abs(Math.atan(gunesOlcu(AU, 50, 800).kenar) / D * 3600 - 959.2), 0.1, '″');
enCok('2 yarıçaptan kenar 30°', Math.abs(Math.atan(gunesOlcu(2 * R, 50, 800).kenar) / D - 30), 1e-9, '°');
// uzakta ışıma: eski görüntü kadar (0,045); yaklaşınca hiçbir ölçü sıçramaz (uzaklık %1 değişince en çok %3)
{ const o = gunesOlcu(8.5e8, 50, 800); check('uzakta ışıma görünür kalır, disk bir pikselden küçük', o.isima >= 0.045 && o.isima < 0.047 && o.r < 1 && o.yakin === 0); }
{ let m = 0, a = gunesOlcu(1e10, 50, 800), artan = true;
  for (let d = 1e10; d > 1.15 * R; d *= 0.99) { const b = gunesOlcu(d, 50, 800); m = Math.max(m, Math.abs(b.isima / a.isima - 1), Math.abs(b.yakin - a.yakin)); artan = artan && b.isima >= a.isima && b.yakin >= a.yakin; a = b; }
  enCok('uzaktan yakına ışıma ve yüzey geçişi: %1 adımda en büyük değişim', m, 0.06); check('geçiş tek yönlü, sonunda yüzey tam görünür', artan && a.yakin === 1); }
check('dar açılı mercekte ışıma ekranda büyümez; film kipinde daha küçük', Math.abs(gunesOlcu(AU, 2, 800).isima / gunesOlcu(AU, 2, 800).piksel - 0.045 / gunesOlcu(AU, 50, 800).piksel - 0.9 * gunesOlcu(AU, 2, 800).r) < 1e-6 && gunesOlcu(AU, 50, 800, true).isima < 0.01);

// dönme: Meeus, Astronomical Algorithms örnek 29.a (1992-10-13 0h TD): diskin ortası B0 = +5,99°, L0 = 238,63°. Güneş'in boylamı 199,90988° (o günün ekinoksu)
{ const JD = 2448908.5, lam = (199.90988 + 50.29 / 3600 * (2451545 - JD) / 365.25 + 180) * D, eps = 23.4392911 * D;            // Güneş'ten Dünya'ya, J2000 ekliptiği
  const v = new THREE.Vector3(Math.cos(lam), Math.sin(lam) * Math.cos(eps), Math.sin(lam) * Math.sin(eps)).applyQuaternion(planetQuaternion(PLANETS[0], PLANET_VIS[0], (JD - 2451545) * 86400).invert());
  enCok('Carrington boylamı L0 (238,63°)', Math.abs((Math.atan2(v.y, v.x) / D + 360) % 360 - 238.63), 0.15, '°');
  enCok('diskin ortasının enlemi B0 (5,99°)', Math.abs(Math.asin(v.z) / D - 5.99), 0.02, '°'); }

const G = SkyPlanets.prototype;
check("Güneş'in ardındaki gezegen gizlenir; önündeki ve yanındaki görünür", G.behindSun([9e7, 1e5, 0], [5e6, 0, 0], [0, 0, 0]) && !G.behindSun([4e6, 0, 0], [5e6, 0, 0], [0, 0, 0]) && !G.behindSun([9e7, 2e7, 0], [5e6, 0, 0], [0, 0, 0]) && !G.behindSun([-9e7, 0, 0], [5e6, 0, 0], [0, 0, 0]));

// seçme: Güneş ekranın ortasında
{ const camera = new THREE.PerspectiveCamera(50, 2, 1e-5, 1e11); camera.updateMatrixWorld(true);
  const w = { gunes: { mesh: { position: new THREE.Vector3(0, 0, -1e8) } }, camera, canvas: { clientWidth: 1000, clientHeight: 500 }, cam: { mode: 'SOLAR' }, eye: [0, 0, 1], sunR: 60, sunSeen: true, full: true }, sec = (x, y, ek) => G.pickSun.call({ ...w, ...ek }, x, y);
  const s = sec(540, 250); check('Güneş gezegenler gibi seçilir (0 numaralı gövde)', s && s.kind === 'planet' && s.i === 0 && Math.abs(s.d - 40) < 1e-6);
  check('disk dışında, Dünya ya da Ay örtünce, görev görünümünde ve gözlemcinin ufku altında seçilmez', !sec(570, 250) && !sec(500, 250, { sunSeen: false }) && !sec(500, 250, { full: false }) && !sec(500, 250, { cam: { mode: 'OBS' }, eye: [0, 0, 6371] }) && !!sec(500, 250, { cam: { mode: 'OBS' }, eye: [0, 0, -6371] })); }
bitir('test_gunes', 11);
