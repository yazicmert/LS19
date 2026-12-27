// Gözlemci: Güneş, Ay ve gezegenlerin gözlemciden yönü ve sonraki doğuş/batışı, bağımsız kütüphaneyle (Skyfield + DE440: fixtures/gok_dogus.json,
// tools/gecis_basvurusu.py); bakış yönünün çevrilmesi ve yazısı.
import { register } from 'node:module';
import { gokYonu, sonrakiUfuk } from '../js/passes.js';
import * as E from '../js/engine.js';
import * as EO from '../js/earth.js';
import { makeLiveSource } from '../js/live.js';
import { check, enCok, bitir, okuJson, cekirdekler } from './denetim.js';

const G = okuJson('./fixtures/gok_dogus.json'), K = cekirdekler(), eo = okuJson('../data/earth_orient.json'), R = { 0: 695700, 4: 1737.4 };
EO.loadEarthOrientation(eo);
const tUtc = (ms) => { const j = ms / 86400000 + 2440587.5; return (j + EO.ttMinusUtc(j + 69 / 86400) / 86400 - E.jdTdb(0)) * 86400; };
for (const y of G.yerler) {
  const s = makeLiveSource(K.spk, K.pck, eo, tUtc(y.ms) - 86400), L = s.L, et = (ms) => tUtc(ms) + (E.jdTdb(0) - 2451545) * 86400;
  E.setProvider(s.prov);
  let aci = 0, sn = 0, tutar = true, kutup = 0;
  for (const [i, r] of Object.entries(y.cisim)) {
    // uygulamadaki gibi yer merkezli geometrik konum (ışık süresi yok: gezegende < 0,02°)
    const yon = gokYonu((ms) => { const a = L.body(+i, et(ms))[0], b = L.body(3, et(ms))[0]; return a.map((x, k) => x - b[k]); }, E.earthIcrfToItrf(tUtc(y.ms)), y.ms, y), a = yon(y.ms), u = sonrakiUfuk(yon, R[i] || 0, y.ms);
    aci = Math.max(aci, Math.abs(a.el - r.el), Math.abs(((a.az - r.az + 540) % 360) - 180) * Math.cos(r.el * Math.PI / 180));
    if (r.olay === null) kutup++; else sn = Math.max(sn, Math.abs(u.ms - r.olay) / 1000);
    tutar &&= (u.ms === null) === (r.olay === null) && u.ustte === a.el > -0.6;
  }
  enCok(`${y.ad}: yedi cismin yönü`, aci, 0.02, '°'); enCok(`${y.ad}: sonraki doğuş ya da batış`, sn, 15, 'sn');
  check(`${y.ad}: ufkun üstünde/altında ve gün boyu doğmayan ya da batmayan (${kutup}) doğru`, tutar && (y.ad === 'Tromsø') === kutup > 0);
  if (y.ad === 'Tromsø') check('kutup gecesi: Güneş doğmuyor', y.cisim[0].olay === null);
}

// ---------------------------------------------------------------- görünüm (gozlemci.js)
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three'), { yerCiz, bakisCevir, bakisMetni } = await import('../js/gozlemci.js'), { observerFrame } = await import('../js/passes.js');
{
  const yazi = {}, w = { scene: new THREE.Scene(), earth: { visible: true }, labels: {}, addLabel: (s, m) => m, placeLabel: (k, p, vis) => { yazi[k] = vis && p; },
    atm: { visible: true, position: new THREE.Vector3(), material: { uniforms: { atmK: { value: 5.5 } } } } };
  yerCiz(w, null, [1, 0, 0]); check('başka kamerada hiçbir şey kurulmaz', !w.yer && w.earth.visible);
  const o = observerFrame(41, 29, 0), gunes = (el) => o.up.map((x, k) => 1.5e8 * (x * Math.sin(el * Math.PI / 180) + o.east[k] * Math.cos(el * Math.PI / 180)) + o.eye[k]);
  const se = yerCiz(w, o, gunes(30)), k1 = w.atm.material.uniforms.atmK.value; check('Güneş yüksekliği', Math.abs(se - 30) < 1e-9);
  // zemin ufkun altını örter: yarım kürenin dibi ayağın altına bakar, en son çizilir ve derinliğe bakmaz
  const dip = new THREE.Vector3(0, -1, 0).applyQuaternion(w.yer.zemin.quaternion), z = w.yer.zemin;
  check('zemin ufkun altında, uydu işaretlerinin (12) üstünde çizilir; küre gizli', Math.abs(dip.dot(new THREE.Vector3(...o.up)) + 1) < 1e-12 && z.visible && z.renderOrder > 12 && !z.material.depthTest && z.material.transparent && !w.earth.visible);
  const d = yazi.dir2.map((x, k) => x - o.eye[k]); check('yönler: 90° doğu, ufukta', d.every((x, k) => Math.abs(x / 1000 - o.east[k]) < 1e-9) && w.labels.dir2 === 'D' && Object.keys(yazi).length === 8);
  yerCiz(w, o, gunes(-8)); const k2 = w.atm.material.uniforms.atmK.value; yerCiz(w, o, gunes(-30)); const gece = w.atm.visible;
  yerCiz(w, null, gunes(-30)); check('alacakaranlıkta pozlama açılır, gece atmosfer çizilmez, çıkınca eskisi döner', k2 > 10 * k1 && !gece && w.atm.visible && w.earth.visible && !z.visible && w.atm.material.uniforms.atmK.value === 5.5 && yazi.dir2 === false);
  const c = { az: -0.01, el: 1.5, lookFn: () => 0 }; bakisCevir(c, 0, 1); check('bakış başucunu aşmaz, izleme bırakılır; yazıda yön 0–359°', c.el === 1.56 && c.lookFn === null && bakisMetni(c) === 'Bakış: K 359° · yükseklik 89°' && /K 0°/.test(bakisMetni({ az: -0.001, el: 0 })));
}
bitir('test_gozlemci', 16);
