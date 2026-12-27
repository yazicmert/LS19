// Canlı verinin yenilenmesi ve geçici hatalardan dönüş (Node 20+): cd web && node test/test_yenileme.js
//  1) updater.js: inemeyen katman sonraki denetimde yeniden denenir; inen katman aynı sürümde yeniden indirilmez
//  2) asteroids.js: konum isteği yoldayken liste yenilenirse katman kilitlenmez, eski boyutlu yanıt sayılmaz; hatalı ayrıntı yeniden sorulur
//  3) satlayer.js: CelesTrak'a doğrudan istek ağ hatasından sonra 2 saat yinelenmez; yükleme sonucu bildirilir
//  4) deflectwork.js: efemeris inmezse hata iletisi gelir, sonraki istek yeniden dener
import { register } from 'node:module';
import fs from 'fs';
import { loadEarthOrientation, ttMinusUtc } from '../js/earth.js';
loadEarthOrientation(JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url), 'utf8')));                  // TT − UTC
register('./importmap_loader.mjs', import.meta.url);

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const el = () => ({ style: {}, appendChild() {}, remove() {}, getContext: () => ({ beginPath() {}, arc() {}, stroke() {} }) });
const depo = new Map([['ls19.lang', 'tr']]);
globalThis.window = { devicePixelRatio: 1 };
globalThis.document = { hidden: false, createElement: el, createElementNS: el, documentElement: { lang: '', classList: { add() {}, remove() {}, toggle() {} }, dataset: {} }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} };
globalThis.localStorage = { getItem: (k) => depo.get(k) ?? null, setItem: (k, v) => depo.set(k, String(v)) };
globalThis.location = { search: '', href: 'http://x/' };
const ileti = []; globalThis.Worker = class { postMessage(m) { ileti.push(m); } };
let ag = async () => ({ ok: false, status: 503, json: async () => ({}) }); const istekler = [];
globalThis.fetch = async (u, o) => { istekler.push(String(u)); return ag(String(u), o); };
(await import('../js/engine.js')).setProvider({ ttMinusUtc });
const gercekSimdi = Date.now; let kay = 0; Date.now = () => gercekSimdi() + kay;

// ---------------------------------------------------------------- 1) sürüm denetimi
{ const { Updater } = await import('../js/updater.js');
  let v = 'g1', yas = 0, surum = true, n = 0, sonuc = true;
  ag = async () => { if (!surum) throw new Error('ağ'); return { ok: true, json: async () => ({ kaynaklar: { neo: { surum: v, yas_s: yas } } }) }; };
  const yeni = (h) => { n = 0; return new Updater({ neo: h }); }, say = async (u, ...ilk) => { for (const x of ilk) await u.check(x); return n; };
  check('inen katman aynı sürümde yeniden indirilmez, sürüm değişince indirilir', await say(yeni(() => { n++; }), true, false, false) === 1
    && await (async () => { const u = yeni(() => { n++; }); await u.check(true); v = 'g2'; await u.check(false); await u.check(false); v = 'g1'; return n; })() === 2);
  const u2 = yeni(() => { n++; return sonuc; }); sonuc = false; await say(u2, true, false); sonuc = true; await say(u2, false, false, false);
  check('false dönen (inemeyen) katman her denetimde yeniden denenir, inince durur', n === 3, `${n} çağrı`);
  check('hata fırlatan işleyici de yeniden denenir', await say(yeni(() => { n++; throw new Error('503'); }), true, false, false) === 3);
  surum = false; const u3 = yeni(() => { n++; }); await u3.check(true); surum = true; yas = 600; await u3.check(false); await u3.check(false);
  check('ilk sürüm isteği başarısız ama katman indiyse aynı veri ikinci kez indirilmez (uydu listesi ~7 MB)', n === 1, `${n} çağrı`);
  surum = false; const u4 = yeni(() => { n++; }); await u4.check(true); surum = true; yas = 5; kay += 600e3; await u4.check(false); await u4.check(false);
  check('… veri o arada yenilendiyse (sürüm yüklemeden genç) indirilir', n === 2, `${n} çağrı`);
}
{ // gösterilen veri yaşı: sürüm kovasının değil, eldeki verinin yaşı (bulutta /api/surum yas_s = kovanın başından beri geçen süre)
  const { Updater } = await import('../js/updater.js'), h = 3600e3; ag = async () => ({ ok: true, json: async () => ({ mod: 'bulut', kaynaklar: { gp: { surum: 1, yas_s: 60 }, neo: { surum: 1, yas_s: 60 }, sentry: { surum: 1, yas_s: 60 }, launch: { surum: 1, yas_s: 60 } } }) });
  const u = new Updater({}, { veriAni: () => ({ gp: Date.now() - 50 * h, neo: Date.now() - 200e3, sentry: undefined, launch: null }) }); await u.check(true); const s = u.text().find((x) => x.startsWith('Veri yaşı'));
  check('veri yaşı satırı eldeki verinin yaşını yazar; bilinmeyen kaynak "—"', s === 'Veri yaşı: uydular 2 gün, asteroitler 3 dk, Sentry —, fırlatmalar —', s);
  { let sur = 1, dus = true; ag = async () => ({ ok: true, json: async () => ({ mod: 'bulut', kaynaklar: { gp: { surum: sur, yas_s: 1 }, neo: { surum: sur, yas_s: 1 } } }) });
    const y = new Updater({ gp: async () => true, neo: async () => !dus }); await y.check(true); sur = 2; await y.check(false); const m = y.text().find((x) => x.startsWith('Son denetimde'));
    check('yenilenenler satırı: iç anahtar yok, alınamayan küme yenilendi sayılmaz', m === 'Son denetimde yenilenen: uydu listesi', m);
    ag = async () => { throw new TypeError('Failed to fetch'); }; await y.check(false); check('denetim hatası: tek cümle, teknik ayrıntı yok', y.text().includes('Yeni veri olup olmadığı denetlenemedi; 10 dakikada bir yeniden denenir.') && !/fetch/.test(y.text().join()), y.err); }
}
{ // deneyde çizilmeyen uydular sonradan eklenir; gizli sekmede denetim yok (geçiş bildirimi açıksa var)
  const { Updater } = await import('../js/updater.js'), iz = []; ag = async () => ({ ok: true, json: async () => ({ kaynaklar: { gp: { surum: 1 }, neo: { surum: 1 } } }) });
  const u = new Updater({ neo: () => { iz.push('neo'); } }, { once: 'gp', geri: ['neo'] }); await u.check(true); const once = iz.join(); await u.ekle('gp', () => { iz.push('gp'); }); await u.check(false);
  check('uydu verisi istenmeden asteroitler beklemeden iner; sonradan eklenen kaynak bir kez iner', once === 'neo' && iz.join() === 'neo,gp', iz.join());
  const si = globalThis.setInterval, dg = globalThis.document; let tik; globalThis.setInterval = (f) => { tik = f; }; let acik = false, n = 0;
  globalThis.document = { hidden: true, addEventListener() {} }; const y = new Updater({}, { arkada: () => acik }); y.check = () => { n++; }; y.start(); tik(); const gizli = n; acik = true; tik(); globalThis.document.hidden = false; acik = false; tik(); globalThis.setInterval = si; globalThis.document = dg;
  check('gizli sekmede veri denetlenmez; bildirim açıksa ya da sekme görünürse denetlenir', gizli === 1 && n === 3, `${gizli} ${n}`);
}
{ // açılış sırası: uydu listesi önce, asteroit kümeleri ondan sonra; küçük kaynaklar beklemez; uydu isteği takılırsa süre dolunca öbürleri yine iner
  const { Updater } = await import('../js/updater.js'), bek = (ms) => new Promise((r) => setTimeout(r, ms));
  ag = async () => ({ ok: true, json: async () => ({ kaynaklar: {} }) });
  const kos = async (gp, bekleMs) => { const iz = []; const u = new Updater({ gp: () => { iz.push('gp'); return gp().then(() => { iz.push('gp bitti'); }); }, neo: () => { iz.push('neo'); }, launch: () => { iz.push('launch'); } }, { once: 'gp', geri: ['neo'], bekleMs }); u.check(true); await bek(120); return iz.join(); };
  const a = await kos(() => bek(40), 5000), b = await kos(() => new Promise(() => {}), 50), c = await kos(async () => { throw new Error('503'); }, 5000);
  check('açılışta uydu listesi önce iner, asteroitler ardından; fırlatmalar beklemez; uydu isteği takılır ya da düşerse asteroitler yine iner', a === 'gp,launch,gp bitti,neo' && b === 'gp,launch,neo' && c === 'gp,launch,neo', [a, b, c].join(' | '));
}

// ---------------------------------------------------------------- 2) asteroit katmanı
{ ag = async () => ({ ok: false, status: 503, json: async () => ({ hata: 'JPL meşgul' }) });
  const { AsteroidLayer } = await import('../js/asteroids.js');
  const A = new AsteroidLayer({ add() {} }, el());
  const cols = (n) => { const c = {}; for (const k of ['H', 'D', 'alb', 'i', 'om', 'w', 'ma', 'moid', 'rot', 'cc', 'arc', 'gm', 'pha', 'a']) c[k] = Array(n).fill(1); c.e = Array(n).fill(0.1); c.ep = Array(n).fill(2461000.5); c.des = Array.from({ length: n }, (_, i) => 'd' + i); c.name = Array(n).fill(''); c.cls = Array(n).fill('APO'); c.spec = Array(n).fill(''); return { cols: c }; };
  const yolda = () => { A.pending = true; return ++A.reqId; }, konum = (id, n, d) => { try { A.onMsg({ type: 'pos', id, et: 5, pos: new Float32Array(3 * n).fill(d), vel: new Float32Array(3 * n) }); return true; } catch (e) { return false; } };
  const { AstVeri } = await import('../js/astveri.js'), AV = new AstVeri(), kur = (n) => { AV.sets.neo = cols(n); A.kur(AV.birlestir()); }; A.soru.sor = (m) => AV.oku(m);          // iş parçacığı kodu aynı süreçte
  kur(100);
  const id1 = yolda(); kur(90); const iyi1 = konum(id1, 100, 7);
  check('liste kısalınca yoldaki eski yanıt hata vermez, katman yeni konum isteyebilir', iyi1 && !A.pending && A.tHesap === null);
  const id2 = yolda(); kur(200); konum(id2, 90, 7); const bos = A.tHesap === null;
  const id3 = yolda(); konum(id3, 200, 3); const P = A.geo.attributes.position.array;
  check('liste uzayınca eski yanıt sayılmaz (cisimler (0,0,0)’da kalmaz); yeni yanıt uygulanır', bos && A.tHesap === 5 && !A.pending && P.length === 600 && P.every((x) => x === 3));
  check('yükleme sonucu bildirilir: HTTP hatası → false', await A.load('neo') === false && await A.loadSentry() === false);
  const sbdb = () => istekler.filter((u) => u.startsWith('api/sbdb')).length; istekler.length = 0; const d1 = await A.fetchDetail(3); await A.fetchDetail(3); const n1 = sbdb(); kay += 61e3;
  ag = async () => ({ ok: true, headers: new Headers({ 'X-LS19-T': '5' }), json: async () => ({ object: { fullname: 'X' } }) }); const d2 = await A.fetchDetail(3); await A.fetchDetail(3);
  check('hatalı asteroit ayrıntısı bir dakika sonra yeniden sorulur, başarılısı saklanır', d1.hata && n1 === 1 && d2.object && sbdb() === 2, `${sbdb()} istek`);
  check('şekil dizinleri ilk seçimde bir kez istenir (açılışta değil)', istekler.filter((u) => u.startsWith('models/ast/')).length === 2, istekler.join());
}

// ---------------------------------------------------------------- 3) uydular: CelesTrak'a doğrudan istek
{ const { SatLayer, fetchGpCatnr } = await import('../js/satlayer.js');
  const L = Object.create(SatLayer.prototype); const { SatVeri } = await import('../js/satveri.js'), V = new SatVeri();
  Object.assign(L, { n: 0, info: {}, inst: { loadAll: async () => {} }, changed() {}, soru: { sor: async () => { throw new Error('yok'); } }, oku: (m) => V.oku(m) });                  // iş parçacığı kodu aynı süreçte
  const dogrudan = () => istekler.filter((u) => u.includes('celestrak.org')).length;
  ag = async (u) => { if (u.includes('celestrak.org')) throw new TypeError('Failed to fetch'); return { ok: false, status: 503, json: async () => ({}), text: async () => '' }; };
  istekler.length = 0; const r1 = await L.load(); const r2 = await L.load(); const tek = await fetchGpCatnr(25544).then(() => 'veri', (e) => e.message);
  check('ağ hatasından sonra CelesTrak 2 saat sorulmaz (tek uydu isteği de), vekil her seferinde denenir', r1 === false && r2 === false && dogrudan() === 1 && /2 saat/.test(tek) && istekler.filter((u) => u.startsWith('api/gp?group')).length === 2, `doğrudan ${dogrudan()}, "${tek}"`);
  kay += 2 * 3600e3 + 1000; await L.load();
  check('2 saat sonra bir kez daha denenir', dogrudan() === 2);
  // 404: kaydın olmadığını yalnız vekilin JSON yanıtı söyler; kota dolunca gelen HTML sayfası "hizmete ulaşılamıyor" demektir
  kay += 2 * 3600e3 + 1000; const d404 = async (json) => { ag = async (u) => { if (u.includes('celestrak.org')) throw new TypeError('Failed to fetch'); return { ok: false, status: 404, json, text: async () => '' }; }; const n0 = dogrudan(), m = await fetchGpCatnr(12345).catch((e) => e.message); return [m, dogrudan() - n0]; };
  const yok = await d404(async () => ({ hata: 'güncel yörünge verisi yok' })), kota = await d404(async () => { throw new SyntaxError('<!doctype html>'); });
  check('404: kayıt yok ile hizmet yok ayrılır; kayıt yoksa CelesTrak’a gidilmez', yok[0] === 'güncel yörünge verisi yok' && yok[1] === 0 && /ulaşılamıyor/.test(kota[0]) && kota[1] === 1, JSON.stringify([yok, kota]));
  // Ay uyduları: geçici hata yeniden denenir
  const gercekST = globalThis.setTimeout; const beklemeler = []; globalThis.setTimeout = (f, ms) => { beklemeler.push(ms); return gercekST(f, 0); };
  let k = 0; ag = async () => { k++; return k <= 2 ? { ok: false, status: 502, json: async () => ({ hata: 'x' }) } : { ok: true, json: async () => ({ hata: 'kapsam dışı' }) }; };
  Object.assign(L, { moonSats: [], models: { setEntries() {} }, modelEntries: [] }); await L.loadMoon(0, 86400); globalThis.setTimeout = gercekST;
  check('Ay uyduları: yalnız geçici hata alanlar 10 dk sonra yeniden sorulur; kapsam dışı yeniden sorulmaz', k === L.moonSats.length + 2 && beklemeler.filter((x) => x === 600e3).length === 1 && L.moonSats.every((m) => m.status === 'bu tarihlerde veri yok'), `${k} istek`);
}

// ---------------------------------------------------------------- 4) saptırma işçisi
{ const cikti = []; globalThis.postMessage = (m) => cikti.push(m);
  ag = async () => { throw new TypeError('Failed to fetch'); };
  await import('../js/deflectwork.js');
  const istek = { cmd: 'target', id: 1, el: { epoch: 2461000.5, a: 1, e: 0.1, i: 1, om: 1, w: 1, ma: 1 }, etStart: 8e8, years: 1 };
  await globalThis.onmessage({ data: istek });
  check('efemeris inmezse işçi hata iletisi yollar (arayüz sonsuza dek beklemez)', cikti.length === 1 && cikti[0].type === 'error' && cikti[0].id === 1 && /^Efemeris/.test(cikti[0].msg), JSON.stringify(cikti));
  cikti.length = 0; ag = async (u) => { const b = fs.readFileSync(new URL(u)); return { ok: true, status: 200, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
  await globalThis.onmessage({ data: { ...istek, id: 2 } });
  cikti.length = 0; await Promise.all([3, 4].map((id) => globalThis.onmessage({ data: { ...istek, id } })));
  const iki = cikti.filter((m) => m.type === 'target').map((m) => m.id);
  check('art arda gelen iki istek: en az sonuncusu yanıtlanır', iki.includes(4), iki.join());
  cikti.length = 0; await globalThis.onmessage({ data: { ...istek, id: 2 } });
  check('bağlantı düzelince sonraki istek sonucu verir', cikti.some((m) => m.type === 'target' && m.id === 2 && Array.isArray(m.cas)), cikti.map((m) => m.type).join());
}

console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
