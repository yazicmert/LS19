// Ortak parçalar (Node 20+): cd web && node test/test_cizgi.js
//  1) temel3b/cizgi.js: noktalar kaydırılıp kameradan yazılır, yalnız dolu bölüm ekran kartına yollanır, tampon taşmaz
//  2) iscisoru.js yedekliIsci: yanıtlar numarasına gider; iş parçacığı kurulamazsa ya da çökerse iş null ile çağırana döner
//  3) karobellek.js: önbellekteki karo ağa gitmez, sunucu hatası kodunu taşır, önbellek yoksa da iner
//  4) film kamerası (cinema.js pose): denetim adımları arasında da ilerler, duraklayınca durur
//  5) bellek: film kapanınca ara hedefler küçülür (scene.js resize, etki3b/film.js setSize)
import fs from 'node:fs';
import { register } from 'node:module';
import { sceneSrc } from './scenesrc.js';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three');
const { cizgiYap, cizgiYaz, cizgiDolu } = await import('../js/temel3b/cizgi.js');
const { yedekliIsci } = await import('../js/iscisoru.js');
const { karoBellek } = await import('../js/karobellek.js');
const { Cinema } = await import('../js/cinema.js');

let fail = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek ? ' — ' + ek : ''}`); if (!ok) fail++; };
const rd = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
{
  const kok = new THREE.Group(), l = cizgiYap(kok, 4, 0x112233, { opak: 0.5, gorunur: false }), a = l.geometry.attributes.position;
  check('yeni çizgi boştur, gizli başlayabilir, saydamlığı malzemededir', kok.children[0] === l && l.geometry.drawRange.count === 0 && !l.visible && l.material.transparent && l.material.opacity === 0.5 && !l.frustumCulled);
  const v0 = a.version; cizgiYaz(l, [[1, 2, 3], [4, 5, 6]], [10, 20, 30], [1, 1, 1]);
  check('noktalar kaydırılıp kameradan yazılır', [...a.array.slice(0, 6)].join() === '10,21,32,13,24,35');
  check('yalnız dolu bölüm yollanır', l.geometry.drawRange.count === 2 && a.version === v0 + 1 && a.updateRanges.length === 1 && a.updateRanges[0].start === 0 && a.updateRanges[0].count === 6);
  cizgiYaz(l, Array.from({ length: 9 }, (_, i) => [i, 0, 0])); check('tampondan uzun yol taşmaz', l.geometry.drawRange.count === 4 && a.updateRanges.length === 1);
  const B = 1.5e8 + 0.25; cizgiYaz(l, [[B, 0, 0]], undefined, [1.5e8, 0, 0]); check('uzaktaki nokta çift duyarlıkla çıkarılır (Güneş uzaklığında 250 m kaybolmaz)', a.array[0] === 0.25);
  cizgiDolu(l, 3); check('elle doldurulan tampon da aynı yolla yollanır', l.geometry.drawRange.count === 3 && a.updateRanges[0].count === 9);
  const kalan = fs.readdirSync(new URL('../js/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js') && !['temel3b/cizgi.js', 'kalkis3b/rampa.js'].includes(f) && /new THREE\.Line\(/.test(rd('../js/' + f)));
  check('sahnedeki çizgiler yalnız temel3b/cizgi.js\'te kurulur', kalan.length === 0, kalan.join());
}
{
  let kur = 0; const yol = [], W = { postMessage: (m) => yol.push(m) }, is = yedekliIsci(() => { kur++; return W; });
  is.bildir({ cmd: 'abort' }); check('iş gelmeden iş parçacığı kurulmaz', kur === 0 && !yol.length);
  const a = is({ k: 1 }), b = is({ k: 2 }); W.onmessage({ data: { id: yol[1].id, v: 'b' } }); W.onmessage({ data: { id: yol[0].id, v: 'a' } });
  check('yanıtlar kendi işine gider; tek iş parçacığı', (await a).v === 'a' && (await b).v === 'b' && kur === 1);
  const c = is({ k: 3 }); W.onerror(); check('çökünce bekleyen ve sonraki işler çağırana kalır', (await c) === null && (await is({ k: 4 })) === null && yol.length === 3);
  check('kurulamayan iş parçacığı sayfayı bozmaz', (await yedekliIsci(() => { throw new Error('yok'); })({})) === null && (await yedekliIsci(() => false)({})) === null);
}
{
  const S = new Map(), eskiF = globalThis.fetch, eskiC = globalThis.caches; let ag = 0;
  globalThis.fetch = async (u) => { ag++; return u === 'yok' ? new Response('', { status: 404 }) : new Response(u); };
  globalThis.caches = { open: async () => ({ match: async (u) => S.get(u) && S.get(u).clone(), put: async (u, r) => { S.set(u, r); }, keys: async () => [...S.keys()], delete: async (u) => S.delete(u) }) };
  const al = karoBellek({ ad: 'x', enCok: 10, kalan: 5, her: 4 }), m1 = await (await al('a')).text(), m2 = await (await al('a')).text();
  check('önbellekteki karo ağa gitmez', m1 === 'a' && m2 === 'a' && ag === 1);
  check('sunucu hatası yanıt kodunu taşır', await al('yok').then(() => false, (e) => e.status === 404));
  delete globalThis.caches; check('önbellek yoksa karo yine iner', (await (await karoBellek({ ad: 'y', enCok: 10, kalan: 5, her: 4 })('b')).text()) === 'b');
  globalThis.fetch = eskiF; if (eskiC) globalThis.caches = eskiC;
}
{
  let T = 1000; const eski = performance.now; performance.now = () => T;
  const c = Object.create(Cinema.prototype), x = { t: 0, r: [7000, 0, 0], v: [0, 7.5, 0] }, bilgi = { central: 'E', vehPos: [7000, 0, 0], rm: [384400, 0, 0] };
  Object.assign(c, { state: 'run', paused: false, askida: false, shotT: 2, wall: 5, lastStep: 1000, lastPose: 1000, q: new THREE.Quaternion(), durOf: () => 10, alt: () => 600, satAt: () => null,
    shot: { rig: { type: 'ots', dist: [10, 40], side: 2, lift: 1, aim: 1, fov: 40 } } });
  const goz = () => { try { return c.pose(x, bilgi, { attQ: null }).eye; } catch (e) { return String(e); } }, p0 = goz(); T = 1016; const p1 = goz(); c.paused = true; const p2 = goz();
  c.paused = false; c.lastStep = 1016; c.shotT += 0.016; const p3 = goz(); performance.now = eski;
  const d = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  check('film kamerası denetim adımları arasında ilerler, adım gelince sıçramaz, duraklayınca durur', Array.isArray(p0) && d(p0, p1) > 1e-6 && d(p2, p0) < 1e-12 && d(p3, p1) < 1e-9, Array.isArray(p0) ? '' : p0);
}
{
  const sc = sceneSrc(), post = rd('../js/etki3b/film.js');
  check('film kapanınca ara hedefler küçülür, açılınca tam boya döner', /this\.post\.setSize\(\.\.\.\(this\.cine\.on \? \[w, h\] : \[1, 1\]\)\)/.test(sc) && /this\.cine\.on = on;[\s\S]{0,700}?this\.resize\(/.test(sc) && /this\.composer\.setSize\(W, H\)/.test(post));
}
console.log(fail ? `\n${fail} HATA` : '\nTüm çizgi ve ortak parça testleri geçti'); process.exit(fail ? 1 : 0);
