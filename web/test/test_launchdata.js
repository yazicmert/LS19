// Fırlatma kataloğu: kaynak kayıtlarının küçük biçime çevrilmesi (LL2, RocketLaunch.Live), takvim seçimi, geri sayım ve T-0 kesinliği,
// son fırlatmaların uydu kataloğuyla COSPAR eşleşmesi (js/launchdata.js, js/launchcal.js). Örnek kayıtlar: test/fixtures/ll2_*.json, rll_next.json.
import fs from 'fs';
import { bekliyor, donemSonu, katalogSec, buildCatalog, nextLaunches, countdown, catalogObjects, precRank, PREC, CREDITS, LAUNCH_PERIOD_S } from '../js/launchdata.js';
import { cdText, whenText } from '../js/launchcal.js';

let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('HATA', m); } else console.log('tamam', m); };
const fx = (f) => JSON.parse(fs.readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8'));

const cat = buildCatalog('ll2', fx('ll2_upcoming.json').results, fx('ll2_previous.json').results, 123);
ok(cat.kod === 'll2' && cat.t === 123 && cat.kaynak === CREDITS.ll2.t && cat.yaklasan.length === 5 && cat.gecmis.length === 3, 'katalog: kaynak, zaman, NET\'siz kayıt atlanır');
ok(LAUNCH_PERIOD_S === 1800 && (3600 / LAUNCH_PERIOD_S) * 2 === 4, '30 dk yenileme: yenileme başına 2 istek, saatte 4 (LL2 sınırı 15)');
ok(PREC.every((p, i) => precRank(p) === i) && precRank('bilinmeyen') === precRank('gun'), 'kesinlik ölçeği; bilinmeyen kesinlik gün sayılır');

// takvim: sıradaki 3 fırlatma; bir saatten uzun süre önce kalkması gerekenler düşer
const now = Date.parse('2026-11-06T22:00:00Z');
const next = nextLaunches(cat, now, 3);
ok(next.map((l) => l.id).join() === 'u-2,u-1,u-4', 'sıradaki 3 fırlatma zaman sırasıyla: ' + next.map((l) => l.id).join());
ok(nextLaunches(cat, Date.parse('2026-11-07T01:30:00Z'), 1)[0].id === 'u-1', 'T-0 geçtikten sonra 1 saat daha listede (T+)');
ok(nextLaunches(cat, Date.parse('2026-11-07T02:00:00Z'), 1)[0].id === 'u-4', '1 saatten sonra listeden düşer');
ok(nextLaunches(null).length === 0, 'veri yoksa boş');
{
  // kaba kesinlikte net dönemin başıdır (00:00Z): dönem bitmeden listeden düşmez
  const U = (s) => Date.parse(s + 'Z'), k = (kesinlik, net) => ({ durum: 'tbd', kesinlik, net: U(net) }), var_ = (l, s) => bekliyor(l, U(s));
  ok(var_(k('gun', '2026-12-25T00:00:00'), '2026-12-25T20:00:00') && !var_(k('gun', '2026-12-25T00:00:00'), '2026-12-26T00:01:00'), 'günü belli fırlatma o gün boyunca listede');
  ok(var_(k('hafta', '2026-12-21T00:00:00'), '2026-12-26T12:00:00') && var_(k('ay', '2026-12-01T00:00:00'), '2026-12-31T23:00:00') && !var_(k('ay', '2026-12-01T00:00:00'), '2027-01-01T01:00:00'), 'hafta ve ay kesinliği dönem sonuna dek');
  ok([['ceyrek', '2027-01-01'], ['yariyil', '2027-01-01'], ['yil', '2027-01-01']].every(([p, s]) => donemSonu(k(p, '2026-10-01T00:00:00')) === U(s + 'T00:00:00')), 'çeyrek, yarıyıl ve yıl takvim sonunda biter');
  ok(!bekliyor({ ...k('yil', '2026-01-01T00:00:00'), durum: 'basarili' }, now), 'kalkmış fırlatma bekleyen sayılmaz');
  // aday kataloglar
  const s = 3600e3, c = (kod, saat) => ({ kod, t: now - saat * s });
  ok(katalogSec([c('ll2', 24 * 20), c('rll', 0)], now).kod === 'rll' && katalogSec([c('ll2', 2), c('rll', 0)], now).kod === 'll2' && katalogSec([c('ll2', 24), null], now).kod === 'll2' && katalogSec([null], now) === null, 'haftalar önceki LL2 kopyası taze yedeğin yerine geçmez; birkaç saatlik LL2 yeğlenir');
}
{
  // Launches.load: vekil yedeğe düştü, LL2 429, önbellekte eski kopya
  const { Launches } = await import('../js/launches.js'), bos = { yaklasan: [], gecmis: [] };
  const eski = { ...bos, kod: 'll2', t: Date.now() - 20 * 86400e3 }, rll = { ...bos, kod: 'rll', t: Date.now() };
  globalThis.caches = { open: async () => ({ match: async () => new Response(JSON.stringify(eski), { headers: { 'X-LS19-T': String(eski.t) } }), put: async () => {} }) };
  let vekil = rll; globalThis.fetch = async (u) => (/^api/.test(u) && vekil ? new Response(JSON.stringify(vekil)) : new Response('{}', { status: 429 }));
  const L = new Launches(); ok(await L.load() === true && L.cat.kod === 'rll', 'LL2 429: vekilin taze yedeği kalır');
  vekil = null; const M = new Launches(); ok(await M.load() === false && M.cat.kod === 'll2', 'hiçbiri alınamazsa eski kopya gösterilir ama yeniden denenir (false)');
  delete globalThis.caches; delete globalThis.fetch;
}

// geri sayım: saniye/dakika kesinliğinde tam, saatte ≈, gün ve kabasında yok
const u = Object.fromEntries(cat.yaklasan.map((l) => [l.id, l]));
const c1 = countdown(u['u-1'], now);
ok(c1.isaret === '−' && c1.s === Math.floor((Date.parse('2026-11-07T00:48:42Z') - now) / 1000) && !c1.yaklasik, 'saniye kesinliği: tam geri sayım');
ok(countdown(u['u-2'], now).yaklasik && countdown(u['u-3'], now) === null && countdown(u['u-5'], now) === null, 'saat kesinliği ≈; ay ve çeyrekte geri sayım yok');
ok(countdown({ ...u['u-1'], durum: 'bekleme' }, now) === null, 'bekletilen fırlatmada geri sayım işlemez');
ok(countdown(u['u-1'], Date.parse('2026-11-07T00:50:00Z')).isaret === '+', 'T-0 geçince T+');
ok(cdText(u['u-1'], now) === 'T− 02:48:42', 'geri sayım metni: ' + cdText(u['u-1'], now));
const u4 = cdText({ ...u['u-4'], durum: 'go' }, now); ok(u4 === 'T− 1g 14:00', 'bir günden uzun: ' + u4);
ok(cdText(u['u-2'], now) === '≈T− 01:35:00', 'saat kesinliğinde ≈: ' + cdText(u['u-2'], now));
ok(cdText(u['u-3'], now) === null, 'ay kesinliğinde geri sayım metni yok');
ok(/^Kasım 2026$/.test(whenText(u['u-3'], now)) && /^4\. çeyrek 2026$/.test(whenText(u['u-5'], now)), `kaba tarih: "${whenText(u['u-3'], now)}", "${whenText(u['u-5'], now)}"`);
ok(/≈/.test(whenText(u['u-2'], now)) && !/≈/.test(whenText(u['u-1'], now)), 'saat kesinliğinde zamanın önünde ≈');
{
  const tz = process.env.TZ, l = { net: Date.parse('2026-12-25T00:00:00Z'), kesinlik: 'gun' }; process.env.TZ = 'America/New_York';
  ok(/^25 Ara/.test(whenText(l, Date.parse('2026-12-20T12:00:00Z'))) && whenText(l, Date.parse('2026-12-24T12:00:00Z')) === 'Yarın', `günü belli fırlatma New York'ta da aynı gün: "${whenText(l, Date.parse('2026-12-20T12:00:00Z'))}"`);
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
}

// son fırlatmalar ↔ uydu kataloğu (OBJECT_ID = COSPAR + parça harfi)
const omm = [{ NORAD_CAT_ID: 1, OBJECT_NAME: 'STARLINK-A', OBJECT_ID: '2026-246A' }, { NORAD_CAT_ID: 3, OBJECT_NAME: 'STARLINK-AB', OBJECT_ID: '2026-246AB' },
  { NORAD_CAT_ID: 2, OBJECT_NAME: 'STARLINK-B', OBJECT_ID: '2026-246B' }, { NORAD_CAT_ID: 4, OBJECT_NAME: 'BASKA', OBJECT_ID: '2026-2460A' },
  { NORAD_CAT_ID: 5, OBJECT_NAME: 'BASKA2', OBJECT_ID: '2026-24A' }];
const m = catalogObjects('2026-246', omm);
ok(m.map((o) => o.parca).join() === '2026-246A,2026-246B,2026-246AB', 'COSPAR eşleşmesi: yalnız o fırlatmanın parçaları, harf sırasıyla (2026-2460, 2026-24 karışmaz)');
ok(catalogObjects(null, omm).length === 0 && catalogObjects('2026-246', null).length === 0, 'kod ya da katalog yoksa boş');
const fixOmm = fx('gp_active.json');
ok(catalogObjects('1998-067', fixOmm).some((o) => o.id === 25544), 'örnek katalogda ISS (1998-067A) bulunur');

// RocketLaunch.Live: sonuç bilgisi yoksa başarısız sayılmaz, tahmini ay kesinliği
const r = buildCatalog('rll', fx('rll_next.json').result, [], 1);
ok(r.kaynak === 'Data by RocketLaunch.Live' && r.yaklasan.every((l) => l.durum === 'tbd') && r.yaklasan.find((l) => l.id === 'rll-6300').kesinlik === 'ay', 'RocketLaunch.Live kayıtları');

// görev yükü ve görevin kendi sayfası (LL2 ayrıntılı kip): yük uçuşları ve araç, yalnız https bağlar, resmî sayfa önde
const gp = Object.fromEntries(cat.gecmis.map((l) => [l.id, l]));
const nvs = (gp['p-4'] || cat.gecmis.find((l) => /IRNSS/.test(l.gorev))).d.yuk;
ok(nvs.length === 2 && nvs[0].ad === 'NVS-03' && nvs[0].op === 'ISRO' && nvs[0].kg === 2250.5 && nvs[0].url === 'https://www.isro.gov.in/NVS03.html' && !nvs[0].wiki && Array.from(nvs[0].aciklama).length === 400 && nvs[1].adet === 3,
  'yük uçuşu: ad, işletmeci, kütle, kendi sitesi (http Vikipedi bağı atlandı), açıklama 400 kod noktasında kırpılır, adet; adsız yük atlanır');
const drg = cat.gecmis.find((l) => /Ornek Gorev/.test(l.gorev)).d.yuk;
ok(drg.length === 1 && drg[0].arac === true && drg[0].tur === 'Cargo Dragon 2' && drg[0].hedef === 'International Space Station', 'araç (spacecraft_stage): Cargo Dragon, hedef ISS');
const sl = cat.gecmis.find((l) => /Starlink/.test(l.gorev)).d;
ok(sl.gorevTur === 'Communications' && sl.site.length === 2 && sl.site[0].resmi === true && sl.site[0].u.startsWith('https://www.spacex.com') && !sl.site.some((x) => x.u.startsWith('http:')), 'görev türü ve kendi sayfası: resmî sayfa önde, http bağ atlanır');

// kaynak satırı: karma takvimde iki kaynak, bağlarıyla; tek kaynaklıda biri; geçmiş kayıtlar LL2'den
{
  const { kaynaklari, CREDITS: C } = await import('../js/launchdata.js'), { karmaKatalog } = await import('../../deploy/cloudflare/src/firlatma.js').catch(() => ({}));
  const rll = { kod: 'rll', kaynak: C.rll.t, t: 1, yaklasan: [{ id: 'rll-1', gorev: 'A', net: 5, cospar: null }], gecmis: [] }, ll2 = { kod: 'll2', kaynak: C.ll2.t, t: 1, yaklasan: [{ id: 'b', gorev: 'B', net: 9, cospar: null }], gecmis: [{ id: 'c', net: 1 }] };
  const karma = karmaKatalog ? karmaKatalog(rll, ll2) : { ...rll, kaynak: `${C.rll.t} · ${C.ll2.t}`, gecmis: ll2.gecmis }, u = (c, g) => kaynaklari(c, g).map((x) => x.u).join();
  ok(u(karma) === [C.rll.u, C.ll2.u].join() && u(karma, true) === C.ll2.u && u(rll) === C.rll.u && u(ll2) === C.ll2.u && u({ kod: 'rll' }) === C.rll.u && u({}) === C.ll2.u, 'karma takvimin kaynak satırı RocketLaunch.Live ve LL2\'yi bağlarıyla sayar');
}

// yük bırakıldı (LL2 durum 9): fırlatılmış sayılır, "Belirsiz" görünmez
{
  const { fromLL2, DONE, bekliyor: bk, LL2_UPCOMING, LL2_PREVIOUS } = await import('../js/launchdata.js'), { whenText: wt } = await import('../js/launchcal.js');
  const K = (id, d, net, np = 1) => ({ id, name: 'A | B', net, status: { id: d }, net_precision: { id: np } });
  const l9 = fromLL2(K('x', 9, '2026-12-21T21:13:57Z', 0));
  ok(l9.durum === 'birakildi' && DONE.has(l9.durum) && !bk(l9, l9.net + 60e3), 'LL2 durum 9 (Payload Deployed): yük bırakıldı, bekleyenlerde değil');
  ok(wt(fromLL2(K('y', 2, '2027-06-30T00:00:00Z', 12))) === '1. yarıyıl 2027' && wt(fromLL2(K('y', 2, '2027-12-31T00:00:00Z', 13))) === '2. yarıyıl 2027', 'yarıyıl kesinliği yarıyılıyla yazılır');
  // tarayıcıdaki kaynak seçimi: sahte ağ ve Cache Storage
  const { Launches } = await import('../js/launches.js'), { buildCatalog: bc } = await import('../js/launchdata.js');
  const eskiF = globalThis.fetch, eskiC = globalThis.caches; let depo = null, istek = [], yanit = {};
  globalThis.caches = { open: async () => ({ match: async () => depo && new Response(depo.b, { headers: depo.h }), put: async (u, r) => { depo = { b: await r.text(), h: Object.fromEntries(r.headers) }; } }) };
  globalThis.fetch = async (u) => { istek.push(u); const v = u.startsWith('api/') ? yanit.vekil : u === LL2_UPCOMING ? yanit.up : u === LL2_PREVIOUS ? yanit.prev : null; return v ? new Response(JSON.stringify(v)) : new Response('{}', { status: 429 }); };
  const iso = (dk) => new Date(Date.now() + dk * 60e3).toISOString(), U = { results: Array.from({ length: 30 }, (_, i) => K('u' + i, 1, iso(60 + i))) }, P = { results: Array.from({ length: 20 }, (_, i) => K('p' + i, 3, iso(-60 - i))) };
  const R5 = bc('rll', Array.from({ length: 5 }, (_, i) => ({ id: i, t0: iso(60 + i), missions: [{ name: 'M' }], vehicle: { name: 'V' } })), []);
  const dene = async (y, d = null) => { yanit = y; istek = []; depo = d; const L = new Launches(), r = await L.load(1); return { L, r, k: L.cat && L.cat.kod, n: L.cat && L.cat.yaklasan.length, g: L.cat && L.cat.gecmis.length, d: istek.filter((u) => /^https/.test(u)).length }; };
  let x = await dene({ vekil: bc('ll2', U.results, P.results) }); ok(x.k === 'll2' && x.d === 0 && x.r, 'vekilin taze LL2 kataloğu: tarayıcı LL2\'ye sormaz');
  x = await dene({ vekil: R5, up: U, prev: P }); ok(x.k === 'll2' && x.n === 30 && x.g === 20 && x.d === 2, 'vekil 5 kayıtlık yedekteyken tarayıcı LL2\'den 30+20 alır (2 istek)');
  const dolu = depo; x = await dene({ vekil: R5 }, dolu); ok(x.k === 'll2' && x.n === 30 && x.d === 0, '30 dk içinde ikinci açılış: önbellekten, istek yok');
  x = await dene({ vekil: R5 }); ok(x.k === 'rll' && x.n === 5 && x.r && !x.L.err, 'LL2 de yanıt vermezse 5 kayıtlık yedek, hata iletisi yok');
  x = await dene({ up: U }, { ...dolu, h: { ...dolu.h, 'x-ls19-t': String(Date.now() - 3600e3) } }); ok(x.n === 30 && x.g === 20 && JSON.parse(depo.b).gecmis.length === 20, 'geçmiş listesi alınamazsa önceki kopyanınki kalır (boş liste saklanmaz)');
  const bayat = bc('ll2', U.results.slice(0, 3), [], Date.now() - 3 * 86400e3);
  x = await dene({ vekil: bayat, up: U, prev: P }); ok(x.n === 30 && x.d === 2, 'vekilin 3 gündür yenilenmeyen kataloğu: tarayıcı LL2\'ye sorar');
  x = await dene({ vekil: bayat }); ok(x.n === 3 && x.r, 'LL2 de yoksa bayat katalog yine gösterilir');
  x = await dene({}); ok(!x.k && x.r === false && /alınamadı/.test(x.L.err), 'hiçbiri yoksa hata iletisi, sonraki denetimde yeniden');
  globalThis.fetch = eskiF; globalThis.caches = eskiC;
}
console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
