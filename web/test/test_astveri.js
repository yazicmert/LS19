// Asteroit kataloğunun iş parçacığı yolu (js/astveri.js, astwork.js, asteroids.js) — Node 20+: cd web && node test/test_astveri.js
//  1) sütun aktarımı birebir (sayı, metin, null'lu sütun)  2) birleştirme: sıra, taşınmış öğeler, nokta boyu, grup, büyükler
//  3) AsteroidLayer gerçek iş parçacığı koduyla: yükleme, Sentry, eski yanıt, geç gelen epok, HTTP hatası, çalışmayan iş parçacığı
import { register } from 'node:module'; register('./importmap_loader.mjs', import.meta.url);
import { AstVeri, capKm, sutunOku, sutunYaz } from '../js/astveri.js';
let fail = 0; const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek ? ' — ' + ek : ''}`); if (!ok) fail++; }, bekle = (ms) => new Promise((r) => setTimeout(r, ms)), J = JSON.stringify;
const kume = (L, t = 1) => { const c = {}; for (const k of ['des', 'name', 'cls', 'pha', 'H', 'D', 'alb', 'ep', 'a', 'e', 'i', 'om', 'w', 'ma', 'moid', 'rot', 'spec', 'cc', 'arc', 'gm']) c[k] = L.map((o) => (k in o ? o[k] : { name: '', cls: 'APO', pha: 0, H: 20, D: null, alb: null, ep: 2461000.5, a: 1.5, e: 0.2, i: 5, om: 10, w: 20, ma: 30, moid: 0.1, rot: null, spec: '', cc: '0', arc: 100, gm: null }[k])); return { set: 'x', kaynak: 'JPL SBDB', t, n: L.length, cols: c }; };
const NEO = kume([{ des: '433', name: 'Eros', cls: 'AMO', D: 16.8 }, { des: '99942', name: 'Apophis', cls: 'ATE', pha: 1, H: 19.1 }, { des: '2024 XX', cls: 'APO', ep: 2460000.5, a: 2 }, { des: '2008 TC3', cls: 'APO' }, { des: '2010 RF12', cls: 'APO' }]);
const MB = kume([{ des: '1', name: 'Ceres', cls: 'MBA', D: 939, H: 3.3, gm: 62.6 }, { des: '624', name: 'Hektor', cls: 'TJN', H: 7.3 }, { des: '4', name: 'Vesta', cls: 'MBA', H: 3.2, alb: 0.42 }]);
const EPOK = { epok: 2461200.5, n: 1, o: { '2024 XX': [2460000.5, 2, 2.01, 0.21, 5.1, 11, 21, 31] }, carpan: [{ des: '2008 TC3' }] };

// ---------------------------------------------------------------- 1) sütunlar
{ const C = { sayi: [1.5, -0, 3], metin: ['a', '', 'ş'], karisik: [1, null, 2], satir: ['x\ny', 'z', ''], bos: [null, null, null] }, tr = [], o = structuredClone(sutunYaz(C, tr), { transfer: tr }), D = sutunOku(o);
  check('sütunlar birebir; hepsi sayı olan kopyalanmadan aktarılır, metin ilk okunuşta bölünür', tr.length === 1 && D.sayi instanceof Float64Array && Object.keys(C).every((k) => D[k].length === 3 && C[k].every((v, i) => Object.is(v, D[k][i]))) && D.metin === D.metin && Object.keys(D).join() === Object.keys(C).join());
  const B = sutunOku(sutunYaz({ des: [] })); check('boş sütun boş dizi kalır', B.des.length === 0); }
// ---------------------------------------------------------------- 2) birleştirme
{ const V = new AstVeri(); V.sets = { mb: structuredClone(MB), neo: structuredClone(NEO) }; V.epok = EPOK; const b = V.birlestir(), C = b.C;
  check('önce NEO sonra ana kuşak; Dünya\'ya çarpmış cisim çıkar, taşınmış öğeler uygulanır (özgün dönem ep0\'da)', C.des.join() === '433,99942,2024 XX,2010 RF12,1,624,4' && b.n === 7 && C.a[2] === 2.01 && C.ep[2] === 2461200.5 && C.ep0[2] === 2460000.5 && C.ep0[0] === null, C.des.join());
  check('nokta boyu çaptan, grup sınıftan; çapı 400 km ve üstü olanlar etiketlenir', J([...b.grp]) === J([2, 1, 2, 2, 4, 3, 4]) && b.sz[4] === Math.fround(2.2) && b.sz[0] === Math.fround(1.15) && b.sz[1] === 1 && J(b.buyuk) === J([4, 6]) && capKm(C, 6) > 400);
  check('küme verisi değişmez (sonraki birleştirme aynı sonucu verir)', J(V.birlestir().C) === J(C) && V.sets.neo.cols.a[2] === 2); }
{ // çapı da mutlak parlaklığı da olmayan cisim (JPL'de birkaç NEO): çap bilinmiyor sayılır; H = 0 sanılıp 3552 km'lik bir cisim olarak çizilmez, etiketlenmez
  const V = new AstVeri(); V.sets = { neo: kume([{ des: '2010 BH74', cls: 'ATE', H: null, D: null }, { des: '2010 ES4', cls: 'APO', H: null, D: 1.572 }]) }; const b = V.birlestir();
  check('H ve D boşsa çap null, nokta en küçük boyda, etiketlenmez; D varsa o', capKm(b.C, 0) === null && capKm(b.C, 1) === 1.572 && b.sz[0] === 1 && !b.buyuk.length, J([...b.sz])); }
// ---------------------------------------------------------------- 3) katman
{ const el = () => ({ style: {}, className: '', appendChild() {}, append() {}, remove() {}, setAttribute() {}, classList: { toggle() {}, add() {}, remove() {} }, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } }) });
  globalThis.document = { createElement: el, documentElement: { lang: 'tr', classList: { add() {}, remove() {} } }, querySelectorAll: () => [], addEventListener() {}, body: el() }; globalThis.window = { devicePixelRatio: 1 }; globalThis.localStorage = { getItem: (k) => (k === 'ls19.lang' ? 'tr' : null), setItem() {} };
  let hedef = null, epokBekle = null, durum = 200; globalThis.self = globalThis; globalThis.onmessage = null; globalThis.postMessage = (m, t) => { const c = structuredClone(m, { transfer: t || [] }); setTimeout(() => hedef.onmessage({ data: c }), 0); };
  globalThis.Worker = class { constructor() { hedef = hedef || this; } postMessage(m) { m = structuredClone(m); setTimeout(() => isci({ data: m }), 0); } terminate() {} };
  globalThis.fetch = async (u) => { if (/neo_epok/.test(u)) { await epokBekle; return { ok: true, json: async () => structuredClone(EPOK) }; } const d = /set=neo/.test(u) ? NEO : /set=mb/.test(u) ? MB : /sentry/.test(u) ? { data: [{ des: '99942' }, { des: '2010 RF12' }, { des: 'yok' }], t: 5 } : null; return { ok: !!d && durum === 200, status: d ? durum : 404, json: async () => (d && durum === 200 ? structuredClone(d) : { hata: 'JPL meşgul' }) }; };
  await import('../js/astwork.js'); const isci = globalThis.onmessage; const THREE = await import('three'), { AsteroidLayer } = await import('../js/asteroids.js');
  const A = new AsteroidLayer(new THREE.Scene(), el()), kur = async (f) => { for (let i = 0; i < 400 && !f(); i++) await bekle(5); return f(); }; let birak; epokBekle = new Promise((r) => { birak = r; });
  const r = await Promise.all([A.load('neo', 3), A.load('mb')]); await kur(() => A.n);
  check('yükleme: iki küme iş parçacığında çözülüp birleşir; sayı bilinir', r.every((x) => x === true) && A.n === 8 && A.sets.neo.n === 5 && A.info.status === 'hazır' && A.index.get('4') === 7 && A.bigLabels.length === 2, `${A.n} cisim`);
  await A.loadSentry(); const g = [...A.geo.attributes.grp.array];
  check('gruplar: Sentry\'dekiler 0, sayılar tutar; groupOf ile aynı', J(g) === J([2, 0, 2, 2, 0, 4, 3, 4]) && g.every((x, i) => x === A.groupOf(i)) && J(A.counts) === J([2, 0, 3, 1, 2]), g.join());
  A.sel = A.index.get('99942'); A.combine(); birak(); await kur(() => A.n === 7);
  check('geç gelen epok dosyası uygulanır, seçim korunur', A.n === 7 && A.C.des[A.sel] === '99942' && A.C.ep0[2] === 2460000.5 && A.elementsOf(2).a === 2.01);
  A.pending = true; A.worker.postMessage({ cmd: 'prop', id: ++A.reqId, et: 8e8 }); await kur(() => A.tHesap === 8e8); const p = A.geo.attributes.position.array, h = A.helio(0, 0);
  check('konumlar yeni katalogdan hesaplanır', A.tHesap === 8e8 && !A.pending && p.length === 21 && p.every(Number.isFinite) && !!h);
  { // gerçek şekil: yaklaşınca istenir, başka asteroit seçilince bırakılır, kendi ekseninde (gövde +Y) döner
    const G = A.govde; G.nasa = { 433: { key: 'eros', req_km: 8 } }; G.damit = { q: 1000, m: {} }; G.istendi = true; let n = 0; const geo = new THREE.BufferGeometry(), E = await import('../js/engine.js'); E.setProvider({ sunPos: () => [-1.5e8, 0, 0], moonPos: () => [384400, 0, 0] }); let atildi = false; geo.addEventListener('dispose', () => { atildi = true; });
    G.getir = (sh) => { n++; if (!G.sekiller.has(sh.key)) G.sekiller.set(sh.key, { geo }); return G.sekiller.get(sh.key); }; A.enabled = true; const cam = new THREE.PerspectiveCamera(50, 1.6, 1e-3, 1e10), cv = { clientWidth: 800, clientHeight: 500 };
    const i = A.index.get('433'), t = 0; A.select(i); const p = A.geoPos(i, t), bak = (km, tt = t) => { const q = A.geoPos(i, tt); A.update(tt, [q[0] + km, q[1], q[2]], cam, cv, true); };
    bak(1e6); const uzak = n; bak(1000); check('şekil modeli uzaktayken istenmez, yaklaşınca çizilir', uzak === 0 && n === 1 && G.kaya.geometry === geo && G.kaya.visible && Math.abs(G.kaya.scale.x - 8) < 1e-9 && p.every(Number.isFinite), `${uzak} ${n}`);
    const eks = (tt) => { bak(1000, tt); return new THREE.Vector3(0, 1, 0).applyQuaternion(G.kaya.quaternion); }, a = eks(0), b = eks(5000), x = (tt) => { bak(1000, tt); return new THREE.Vector3(1, 0, 0).applyQuaternion(G.kaya.quaternion); };
    check('asteroit kendi ekseninde döner, ekseni yalpalamaz', a.distanceTo(b) < 1e-9 && x(0).distanceTo(x(5000)) > 0.1);
    A.select(A.index.get('99942')); check('başka asteroit seçilince eski şekil bellekten atılır', atildi && !G.sekiller.size && G.kaya.geometry === G.temsili && G.anahtar === null);
    const B = A.gunesliBakis(i, t); check('güneşli yandan bakış açıları sonlu', Number.isFinite(B.az) && Math.abs(B.el) <= 1.2); }
  const no = A.birNo; A.onMsg({ type: 'birlesti', no: no - 1 }); check('eski birleştirme yanıtı sayılmaz', A.n === 7);
  durum = 503; check('HTTP hatası: yükleme başarısız, katalog durur', await A.load('neo') === false && A.n === 7 && A.kHata.neo && A.kume('neo').var && A.grupEksik(1) === null, J(A.kHata)); durum = 200;
  const M = new AsteroidLayer(new THREE.Scene(), el()); M.worker.postMessage = () => {}; const q = M.load('neo'); M.worker.onerror({}); check('çalışmayan iş parçacığı: yükleme başarısız biter, asılı kalmaz', await q === false && await M.load('mb') === false, M.info.status);
  clearTimeout(A.epokT); clearTimeout(M.epokT);
}
console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti'); process.exit(fail ? 1 : 0);
