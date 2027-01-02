// Kalkış zemini (js/kalkis3b/zemin.js) saf yardımcıları — Node 20+: cd web && node test/test_padground.js
//  Mercator koordinatı ve karo penceresi (bilinen karo), büyük daire varış noktası (uzaklık ve azimut geri hesapla), Terrarium çözme, çift doğrusal örnekleme,
//  yer tutucu ayıklama, üstel köşe aralığı, ızgara (eğrilik, düz rampa çevresi, Mercator kayması ↔ seviye dönüşümü).
import * as P from '../js/kalkis3b/zemin.js';
import * as PM from '../js/kalkis3b/rampa.js';
import { padIndex, siteOf, homeSite, LEGACY_SITE } from '../js/pads.js';
import * as OB from '../js/kalkis3b/bina.js';
import * as ON from '../js/kalkis3b/doga.js';
import * as KS from '../js/kalkis3b/ksc.js';
import { decodeTile } from '../js/kalkis3b/mvt.js';
import fs from 'node:fs';
import { viewSrc } from './scenesrc.js';
import { register } from 'node:module';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three'), { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const near = (a, b, e) => Math.abs(a - b) <= e;
const D2R = Math.PI / 180;
const hav = (la1, lo1, la2, lo2, R = P.R_M) => { const a = Math.sin((la2 - la1) * D2R / 2) ** 2 + Math.cos(la1 * D2R) * Math.cos(la2 * D2R) * Math.sin((lo2 - lo1) * D2R / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };

// LC-39B (KSC): Web Mercator (OSM) karo şeması z18 → x 71065, y 109658 civarı (OSM slippy map formülü)
const LAT = 28.6272, LON = -80.6208;
const [X, Y] = P.merc01(LAT, LON);
const ox = Math.floor((LON + 180) / 360 * 2 ** 18), la = LAT * D2R, oy = Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * 2 ** 18);
check('Mercator: OSM karo formülüyle aynı karo (z18)', Math.floor(X * 2 ** 18) === ox && Math.floor(Y * 2 ** 18) === oy, `${Math.floor(X * 2 ** 18)},${Math.floor(Y * 2 ** 18)} ↔ ${ox},${oy}`);
check('Mercator: ekvator/başlangıç meridyeni ortada, kutuplar sınırda', near(P.merc01(0, 0)[0], 0.5, 1e-12) && near(P.merc01(0, 0)[1], 0.5, 1e-12) && P.merc01(89, 0)[1] >= 0 && P.merc01(-89, 0)[1] <= 1);
const r = P.levelRect(LAT, LON, 14, 6);
check('seviye penceresi rampayı ortaya yakın içerir', r.xc >= r.x0 + 2 && r.xc <= r.x0 + 4 && r.yc >= r.y0 + 2 && r.yc <= r.y0 + 4, JSON.stringify(r));
const r5 = P.levelRect(80, 0, 2, 6);
check('seviye penceresi haritanın içinde kalır (kuzeyde)', r5.y0 === 0, JSON.stringify(r5));

// büyük daire: 10 km ve 1000 km doğu/kuzey, geri hesaplanan uzaklık
for (const [az, d] of [[0, 1e4], [Math.PI / 2, 1e4], [Math.PI / 4, 1e6], [3, 1.6e6]]) {
  const [a, b] = P.destPoint(LAT, LON, az, d), back = hav(LAT, LON, a, b);
  check(`varış noktası: azimut ${az.toFixed(2)}, ${d / 1000} km → uzaklık geri`, near(back, d, d * 1e-9 + 1e-3), `${back.toFixed(3)} m`);
}
const [nLat, nLon] = P.destPoint(LAT, LON, 0, 1e5);
check('kuzeye gidiş: boylam aynı, enlem artar', near(nLon, LON, 1e-9) && nLat > LAT);

// Terrarium: (128, 0, 0) → 0 m; (127, 255, 128) → −0,5 m; (130, 16, 0) → 528 m
const px = new Uint8ClampedArray([128, 0, 0, 255, 127, 255, 128, 255, 130, 16, 0, 255]), h = P.decodeTerrarium(px);
check('Terrarium çözme', h[0] === 0 && near(h[1], -0.5, 1e-9) && h[2] === 528, Array.from(h).join(', '));

// çift doğrusal örnekleme: 2 × 2 ızgarada merkez ortalama, köşeler kendisi
const g = new Float32Array([0, 10, 20, 30]);
check('çift doğrusal: piksel merkezleri ve orta', near(P.sampleGrid(g, 2, 2, 0.5, 0.5), 0, 1e-6) && near(P.sampleGrid(g, 2, 2, 1.5, 1.5), 30, 1e-6) && near(P.sampleGrid(g, 2, 2, 1, 1), 15, 1e-6));

// yer tutucu: düz açık gri → evet; düz koyu mavi deniz → hayır; dokulu → hayır
const flat = (r0, g0, b0) => { const a = new Uint8ClampedArray(64); for (let i = 0; i < 16; i++) a.set([r0, g0, b0, 255], i * 4); return a; };
const tex = flat(90, 120, 60); tex.set([140, 150, 100, 255], 20);
check('yer tutucu ayıklama (gri evet, deniz ve doku hayır)', P.isPlaceholder(flat(242, 242, 242)) && !P.isPlaceholder(flat(18, 40, 62)) && !P.isPlaceholder(tex));

// üstel aralık: uçlar, simetri, merkezde ince
check('köşe aralığı: uçlar ±rMax, simetrik, merkezde < 2 m', near(P.spacing(1, 1.65e6), 1.65e6, 1e-6) && near(P.spacing(-1, 1.65e6), -1.65e6, 1e-6) && near(P.spacing(0.3, 5e5), -P.spacing(-0.3, 5e5), 1e-9) && P.spacing(2 / 192, 1.65e6) < 2);

// zemin yüksekliği: rampa çevresi düz (0,25 m), uzakta yüksek yerler yükselir, alçak yerler rampa düzeyinde kalır
check('zemin yüksekliği kuralı', P.groundY(300, 10, 100) === 0.25 && near(P.groundY(300, 10, 5000), 290.25, 1e-9) && P.groundY(-40, 10, 5000) === 0.25);

// ızgara: eğrilik (1000 km'de y ≈ −d²/2R), merkez yüksekliği, Mercator kayması ↔ seviye dönüşümü
const G = P.buildGround({ lat: LAT, lon: LON, nSeg: 64, rMax: 1.65e6 });
const n = G.n, mid = (n >> 1) * n + (n >> 1);
check('ızgara boyutları', G.pos.length === n * n * 3 && G.mxy.length === n * n * 2 && G.idx.length === 64 * 64 * 6);
check('ızgara merkezi rampada (0, 0,25, 0)', near(G.pos[mid * 3], 0, 1e-6) && near(G.pos[mid * 3 + 1], 0.25, 1e-6) && near(G.pos[mid * 3 + 2], 0, 1e-6) && G.mxy[mid * 2] === 0 && G.mxy[mid * 2 + 1] === 0);
let okCurv = true, worst = 0;
for (let k = 0; k < n * n; k++) {
  const x = G.pos[k * 3], y = G.pos[k * 3 + 1], z = G.pos[k * 3 + 2], rr = Math.hypot(x, y + P.R_M, z);   // küre merkezine uzaklık (rampa çerçevesinde merkez (0, −R, 0))
  worst = Math.max(worst, Math.abs(rr - P.R_M - 0.25)); if (worst > 1) okCurv = false;
}
check('ızgara köşeleri küre yüzeyinde (+0,25 m)', okCurv, `en büyük sapma ${worst.toFixed(3)} m`);
// bir köşenin Mercator kayması, seviye dönüşümüyle o köşenin enlem/boylamının karo koordinatını verir
{
  const k = (n >> 1) * n + (n >> 1) + 9, e = G.pos[k * 3], s = G.pos[k * 3 + 2];
  const d = Math.hypot(e, s), dArc = P.R_M * Math.asin(d / P.R_M), [a2, b2] = P.destPoint(LAT, LON, Math.atan2(e, -s), dArc);
  const rz = P.levelRect(LAT, LON, 14, 6), [sx, offx, offy] = P.levelXf(rz), uvx = G.mxy[k * 2] * sx + offx, uvy = G.mxy[k * 2 + 1] * sx + offy;
  const [X2, Y2] = P.merc01(a2, b2);
  check('Mercator kayması + seviye dönüşümü = karo koordinatı', near(uvx, X2 * 2 ** 14 - rz.x0, 1e-3) && near(uvy, Y2 * 2 ** 14 - rz.y0, 1e-3), `${uvx.toFixed(4)},${uvy.toFixed(4)}`);
}
{ const kr = (o) => OB.OsmBuildings.prototype.credit.call({ polys: [], tiles: [], ...o });
  check('OSM atfı: bina yokken de suyu ya da bitkisi çizilen karoda yazılır', kr({ polys: [1] }) === OB.ATTRIB && kr({ nature: { polys: [], plants: [1] } }) === OB.ATTRIB && kr({ nature: { polys: [], plants: [] }, tiles: [1] }) === '' && kr({}) === ''); }
// MVT eksi tamsayı (int64, 10 baytlık varint): −7 → −7 (önceden 1,8·10¹⁹: render_min_height'i eksi bina göğe çıkardı)
{
  const eksi7 = [0xf9, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01], deger = [0x20, ...eksi7], nesne = [0x12, 2, 0, 0, 0x18, 3], kat = [0x0a, 1, 97, 0x12, nesne.length, ...nesne, 0x1a, 1, 104, 0x22, deger.length, ...deger, 0x78, 2];
  const F = decodeTile(new Uint8Array([0x1a, kat.length, ...kat])).a.features[0];
  check('MVT: eksi tamsayı özellik doğru okunur', F.props.h === -7, String(F.props.h));
}
// binalar zeminle aynı izdüşümde: 63° enlemde 8 km'deki karo köşesi, zemin ağının aynı enlem/boylamdaki yerinde (eşdikdörtgen yaklaşım 11 m kayıyordu)
{
  const { padXZ, padLL, tileXY } = await import('../js/kalkis3b/bina.js'), site = { lat: 62.927, lon: 40.575 }; let w = 0, wi = 0;
  for (let az = 0; az < 360; az += 15) for (const d of [500, 4000, 8000]) {
    const [la, lo] = P.destPoint(site.lat, site.lon, az * Math.PI / 180, d), [tx, ty] = tileXY(la, lo), t = { x: Math.floor(tx), y: Math.floor(ty), z: 14 }, q = padXZ(t, 4096, (tx - t.x) * 4096, (ty - t.y) * 4096, site), r = P.R_M * Math.sin(d / P.R_M);
    w = Math.max(w, Math.hypot(q[0] - r * Math.sin(az * Math.PI / 180), q[1] + r * Math.cos(az * Math.PI / 180))); const b = padLL(q[0], q[1], site); wi = Math.max(wi, Math.abs(b[0] - la) * 111e3, Math.abs(b[1] - lo) * 111e3 * Math.cos(la * Math.PI / 180));
  }
  check('OSM binaları zeminle aynı yerde (62,9° K, 8 km\'ye dek)', w < 0.01 && wi < 0.01, `en büyük fark ${w.toExponential(1)} m`);
}
// yükseklik işlevi: uzaktaki dağ yükselir, rampa çevresi düz kalır
const G2 = P.buildGround({ lat: LAT, lon: LON, nSeg: 64, rMax: 1.65e6, heightAt: () => 500, hPad: 10 });
check('kabartma: merkez düz, uzak köşe +490 m', near(G2.pos[mid * 3 + 1], 0.25, 1e-6) && near(G2.pos[1] - G.pos[1], 490, 1), `${(G2.pos[1] - G.pos[1]).toFixed(2)} m`);
// boylam 180°'yi aşan pencere (Marshall Adaları, 167°D): kayma sürekli
const G3 = P.buildGround({ lat: 9.05, lon: 167.74, nSeg: 32, rMax: 1.65e6 });
let maxJump = 0; for (let j = 0; j < 33; j++) for (let i = 0; i < 32; i++) maxJump = Math.max(maxJump, Math.abs(G3.mxy[(j * 33 + i + 1) * 2] - G3.mxy[(j * 33 + i) * 2]));
check('180. meridyeni aşan ızgarada Mercator kayması sürekli', maxJump < 2 ** 18 * 0.2, `en büyük sıçrama ${maxJump.toFixed(0)} karo`);

// rampa yapıları (kalkis3b/rampa.js)
{
  const k = ['Kennedy Uzay Merkezi LC-39B (28.6271°N, 80.6210°W)', 'KSC LC-39A', 'CCSFS SLC-40', 'Cape Canaveral SLC-41', 'Baikonur Site 1/5'].map(PM.padKey);
  check('rampa adı tanınır (LC-39A/B, SLC-40/41; diğerleri genel)', k.join() === 'LC-39B,LC-39A,SLC-40,SLC-41,generic', k.join());
  // listedeki her rampanın gerçek adıyla (tasarımın LAUNCH.site metni siteOf'un adı + koordinattır): yalnız dört rampa tanınır, kimlikleri doğru
  const pads = [...padIndex(JSON.parse(fs.readFileSync(new URL('../data/pads.json', import.meta.url), 'utf8'))).values()], got = pads.map((p) => [p.id, PM.padKey(`${(siteOf(p) || LEGACY_SITE).name} (${p.lat}, ${p.lon})`)]).filter(([, x]) => x !== 'generic');
  check('rampa listesinin gerçek adları: 87 LC-39A, 4 LC-39B, 80 SLC-40, 29 SLC-41; öbürleri genel', got.sort((a, b) => a[0] - b[0]).join(' ') === '4,LC-39B 29,SLC-41 80,SLC-40 87,LC-39A', got.join(' '));
  check('site seçilmemişken roketin kendi rampası da tanınır', ['F9', 'FH', 'VULCAN'].map((r) => PM.padKey(homeSite(r).name)).join() === 'SLC-40,LC-39A,SLC-41');
  const A = PM.padLayout('LC-39A'), B = PM.padLayout('LC-39B'), Bml = PM.padLayout('LC-39B', { ml: true });
  const fss = A.find((p) => p.type === 'lattice'), lm = A.find((p) => p.type === 'mast' && p.y0), tr = A.find((p) => p.type === 'trench'), wt = A.find((p) => p.type === 'water');
  check('LC-39A: FSS 75 m, yıldırım direğiyle 106 m; hendek 137 × 17,7 m; su kulesi 88 m [NASA KSC]', Math.abs(fss.h - 75.3) < 0.2 && Math.abs(lm.y0 + lm.h - 105.8) < 0.2 && Math.abs(tr.len - 137.2) < 0.2 && Math.abs(tr.w - 17.7) < 0.1 && Math.abs(wt.h - 88.4) < 0.2,
    `FSS ${fss.h.toFixed(1)} m, direk tepesi ${(lm.y0 + lm.h).toFixed(1)} m, hendek ${tr.len.toFixed(1)} × ${tr.w.toFixed(1)} m, su kulesi ${wt.h.toFixed(1)} m`);
  const m3 = B.filter((p) => p.type === 'mast'), w3 = B.filter((p) => p.type === 'wire');
  check('LC-39B: üç 183 m yıldırım kulesi ve aralarında üç katener tel; Mobile Launcher varken hendek çizilmez', m3.length === 3 && m3.every((m) => Math.abs(m.h - 182.9) < 0.2) && w3.length === 3 && B.some((p) => p.type === 'trench') && !Bml.some((p) => p.type === 'trench'));
  const all = ['LC-39A', 'LC-39B', 'SLC-40', 'SLC-41', 'generic'].map((key) => [key, PM.padLayout(key)]);
  const fin = all.every(([, L]) => L.every((p) => Object.values(p).flat(2).every((v) => typeof v !== 'number' || Number.isFinite(v))));
  const clear = all.every(([, L]) => L.filter((p) => p.type === 'lattice' || p.type === 'mast' || p.type === 'water' || p.type === 'box').every((p) => Math.hypot(p.x, p.z) - (p.w || 0) / 2 > 12));   // roketten (orijin) uzakta
  const vif = PM.padLayout('SLC-41').find((p) => p.type === 'box');
  check('her rampada sayılar sonlu, yapılar roket ekseninden > 12 m; SLC-41 VIF 89 m, rampanın 550 m güneyinde', fin && clear && Math.abs(vif.h - 89) < 0.1 && vif.z === 550);
  const G = PM.padLayout('generic');
  check('ölçüsü bilinmeyen rampada (Baikonur, Plesetsk, Vandenberg …) kule ya da direk uydurulmaz: yalnız rampa zemini ve hendek (yapılar OSM\'den)',
    G.every((p) => p.type === 'octagon' || p.type === 'trench') && G.some((p) => p.type === 'octagon'), G.map((p) => p.type).join());
  let built = true, why = '';
  for (const [key] of all) { try { const r = PM.buildPad(THREE, mergeGeometries, key); if (!r.parts.length || r.parts.some((o) => !o.geometry)) { built = false; why += key + ' '; } } catch (e) { built = false; why += `${key}: ${e.message} `; } }
  check('her rampa three.js ile kurulur (birleştirilmiş kafes, tel, su kulesi)', built, why);
}
// açık veri 3B binalar (kalkis3b/bina.js, kalkis3b/mvt.js): gerçek bir OpenFreeMap karosu (LC-39B, z14 4522/6831; test/fixtures)
{
  const site = { lat: 28.62711, lon: -80.62102 }, tile = { x: 4522, y: 6831, z: 14 };
  const L = decodeTile(new Uint8Array(fs.readFileSync(new URL('./fixtures/osm_14_4522_6831.pbf', import.meta.url))));
  const B = L.building, polys = OB.polygonsFromLayer(B, tile, site);
  check('MVT çözücü: OpenMapTiles katmanları ve bina özellikleri (render_height, render_min_height)', B && B.extent === 4096 && B.features.length === 12 && 'water' in L && B.features.every((f) => Number.isFinite(f.props.render_height)), Object.keys(L).join(', '));
  const tank = polys.find((p) => p.minH >= 80 && p.h >= 88), tall = Math.max(...polys.map((p) => p.h));
  check('OSM binaları rampa çerçevesinde: yükseltilmiş su kulesi tankı (80–88 m) ve 147 m yapı rampanın ~150 m çevresinde; 2,5 m altı atılır',
    !!tank && tank.d < 250 && tall === 147 && polys.every((p) => p.h >= OB.MIN_H && p.outer.length >= 3 && p.outer.every(([x, z]) => Number.isFinite(x) && Number.isFinite(z))),
    `${polys.length} çokgen, tank ${tank ? tank.d.toFixed(0) + ' m' : '—'}, en yüksek ${tall} m`);
  const sl = polys.filter(OB.isSlender), beams = OB.latticeBeams(sl[0]), top = Math.max(...beams.flat().map((q) => q[1]));
  check('narin yapılar (LC-39B\'nin üç 147 m yıldırım kulesi; delikli üçgen) kafes kule olarak çizilir; su kulesinin 3 m\'lik ayakları dolu kalır; kule tepeye daralır',
    sl.length === 3 && sl.every((p) => p.h === 147) && !polys.some((p) => p.h === 85 && OB.isSlender(p)) && Math.abs(top - 147) < 1e-9 && beams.length > 30, `${sl.length} kule, ${beams.length} kiriş`);
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  check('halka yönü: MVT dış halkası (y aşağı, saat yönü) pozitif alan, delik negatif', OB.ringArea(sq) > 0 && OB.ringArea([...sq].reverse()) < 0);
  const T = OB.tilesAround(site.lat, site.lon), m = 2 * Math.PI * 6378137 * Math.cos(site.lat * Math.PI / 180) / 2 ** 14;
  check(`rampa çevresi karoları: ${OB.RADIUS_M / 1000} km yarıçapı kapsar, rampanın karosu ilk, yinelenen yok`, T[0].x === 4522 && T[0].y === 6831 && new Set(T.map((t) => t.x + '/' + t.y)).size === T.length && T.length * m * m > Math.PI * OB.RADIUS_M ** 2 * 0.9 && T.length < 90, `${T.length} karo × ${(m / 1000).toFixed(2)} km`);
  const O = new OB.OsmBuildings(THREE, new THREE.Group(), site, { fetchFn: () => Promise.reject(new Error('ağ yok')) });
  O.polys = polys; O.build();
  check('binalar tek birleştirilmiş geometri (duvar + çatı + yükseltilmiş taban), köşe renkli; rampa yakınında yapı sayısı', O.mesh && O.mesh.geometry.attributes.position.count > 100 && O.mesh.geometry.attributes.color && O.nearPad() >= 3 && O.credit().includes('OpenStreetMap'), `${O.mesh ? O.mesh.geometry.attributes.position.count : 0} köşe, rampa yakını ${O.nearPad()}`);
}
// doğal unsurlar (kalkis3b/doga.js): aynı karonun landcover ve water katmanları
{
  const site = { lat: 28.62711, lon: -80.62102 }, tile = { x: 4522, y: 6831, z: 14 };
  const L = decodeTile(new Uint8Array(fs.readFileSync(new URL('./fixtures/osm_14_4522_6831.pbf', import.meta.url))));
  const N = ON.naturePolygons(L, tile, site), cnt = (k) => N.filter((p) => p.kind === k).length;
  check('doğa çokgenleri: orman, çalılık, sulak alan, su (göl/gölet/nehir) gerçek karodan', cnt('wood') >= 4 && cnt('scrub') >= 6 && cnt('wetland') >= 50 && cnt('water') >= 30, `orman ${cnt('wood')}, çalı ${cnt('scrub')}, sulak ${cnt('wetland')}, su ${cnt('water')}`);
  const sq = { outer: [[0, 0], [10, 0], [10, 10], [0, 10]], holes: [[[3, 3], [6, 3], [6, 6], [3, 6]]] };
  check('çokgen içi: delik dışarıda', ON.inPolygon(1, 1, sq) && !ON.inPolygon(4, 4, sq) && !ON.inPolygon(11, 5, sq));
  const a = ON.scatter(N, 7), b = ON.scatter(N, 7), near = a.filter((q) => Math.hypot(q.x, q.z) < 1500).length, far = a.filter((q) => Math.hypot(q.x, q.z) > 3000).length;
  const inside = a.slice(0, 300).every((q) => N.some((p) => p.kind === q.kind && ON.inPolygon(q.x, q.z, p)));
  check('bitki yerleşimi belirlenimci (aynı tohum aynı sonuç), çokgenin içinde, rampanın 120 m\'si boş, uzaklıkla seyrelir', a.length > 200 && a.length === b.length && a.every((q, i) => q.x === b[i].x && q.z === b[i].z) && inside && a.every((q) => Math.hypot(q.x, q.z) >= 120) && a.every((q) => Math.hypot(q.x, q.z) <= ON.TREE_R) && (near === 0 || near >= far / 4),
    `${a.length} bitki (1,5 km içinde ${near}, 3 km dışında ${far})`);
  const NA = new ON.OsmNature(THREE, new THREE.Group(), site); NA.addTiles([{ t: tile, layers: L }]);
  NA.build({ heightAt: () => 0, groundAt: () => 0.25, sample: () => [0.2, 0.35, 0.15] });
  const ims = NA.group.children.filter((c) => c.isInstancedMesh), inst = ims.reduce((s2, m) => s2 + m.count, 0);
  check('doğa three.js ile kurulur: örneklenmiş ağaç/çalı ağları (renk uydu görüntüsünden), su yüzeyi (gölgelendirici)', ims.length >= 2 && inst === Math.min(NA.plants.length, inst) && inst > 200 && !!NA.water && NA.water.geometry.attributes.position.count > 100,
    `${ims.length} ağ, ${inst} örnek, su ${NA.water ? NA.water.geometry.attributes.position.count / 3 : 0} üçgen`);
  NA.dispose();
}
// NASA modelleri (kalkis3b/ksc.js): VAB gerçek yerinde ve OSM'deki aynı binayı gizler; Crawler, OSM Crawlerway şeritlerinin ortasında
{
  const site = { lat: 28.62711, lon: -80.62102 }, tile = { x: 4522, y: 6831, z: 14 };
  const L = decodeTile(new Uint8Array(fs.readFileSync(new URL('./fixtures/osm_14_4522_6831.pbf', import.meta.url))));
  const v = KS.vabPlacement(site), d = Math.hypot(v.x, v.z), az = Math.atan2(v.x, -v.z) * 180 / Math.PI;
  check('VAB LC-39B\'nin ~5,4 km güneybatısında; 12 km dışındaki rampalarda yok; gizleme dikdörtgeni yalnız kendi çevresini kapsar',
    d > 5200 && d < 5600 && az < -140 && az > -160 && KS.vabPlacement({ lat: 34.632, lon: -120.611 }) === null && KS.inRect(v.x, v.z, v.rect) && KS.inRect(v.x + 80 * v.rect.u[0], v.z + 80 * v.rect.u[1], v.rect) && !KS.inRect(v.x + 100 * v.rect.u[0], v.z + 100 * v.rect.u[1], v.rect) && !KS.inRect(0, 0, v.rect),
    `${d.toFixed(0)} m, kerteriz ${az.toFixed(0)}°`);
  const lines = KS.namedLines(L.transportation_name, tile, site), park = KS.crawlerPark(lines, 900);
  check('Crawlerway (iki paletli şerit) karodan okunur; Crawler rampadan 900 m\'de iki şeridin ortasında, yol yönünde (kuzey–güney)',
    lines.length === 2 && park && Math.abs(Math.hypot(park.x, park.z) - 900) < 30 && park.x > 0 && park.x < 28 && Math.abs(Math.abs(park.rotY) - Math.PI / 2) < 0.05 && KS.crawlerPark([], 900) === null,
    park ? `(${park.x.toFixed(0)}, ${park.z.toFixed(0)}) m, yön ${(park.rotY * 180 / Math.PI).toFixed(0)}°` : 'yok');
  const O = new OB.OsmBuildings(THREE, new THREE.Group(), site, { fetchFn: () => Promise.reject(new Error('ağ yok')) });
  O.polys = OB.polygonsFromLayer(L.building, tile, site); O.build(); const n0 = O.mesh.geometry.attributes.position.count;
  const t = O.polys.find((p) => p.h === 147); O.exclude.push({ c: t.c, u: [1, 0], v: [0, 1], hu: 1, hv: 1 }); O.recolor(() => null);
  check('gizleme dikdörtgenindeki OSM binası çizilmez (yerine resmî model)', O.mesh.geometry.attributes.position.count < n0, `${n0} → ${O.mesh.geometry.attributes.position.count} köşe`);
  const glbOk = ['vab', 'crawler'].every((k) => { const b = fs.readFileSync(new URL(`../models/ksc/${k}.glb`, import.meta.url)); return b.toString('ascii', 0, 4) === 'glTF' && b.length < 400e3; });
  check('NASA modelleri (models/ksc/vab.glb, crawler.glb) GLB ve küçük (< 400 kB)', glbOk);
}
// ---------------------------------------------------------------- OSM iş parçacığında (kalkis3b/osmwork.js): saf işlevler ana iş parçacığındakiyle aynı sonucu verir
{
  const site = { lat: 28.62711, lon: -80.62102 }, buf = fs.readFileSync(new URL('./fixtures/osm_14_4522_6831.pbf', import.meta.url));
  const fake = async (u) => (/planet$/.test(u) ? { ok: true, json: async () => ({ tiles: ['https://t/{z}/{x}/{y}.pbf'] }) } : /\/14\/4522\/6831\.pbf$/.test(u) ? { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) } : { ok: false });
  const r = await OB.fetchOsm(site, fake), L = decodeTile(new Uint8Array(buf)), ref = OB.polygonsFromLayer(L.building, { x: 4522, y: 6831, z: 14 }, site);
  check('fetchOsm: karoyu indirip çözer; binalar polygonsFromLayer ile aynı; doğa ve Crawlerway katmanları taşınır', r.polys.length === ref.length && JSON.stringify(r.polys) === JSON.stringify(ref) && r.tiles.length === 1 && !!r.tiles[0].layers.transportation_name && !!r.tiles[0].layers.landcover);
  const n = ref.length, y0s = new Float32Array(n).map((_, i) => (i % 7) * 0.5), rgbs = new Float32Array(3 * n).fill(NaN); rgbs.set([0.2, 0.4, 0.6], 0);
  const O = new OB.OsmBuildings(THREE, new THREE.Group(), site, { fetchFn: fake }); O.polys = ref; O.groundAt = (x, z) => 0;
  const a = OB.buildingArrays(THREE, ref, { y0s, rgbs }), b = OB.buildingArrays(THREE, ref, { y0s, rgbs });
  check('buildingArrays: yazılı diziler (Float32Array), belirlenimci; zemin yüksekliği ve renk çokgen başına dışarıdan', a.pos instanceof Float32Array && a.pos.length > 1000 && a.pos.length === a.col.length && a.pos.length === a.fac.length && a.pos.every((v, i) => v === b.pos[i]) && a.col[0] !== OB.buildingArrays(THREE, ref, { y0s }).col[0]);
  const N = ON.naturePolygons(L, { x: 4522, y: 6831, z: 14 }, site), plants = ON.scatter(N, 7), pk = ON.packPlants(plants), up = ON.unpackPlants(pk);
  let nT = 0, nB = 0; const keep = plants.filter((q) => !(q.kind === 'wood' ? nT++ >= ON.MAX_TREES : nB++ >= ON.MAX_BUSHES));
  check('bitkiler paketlenip aktarılır: aynı sınırlar aynı sırayla, tür ve koni bilgisi korunur, konumlar Float32 yuvarlamasıyla aynı', up.length === keep.length && up.every((q, i) => q.kind === keep[i].kind && q.cone === keep[i].cone && Math.abs(q.x - keep[i].x) < 1e-3 && Math.abs(q.z - keep[i].z) < 1e-3));
  const src = fs.readFileSync(new URL('../js/kalkis3b/bina.js', import.meta.url), 'utf8'), wk = fs.readFileSync(new URL('../js/kalkis3b/osmwork.js', import.meta.url), 'utf8'), av = viewSrc();
  check('iş parçacığı sözleşmesi: yükleme ve geometri kalkis3b/osmwork.js\'te; özel fetchFn ya da iş parçacığı yoksa ana iş parçacığında; iş parçacığı çökerse geometri burada; doğa hazır veriyle',
    /fetchOsm\(d\.site/.test(wk) && /buildingArrays\(THREE, o\.polys/.test(wk) && /packPlants\(scatter\(np, 7\)\)/.test(wk) && /this\.customFetch \? null : await osmJob/.test(src)
    && /this\.setMesh\(a && a\.pos \? a : buildingArrays/.test(src) && /if \(A\.osm\.nature\) A\.nature\.setData\(A\.osm\.nature\); else A\.nature\.addTiles/.test(av));
}
// ---------------------------------------------------------------- paftalar birlikte iner (eskiden seviye seviye sıralıydı)
{
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const lim = P.limiter(3); let act = 0, peak = 0; const order = [];
  await Promise.all([...Array(10)].map((_, i) => lim(async () => { act++; peak = Math.max(peak, act); order.push(i); await sleep(5); act--; })));
  check('sınırlı kuyruk: aynı anda en çok 3 iş, giriş sırasıyla başlar', peak === 3 && order.join() === '0,1,2,3,4,5,6,7,8,9');
  // load(): her kaynakta en kaba seviye önce (kaynak denetimi), sonra kalan seviyeler BİRLİKTE başlar; kaynaklar (imageryPlan) birbirini beklemez
  const run = async (site, failUsgs) => {
    const ev = [], applied = []; let t = 0;
    const fake = { site, rects: P.LEVELS.map((z) => ({ z })), ctl: { signal: { aborted: false } }, loadDem: async () => {}, applyLevel: (prov, k) => applied.push(prov.name + ':' + P.LEVELS[k]),
      loadLevel: async (prov, r) => { const k = P.LEVELS.indexOf(r.z); ev.push(['s', prov.name, k, t]); await sleep(10); t++; ev.push(['e', prov.name, k, t]); return prov.name === 'usgs' && failUsgs ? null : {}; } };
    await P.PadGround.prototype.load.call(fake);
    return { ev, applied };
  };
  const a = await run({ lat: 45.92, lon: 63.34 }), starts = a.ev.filter((e) => e[0] === 's'), coarse = P.LEVELS.length - 1;     // Baykonur: ABD dışı
  const restStart = starts.slice(1), firstEnd = a.ev.findIndex((e) => e[0] === 'e');
  check(`ABD dışı: yalnız EOX; önce en kaba (z${P.LEVELS[coarse]}) tek başına, sonra kalan ${restStart.length} seviye birlikte başlar; z ≤ 15 seviyelerin hepsi eklenir`,
    starts[0][2] === coarse && firstEnd === 1 && restStart.every((e) => a.ev.indexOf(e) < a.ev.findIndex((x, i) => i > 1 && x[0] === 'e'))
    && a.applied.every((x) => x.startsWith('eox:')) && a.applied.length === P.LEVELS.filter((z) => z <= 15).length && a.applied[0] === 'eox:' + P.LEVELS[coarse]);
  const b = await run({ lat: 28.627, lon: -80.621 });                                                                                  // LC-39B
  const us = (x) => x.split(':')[0], zs = (n) => b.applied.filter((x) => us(x) === n).map((x) => +x.split(':')[1]).sort((p, q) => p - q);
  check('ABD rampası: kaba seviyeler (z ≤ 13) EOX, yakın plan (z14, z16) USGS; iki kaynak birlikte iner, aynı seviyeye iki kaynak yazmaz',
    zs('eox').join() === P.LEVELS.filter((z) => z <= 13).sort((p, q) => p - q).join() && zs('usgs').join() === '14,16'
    && b.ev.findIndex((e) => e[0] === 's' && e[1] === 'usgs') < b.ev.findIndex((e) => e[0] === 'e'));
  const c = await run({ lat: 28.627, lon: -80.621 }, true);
  check('USGS en kaba seviyesi (z14) gelmezse öbür USGS seviyesi denenmez; EOX seviyeleri yine eklenir',
    c.ev.filter((e) => e[0] === 's' && e[1] === 'usgs').length === 1 && c.applied.every((x) => x.startsWith('eox:')) && c.applied.length === P.LEVELS.filter((z) => z <= 13).length);
  check('ABD kapsamı: KSC, Vandenberg, Kodiak, Wallops içinde; Baykonur, Kourou, Tanegashima, Mahia dışında',
    P.inUsgs(28.6, -80.6) && P.inUsgs(34.7, -120.6) && P.inUsgs(57.4, -152.3) && P.inUsgs(37.8, -75.5)
    && !P.inUsgs(45.9, 63.3) && !P.inUsgs(5.2, -52.8) && !P.inUsgs(30.4, 131.0) && !P.inUsgs(-39.3, 177.9));
  const px = new Uint8ClampedArray([0, 0, 0, 255, 10, 8, 5, 255, 60, 80, 40, 255, 200, 200, 200, 255]);
  const okPx = P.blackToAlpha(px);
  check('USGS verisiz (siyah) pikselleri saydam olur, verili pikseller kalır; tümü siyah karo sayılmaz',
    okPx && px[3] === 0 && px[7] === 0 && px[11] === 255 && px[15] === 255 && !P.blackToAlpha(new Uint8ClampedArray(4 * 100)));
  check('görüntü kaynakları açık lisanslı: Esri yok; EOX 2016 katmanı (CC BY 4.0), USGS kamu malı; atıflar ekranda',
    !/arcgisonline|esri/i.test(JSON.stringify(P.CREDITS) + P.EOX.url(1, 0, 0) + P.USGS.url(1, 0, 0)) && /s2cloudless_3857/.test(P.EOX.url(1, 0, 0)) && /CC BY 4\.0/.test(P.CREDITS.eox)
    && /nationalmap\.gov\/arcgis\/rest\/services\/USGSImageryOnly/.test(P.USGS.url(16, 1, 2)) && /kamu malı/.test(P.CREDITS.usgs));
}
{
  const src = fs.readFileSync(new URL('../js/kalkis3b/zemin.js', import.meta.url), 'utf8'), wk = fs.readFileSync(new URL('../js/kalkis3b/zeminwork.js', import.meta.url), 'utf8');
  check('paftalar iş parçacığında (kalkis3b/zeminwork.js) indirilip birleştirilir; ana iş parçacığı yalnız dokuyu kurar; iş parçacığı yoksa aynı işlevlerle (composeLevel, demGrid) ana iş parçacığında',
    /import \{ composeLevel, demGrid, limiter \} from '\.\/zemin\.js'/.test(wk) && /postMessage\(\{ id: d\.id, got, pix \}, \[pix\.buffer\]\)/.test(wk) && /postMessage\(\{ id: d\.id, grid \}, \[grid\.buffer\]\)/.test(wk)
    && /const w = await tileJob\(\{ cmd: 'level'/.test(src) && /await composeLevel\(g, n,/.test(src) && /new T\.DataTexture\(w\.pix, W, W, T\.RGBAFormat\); t\.flipY = true; t\.magFilter = T\.LinearFilter;/.test(src)
    && /await demGrid\(z, r, HEIGHT_N, this\.ctl\.signal, this\.slotDem\)/.test(src) && /tileJob\.bildir\(\{ cmd: 'abort', owner: this\.owner \}\)/.test(src) && /if \(cv\.data\) \{/.test(src));
}
// ağ hatasından sonra zemin ve binalar yeniden istenir (israr.js); gelen seviye yeniden inmez, bırakılan zemin istemez
{
  const site = { lat: 45.92, lon: 63.34 }, bekle = [], dinle = []; globalThis.window = { addEventListener: (t, f) => dinle.push(f), removeEventListener: (t, f) => { const i = dinle.indexOf(f); if (i >= 0) dinle.splice(i, 1); } };
  const online = async () => { for (const f of [...dinle]) f(); await new Promise((r) => setTimeout(r, 20)); };
  let acik = false, demAcik = false; const Z = new P.PadGround(THREE, new THREE.Group(), site, { onProgress: (G, yeni) => { if (G.done) bekle.push(!!yeni); } }), ist = [];
  Z.loadLevel = async (prov, r) => { ist.push(r.z); return acik ? { image: {}, dispose() {} } : null; }; Z.demLevel = async () => (demAcik ? { z: 0, r: { x0: 0, y0: 0 }, W: 2, grid: new Float32Array(4) } : null);
  await Z.getir(); const a = [Z.done, Z.ready, ist.length]; acik = true; await online(); const b = [Z.ready, Z.hasDem, ist.length], kac = ist.length; demAcik = true; await online(); const c = [Z.hasDem, ist.length === kac]; await online();
  check('zemin: bağlantı gelince yeniden istenir; yalnız eksik iner, tamamlanınca istek biter', a.join() === 'true,false,1' && b[0] && !b[1] && b[2] > 2 && c[0] && c[1] && dinle.length === 0 && bekle.join() === 'false,true,true', JSON.stringify([a, b, c, bekle]));
  acik = false; const Y = new P.PadGround(THREE, new THREE.Group(), site); let n = 0; Y.loadLevel = async () => { n++; return null; }; Y.demLevel = async () => null; await Y.getir(); Y.dispose(); await online();
  check('zemin: bırakılınca yeniden istenmez', n === 1 && dinle.length === 0, `${n}`);
  let d = 0, geldi = 0; const O = new OB.OsmBuildings(THREE, new THREE.Group(), site, { onReady: () => geldi++, fetchFn: async () => { d++; throw new Error('ağ yok'); } });
  await O.getir(); const ilk = [O.status, d]; O.fetch = async (u) => { d++; return { ok: true, json: async () => ({ tiles: ['x/{z}/{x}/{y}'] }), arrayBuffer: async () => new ArrayBuffer(0) }; }; await online();
  check('binalar: bağlantı gelince yeniden istenir', ilk.join() === 'error,1' && O.ready && geldi === 1 && dinle.length === 0, JSON.stringify([ilk, O.status, geldi, dinle.length]));
  const K = ['gozlem', 'kalkis', 'yukle'].map((f) => fs.readFileSync(new URL(`../js/kalkis3b/${f}.js`, import.meta.url), 'utf8')).join('\n');
  check('gözlemci, kalkış ve ön yükleme ısrarlı yolu kullanır', (K.match(/\.getir\(\)/g) || []).length === 6 && !/(ground|osm|Z)\.load\(\)/.test(K)); delete globalThis.window;
}
{ // pafta önbelleği sınırlı (Cache API'nin Map ile taklidi; keys ekleme sırasında)
  const m = (n) => { const S = new Map([...Array(n)].map((_, i) => ['u' + i, 1])); return { S, keys: async () => [...S.keys()], delete: async (k) => S.delete(k) }; };
  const { kirp } = await import('../js/karobellek.js'), a = m(3000), b = m(3700); await kirp(a, 3000, 2000); await kirp(b, 3000, 2000);
  check('pafta önbelleği: sınırın altında dokunulmaz, aşınca en eskiler silinir', a.S.size === 3000 && b.S.size === 2000 && !b.S.has('u0') && b.S.has('u3699'), `3700 → ${b.S.size}`);
}
console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
