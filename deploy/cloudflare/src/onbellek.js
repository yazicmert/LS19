// Üç katmanlı önbellek, kaynağa giden isteği azaltmak ve CPU'yu düşük tutmak için:
//   1. bellek  — bu yalıtımın (isolate) belleği; bayt sınırlı LRU. Yalıtım ömrü kısa ve veri merkezine özgüdür.
//   2. kenar   — Cache API (caches.default): bu Cloudflare veri merkezinin paylaşımlı önbelleği. KÜRESEL DEĞİLDİR: her veri merkezi
//                kaynağa en çok ttl başına bir kez gider. (Pages işlevlerinde hem *.pages.dev hem özel alan adında çalışır: Cloudflare belgesi.)
//   3. kaynak  — yükleyici (loader). Aynı anahtar için bu yalıtımda aynı anda tek yükleme (eşzamanlı istekler aynı sözü bekler).
// Kaynak hata verirse en çok `stale` saniyelik eski kayıt "bayat" olarak döner (X-LS19-Bayat: 1); o da yoksa hata yukarı gider.
// Küresel hız sınırı GEREKEN kaynaklar (CelesTrak toplu grupları, JPL küme sorguları, Launch Library 2) burada değil, tek merkezden
// GitHub Actions'ta çekilir (veri/yayimla.mjs, LS19-data); Workers yalnız hazır baytları dağıtır.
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
export function bellekTemizle() { MEM.clear(); memBytes = 0; INFLIGHT.clear(); }

const anahtarIstegi = (host, key) => new Request(`https://${host}/__ls19/onbellek/${encodeURIComponent(key)}`);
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

// onbellekli(ctx, { key, ttl, stale, loader }) → { entry: { buf, meta }, katman, yas }
//   loader() → { buf, meta: { ct, enc, status, h } }   (meta.t burada yazılır)
export async function onbellekli({ host, waitUntil }, { key, ttl, stale = 7 * 86400, loader }) {
  const now = Date.now(), fresh = (e) => e && now - e.meta.t < ttl * 1000;
  let eski = memGet(key);
  if (fresh(eski)) return { entry: eski, katman: 'bellek', yas: (now - eski.meta.t) / 1000 };
  const k = await kenarGet(host, key);
  if (k && (!eski || k.meta.t > eski.meta.t)) { memPut(key, k); eski = k; }
  if (fresh(eski)) return { entry: eski, katman: 'kenar', yas: (now - eski.meta.t) / 1000 };
  let p = INFLIGHT.get(key);
  if (!p) {
    p = (async () => {
      const r = await loader();
      const entry = { buf: r.buf, meta: { ...r.meta, t: r.meta.t || Date.now() } };
      memPut(key, entry);
      const put = kenarPut(host, key, entry, stale);
      if (waitUntil) waitUntil(put); else await put;
      return entry;
    })().finally(() => INFLIGHT.delete(key));
    INFLIGHT.set(key, p);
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
    // Cache API gzip'li kaydı açmadan verir: Content-Encoding başlığı duruyorsa baytlar gzip'tir ve olduğu gibi gider (meta.enc, encodeBody: manual).
    // Başlık yoksa kenar gövdeyi açmıştır: düz metin olarak gider.
    if (meta.ce) { meta.ce = false; if (r.headers.get('content-encoding') === 'gzip') meta.enc = 'gzip'; }
    return { res: r, meta };
  } catch (e) { return null; }
}
const birak = (k) => { try { k && k.res.body && k.res.body.cancel(); } catch (e) { /* */ } };

// akisli(ctx, { key, ttl, stale, loader }) → { body: ReadableStream, meta, katman, hata? }
//   loader() → { body: ReadableStream, meta }    (meta.t burada yazılır)
export async function akisli({ host, waitUntil }, { key, ttl, stale = 7 * 86400, loader }) {
  // kaydın kendi ttl'i (meta.ttl) varsa o geçerli: ör. kopyadan gelen liste 30 dk, CelesTrak'tan gelen 2 sa (aynı anahtar)
  const now = Date.now(), taze = (k) => k && now - k.meta.t < (k.meta.ttl || ttl) * 1000;
  let eski = await kenarYanit(host, key);
  if (taze(eski)) return { body: eski.res.body, meta: eski.meta, katman: 'kenar' };
  const suren = AKIS_SURUYOR.get(key);
  if (suren) {
    await suren.catch(() => {});
    const k2 = await kenarYanit(host, key);
    if (taze(k2)) { birak(eski); return { body: k2.res.body, meta: k2.meta, katman: 'kenar' }; }
    birak(k2);
  }
  let r;
  try { r = await loader(); }
  catch (e) {
    if (eski && now - eski.meta.t < stale * 1000) return { body: eski.res.body, meta: eski.meta, katman: 'bayat', hata: e };
    birak(eski);
    throw e;
  }
  birak(eski);
  const meta = { ...r.meta, t: r.meta.t || Date.now() };
  if (typeof caches === 'undefined') return { body: r.body, meta, katman: 'kaynak' };
  const [istemci, kayit] = r.body.tee();
  const yaz = caches.default.put(anahtarIstegi(host, key), new Response(kayit, { headers: {
    'content-type': 'application/octet-stream', 'cache-control': `public, max-age=${Math.max(60, Math.round(stale))}`, 'x-ls19-meta': JSON.stringify(meta),
    ...(meta.ce ? { 'content-encoding': 'gzip' } : {}) } }))
    .catch(() => {}).finally(() => AKIS_SURUYOR.delete(key));
  AKIS_SURUYOR.set(key, yaz);
  if (waitUntil) waitUntil(yaz);
  return { body: istemci, meta, katman: 'kaynak' };
}
