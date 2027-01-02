// 3B çizim katmanı: geçici ağ hatasından dönüş (dokular, modeller, arazi, mevsim, fizik iş parçacığı, uydu modelleri), bozuk karo, dış kaynaklı GLB, ekran yoğunluğu.
// Çalıştırma: node test/test_cizim.js
import fs from 'node:fs';
import { register } from 'node:module';
import { sahteSayfa } from './sahte_dom.js';
register('./importmap_loader.mjs', import.meta.url);
let fail = 0;
const check = (n, ok, d = '') => { if (!ok) fail++; console.log(`${ok ? '✓' : '✗ HATA'} ${n}${d ? ' — ' + d : ''}`); };
const an = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const hata = (f) => { try { f(); return null; } catch (e) { return e.message; } };
const hataA = async (f) => { try { await f(); return null; } catch (e) { return e.message; } };

// ---------------------------------------------------------------- 1) yeniden deneme
{
  const { israrla, ARALIK } = await import('../js/israr.js');
  const uyku = [], uyu = async (ms) => { uyku.push(ms); };
  let n = 0; const a = israrla(async () => { if (++n < 3) throw new Error('ağ'); return true; }, { uyu });
  check('israrla: hata ve false beklenip yeniden denenir, başarıda durur; aralık büyür', (await a.ilk) === false && (await a.son) === true && n === 3 && uyku.join() === ARALIK.slice(0, 2).join());
  let m = 0; const b = israrla(() => { m++; return false; }, { uyu });
  check('israrla: sonsuza dek denemez', (await b.son) === false && m === ARALIK.length + 1);
  let k = 0; const c = israrla(() => { k++; return true; }, { uyu });
  check('israrla: ilk denemede biterse beklemez', (await c.ilk) && (await c.son) && k === 1);
}

// ---------------------------------------------------------------- 2) fizik iş parçacığı
{
  const { FizikIsci } = await import('../js/fizikisci.js');
  const kurulan = [], sorun = [], ileti = [];
  const f = new FizikIsci({ ac: () => { const w = { gelen: [], postMessage(m) { this.gelen.push(m); }, terminate() { this.bitti = true; } }; kurulan.push(w); return w; }, ileti: (e) => ileti.push(e.data), sorun: (m) => sorun.push(m) });
  f.gorev({ startMs: 1 }); kurulan[0].onerror({});
  check('worker.js inmezse görev ekranı hatayı görür (sonsuza dek beklemez) ve iş parçacığı bırakılır', sorun.length === 1 && kurulan[0].bitti && !f.kuruldu && kurulan[0].gelen[0].cmd === 'init');
  f.gonder({ cmd: 'pause' }); f.gorev({ startMs: 2 });
  check('sonraki görev yeni iş parçacığını "init" ile kurar; ikinci görev "design" olur', kurulan.length === 2 && kurulan[1].gelen[0].cmd === 'init' && (f.gorev({ startMs: 3 }), kurulan[1].gelen[1].cmd === 'design'));
  kurulan[0].onmessage({ data: 'eski' }); kurulan[1].onmessage({ data: 'yeni' }); kurulan[1].onerror({ message: 'x' });
  check('eski iş parçacığının iletisi yok sayılır; çalışan iş parçacığı yakalanmamış hatada öldürülmez, hata bildirilir', ileti.join() === 'yeni' && !kurulan[1].bitti && f.kuruldu && sorun.at(-1) === 'x');
  const g = new FizikIsci({ ac: () => { const w = { postMessage() {}, terminate() {} }; kurulan.push(w); return w; }, ileti() {}, sorun: () => sorun.push('görevsiz') }); kurulan.at(-1).onerror({}); g.gorev({});
  check('görev gönderilmeden düşen iş parçacığı kullanıcıya hata göstermez, görevde yeniden kurulur', !sorun.includes('görevsiz') && g.kuruldu && kurulan.length === 4);
}

// sessiz ölüm: olay gelmez; kullanıcı görevi kurar ya da baştan başlatırken uzun süre susmuş iş parçacığı yenilenir
{
  const { FizikIsci } = await import('../js/fizikisci.js');
  const W = []; let t = 0;
  const f = new FizikIsci({ ac: () => { const w = { gelen: [], postMessage(m) { this.gelen.push(m); }, terminate() { this.bitti = true; } }; W.push(w); return w; }, ileti() {}, sorun() {}, saat: () => t });
  f.gorev({ startMs: 1, landing: 'opt' }); W[0].onmessage({ data: {} }); t = 5000; f.bastan({ landing: 'zem' });
  check('bildiren iş parçacığında Baştan başlat "restart" gönderir, yenisi açılmaz', W.length === 1 && W[0].gelen.at(-1).cmd === 'restart');
  t = 60000; f.bastan({ landing: 'zem' });
  check('sessiz iş parçacığında Baştan başlat görevi yenisinde, güncel güdümle kurar', W.length === 2 && W[0].bitti && W[1].gelen[0].cmd === 'init' && W[1].gelen[0].startMs === 1 && W[1].gelen[0].landing === 'zem');
  t = 90000; f.gorev({ startMs: 2 });
  check('henüz yüklenen iş parçacığı sessiz sayılmaz', W.length === 2);
  W[1].onmessage({ data: {} }); t = 120000; f.gorev({ startMs: 3 });
  check('sessiz iş parçacığından sonra Tasarla yenisini kurar', W.length === 3 && W[1].bitti && W[2].gelen[0].cmd === 'init' && W[2].gelen[0].startMs === 3);
  const src = (d) => fs.readFileSync(new URL('../js/' + d, import.meta.url), 'utf8');
  check('uçuşta düşen iş parçacığı durum satırında bildirilir', /if \(S\.designing\) designFailed\(m\); else ucusSorunu\(m\)/.test(src('appfizik.js')) && /S\.latest = \{ \.\.\.S\.latest, status: 'Uçuş hesabı hata verdi/.test(src('appfizik.js')));
  check('otopilot kutusu iş parçacığının durumunu gösterir (uçuş bitince yok sayılan tıklama geri alınır)', /on !== autoPilot \|\| chkAuto\.checked !== on/.test(src('appkumanda.js')));
}

// ---------------------------------------------------------------- 3) vektör karo
{
  const { geomRings, decodeTile } = await import('../js/kalkis3b/mvt.js');
  const t0 = performance.now(), e1 = hata(() => geomRings([9, 2, 2, 0x1fffffff * 8 + 2, 4, 4]));
  check('bozuk karo: kalan parametreden büyük komut sayısı hemen hata verir (sekme kilitlenmez)', /kesik/.test(e1 || '') && performance.now() - t0 < 200, e1);
  check('LineTo başlangıç noktası olmadan ve bilinmeyen komut hata verir', !!hata(() => geomRings([(1 << 3) | 2, 2, 2])) && !!hata(() => geomRings([(1 << 3) | 5, 2])));
  check('sağlam geometri: halka, ikinci halka göreli', JSON.stringify(geomRings([9, 6, 12, 18, 10, 12, 24, 44, 15, 9, 1, 2])) === '[[[3,6],[8,12],[20,34]],[[19,35]]]');
  check('kesik karo (uzunluk dosyayı aşıyor, varint yarım) hata verir', !!hata(() => decodeTile(new Uint8Array([0x1a, 0x7f, 1]))) && !!hata(() => decodeTile(new Uint8Array([0x80]))));
}

// ---------------------------------------------------------------- 4) kullanıcı modeli (GLB)
{
  const U = await import('../js/arac3b/kullanici.js'), THREE = await import('three');
  const glb = (j, bin = null) => {
    let s = JSON.stringify(j); while (s.length % 4) s += ' ';
    const J = Buffer.from(s), h = Buffer.alloc(20); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + J.length + (bin ? 8 + bin.length : 0), 8); h.writeUInt32LE(J.length, 12); h.writeUInt32LE(0x4e4f534a, 16);
    const p = [h, J]; if (bin) { const b = Buffer.alloc(8); b.writeUInt32LE(bin.length, 0); b.writeUInt32LE(0x004e4942, 4); p.push(b, bin); }
    const o = Buffer.concat(p); return o.buffer.slice(o.byteOffset, o.byteOffset + o.length);
  };
  const T = (ek = {}, dugum = {}) => ({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, ...dugum }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }], bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ byteLength: 36 }], ...ek });
  const bin = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
  const istek = [], gf = globalThis.fetch; globalThis.fetch = async (u) => { istek.push(String(u.url || u)); throw new Error('ağ kapalı'); };
  const iyi = await U.modelAl(glb(T(), bin), 'glb');
  check('kendi içinde tam GLB açılır', iyi.ucgen === 1);
  const d1 = await hataA(() => U.modelAl(glb(T({ buffers: [{ byteLength: 36, uri: 'https://izleme.example/t.bin' }] })), 'glb')), d2 = await hataA(() => U.modelAl(glb(T({ images: [{ uri: '//izleme.example/t.png' }], textures: [{ source: 0 }] }), bin), 'glb'));
  const duz = new TextEncoder().encode(JSON.stringify(T({ buffers: [{ byteLength: 36, uri: 'http://10.0.0.1/a' }] }))).buffer, d3 = await hataA(() => U.modelAl(duz, 'glb'));
  check('dış adresli tampon ya da doku (GLB ve düz glTF) çözülmeden reddedilir, ağa istek çıkmaz', d1 === 'dis-kaynak' && d2 === 'dis-kaynak' && d3 === 'dis-kaynak' && istek.length === 0, JSON.stringify([d1, d2, d3, istek]));
  const cok = T({ accessors: [...T().accessors, { count: 2e6, componentType: 5126, type: 'VEC3' }], extensionsUsed: ['EXT_mesh_gpu_instancing'] }, { extensions: { EXT_mesh_gpu_instancing: { attributes: { TRANSLATION: 1 } } } });
  check('örneklenmiş ağ ve dev erişimci: 1,5 milyon üçgen sınırı bellek ayrılmadan uygulanır', (await hataA(() => U.modelAl(glb(cok, bin), 'glb'))) === 'ucgen' && (await hataA(() => U.modelAl(glb(T({ accessors: [{ ...T().accessors[0], count: 1e9 }] }), bin), 'glb'))) === 'ucgen');
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 50); check('ucgenSay örneklenmiş ağın her kopyasını sayar', U.ucgenSay(im) === 600);
  check('yüzeysiz model: bos', (await hataA(() => U.modelAl(glb({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }] }), 'glb'))) === 'bos');
  globalThis.fetch = gf;
}

// ---------------------------------------------------------------- 5) uydu modelleri
{
  const THREE = await import('three'), { SatModels } = await import('../js/uydu3b/yakin.js'), { MODELS } = await import('../js/uydu3b/tur.js'); (await import('../js/model3b/yukle.js')).AYAR.aralik = []; globalThis.location ??= { search: '' };      // tek deneme = tek istek
  const gf = globalThis.fetch; let istek = 0; globalThis.fetch = async () => { istek++; throw new TypeError('Failed to fetch'); };
  const s = new SatModels(new THREE.Scene()), key = Object.keys(MODELS)[0], ev = []; s.onLoad = (e, k) => ev.push(k); s.setEntries([{ uid: 'e1', key, name: 'X' }]);
  const tara = async (d) => { s.lastScan = -1e9; s.update(0, [0, 0, 0], () => [0, 0, d]); await an(5); };
  await tara(0.01); await tara(0.01); await tara(0.01);
  check('model inmezse yakında kalırken bekleme süresince yeniden istenmez', istek === 1 && ev.join() === 'start,error', `${istek} ${ev}`);
  s.hata.get(key).t = 0; await tara(0.01);
  check('bekleme dolunca yeniden denenir; ileti yinelenmez', istek === 2 && ev.join() === 'start,error', ev.join());
  await tara(1e6); await tara(0.01);
  check('uzaklaşıp yeniden yaklaşınca hemen yeniden denenir', istek === 3);
  s.hata.get(key).t = 0; (await import('../js/temel3b/model.js')).modelci.ac = async () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); globalThis.fetch = async () => new Response(new Uint8Array([1, 2, 3])); await tara(0.01); await an(10);
  check('ağ dönünce model çizilir ve hata kaydı silinir', s.active('e1') && !s.hata.size);
  const gn = performance.now; let ileri = 0; performance.now = () => gn.call(performance) + ileri; s.hideAll(); const once = s.cache.size; ileri = 61e3; s.hideAll(); performance.now = gn;
  check('uydular bir dakika çizilmezse model şablonları bellekten atılır', once === 1 && s.cache.size === 0);
  globalThis.fetch = gf;
}

// ---------------------------------------------------------------- 6) sahne: dokular, modeller, arazi, mevsim, ekran yoğunluğu
{
  sahteSayfa({ search: '' });
  const THREE = await import('three'), { World } = await import('../js/scene.js'), { Arac } = await import('../js/arac3b/index.js'), P = World.prototype;
  const doku = (id) => ({ id, userData: { size: [8, 4] }, dispose() { this.atildi = true; } });
  const mat = { map: null, color: new THREE.Color(), needsUpdate: false };
  const w = Object.assign(Object.create(P), { stars: { material: mat }, scene: { traverse(f) { f({ material: mat }); } }, texKat: {},
    earthU: Object.fromEntries(['dayMap', 'nightMap', 'cloudMap', 'specMap', 'normalMap'].map((k) => [k, { value: { isDataTexture: true } }])), moonU: { colorMap: { value: { isDataTexture: true } }, normalMap: { value: {} }, heightMap: { value: {} }, hSize: { value: new THREE.Vector2() }, useHeight: { value: 0 } } });
  w.starLight(0.55); const kara = mat.color.r;
  const tam = doku('yıldız'); w.applyUpgrade({ stars: tam }, 2); w.starLight(0.55);
  check('yıldız dokusu ilk yüklemede inmese de sonradan yerine konur; doku yokken gökyüzü siyah, gelince parlak', kara === 0 && mat.map === tam && mat.needsUpdate && mat.color.r === 0.55);
  const gec = doku('küçük'); w.applyUpgrade({ stars: gec }, 1);
  check('tam dokudan sonra gelen küçük doku uygulanmaz ve GPU\'dan atılır', mat.map === tam && gec.atildi && !tam.atildi);
  w.texKat = { mcol: 2 }; check('eksikDoku: istenen kata ulaşmamış dokular; tam doku gelmediyse küçüğü yine istenir', w.eksikDoku(['mcol', 'mnorm', 'mh'], 1).map((s) => s.key).join() === 'mnorm,mh');
  // modeller: biri inmezse yalnız o yeniden istenir ve yerine geçer
  const m = new Arac(new THREE.Scene()); m.kur();
  const parca = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())); return g; }, istenen = [];
  let ag = false; m.indir = async (k) => { istenen.push(k.join('+')); return Object.fromEntries(k.filter((x) => ag || x === 'stage').map((x) => [x, parca()])); };
  await m.modelleriBaslat(); const yuva = (g) => g.children.find((c) => c.userData.modelSlot), cizim = yuva(m.yorungeSablonu);
  ag = true; const tamam = await m.eksikleriGetir();
  check('modeller: inmeyen tür ayrıca yeniden istenir; Ay yörünge kademesi önce çizimle, sonra modelle kurulur; iniş aracı yer tutucudan çıkar',
    tamam && istenen.join(' ') === 'lander+stage+orb lander+orb' && cizim.children.length > 3 && yuva(m.yorungeSablonu) !== cizim && !yuva(m.inis).userData.yerTutucu && !m.yolda, istenen.join(' '));
  // iniş arazisi: veri inmezse aynı yer yeniden istenebilir
  const { siteOf, LUNAR_SITES } = await import('../js/moonsite.js'), yer = siteOf(Object.keys(LUNAR_SITES)[1]), gf = globalThis.fetch;
  let dem = 0; globalThis.fetch = async () => { dem++; return new Response('', { status: 503 }); };
  const { InisArazisi, CanliDunya } = await import('../js/yuzey3b/index.js');
  const a = Object.assign(new InisArazisi(null, 1737.4), { ag: { visible: true, geometry: null, material: {} }, site: {}, goruntu: { birak() {} }, mu: { siteDir: { value: new THREE.Vector3() }, holeCos: { value: 0 } } });
  await a.yerSec(yer); const n1 = dem; await a.yerSec(yer); const n2 = dem;
  a.hazir = true; await a.yerSec(yer);
  check('iniş arazisi inmediyse aynı yerin yeni görevi yeniden ister; hazırsa istemez', n1 === 1 && n2 === 2 && dem === 2, `${n1},${n2},${dem}`);
  globalThis.fetch = gf;
  // mevsim: iş parçacığı düşünce kapatılır ve dönem "yüklü" kalmaz
  const isciler = []; globalThis.Worker = class { constructor() { isciler.push(this); } postMessage() { queueMicrotask(() => this.onerror({})); } terminate() { this.bitti = true; } };
  const h = await hataA(() => CanliDunya.prototype.seasonRatio.call({}, [], new Uint8Array(4)));
  check('mevsim: hata veren iş parçacığı kapatılır', h === 'mevsim' && isciler[0].bitti); delete globalThis.Worker;
  const M = await import('../js/yuzey3b/mevsim.js'); globalThis.fetch = async () => { throw new Error('ağ'); };
  const z = Object.assign(new CanliDunya(null), { seasonBase: () => null }); globalThis.location = { search: '' }; const r = await z.setSeason(Date.UTC(2026, 5, 1));
  check('mevsim: başarısız dönem "yüklü" sayılmaz, sonraki görevde yeniden denenir', r === false && z.seasonKey === null && M.mevsimDonemleri(Date.UTC(2026, 5, 1)).length > 0); globalThis.fetch = gf;
  // gerçek bulutun dönüşü: false yalnız ağdan gelmeyince (yeniden denenir); kapalıysa ya da mozaik öncesi tarihte true
  { const dene = async (gun, search) => { globalThis.location = { search }; globalThis.fetch = async () => { throw new Error('ağ'); }; const c = Object.assign(new CanliDunya(null), { eu: { useReal: { value: 1 } } }); return [await c.setRealClouds(gun), c.realGun ?? null, c.eu.useReal.value].join(); };
    const gd = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
    const g = Date.UTC(2026, 5, 1), s = [await dene(g, ''), await dene(g, '?bulut=0'), await dene(Date.UTC(1969, 6, 16), '')]; globalThis.document = gd; globalThis.fetch = gf;
    globalThis.location = { search: '?mevsim=0' }; const m = await new CanliDunya(null).setSeason(g); globalThis.location = { search: '' };
    check('gerçek bulut ve mevsim: ağ hatası yeniden denenir; ?bulut=0, ?mevsim=0 ve eski tarih denenmez', s.join(' | ') === 'false,,1 | true,,1 | true,,0' && m === true, s.join(' | ') + ' ' + m); }
  // ekran yoğunluğu
  globalThis.window.devicePixelRatio = 1; const d = Object.create(P); d.prMax = 0; const ilk = d.syncDpr(); d._pr0 = 0.75; globalThis.window.devicePixelRatio = 3; const deg = d.syncDpr();
  check('ekran yoğunluğu değişince en yüksek oran yenilenir (en çok 2×), fragman öncesi oran da ölçeklenir; değişmezse iş yok', ilk && deg && d.prMax === 2 && d._pr0 === 1.5 && !d.syncDpr());
  const { PixelGovernor, floorRatio } = await import('../js/perfgov.js'), g = new PixelGovernor({ max: 1, min: floorRatio(1) }); const pasif = g.active; g.setMax(2, floorRatio(2));
  let t = 0, son = null; for (let i = 0; i < 40; i++) { t += 40; son = g.tick(40, t) || son; }
  check('uyarlanır çözünürlük yeni ekranda çalışır: 1×\'ten 2×\'e geçince sınırlar yenilenir', !pasif && g.active && son === 1.75);
  g.setMax(1.5, floorRatio(1.5)); check('düşürülmüş oran yeni sınırla orantılı kalır, tabanın altına inmez', Math.abs(g.r - 1.3125) < 1e-9 && g.min === 1.25);
}
console.log(fail ? `${fail} HATA` : 'Tümü geçti'); process.exit(fail ? 1 : 0);
