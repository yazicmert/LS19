// Uydu listesinin iş parçacığı yolu (js/satveri.js, sats.js, gpdata.js tabloYaz/OmmTablo, satlayer.js) — Node 20+: cd web && node test/test_satveri.js
//  1) sütunlu tablo: her kayıt birebir geri gelir (eksik alan, null, metin, iç içe kayıt); sayılar kopyalanmadan aktarılır
//  2) SatVeri: vekil, metin, bozuk yanıt; SupGP birleştirmesi eski ana iş parçacığı yoluyla aynı; ek uydular; ham liste bir kez gönderilir
//  3) SatLayer: yükleme, operatör verisi, arada başlayan yeni yükleme, çalışmayan iş parçacığı
import { register } from 'node:module'; register('./importmap_loader.mjs', import.meta.url);
import { deepStrictEqual as esit } from 'node:assert';
import { gpListe, mergeSupGP, OmmTablo, tabloYaz } from '../js/gpdata.js';
import { SatVeri } from '../js/satveri.js';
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
let vekil = 200, gecik = 0, alindi = Date.now() - 60e3; const istek = [];
globalThis.fetch = async (u) => { u = String(u); istek.push(u); if (gecik) await bekle(gecik); if (u.includes('celestrak.org')) throw new TypeError('ağ');
  const f = (u.match(/file=(\w+)/) || [])[1], d = f ? SUP[f] : u.includes('api/gp') ? GP : null; const st = d ? vekil : 404;
  return { ok: st === 200, status: st, headers: new Headers({ 'X-LS19-T': String(alindi), 'X-LS19-Kaynak': encodeURIComponent('CelesTrak kopyası') }), json: async () => (st === 200 ? structuredClone(d) : { hata: 'yoğun' }) }; };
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

// ---------------------------------------------------------------- 3) SatLayer + gerçek iş parçacığı kodu
{ const el = () => ({ style: {}, className: '', appendChild() {}, append() {}, remove() {}, setAttribute() {}, classList: { toggle() {}, add() {}, remove() {} }, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } }) });
  globalThis.document = { createElement: el, documentElement: { lang: 'tr', classList: { add() {}, remove() {} } }, querySelectorAll: () => [], addEventListener() {}, body: el() }; globalThis.window = { devicePixelRatio: 1 }; globalThis.localStorage = { getItem: (k) => (k === 'ls19.lang' ? 'tr' : null), setItem() {} };
  let hedef = null, isci = null; globalThis.self = globalThis; globalThis.onmessage = null; globalThis.postMessage = (m, t) => { const c = structuredClone(m, { transfer: t || [] }); setTimeout(() => hedef.onmessage({ data: c }), 0); };
  globalThis.Worker = class { constructor(u) { if (/sats\.js/.test(u)) hedef = this; } postMessage(m) { m = structuredClone(m); if (this.bozuk) return; setTimeout(() => isci({ data: m }), 0); } terminate() {} };
  await import('../js/sats.js'); isci = globalThis.onmessage; const THREE = await import('three'), { SatLayer } = await import('../js/satlayer.js');
  const L = new SatLayer(new THREE.Scene(), el(), null); let veri = 0; L.onData = () => { veri++; }; const kur = async (f) => { for (let i = 0; i < 200 && !f(); i++) await bekle(5); return f(); };
  const r = await L.load('7'); const once = L.byId; await kur(() => L.supStats && L.n);
  check('yükleme: istek iş parçacığından gider; liste kurulana dek byId boş; sonra uydular, kaynak, yaş', r === true && once === null && L.n === 399 && L.names[1] === 'STARLINK-1' && L.famKeys[1].startsWith('starlink') && L.src.kaynak === 'CelesTrak kopyası' && istek.some((u) => /api\/gp\?group=active&fmt=col&v=7/.test(u)), `${L.n} uydu`);
  await kur(() => L.byId.get(40001)._sup); const k = L.byId.get(40001);
  check('operatör verisi arkadan gelir: kayıt SupGP\'den, gpRecord ham GP\'den, dosya sayıları dolu; dosyalar bir kez bildirilir', k._sup.file === 'starlink' && !L.gpRecord(40001)._sup && L.gpRecord(40001).EPOCH === GP[1].EPOCH && L.supStats.starlink === 300 && L.omm.length === 399 && L.gp.length === 399 && L.gp === L.gp && veri === 2, `${veri} bildirim`);
  const s = L.satrec(40001); check('satrec yalnız istenen kayıttan kurulur', !!s && !s.error && L.satrec(1) === null);
  await L.load('7b'); await kur(() => veri >= 3 && L.byId.get(40001)); await bekle(30); check('yenilemede liste operatör verisiyle bir kez kurulur (ara liste gösterilmez)', veri === 3 && L.byId.get(40001)._sup.file === 'starlink', `${veri - 2} kurulum`);
  gecik = 15; const p1 = L.load('8'), p2 = L.load('9'); const [x, y] = await Promise.all([p1, p2]); gecik = 0; const gp = L.gpNo; await bekle(30);
  check('arada yeni yükleme başlarsa eskisi uygulanmaz', x === undefined && y === true && L.gpNo === gp && L.n === 399);
  // tarayıcı önbelleğinden 5 gün sonra gelen aynı yanıt: başlık an taşır, yaş büyür
  alindi = Date.now() - 5 * 864e5; delete SUP.iss; await L.load('10'); await kur(() => L.supEksik());
  check('yaş verinin anından: 5 gün; inmeyen operatör dosyası sayılır', Math.abs(L.yasMs() - 5 * 864e5) < 5000 && L.supEksik().n - L.supEksik().inen > 0, JSON.stringify([L.yasMs() / 864e5, L.supEksik()]));
  // iş parçacığı kurulamazsa: hata bildirilir, CelesTrak'a doğrudan istek gitmez, sonraki denemeler asılı kalmaz
  const M = new SatLayer(new THREE.Scene(), el(), null); M.worker.bozuk = true; istek.length = 0; const q = M.load(); M.worker.onerror({}); const r1 = await q, r2 = await M.load();
  check('çalışmayan iş parçacığı: yükleme başarısız biter, CelesTrak doğrudan sorulmaz', r1 === false && r2 === false && !istek.length && M.info.status === 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.', M.info.status);
  check('arama notu: liste yokken "bulunamadı" denmez', M.aramaNotu() === M.info.status && L.aramaNotu() === 'Eşleşen uydu yok');
}
console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti'); process.exit(fail ? 1 : 0);
