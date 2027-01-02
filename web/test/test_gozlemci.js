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

// ---------------------------------------------------------------- seçilen yer (kalkis3b/gozlem.js, yerara.js, tracker.js)
{
  const { kutupAgi, yerY, gozYuksekligi } = await import('../js/kalkis3b/gozlem.js'), { dunyaNoktasi } = await import('../js/gozlemci.js'), { koordinatOku, yerBul } = await import('../js/yerara.js');
  const { yerdenGorunur } = await import('../js/kalkis3b/bina.js'), { ecfFromGeodetic } = await import('../js/geo.js'), { levelRect, levelXf, ZREF, LEVELS } = await import('../js/kalkis3b/zemin.js');
  check('zemin: gözlemcinin altı düz, yamacın altındaki vadi alçakta, denizin dibi değil yüzeyi', yerY(900, 500, 5) === 0.25 && yerY(100, 500, 3000) === -399.75 && yerY(-2000, 40, 3000) === -39.75 && yerY(1.4, 40, 3000) === -39.75 && yerY(-430, -425, 3000) === 0.25);
  const lat = 38.6, lon = 34.8, G = kutupAgi({ lat, lon, yon: 72, halka: 40, h0: 1000, heightAt: (la) => 1000 + (la - lat) * 1e4 }), kose = (k) => [...G.pos.subarray(3 * k, 3 * k + 3)], son = 1 + 39 * 72;
  const [kx, ky, kz] = kose(1 + 25 * 72), dK = Math.hypot(kx, kz);
  check('kutupsal ağ: ilk yön kuzey, kuzeye doğru yükselen arazi yükselir, son halka 300 km', Math.abs(kx) < 1 && kz < 0 && Math.abs(ky - 0.25 - dK / 111320 * 1e4 + dK * dK / 2 / 6378137) < 0.01 * dK / 11 && Math.abs(Math.hypot(...kose(son)) / 3e5 - 1) < 0.01);
  let ters = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(); for (let i = 0; i < G.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => new THREE.Vector3(...kose(G.idx[i + j]))); if (A.subVectors(b, a).cross(B.subVectors(c, a)).y <= 0) ters++; }
  check('kutupsal ağ: bütün üçgenler yukarı bakar, köşe dışı dizin yok', ters === 0 && G.idx.reduce((a, x) => Math.max(a, x), 0) === G.pos.length / 3 - 1);
  const r = levelRect(lat, lon, 14, 6), [s, ox, oy] = levelXf(r); check('görüntü gözlemcinin altında doğru karoda', LEVELS.includes(14) && ZREF === 18 && Math.abs((G.mxy[0] * s + ox) - (r.xc - r.x0)) < 1e-6 && Math.abs((G.mxy[1] * s + oy) - (r.yc - r.y0)) < 1e-6);
  const kare = (x0, h, d) => ({ outer: [[x0, -30], [x0 + 60, -30], [x0 + 60, 30], [x0, 30]], holes: [], h, d });
  check('göz: açıkta 10 m; içinde durulan ya da bitişik binanın çatısının üstü; uzaktaki kule etkilemez', gozYuksekligi([]) === 10 && gozYuksekligi([kare(-30, 40, 90)]) === 43 && gozYuksekligi([kare(20, 25, 39)]) === 28 && gozYuksekligi([kare(400, 200, 430)]) === 10);
  check('uzaktaki alçak bina elenir, kule kalır', yerdenGorunur({ d: 1500, h: 3 }) && !yerdenGorunur({ d: 6000, h: 12 }) && yerdenGorunur({ d: 6000, h: 60 }));
  // Dünya'ya dokunma: gerçek kamerayla ekrana düşürülen yer aynı enlem ve boylama döner; boşluğa dokununca null
  const M = E.earthIcrfToItrf(1e8), cam = new THREE.PerspectiveCamera(50, 1.6, 1, 1e6), g = ecfFromGeodetic(-33.9, 18.4), yon = E.mtv(M, g.map((x) => x / Math.hypot(...g))), eye = yon.map((x, k) => x * 30000 + [900, -1500, 700][k]), earth = { position: new THREE.Vector3(...eye).negate() };
  cam.lookAt(earth.position); cam.updateMatrixWorld(); const p = new THREE.Vector3(...yon.map((x, k) => x * E.R_E - eye[k])).project(cam), b = dunyaNoktasi({ camera: cam, earth }, p.x, p.y, M);
  check('Dünya\'ya dokunma: aynı enlem, boylam (güney yarımküre); boşlukta null', Math.abs(b.lat + 33.9) < 1e-3 && Math.abs(b.lon - 18.4) < 1e-3 && dunyaNoktasi({ camera: cam, earth }, 0.98, 0.98, M) === null, JSON.stringify(b));
  const k = (x) => JSON.stringify(koordinatOku(x)); check('koordinat yazımı', k('41.01, 28.97') === '{"lat":41.01,"lon":28.97}' && k('41,01 28,97') === k('41.01;28.97') && k('−33,9 18') === '{"lat":-33.9,"lon":18}' && k('95 10') === 'null' && k('Van') === 'null' && k('41.01') === 'null');
  let adr = ''; const ara = (j, ok = true) => (u) => { adr = u; return Promise.resolve({ ok, status: ok ? 200 : 500, json: async () => j }); };
  const [y] = await yerBul('Kars & çevresi', { fetchFn: ara({ results: [{ name: 'Kars', latitude: 40.6, longitude: 43.1, elevation: 1755, timezone: 'Europe/Istanbul', admin1: 'Kars', country: 'Türkiye' }] }) });
  check('yer araması: ad, yükseklik (km), dilim; sonuç yoksa boş; hata fırlatılır; koordinat ağa çıkmaz', y.h === 1.755 && y.tz === 'Europe/Istanbul' && y.ek === 'Türkiye' && new URL(adr).searchParams.get('name') === 'Kars & çevresi' && !(await yerBul('x', { fetchFn: ara({}) })).length
    && (await yerBul('x', { fetchFn: ara({}, false) }).catch((e) => e.message)) === 'HTTP 500' && (await yerBul('1 2', { fetchFn: null }))[0].h === null);
  const L2 = await yerBul('kars', { fetchFn: ara({ results: ['Karşıyaka', 'Kars'].map((name) => ({ name, latitude: 1, longitude: 2 })) }) }); check('tam ad eşleşmesi önce gelir', L2[0].name === 'Kars' && L2[0].h === null);
  const { Tracker } = await import('../js/tracker.js'), T = Object.assign(Object.create(Tracker.prototype), { passes: [], n: [], onChange(ne) { this.n.push(ne); } });
  T.setObserver({ name: 'Haritadan seçilen yer', lat: 40, lon: 69 }); T.yeriTamamla({ lat: 1, lon: 2 }, { tz: 'UTC', h: 3 }); const once = T.observer;
  T.yeriTamamla(once, { h: 0.3384 }); T.yeriTamamla(once, { tz: 'Asia/Tashkent' }); T.yeriTamamla(once, { h: 9, tz: 'UTC' });
  check('bilinmeyen yükseklik ve dilim bir kez tamamlanır; başka yerin bilgisi karışmaz', once.h === 0 && !once.tz && T.observer.h === 0.338 && T.observer.tz === 'Asia/Tashkent' && T.n.length === 3);
  T.setObserver({ name: 'Özel konum', lat: 40, lon: 69, h: 0 }); T.yeriTamamla(T.observer, { h: 0.3 }); check('kullanıcının yazdığı yükseklik değişmez', T.observer.h === 0);
}
// ---------------------------------------------------------------- zemin alınamayınca: doğru yazı, bağlantı gelince yeniden istek
{
  const { yerNotlari } = await import('../js/gozlemci.js'), { GozlemYeri } = await import('../js/kalkis3b/gozlem.js');
  const yazi = (Z) => yerNotlari({ gozlemYeri: { durum: Object.getOwnPropertyDescriptor(GozlemYeri.prototype, 'durum').get.call({ zemin: { providers: new Set(), ...Z }, osm: { credit: () => '' }, goz: 10 }) } })[1];
  check('künye: inerken "yükleniyor", hepsi başarısızsa "alınamadı"', yazi({ done: false, ready: false }) === 'Zemin yükleniyor…' && yazi({ done: true, ready: false }) === 'Zemin görüntüsü alınamadı', yazi({ done: true, ready: false }));
}
bitir('test_gozlemci', 29);
