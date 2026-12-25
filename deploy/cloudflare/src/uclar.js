// LS19 veri vekilinin Cloudflare Pages Functions sürümü. Uç noktalar, parametreler, doğrulama, durum kodları ve yanıt biçimleri api/*.js
// (Vercel) ve web/sunucu.py (yerel) ile aynıdır; kurallar ve dönüşümler ortak modülden gelir (api/_ortak.js).
// Workers Free sınırına göre tasarım (istek başına 10 ms CPU, 128 MB bellek):
//   · Büyük veri İŞLEVDE AYRIŞTIRILMAZ ve belleğe alınmaz (akış olarak geçer). CelesTrak etkin listesi (~7 MB) ve SupGP dosyaları özel kopyadan bayt bayt aktarılır; asteroit
//     kümeleri, Sentry ve fırlatma kataloğu GitHub Actions'ta önceden hazırlanıp gzip'lenir (veri/yayimla.mjs → "cf-veri" Release'i).
//   · Küresel hız sınırı isteyen kaynaklar (CelesTrak toplu grupları: 2 saatte bir; JPL küme sorguları: sırayla; Launch Library 2: IP başına
//     saatte 15) tek merkezden çekilir. Workers'tan doğrudan giden istekler yalnız tekil, küçük sorgulardır (tek uydu, tek asteroit, Horizons).
import { PERIODS, SUP_FILES, GP_GROUPS, NORAD_OK, DES_OK, horizonsGirdi, sbdbGecerli, gpTekKayit, celestrakGroupUrl, celestrakCatnrUrl, celestrakSupUrl,
  sbdbOneUrl, SENTRY_URL, compactSentry, sentryBody, versionsBody, horizonsQuery, horizonsHazirAd } from '../../../api/_ortak.js';
import { RLL_NEXT, LL2_TAZE_MS, buildCatalog } from '../../../web/js/launchdata.js';
import { ortam } from './ortam.js';
import { karmaKatalog, KARMA_MS } from './firlatma.js';
import { getir, getirAkis, celestrakIle, metin, KaynakHatasi } from './kaynak.js';
import { onbellekli, akisli, bellekDurumu } from './onbellek.js';
import { json, hata, kayittan, akistan } from './yanit.js';

const enc = new TextEncoder();
const gzipli = (g) => g.headers.get('content-encoding') === 'gzip';
const kisa = (e) => String((e && e.message) || e).slice(0, 160);
export function baglam(context) {
  const u = new URL(context.request.url);
  return { o: ortam(context.env), url: u, q: u.searchParams, host: u.host, waitUntil: context.waitUntil ? (p) => context.waitUntil(p) : null };
}
// verinin kaynaktan alındığı an (ms). Yaş değil an gider: tarayıcı yanıtı önbellekten yeniden kullanınca yazılı yaş eski kalırdı. Bilinmiyorsa başlık yok
// (tarayıcı en yeni yörünge çağından alt sınır bulur)
const zamanBasligi = (veriT) => (veriT ? { 'X-LS19-T': String(veriT) } : {});
// kaynak alınamadı: `hata` ziyaretçiye gösterilebilecek cümle, `ayrinti` teknik neden (tarayıcı yalnız konsola yazar)
const veriYok = (msg, e) => json({ hata: msg, ayrinti: kisa(e) }, { status: 503 });

// ---------------------------------------------------------------- CelesTrak: özel kopya (LS19-data) ya da CelesTrak'ın kendisi
const KOPYA_TTL = 1800;                // kopya GitHub'dan okunur (CelesTrak'tan değil): yarım saatte bir tazelenebilir; kopyanın kendisi 2 saatte bir yenilenir
// kopyadaki dosyanın son başarılı indirildiği an (meta.json `indirme`; eski kopyada yalnız ortak `t` vardı)
async function kopyaZamani(b, dosya) {
  const zaman = (buf) => { const m = JSON.parse(metin(buf)), t = Number(m.indirme?.[dosya] ?? m.t); if (!Number.isFinite(t)) throw new Error('meta.json'); return t; };
  const r = await onbellekli(b, { key: 'kopya:meta', ttl: 300, stale: 86400, bekle: b.o.yayimBekle, loader: async () => {
    const g = await getir(b.o, b.o.dataRaw + 'meta.json', { tries: 1, timeoutMs: 8000, redirect: 'manual', headers: { Authorization: 'token ' + b.o.token } });
    zaman(g.buf);
    return { buf: g.buf, meta: {} };
  } });
  return zaman(r.entry.buf);
}
// OMM JSON dizisi: önce kopya (jeton varsa), olmazsa CelesTrak. Gövde ayrıştırılmaz, belleğe alınmaz ve JS'te okunmaz: gzip'li gelir,
// açılmadan akış olarak istemciye ve Cache API'ye gider (onbellek.js akisli). Kopyadan gelen kayıt 30 dk, CelesTrak'tan gelen 2 sa taze sayılır.
// CelesTrak aynı dosyanın 2 saatten sık indirilmesini istemez: kopya okunamadığında elde 2 saatten yeni veri varsa CelesTrak'a gidilmez, eldeki sunulur.
async function celestrakListesi(b, { key, mirrorFile, url, etiket }) {
  return akisli(b, { key, ttl: PERIODS.gp, stale: 3 * 86400, bekle: b.o.bekle, loader: async (son) => {
    let ilkHata = null;
    if (mirrorFile && b.o.token) {
      try {
        const g = await getirAkis(b.o, b.o.dataRaw + mirrorFile, { tries: 2, timeoutMs: 30000, identity: false, redirect: 'manual', headers: { Authorization: 'token ' + b.o.token } });
        const uz = g.headers.get('content-length');
        if (uz !== null && Number(uz) < 64) { await g.body.cancel(); throw new Error('kopya boş'); }
        let veriT = null; try { veriT = await kopyaZamani(b, mirrorFile); } catch (e) { /* üst bilgi isteğe bağlı */ }
        return { body: g.body, meta: { ct: 'application/json; charset=utf-8', ce: gzipli(g), ttl: KOPYA_TTL, veriT, h: { 'X-LS19-Kaynak': encodeURIComponent(etiket + 'CelesTrak kopyası') } } };
      } catch (e) { ilkHata = e; }
    }
    // CelesTrak: aynı grup 2 saatten sık indirilmez (ttl 2 sa, veri merkezi başına); başarısız indirme de yarım saat yinelenmez
    if (son && Date.now() - (son.veriT || son.t) < PERIODS.gp * 1000) throw ilkHata || new Error('2 saat dolmadı');
    try {
      const g = await celestrakIle(b, url, b.o.bekle.ret, async () => {
        const y = await getirAkis(b.o, url, { tries: 1, timeoutMs: 20000, identity: false });
        if (!/json/i.test(y.headers.get('content-type') || '')) { await y.body.cancel(); throw new Error('beklenmeyen yanıt'); }   // hata iletileri düz metin/HTML
        return y;
      });
      return { body: g.body, meta: { ct: 'application/json; charset=utf-8', ce: gzipli(g), ttl: PERIODS.gp, veriT: Date.now(), h: { 'X-LS19-Kaynak': encodeURIComponent(etiket + 'CelesTrak') } } };
    } catch (e) { throw ilkHata ? new Error(`kopya: ${kisa(ilkHata)} · CelesTrak: ${kisa(e)}`) : e; }                 // kopya da denenmişse kısa beklenir (kopya düzelebilir)
  } });
}
const celestrakYaniti = (r) => akistan(r, { maxAge: 600, swr: 6 * PERIODS.gp, headers: zamanBasligi(r.meta.veriT) });

// /api/gp?group=active[&fmt=col] · /api/gp?catnr=N
// fmt=col: Vercel sürümü sütunlu biçim ({ n, cols }) üretir; burada üretilmez, ham OMM dizisi döner (7 MB'lık JSON'u ayrıştırıp dönüştürmek
// 10 ms CPU sınırını aşar). İstemci ikisini de açar (web/js/gpdata.js ommFromColumns: dizi gelirse olduğu gibi kullanır).
export async function gp(b) {
  if (b.q.has('catnr')) return tekUydu(b, b.q.get('catnr'));
  const group = b.q.get('group') || 'active';
  if (!GP_GROUPS.has(group)) return hata('bilinmeyen grup', 400);
  try {
    return celestrakYaniti(await celestrakListesi(b, { key: 'gp:' + group, mirrorFile: group === 'active' ? 'gp_active.json' : null, url: celestrakGroupUrl(group), etiket: '' }));
  } catch (e) { return veriYok('CelesTrak verisi alınamadı', e); }
}
async function tekUydu(b, s) {
  if (!NORAD_OK(s)) return hata('geçersiz NORAD numarası', 400);
  const n = +s;
  let r;
  try {
    r = await onbellekli(b, { key: 'gp:catnr:' + n, ttl: PERIODS.gp, stale: 86400, bekle: b.o.bekle, loader: async () => {
      const g = await celestrakIle(b, celestrakCatnrUrl(n), b.o.bekle.hata, () => getir(b.o, celestrakCatnrUrl(n), { tries: 1, timeoutMs: 4000 }));        // CelesTrak Cloudflare IP'lerini sık sık reddeder: kısa bekle, tarayıcı kendisi sorar (satlayer.js)
      const txt = metin(g.buf), kayit = gpTekKayit(txt, n);
      if (kayit === null) throw new KaynakHatasi('beklenmeyen yanıt');                          // bakım sayfası, boş gövde, "has not updated…": kayıt yok sayılmaz
      if (!kayit) return { buf: enc.encode(JSON.stringify({ hata: 'güncel yörünge verisi yok' })).buffer, meta: { status: 404 } };
      return { buf: g.buf, meta: { ct: 'application/json; charset=utf-8', veriT: Date.now(), h: { 'X-LS19-Kaynak': 'CelesTrak' } } };
    } });
  } catch (e) { return veriYok('CelesTrak verisi alınamadı', e); }
  return kayittan(r, { maxAge: 600, swr: 6 * PERIODS.gp });
}

// /api/supgp?file=iss — CelesTrak Supplemental GP (operatörlerin kendi yörünge çözümleri)
export async function supgp(b) {
  const f = b.q.get('file') || '';
  if (!SUP_FILES.has(f)) return hata('bilinmeyen dosya', 400);
  try { return celestrakYaniti(await celestrakListesi(b, { key: 'sup:' + f, mirrorFile: `sup_${f}.json`, url: celestrakSupUrl(f), etiket: 'SupGP · ' })); }
  catch (e) { return veriYok('SupGP verisi alınamadı', e); }
}

// ---------------------------------------------------------------- hazır veri kümeleri ("cf-veri" Release'i; veri/yayimla.mjs)
let manifestCache = { t: -1, m: null };
// → { m, bayat }: bayat, Release'e ulaşılamadığı için eski manifest sunuluyor
async function manifestAl(b) {
  const r = await onbellekli(b, { key: 'yayim:manifest', ttl: 120, stale: 30 * 86400, bekle: b.o.yayimBekle, loader: async () => {
    const g = await getir(b.o, b.o.cfVeri + 'manifest.json', { tries: 1, timeoutMs: 10000 });
    const m = JSON.parse(metin(g.buf));
    if (!m || m.surum !== 1 || typeof m.dosyalar !== 'object') throw new Error('manifest biçimi');
    return { buf: g.buf, meta: {} };
  } });
  if (manifestCache.t !== r.entry.meta.t) manifestCache = { t: r.entry.meta.t, m: JSON.parse(metin(r.entry.buf)) };
  return { m: manifestCache.m, bayat: r.katman === 'bayat' };
}
export const yayimManifesti = async (b) => (await manifestAl(b)).m;
const kayitAl = (m, ad) => { const d = m && m.dosyalar[ad]; return d && /^[a-z0-9_]+-[0-9a-f]{12}\.json\.gz$/.test(d.dosya || '') && Number.isFinite(d.t) ? d : null; };
// dosya adı içerik özetini taşır: kayıt hiç değişmez, uzun süre tutulur. Gövde akış olarak geçer (asteroit kümesi gzip 2+ MB).
async function hazirAkis(b, ad, d) {
  return akisli(b, { key: 'yayim:' + d.dosya, ttl: 30 * 86400, stale: 30 * 86400, bekle: b.o.yayimBekle, loader: async () => {
    const g = await getirAkis(b.o, b.o.cfVeri + d.dosya, { tries: 1, timeoutMs: 30000 });
    const uz = g.headers.get('content-length');
    if (uz !== null && Number(uz) !== d.bayt) { await g.body.cancel(); throw new Error(ad + ': boyut tutmuyor'); }
    return { body: g.body, meta: { ct: 'application/json; charset=utf-8', enc: 'gzip', h: d.kaynak ? { 'X-LS19-Kaynak': encodeURIComponent(d.kaynak) } : {} } };
  } });
}
const hazirYanit = (r, d, period) => akistan(r, { maxAge: Math.min(period, 3600), swr: 2 * period, headers: { ...zamanBasligi(d.t), 'X-LS19-Hazir': '1' } });
// Yedek: derlemede siteye eklenen kopya (dist/hazir/, veri/kopyala.mjs). GitHub, Cloudflare'in paylaşımlı çıkış IP'lerine 429 verebilir; o zaman
// önbelleği soğuk veri merkezi bu kopyayı sunar (en çok son dağıtım kadar eski; X-LS19-T gerçek anı söyler). ASSETS okuması dış istek değildir.
let yerelManifest = null;
async function yerelKayit(b, ad) {
  if (!b.o.varlik) return null;
  try {
    if (!yerelManifest) {
      const r = await b.o.varlik.fetch(new URL('/hazir/manifest.json', b.url));
      if (r.status !== 200) { await r.body?.cancel(); return null; }
      yerelManifest = await r.json();
    }
    return kayitAl(yerelManifest, ad);
  } catch (e) { return null; }
}
async function yerelAkis(b, d) {
  const r = await b.o.varlik.fetch(new URL('/hazir/' + d.dosya, b.url));
  if (r.status !== 200 || !r.body) { await r.body?.cancel(); throw new Error('derleme kopyası yok'); }
  return { body: r.body, katman: 'derleme', meta: { ct: 'application/json; charset=utf-8', enc: 'gzip', h: d.kaynak ? { 'X-LS19-Kaynak': encodeURIComponent(d.kaynak) } : {} } };
}
// Hazır küme: elde olanların en yenisi. Sıra: manifestteki sürüm (Cache API'de ya da GitHub'da) → bu yalıtımın son sunduğu sürüm → derleme kopyası.
// GitHub'a gitme sıklığını önbellek katmanının hata kaydı sınırlar (küme ve dosya başına; o.yayimBekle): bir kümenin arızası ötekileri ya da
// önbellekteki veriyi engellemez.
const SON_SUNULAN = new Map();
async function hazirAl(b, ad) {
  let y = null, ilkHata = null; const aday = [];
  try { const x = await manifestAl(b); y = x.bayat; const d = kayitAl(x.m, ad); if (!d) throw new Error(ad + ' yayımlanmamış'); aday.push(d); } catch (e) { y = true; ilkHata = e; }
  const son = SON_SUNULAN.get(ad), dene = async (d, yerel) => { const r = yerel ? await yerelAkis(b, d) : await hazirAkis(b, ad, d); if (!yerel) SON_SUNULAN.set(ad, d); return { d, r }; };
  if (son && !aday.some((d) => d.dosya === son.dosya)) aday.push(son);
  const yd = y ? await yerelKayit(b, ad) : null;                                        // manifest tazeyse derleme kopyasına ancak dosya inmezse bakılır
  const sira = [...aday.map((d) => [d, false]), ...(yd ? [[yd, true]] : [])].sort((p, q) => q[0].t - p[0].t);
  for (const [d, yerel] of sira) { try { return await dene(d, yerel); } catch (e) { ilkHata = ilkHata || e; } }
  if (!yd) { const d = await yerelKayit(b, ad); if (d) { try { return await dene(d, true); } catch (e) { ilkHata = ilkHata || e; } } }
  throw ilkHata;
}
const hazir = async (b, ad, period) => { const { d, r } = await hazirAl(b, ad); return hazirYanit(r, d, r.katman === 'derleme' ? Math.min(period, 600) : period); };

// /api/asteroids?set=neo|mb — JPL SBDB (sütunlu). Canlı yedek yok: on binlerce satırı işlevde dönüştürmek CPU sınırını aşar.
export async function asteroids(b) {
  const set = b.q.get('set') || 'neo';
  if (!['neo', 'mb'].includes(set)) return hata('bilinmeyen küme', 400);
  try { return await hazir(b, 'asteroids_' + set, PERIODS[set]); }
  catch (e) { return veriYok('JPL SBDB verisi alınamadı', e); }
}

// /api/sentry — hazır küme; yoksa JPL'den canlı (liste küçük: ~2 bin kayıt)
export async function sentry(b) {
  try { return await hazir(b, 'sentry', PERIODS.sentry); } catch (e0) {
    try {
      const r = await onbellekli(b, { key: 'canli:sentry', ttl: PERIODS.sentry, stale: 7 * 86400, bekle: b.o.bekle, loader: async () => {
        const g = await getir(b.o, SENTRY_URL, { tries: 2, timeoutMs: 30000 });
        return { buf: enc.encode(JSON.stringify(sentryBody(compactSentry(JSON.parse(metin(g.buf)))))).buffer, meta: { ct: 'application/json; charset=utf-8' } };
      } });
      return kayittan(r, { maxAge: 3600, swr: 7 * PERIODS.sentry });
    } catch (e) { return veriYok('Sentry verisi alınamadı', e); }
  }
}

// /api/launches — hazır katalog (GitHub Actions 30 dakikada bir LL2'den üretir). Launch Library 2 anahtarsız IP başına saatte 15 istek verir ve
// Cloudflare'in çıkış IP'leri paylaşımlıdır: Workers LL2'yi HİÇ sormaz. Hazır katalog yoksa ya da LL2_TAZE_MS'ten (6 saat; tarayıcıdaki katalogSec ile
// aynı ölçüt) eskiyse sonraki 5 fırlatma RocketLaunch.Live'ın ücretsiz akışından alınır, gerisi (sonraki haftalar ve son fırlatmalar) en çok 3 günlük
// LL2 kataloğundan gelir (firlatma.js karmaKatalog): GitHub zamanlanmış işleri saatlerce atlayabilir, takvim o zaman da 5 kayda düşmez. Karma katalogun
// kodu 'rll' kalır; tarayıcı onu görünce LL2'yi kendisi de dener (web/js/launches.js, CORS açık).
export async function launches(b) {
  let eskiHazir = null;
  try {
    const h = await hazirAl(b, 'launches');
    if (Date.now() - h.d.t < LL2_TAZE_MS) return hazirYanit(h.r, h.d, h.r.katman === 'derleme' ? 600 : PERIODS.launch);
    eskiHazir = h;
  } catch (e0) { /* yedeğe geç */ }
  try {
    const r = await onbellekli(b, { key: 'canli:rll:' + (eskiHazir ? eskiHazir.d.dosya : '-'), ttl: 600, stale: 3600, bekle: b.o.bekle, loader: async () => {
      const g = await getir(b.o, RLL_NEXT, { tries: 2, timeoutMs: 20000 }), j = JSON.parse(metin(g.buf));
      if (!Array.isArray(j.result) || !j.result.length) throw new KaynakHatasi('boş yanıt');
      let cat = buildCatalog('rll', j.result, []);
      if (eskiHazir && Date.now() - eskiHazir.d.t < KARMA_MS) {                         // gövde ancak yedek gelince okunur: gelmezse aşağıda olduğu gibi sunulur
        try { cat = karmaKatalog(cat, await new Response(eskiHazir.r.body.pipeThrough(new DecompressionStream('gzip'))).json()); } catch (e) { /* yalnız yedek */ }
      }
      return { buf: enc.encode(JSON.stringify(cat)).buffer, meta: { ct: 'application/json; charset=utf-8', h: { 'X-LS19-Kaynak': encodeURIComponent(cat.kaynak) } } };
    } });
    if (eskiHazir && !eskiHazir.r.body.locked) eskiHazir.r.body.cancel().catch(() => {});
    return kayittan(r, { maxAge: 300, swr: 600 });
  } catch (e) {
    if (eskiHazir) return hazirYanit(eskiHazir.r, eskiHazir.d, 600);                 // eski LL2 kataloğu, yedek de yoksa
    return veriYok('Fırlatma verisi alınamadı', e);
  }
}

// ---------------------------------------------------------------- JPL tekil sorgular
// /api/sbdb?des=99942 — tek cisim (JPL yanıtı olduğu gibi)
export async function sbdb(b) {
  const des = (b.q.get('des') || '').trim();
  if (!DES_OK.test(des)) return hata('geçersiz tanım', 400);
  try {
    const r = await onbellekli(b, { key: 'sbdb:' + des, ttl: 86400, stale: 7 * 86400, bekle: b.o.bekle, loader: async () => {
      const g = await getir(b.o, sbdbOneUrl(des), { tries: 2, timeoutMs: 30000, identity: true });
      if (!sbdbGecerli(metin(g.buf))) throw new KaynakHatasi('beklenmeyen yanıt');
      return { buf: g.buf, meta: { ct: 'application/json; charset=utf-8' } };
    } });
    return kayittan(r, { maxAge: 3600, swr: 7 * 86400 });
  } catch (e) { return veriYok('SBDB verisi alınamadı', e); }
}
// /api/horizons?cmd=-85&start=…&stop=…&step=10m — yalnız Ay uyduları katmanının hedefleri (HZ_TARGETS)
export async function horizons(b) {
  const cmd = b.q.get('cmd') || '', step = b.q.get('step') || '10m', start = b.q.get('start') || '', stop = b.q.get('stop') || '';
  const h = horizonsGirdi(cmd, start, stop, step); if (h) return hata(h, 400);
  // Canlı Gökyüzü'nün bugünkü sorgusu herkes için aynıdır ve hazır yayımlanır (yayimla.mjs): JPL'i yüzlerce veri merkezi ayrı ayrı sormaz
  const ad = horizonsHazirAd(cmd, start, stop, step);
  if (ad) try { if (kayitAl((await manifestAl(b)).m, ad)) return await hazir(b, ad, 43200); } catch (e) { /* canlı sorguya geç */ }
  try {
    const r = await onbellekli(b, { key: `hz:${cmd}|${start}|${stop}|${step}`, ttl: 43200, stale: 7 * 86400, bekle: b.o.bekle, loader: async () => {
      const out = await horizonsQuery(cmd, start, stop, step, async (u) => JSON.parse(metin((await getir(b.o, u, { tries: 2, timeoutMs: 30000 })).buf)));
      return { buf: enc.encode(JSON.stringify(out)).buffer, meta: { ct: 'application/json; charset=utf-8' } };
    } });
    return kayittan(r, { maxAge: 3600, swr: 86400 });
  } catch (e) { return veriYok('Horizons verisi alınamadı', e); }
}

// /api/surum — zaman kovaları (Vercel ile aynı "bulut" kipi)
export const surum = () => json(versionsBody(Date.now(), 'bulut'), { maxAge: 30 });

// /api/durum — işletim denetimi: hangi parçalar yapılandırılmış (değer değil, yalnız var/yok), hazır kümelerin yaşı. Sır içermez.
export async function durum(b) {
  let yayim = null;
  try {
    const m = await yayimManifesti(b), now = Date.now();
    yayim = Object.fromEntries(Object.entries(m.dosyalar).filter(([k]) => !k.startsWith('hz_')).map(([k, d]) => [k, { yas_s: Math.round((now - d.t) / 1000), n: d.n ?? null, bayt: d.bayt }]));
  } catch (e) { yayim = { hata: kisa(e) }; }
  return json({ sunucu: 'LS19 · Cloudflare Pages Functions', mod: 'bulut', simdi: Date.now(),
    yapilandirma: { veri_jetonu: !!b.o.token, arsiv: { bayrak: b.o.arsivBayrak, depo: b.o.arsivDepo ? 'r2' : 'yok' }, test_kaynagi: !!b.o.test },
    hazir_veri: yayim, bellek: bellekDurumu() });
}
