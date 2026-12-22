// Üç katmanlı önbellek, kaynağa giden isteği azaltmak ve CPU'yu düşük tutmak için:
//   1. bellek  — bu yalıtımın (isolate) belleği; bayt sınırlı LRU. Yalıtım ömrü kısa ve veri merkezine özgüdür.
//   2. kenar   — Cache API (caches.default): bu Cloudflare veri merkezinin paylaşımlı önbelleği. KÜRESEL DEĞİLDİR: her veri merkezi
//                kaynağa en çok ttl başına bir kez gider. (Pages işlevlerinde hem *.pages.dev hem özel alan adında çalışır: Cloudflare belgesi.)
//   3. kaynak  — yükleyici (loader). Aynı anahtar için bu yalıtımda aynı anda tek yükleme (eşzamanlı istekler aynı sözü bekler).
// Kaynak hata verirse en çok `stale` saniyelik eski kayıt "bayat" olarak döner (X-LS19-Bayat: 1); o da yoksa hata yukarı gider.
// Küresel hız sınırı GEREKEN kaynaklar (CelesTrak toplu grupları, JPL küme sorguları, Launch Library 2) burada değil, tek merkezden
// GitHub Actions'ta çekilir (veri/yayimla.mjs, LS19-data); Workers yalnız hazır baytları dağıtır.
import { reddedildi } from '../../../api/_ortak.js';

const MEM = new Map();
let memBytes = 0;
// yalıtım belleği 128 MB ve eşzamanlı isteklerce paylaşılır (Workers sınırları): önbellek en çok 32 MiB, tek kayıt en çok 8 MiB (etkin liste ~7 MB)
export const MEM_MAX = 32 * 1048576, ITEM_MAX = 8 * 1048576;
const INFLIGHT = new Map();

function memPut(key, entry) {
  const n = entry.buf.byteLength;
  if (n > ITEM_MAX) return;
  const old = MEM.get(key); if (old) { memBytes -= old.buf.byteLength; MEM.delete(key); }
  while (memBytes + n > MEM_MAX && MEM.size) { const [k, v] = MEM.entries().next().value; MEM.delete(k); memBytes -= v.buf.byteLength; }
  MEM.set(key, entry); memBytes += n;
}
function memGet(key) { const e = MEM.get(key); if (e) { MEM.delete(key); MEM.set(key, e); } return e || null; }
export const bellekDurumu = () => ({ kayit: MEM.size, bayt: memBytes, sinir: MEM_MAX });
export function bellekTemizle() { MEM.clear(); memBytes = 0; INFLIGHT.clear(); HATALAR.clear(); }

const anahtarIstegi = (host, key) => new Request(`https://${host}/__ls19/onbellek2/${encodeURIComponent(key)}`);
async function kenarGet(host, key) {
  try {
    if (typeof caches === 'undefined') return null;
    const r = await caches.default.match(anahtarIstegi(host, key));
    if (!r) return null;
    const meta = JSON.parse(r.headers.get('x-ls19-meta') || 'null');
    if (!meta || !Number.isFinite(meta.t)) return null;
    return { buf: await r.arrayBuffer(), meta };
  } catch (e) { return null; }
}
async function kenarPut(host, key, entry, staleS) {
  try {
    if (typeof caches === 'undefined') return;
    await caches.default.put(anahtarIstegi(host, key), new Response(entry.buf, { headers: {
      'content-type': 'application/octet-stream', 'cache-control': `public, max-age=${Math.max(60, Math.round(staleS))}`, 'x-ls19-meta': JSON.stringify(entry.meta) } }));
  } catch (e) { /* önbellek isteğe bağlı */ }
}

// ---------------------------------------------------------------- hata kaydı
// Kaynak hata verdiyse aynı anahtar için bir süre yeniden sorulmaz (bellek + bu veri merkezinin Cache API'si): yoksa düşük ya da bizi reddeden
// bir kaynağa her ziyaretçi yeni istek yollar. Süre `bekle`den gelir (ortam.js): hata — olağan arıza, ret — 403/429. Yalnız KAYNAĞA gitmeyi
// engeller; önbellekteki eski kayıt sunulmaya devam eder. İstemciye giden hata yanıtı yine no-store'dur (yanit.js).
const HATALAR = new Map(), BEKLE = { hata: 60, ret: 1800 };
async function hataOku(host, key) {
  const now = Date.now(); let k = HATALAR.get(key);
  if (!k && typeof caches !== 'undefined') {
    try { const r = await caches.default.match(anahtarIstegi(host, 'hata:' + key)); if (r) { k = await r.json(); HATALAR.set(key, k); } } catch (e) { /* kayıt isteğe bağlı */ }
  }
  if (!k) return null;
  if (now >= k.bitis) { HATALAR.delete(key); return null; }
  const e = new Error(k.ileti); e.status = k.status; e.kayitli = true; return e;
}
async function hataYaz(host, key, e, bekle) {
  if (e.kayitli || e.mesgul) return;                                                    // sıra dolu: kaynağın arızası değil
  const s = reddedildi(e) ? bekle.ret : bekle.hata, k = { bitis: Date.now() + s * 1000, ileti: String(e.message || e).slice(0, 200), status: e.status || 0 };
  if (HATALAR.size > 500) HATALAR.clear();
  HATALAR.set(key, k);
  try { if (typeof caches !== 'undefined') await caches.default.put(anahtarIstegi(host, 'hata:' + key), new Response(JSON.stringify(k), { headers: { 'cache-control': `public, max-age=${s}` } })); } catch (x) { /* */ }
}

// Süren yükleme defteri. İstemcisi kopan bir Workers isteğinin sözü hiç çözülmeyebilir: 60 saniyeden eski kayıt yok sayılır.
const SUREN_MS = 60000;
const surenAl = (m, key) => { const x = m.get(key); return x && Date.now() - x.t < SUREN_MS ? x.p : null; };
function surenYaz(m, key, p) { const x = { p, t: Date.now() }; m.set(key, x); return () => { if (m.get(key) === x) m.delete(key); }; }

// onbellekli(ctx, { key, ttl, stale, bekle, loader }) → { entry: { buf, meta }, katman, yas }
//   loader() → { buf, meta: { ct, enc, status, h } }   (meta.t burada yazılır)
export async function onbellekli({ host, waitUntil }, { key, ttl, stale = 7 * 86400, bekle = BEKLE, loader }) {
  const now = Date.now(), fresh = (e) => e && now - e.meta.t < ttl * 1000;
  let eski = memGet(key);
  if (fresh(eski)) return { entry: eski, katman: 'bellek', yas: (now - eski.meta.t) / 1000 };
  const k = await kenarGet(host, key);
  if (k && (!eski || k.meta.t > eski.meta.t)) { memPut(key, k); eski = k; }
  if (fresh(eski)) return { entry: eski, katman: 'kenar', yas: (now - eski.meta.t) / 1000 };
  let p = surenAl(INFLIGHT, key);
  if (!p) {
    p = (async () => {
      try {
        const kayitli = await hataOku(host, key); if (kayitli) throw kayitli;
        const r = await loader(), entry = { buf: r.buf, meta: { ...r.meta, t: r.meta.t || Date.now() } };
        memPut(key, entry);
        const put = kenarPut(host, key, entry, stale);
        if (waitUntil) waitUntil(put); else await put;
        return entry;
      } catch (e) { await hataYaz(host, key, e, bekle); throw e; }
    })();
    const bitti = surenYaz(INFLIGHT, key, p); p.then(bitti, bitti);
  }
  try {
    const entry = await p;
    return { entry, katman: 'kaynak', yas: (Date.now() - entry.meta.t) / 1000 };
  } catch (e) {
    if (eski && now - eski.meta.t < stale * 1000) return { entry: eski, katman: 'bayat', yas: (now - eski.meta.t) / 1000, hata: e };
    throw e;
  }
}

// ---------------------------------------------------------------- akışlı önbellek (büyük gövdeler: CelesTrak listeleri ~7 MB, hazır kümeler ≤ 2,5 MB)
// AKIŞ JS'TEN GEÇMEZ: gövdeyi JS'te okuyan (getReader) ya da saran (new ReadableStream) her adım 7 MB'ta ~100 ms CPU tutar (workerd ölçümü;
// gerçek Cloudflare'de P99 119 ms görüldü, docs/LIMITS.md). Bu yüzden gövdenin içine bakılmaz; doğrulama başlıklardan yapılır.
// meta.ce: gövde aktarım kodlamalı (Content-Encoding: gzip) geldi. Aynı kodlamayla iletilince çalışma zamanı sıkıştırılmış baytları açmadan geçirir.
// Önbelleğe ise AÇILMIŞ hâli yazılır: gzip'li kaydı geri okumak ortama göre değişir (yerel workerd ham gzip baytı, gerçek Cloudflare aynı başlıkla
// açılmış gövde verdi; ikincisi istemciye bozuk yanıt gönderiyordu).
// Gövde JS belleğine HİÇ alınmaz: kaynaktan gelen akış ikiye ayrılır (tee), biri istemciye, biri Cache API'ye gider; isabette Cache API yanıtının
// akışı olduğu gibi döner. Bellekte tamponlamak (arrayBuffer) 7 MB'ta tek başına 10 ms CPU sınırına yaklaşır (docs/LIMITS.md, V8 ölçümü).
// Tazelik: kayıt başlığındaki x-ls19-meta.t. Süresi dolan kayıt `stale` saniye daha tutulur ve kaynak düşerse "bayat" olarak döner.
// Eşzamanlı kaçırmada (aynı yalıtım) ilk istek kaynağa gider; ötekiler onun Cache API yazımını bekleyip oradan okur.
// Cache API yoksa (Node testleri) yalnız akış aktarılır, önbellek tutulmaz.
const AKIS_SURUYOR = new Map();
async function kenarYanit(host, key) {
  try {
    if (typeof caches === 'undefined') return null;
    const r = await caches.default.match(anahtarIstegi(host, key));
    if (!r) return null;
    const meta = JSON.parse(r.headers.get('x-ls19-meta') || 'null');
    if (!meta || !Number.isFinite(meta.t)) { await r.body?.cancel(); return null; }
    return { res: r, meta };
  } catch (e) { return null; }
}
const birak = (k) => { try { k && k.res.body && k.res.body.cancel(); } catch (e) { /* */ } };

const enCok = (p, ms) => { let z; return Promise.race([p, new Promise((c) => { z = setTimeout(() => c({ asildi: true }), ms); })]).finally(() => clearTimeout(z)); };

// akisli(ctx, { key, ttl, stale, bekle, loader }) → { body: ReadableStream, meta, katman, hata? }
//   loader() → { body: ReadableStream, meta }    (meta.t burada yazılır)
// İlk istek deftere yükleyici ÇAĞRILMADAN yazılır; söz { } (Cache API yazımı bitti) ya da { hata } ile çözülür, hiç reddedilmez.
export async function akisli({ host, waitUntil }, { key, ttl, stale = 7 * 86400, bekle = BEKLE, loader }) {
  // kaydın kendi ttl'i (meta.ttl) varsa o geçerli: ör. kopyadan gelen liste 30 dk, CelesTrak'tan gelen 2 sa (aynı anahtar)
  const now = Date.now(), taze = (k) => k && now - k.meta.t < (k.meta.ttl || ttl) * 1000;
  const eski = await kenarYanit(host, key);
  if (taze(eski)) return { body: eski.res.body, meta: eski.meta, katman: 'kenar' };
  const eskiYaDa = (e) => {
    if (eski && now - eski.meta.t < stale * 1000) return { body: eski.res.body, meta: eski.meta, katman: 'bayat', hata: e };
    birak(eski); throw e;
  };
  for (let tur = 0; tur < 2; tur++) {                                                   // ikinci tur: ilk yazım başarısızsa yeni bir öncü çıkmış olabilir
    const suren = surenAl(AKIS_SURUYOR, key); if (!suren) break;
    const s = await enCok(suren, 20000);                                                // yavaş bir ilk istemci ötekileri sonsuza dek bekletmesin
    if (s.hata) return eskiYaDa(s.hata);
    const k2 = await kenarYanit(host, key);
    if (taze(k2)) { birak(eski); return { body: k2.res.body, meta: k2.meta, katman: 'kenar' }; }
    birak(k2);
    if (s.asildi) break;
  }
  let coz; const sil = surenYaz(AKIS_SURUYOR, key, new Promise((c) => { coz = c; })), bitir = (d) => { sil(); coz(d); };
  let r;
  try { const kayitli = await hataOku(host, key); if (kayitli) throw kayitli; r = await loader(); }
  catch (e) { await hataYaz(host, key, e, bekle); bitir({ hata: e }); return eskiYaDa(e); }
  birak(eski);
  const meta = { ...r.meta, t: r.meta.t || Date.now() };
  if (typeof caches === 'undefined') { bitir({}); return { body: r.body, meta, katman: 'kaynak' }; }
  const [istemci, kayit] = r.body.tee();
  const yaz = caches.default.put(anahtarIstegi(host, key), new Response(kayit, { headers: {
    'content-type': 'application/octet-stream', 'cache-control': `public, max-age=${Math.max(60, Math.round(stale))}`, 'x-ls19-meta': JSON.stringify({ ...meta, ce: false }) } }))
    .catch(() => {}).finally(() => bitir({}));
  if (waitUntil) waitUntil(yaz);
  return { body: istemci, meta, katman: 'kaynak' };
}
