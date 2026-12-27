// Uydu listesinin iş parçacığı yolu (js/satveri.js, sats.js, gpdata.js tabloYaz/OmmTablo, satlayer.js) — Node 20+: cd web && node test/test_satveri.js
//  1) sütunlu tablo: her kayıt birebir geri gelir (eksik alan, null, metin, iç içe kayıt); sayılar kopyalanmadan aktarılır
//  2) SatVeri: vekil, metin, bozuk yanıt; SupGP birleştirmesi eski ana iş parçacığı yoluyla aynı; ek uydular; ham liste bir kez gönderilir
//     gövde geldikçe çözülür (satirlar); önceki ziyaretin listesi gerçek yaşıyla döner; ara liste vakti cihazın ölçülen hızına göre (araVakti)
//  3) SatLayer: yükleme, operatör verisi, arada başlayan yeni yükleme, çalışmayan iş parçacığı; parça parça yükleme aynı sonuca varır
import { register } from 'node:module'; register('./importmap_loader.mjs', import.meta.url);
import { deepStrictEqual as esit } from 'node:assert';
import fs from 'node:fs';
import { gpListe, GP_URL, mergeSupGP, OmmTablo, tabloYaz } from '../js/gpdata.js';
import { araVakti, satirlar, SatVeri } from '../js/satveri.js';
import { olculenHiz } from '../js/veriindir.js';
let fail = 0; const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek ? ' — ' + ek : ''}`); if (!ok) fail++; };
const ayni = (a, b) => { try { esit(a, b); return true; } catch (e) { return false; } }, bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const cag = (sa) => new Date(Date.now() - sa * 3600e3).toISOString().slice(0, -1) + '000';
const kayit = (i, o = {}) => ({ OBJECT_NAME: i % 3 ? `STARLINK-${i}` : `UYDU ${i} ş"\\`, OBJECT_ID: `2020-${100 + (i % 50)}A`, NORAD_CAT_ID: 40000 + i, EPOCH: cag(10 + (i % 5)), MEAN_MOTION: 15.05 + i * 1e-7, ECCENTRICITY: 0.0001 + i * 1e-9, INCLINATION: 53.05, RA_OF_ASC_NODE: (i * 7.123456) % 360, ARG_OF_PERICENTER: 90.1, MEAN_ANOMALY: 270.2, BSTAR: 1e-5 * i, MEAN_MOTION_DOT: 1e-6, MEAN_MOTION_DDOT: 0, REV_AT_EPOCH: i, ELEMENT_SET_NO: 999, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U', ...o });

// ---------------------------------------------------------------- 1) tablo
{ const L = [kayit(1), kayit(2, { BSTAR: null, NORAD_CAT_ID: '40002' }), kayit(3, { _sup: { file: 'iss', src: 'NASA', rms: null } }), kayit(4, { _extra: true, not: 'iki\nsatır' }), kayit(5, { OBJECT_NAME: '', MEAN_MOTION_DOT: -0 })]; delete L[0].OBJECT_ID; delete L[4].BSTAR;
  const tr = [], T = new OmmTablo(structuredClone((({ n, cols }) => ({ n, cols }))(tabloYaz(L, tr)), { transfer: tr }));
  check('tablo: kayıtlar birebir (eksik alan yok kalır, null null; metinde satır sonu; iç içe _sup; metin NORAD numarası)', ayni(T.liste(), L) && !('OBJECT_ID' in T.at(0)) && T.at(1).BSTAR === null);
  check('tablo: Map gibi okunur (sayı ya da metin anahtar), aynı kayıt aynı nesne, olmayan kayıt undefined', T.get('40003') === T.at(2) && T.get(40002).NORAD_CAT_ID === '40002' && T.has(40005) && !T.has(7) && T.get(7) === undefined && T.liste()[2] === T.at(2) && T.length === 5 && T.deger(3, 'yok') === undefined);
  check('tablo: sayı sütunları aktarılır (kopyalanmaz)', tr.length >= 10 && tr.every((b) => b.byteLength === 0), `${tr.length} arabellek`);
  const B = new OmmTablo(tabloYaz([])); check('boş tablo', B.length === 0 && B.liste().length === 0 && !B.has(1)); }

// ---------------------------------------------------------------- 2) SatVeri
const GP = Array.from({ length: 400 }, (_, i) => kayit(i)); GP[7] = { ...GP[7], MEAN_MOTION: 'bozuk' };
const SUP = { starlink: Array.from({ length: 300 }, (_, i) => kayit(i, { EPOCH: cag(i % 4 ? 2 : 40), RMS: '0.02', DATA_SOURCE: 'SpaceX-E' })), iss: [kayit(900)] };
let kes = 0; const parcali = (m, boy = 5000, ms = 0) => { const b = new TextEncoder().encode(m); let o = 0; return new ReadableStream({ async pull(c) { if (ms) await bekle(ms); if (kes && o >= kes) c.error(new TypeError('kesildi')); else if (o >= b.length) c.close(); else c.enqueue(b.slice(o, o += boy)); } }); };
const kutu = new Map(); globalThis.caches = { open: async () => ({ match: async (u) => kutu.get(u)?.clone(), put: async (u, r) => { kutu.set(u, new Response(await r.text(), { headers: r.headers })); } }) };
let yavas = 0, vekil = 200, gecik = 0, alindi = Date.now() - 60e3; const istek = [];
globalThis.fetch = async (u) => { u = String(u); istek.push(u); if (gecik) await bekle(gecik); if (u.includes('celestrak.org')) throw new TypeError('ağ');
  const f = (u.match(/file=(\w+)/) || [])[1], d = f ? SUP[f] : u.includes('api/gp') ? GP : null; const st = d ? vekil : 404;
  return new Response(st === 200 ? parcali(JSON.stringify(d), 5000, yavas) : JSON.stringify({ hata: 'yoğun' }), { status: st, headers: { 'X-LS19-T': String(alindi), 'X-LS19-Kaynak': encodeURIComponent('CelesTrak kopyası') } }); };
{ const V = new SatVeri(), a = await V.oku({ url: 'api/gp' }), b = await V.sup({ urls: { starlink: 'api/supgp?file=starlink', iss: 'api/supgp?file=iss', yok: 'api/supgp?file=yok' } });
  check('vekil listesi: kayıt sayısı (bozuk kayıt atılır), kaynak ve yaş; inmeyen SupGP dosyası null (0 kayıt değil)', a.n === 399 && a.kaynak === 'CelesTrak kopyası' && Math.abs(a.yas - 60) < 5 && b.files.starlink === 300 && b.files.yok === null, JSON.stringify([a, b]));
  const ham = gpListe(structuredClone(GP)), eski = mergeSupGP(ham, { starlink: gpListe(structuredClone(SUP.starlink)), iss: gpListe(structuredClone(SUP.iss)) });
  const k0 = V.kur({ gp: a.no }), k1 = V.kur({ gp: a.no, sup: b.no });
  check('birleştirme eski yolla birebir aynı; operatör verisi olmadan liste ham listenin kendisi', k0.ayni && ayni(k0.omm, ham) && !k0.ham && ayni(k1.omm, eski.merged) && eski.n > 100 && eski.older > 10 && !k1.ayni && k1.ham === null);
  const ek = kayit(5000, { _extra: true }), k2 = V.kur({ gp: a.no, sup: b.no, ek: [ek, { ...GP[1], _extra: true }] });
  check('ek uydu sona eklenir; listede zaten olan eklenmez', k2.omm.length === k1.omm.length + 1 && k2.omm.at(-1) === ek);
  const a2 = await V.oku({ txt: JSON.stringify(GP), yas: 30 }), k3 = V.kur({ gp: a2.no, sup: b.no });
  check('yeni ham liste operatör verisiyle kurulunca ham hali de bir kez gönderilir; eski liste bırakılır', k3.ham && k3.ham.length === 399 && V.kur({ gp: a2.no, sup: b.no }).ham === null && V.kur({ gp: a.no }) === null && a2.yas === 30);
  const b2 = await V.sup({ urls: { iss: 'api/supgp?file=iss' } }); V.kur({ gp: a2.no, sup: 0 }); check('okunmuş ama henüz seçilmemiş operatör verisi araya giren kurulumda silinmez', V.kur({ gp: a2.no, sup: b2.no }).ayni === false);
  const h = []; for (const m of [{ txt: '<html>' }, { txt: '[]' }]) await V.oku(m).catch((e) => h.push(e.message)); vekil = 503; await V.oku({ url: 'api/gp' }).catch((e) => h.push(e.message)); vekil = 200;
  check('bozuk metin, boş liste ve HTTP hatası bildirilir', h.length === 3 && h[1] === 'boş yanıt' && h[2] === 'yoğun', h.join(' | ')); }
{ const topla = async (m, boy) => { const L = []; for await (const p of satirlar(parcali(m, boy))) L.push(...p); return L; }, ad = [{ A: 'x},{y ş', B: 1 }, { A: '}', B: -2.5e-7 }, { A: ']', B: null }], m = JSON.stringify(ad, null, 1);
  check('gövde parça parça çözülür: her bölünmede aynı kayıtlar (çok baytlı harf, adda ayraç, satır sonları)', (await Promise.all([1, 2, 3, 7, 19, 400].map((b) => topla(m, b)))).every((L) => ayni(L, ad)) && ayni(await topla(JSON.stringify(GP), 999), GP));
  const h = await Promise.all([m.slice(0, -1), m.slice(0, 60), '<html>{}</html>', '{"n":1,"cols":{"A":[1]}}', ''].map((x) => topla(x, 9).then(() => 'geçti', () => 'hata'))); check('yarım kalan, HTML ya da başka biçimdeki gövde hatadır', h.every((x) => x === 'hata'), h.join());
  check('ara liste vakti: ilk uydular 150 ms sonra; sonra bu cihazda ölçülen kurulum süresinin 4 katı (hızlıda sık, yavaşta seyrek)', !araVakti(140, 0) && araVakti(150, 0) && araVakti(160, 20) && !araVakti(160, 500) && araVakti(2000, 500)); }
{ const k = (a, b, bayt, aktarim = bayt) => ({ responseStart: a, responseEnd: b, encodedBodySize: bayt, transferSize: aktarim });
  check('bağlantı hızı ölçümü: üst üste inen indirmelerin süresi bir kez sayılır, önbellekten gelen sayılmaz, indirme yoksa 0 (liste dokuları bekler)', olculenHiz([k(500, 1500, 1e6), k(0, 1000, 1e6), k(3000, 3500, 5e5)]) === 10 && olculenHiz([k(0, 1000, 1e6), k(0, 1, 9e9, 0)]) === 8 && olculenHiz([]) === 0); }
{ const V = new SatVeri(), boylar = []; kutu.clear(); alindi = Date.now() - 5 * 3600e3;
  const a = await V.oku({ url: 'api/gp', ilk: true }, (L) => boylar.push(L.length)); await bekle(5); const n = istek.length;
  check('ilk ziyaret: liste ağdan gelir, geldikçe büyüyerek bildirilir, saklanır', !a.sakli && boylar.length > 5 && boylar.at(-1) === 399 && boylar.every((x, i) => !i || x >= boylar[i - 1]) && kutu.has(GP_URL));
  const b = await V.oku({ ilk: true }), c = await V.oku({ url: 'api/gp' });
  check('sonraki ziyaret: saklı liste ağ beklenmeden, gerçek yaşı (5 sa) ve kaynağıyla; ağ yalnız adres verilince', b.sakli && b.n === 399 && Math.abs(b.yas - 5 * 3600) < 5 && /önbelle/.test(b.kaynak) && !c.sakli && istek.length === n + 1 && ayni(V.L.get(b.no), V.L.get(a.no)));
  await bekle(5); kutu.set(GP_URL, new Response(JSON.stringify(GP), { headers: { 'X-LS19-T': String(Date.now() - 4 * 864e5) } })); const e = await V.oku({ ilk: true });
  kutu.set(GP_URL, new Response('[{"bozuk', { headers: { 'X-LS19-T': String(Date.now()) } })); const f = await V.oku({ ilk: true });
  check('3 günden eski ya da bozuk saklı liste gösterilmez, istek de yapılmaz', e.no === 0 && f.no === 0 && istek.length === n + 1);
  await V.oku({ url: 'api/gp' }); await bekle(5); const eski = await kutu.get(GP_URL).clone().text(); kes = 20000; const y = await V.oku({ url: 'api/gp' }).then(() => 'geçti', (x) => x.message); kes = 0; await bekle(5);
  check('yarıda kesilen indirme hata verir ve saklı listeyi bozmaz', y !== 'geçti' && await kutu.get(GP_URL).clone().text() === eski, y); kutu.clear(); alindi = Date.now() - 60e3; istek.length = 0; }

// ---------------------------------------------------------------- 3) SatLayer + gerçek iş parçacığı kodu
{ const el = () => ({ style: {}, className: '', appendChild() {}, append() {}, remove() {}, setAttribute() {}, classList: { toggle() {}, add() {}, remove() {} }, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } }) });
  globalThis.document = { createElement: el, documentElement: { lang: 'tr', classList: { add() {}, remove() {} } }, querySelectorAll: () => [], addEventListener() {}, body: el() }; globalThis.window = { devicePixelRatio: 1 }; globalThis.localStorage = { getItem: (k) => (k === 'ls19.lang' ? 'tr' : null), setItem() {} };
  let hedef = null, isci = null; globalThis.self = globalThis; globalThis.onmessage = null; globalThis.postMessage = (m, t) => { const c = structuredClone(m, { transfer: t || [] }); setTimeout(() => hedef.onmessage({ data: c }), 0); };
  globalThis.Worker = class { constructor(u) { if (/sats\.js/.test(u)) hedef = this; } postMessage(m) { m = structuredClone(m); if (this.bozuk) return; setTimeout(() => isci({ data: m }), 0); } terminate() {} };
  await import('../js/sats.js'); isci = globalThis.onmessage; const THREE = await import('three'), { SatLayer } = await import('../js/satlayer.js');
  const L = new SatLayer(new THREE.Scene(), el()); let veri = 0; const EO = JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url), 'utf8')), E = await import('../js/engine.js'), saat = (X) => { const ms = Date.now() - 5000; X.eoVer(EO, ms, E.tFromJdTdb(ms / 864e5 + 2440587.5)); }; saat(L); L.onData = () => { veri++; }; const kur = async (f) => { for (let i = 0; i < 200 && !f(); i++) await bekle(5); return f(); };
  const r = await L.load('7'); const once = L.byId; await kur(() => L.supStats && L.n);
  check('yükleme: istek iş parçacığından gider; liste kurulana dek byId boş; sonra uydular, kaynak, yaş', r === true && once === null && L.n === 399 && L.names[1] === 'STARLINK-1' && L.famKeys[1].startsWith('starlink') && L.src.kaynak === 'CelesTrak kopyası' && istek.some((u) => /api\/gp\?group=active$/.test(u)), `${L.n} uydu`);
  await kur(() => L.byId.get(40001)._sup); const k = L.byId.get(40001);
  check('operatör verisi arkadan gelir: kayıt SupGP\'den, gpRecord ham GP\'den, dosya sayıları dolu; dosyalar bir kez bildirilir', k._sup.file === 'starlink' && !L.gpRecord(40001)._sup && L.gpRecord(40001).EPOCH === GP[1].EPOCH && L.supStats.starlink === 300 && L.omm.length === 399 && L.gp.length === 399 && L.gp === L.gp && veri === 2, `${veri} bildirim`);
  const s = L.satrec(40001); check('satrec yalnız istenen kayıttan kurulur', !!s && !s.error && L.satrec(1) === null);
  await L.load('7b'); await kur(() => veri > 2); await bekle(60); check('yenilemede liste operatör verisiyle bir kez kurulur (ara liste gösterilmez)', veri === 3 && L.byId.get(40001)._sup.file === 'starlink', `${veri - 2} kurulum`);
  gecik = 15; const p1 = L.load('8'), p2 = L.load('9'); const [x, y] = await Promise.all([p1, p2]); gecik = 0; const gp = L.gpNo; await bekle(30);
  check('arada yeni yükleme başlarsa eskisi uygulanmaz', x === undefined && y === true && L.gpNo === gp && L.n === 399);
  // parça parça yükleme: ara listeler gösterilir, geçişler ve Çarpma riski tam listeyi bekler; son durum tek seferde yüklenenle birebir aynıdır
  { const P = new SatLayer(new THREE.Scene(), el()), ara = []; let bildirim = 0;
    saat(P); P.onData = () => { bildirim++; }; P.onChange = () => { if (P.yarim) { ara.push([P.n, P.omm, P.aramaNotu(), P.tHesap !== null, P.src, P.byId, P.recordOf(P.ids[0]) !== null && P.satrec(P.ids[0]) !== null]); } }; yavas = 12; kutu.clear();
    let dokular; const once1 = istek.length, p = P.basla(new Promise((r) => { dokular = r; })); await bekle(40); check('yavaş bağlantı: saklı liste yoksa ağ isteği sırasını (dokuları) bekler', istek.length === once1); dokular(); check('ilk liste bir kez istenir (yükleme aynı sözü kullanır)', P.basla() === p); const r = await P.load('11'); yavas = 0; await kur(() => !P.yarim && P.n === 399);
    check('ara listeler konumlarıyla gelir, uyduları seçilebilir ama tam sayılmaz (geçişler, Çarpma riski ve arama bekler)', ara.length >= 2 && ara[0][0] > 0 && ara[0][0] < 399 && ara.every((x) => x[1] === null && x[2] !== 'Eşleşen uydu yok' && x[3] && !x[4] && x[5] === null && x[6]), ara.map((x) => x[0]).join());
    check('tam liste gelince bildirilir; yükleme başarılı, sayfa başına tek liste isteği', r === true && bildirim >= 1 && !P.yarim && P.omm.length === 399 && istek.filter((u) => /gp\?group/.test(u) && !/v=(7|8|9)/.test(u)).length === 2);
    await kur(() => P.kurSup && P.byId.get(40001)._sup);
    const ms = Date.now(), t = E.tFromJdTdb(ms / 864e5 + 2440587.5), konum = async (X) => { hedef = X.worker; X.reqId++; X.tHesap = null; const o = X.tablo; X.apply(); await kur(() => X.tablo !== o); X.reqId++; X.tHesap = null; X.worker.postMessage({ cmd: 'prop', id: X.reqId, an: { t, utcMs: ms, jdTT: E.jdTdb(t) } }); await kur(() => X.tHesap === t); return Float32Array.from(X.geo.attributes.position.array); };
    const kp = await konum(P); hedef = L.worker; const once2 = L.tablo; await L.load('12'); await kur(() => L.tablo !== once2 && L.byId.get(40001)._sup); const kl = await konum(L);          // iş parçacığı ortak: yeni liste eskisini bırakır
    check('parça parça ve tek seferde yüklenen listenin sırası, kayıtları ve konumları birebir aynı', ayni(P.ids, L.ids) && ayni(P.omm, L.omm) && ayni([...P.groups], [...L.groups]) && kp.length === 3 * 399 && kp.every(Number.isFinite) && ayni(kp, kl));
    // sonraki ziyaret: saklı liste hemen, gerçek yaşıyla; 2 saatten yeniyse hiç indirilmez, eskiyse yenisi gelene dek "eski" işaretiyle durur
    const ziyaret = async (yas) => { alindi = Date.now() - yas; const s = kutu.get(GP_URL); kutu.set(GP_URL, new Response(await s.clone().text(), { headers: { 'X-LS19-T': String(alindi) } })); istek.length = 0; const Z = new SatLayer(new THREE.Scene(), el()); saat(Z); await Z.basla(new Promise(() => {})); await kur(() => Z.n === 399); const ilk = [Z.eski, Z.yasMs(), istek.length]; alindi = Date.now() - 60e3; const son = await Z.load('13'); await kur(() => Z.supStats); return { ilk, son, Z, gp: istek.filter((u) => /gp\?group/.test(u)).length }; };
    const z1 = await ziyaret(1.5 * 3600e3), z2 = await ziyaret(9 * 3600e3); await kur(() => !z2.Z.src.sakli);
    check('sonraki ziyaret, 1,5 saatlik liste: ağ beklenmeden gösterilir, eski sayılmaz, yeniden indirilmez', !z1.ilk[0] && z1.ilk[2] === 0 && z1.son === true && z1.gp === 0);
    check('sonraki ziyaret, 9 saatlik liste: hemen gösterilir ama yaşı söylenir (9 sa, "eski"); yenisi gelince işaret kalkar', z2.ilk[0] && Math.abs(z2.ilk[1] - 9 * 3600e3) < 5000 && z2.ilk[2] === 0 && z2.gp === 1 && !z2.Z.eski && z2.Z.yasMs() < 120e3, JSON.stringify([z2.ilk, z2.gp]));
    vekil = 503; const z3 = await ziyaret(9 * 3600e3); vekil = 200;
    check('yenisi alınamazsa: yükleme başarısız sayılır (yeniden denenir), eldeki liste gerçek yaşıyla durur', z3.son === false && z3.Z.hata && z3.Z.n === 399 && z3.Z.eski);
    hedef = L.worker; }
  // tarayıcı önbelleğinden 5 gün sonra gelen aynı yanıt: başlık an taşır, yaş büyür
  alindi = Date.now() - 5 * 864e5; delete SUP.iss; await L.load('10'); await kur(() => L.supEksik());
  check('yaş verinin anından: 5 gün; inmeyen operatör dosyası sayılır', Math.abs(L.yasMs() - 5 * 864e5) < 5000 && L.supEksik().n - L.supEksik().inen > 0, JSON.stringify([L.yasMs() / 864e5, L.supEksik()]));
  // iş parçacığı kurulamazsa: hata bildirilir, CelesTrak'a doğrudan istek gitmez, sonraki denemeler asılı kalmaz
  await kur(() => istek.some((u) => /celestrak\.org/.test(u)));                    // L'nin arka plandaki tazelemesi (5 günlük liste) bitsin: aşağıda sayılmasın
  const M = new SatLayer(new THREE.Scene(), el()); M.worker.bozuk = true; istek.length = 0; const q = M.load(); M.worker.onerror({}); const r1 = await q, r2 = await M.load();
  check('çalışmayan iş parçacığı: yükleme başarısız biter, CelesTrak doğrudan sorulmaz', r1 === false && r2 === false && !istek.length && M.info.status === 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.', M.info.status);
  check('arama notu: liste yokken "bulunamadı" denmez', M.aramaNotu() === M.info.status && L.aramaNotu() === 'Eşleşen uydu yok');
}
console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti'); process.exit(fail ? 1 : 0);
