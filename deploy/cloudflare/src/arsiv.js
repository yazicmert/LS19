// "Kendi uydum" arşivi — Cloudflare R2 sürümü (Vercel sürümü: api/arsiv.js, Vercel Blob). İstemci: web/js/usersat.js (kip 'r2').
//
// Açılması için İKİSİ de gerekir: Pages projesinde R2 bağlaması ARSIV (özel kova) ve ortam değişkeni LS19_ARSIV=1. Biri yoksa arşiv kapalıdır:
// GET { acik: false }, yükleme 503 'arsiv-kapali'; tarayıcı modeli kendinde saklar ve sonra yeniden dener (bugünkü davranış).
//
// Kova HİÇBİR ZAMAN herkese açık yazılamaz; herkese açık okuma (r2.dev ya da özel alan adı) da GEREKMEZ ve açılmamalıdır. Bütün yazma ve okuma
// bu işlevden geçer:
//   PUT  /api/arsiv/y/arsiv/<16 onaltılık>/(model.<uzantı>|meta.json)
//        · aynı köken zorunlu (Origin başlığı bu sitenin kendisi olmalı; başka sitenin sayfası yükleyemez)
//        · yol web/js/usersart.js ARSIV_YOL'a uymalı; içerik türü biçime göre (BICIMLER) ya da application/octet-stream; kayıt için application/json
//        · onay başlığı X-LS19-Onay: encodeURIComponent(JSON { surum: güncel SART_SURUM, onay: zaman }) — şart sürümü eskiyse 400
//        · Content-Length zorunlu ve sınırda: model SINIR.bayt (40 MB), kayıt SINIR.kayit (64 kB); gövde FixedLengthStream ile tam o uzunlukta akar
//        · kayıt (meta.json) ayrıştırılıp denetlenir: kimlik yoldaki kimlikle, onay sürümü güncel şartla aynı olmalı
//        · anahtar sonuna rastgele sonek eklenir (model-<rastgele>.<uzantı>): var olan dosyanın üzerine yazılamaz
//        · kota: günlük adet ve bayt, toplam bayt (R2'de koşullu yazma ile sayılır; bkz. kotaAyir). Dolunca 507 'arsiv-dolu'.
//   GET  /api/arsiv/d/arsiv/<16 onaltılık>/model-<sonek>.<uzantı> — yalnız MODEL dosyaları okunur (onay şartı "model herkese açık adreste durur"
//        der); kayıtlar (meta-*.json: ad, onay zamanı, kurgu) dışarıya hiç sunulmaz. İçerik türü yüklenen başlıktan değil uzantıdan gelir;
//        nosniff + sandbox CSP + attachment: yüklenen dosya bu kökende sayfa ya da betik olarak çalışamaz.
// Saklama: şart metni "süresiz" der; otomatik silme yoktur. Kaldırma isteği (şartta yazan GitHub adresi) elle yapılır: deploy/cloudflare/README.md.
import { SART_SURUM, SINIR, BICIMLER, ARSIV_YOL } from '../../../web/js/usersart.js';
import { ortam } from './ortam.js';
import { json, hata } from './yanit.js';

export const KOTA_VARSAYILAN = { gunAdet: 50, gunBayt: 500e6, toplamBayt: 8e9 };      // R2 ücretsiz: 10 GB-ay depolama (deploy/cloudflare/README.md)
const sayi = (v, d) => { const t = String(v ?? '').trim(); if (!t) return d; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : d; };
export function kotalar(env = {}) {
  return { gunAdet: sayi(env.LS19_ARSIV_GUNLUK_ADET, KOTA_VARSAYILAN.gunAdet), gunBayt: sayi(env.LS19_ARSIV_GUNLUK_BAYT, KOTA_VARSAYILAN.gunBayt),
    toplamBayt: sayi(env.LS19_ARSIV_TOPLAM_BAYT, KOTA_VARSAYILAN.toplamBayt) };
}

export const OKUMA_YOL = /^arsiv\/[0-9a-f]{16}\/model-[0-9a-z]{16}\.(step|iges|glb|stl|obj)$/;
const sonek = () => { const b = crypto.getRandomValues(new Uint8Array(10)); let s = ''; for (const x of b) s += (x % 36).toString(36); return (s + Date.now().toString(36)).slice(0, 16).padEnd(16, '0'); };

// GET /api/arsiv — { acik, surum, kip, denetim } (değer değil, yalnız var/yok)
export function durum(context) {
  const o = ortam(context.env);
  return json({ acik: o.arsivBayrak && !!o.arsivDepo, surum: SART_SURUM, kip: o.arsivDepo ? 'r2' : null,
    denetim: { LS19_ARSIV: o.arsivBayrak, depo: o.arsivDepo ? 'r2' : 'yok', ortam: 'cloudflare' } });
}

function ayniKoken(request) {
  const o = request.headers.get('origin');
  if (!o) return false;                                                              // tarayıcı PUT isteğinde Origin'i her zaman yollar
  try { return new URL(o).host === new URL(request.url).host; } catch (e) { return false; }
}

// yol + onay + tür + boy → { anahtar, tur, bayt, kayit } ya da { hata, status }
export function yuklemeKurallari(yol, { onay, tur, uzunluk }) {
  if (!ARSIV_YOL.test(yol || '')) return { hata: 'yol', status: 400 };
  let p = null; try { p = JSON.parse(onay || 'null'); } catch (e) { p = null; }
  if (!p || p.surum !== SART_SURUM || !Number.isFinite(p.onay)) return { hata: 'onay', status: 400 };
  const kayit = yol.endsWith('/meta.json'), ext = kayit ? 'json' : yol.split('.').pop();
  const t = String(tur || '').split(';')[0].trim().toLowerCase();
  const izinli = kayit ? ['application/json'] : [BICIMLER[ext].tur, 'application/octet-stream'];
  if (!izinli.includes(t)) return { hata: 'tur', status: 415 };
  const n = Number(uzunluk);
  if (!/^\d+$/.test(String(uzunluk ?? '')) || n < 1) return { hata: 'boy-gerekli', status: 411 };
  if (n > (kayit ? SINIR.kayit : SINIR.bayt)) return { hata: 'cok-buyuk', status: 413 };
  const kok = yol.slice(0, yol.lastIndexOf('/') + 1);
  return { anahtar: kok + (kayit ? `meta-${sonek()}.json` : `model-${sonek()}.${ext}`), tur: kayit ? 'application/json' : BICIMLER[ext].tur, bayt: n, kayit, id: yol.split('/')[1], onay: p };
}

// ---------------------------------------------------------------- kota: tek R2 nesnesinde sayaç, koşullu yazma (etag) ile karşılaştır-ve-değiştir
// Toplam ve günlük sayaç aynı nesnededir: ayırma ya bütünüyle olur ya hiç olmaz (iki ayrı nesnede ikincisi hata verince toplam eksik kalıyordu).
const KOTA_NESNESI = 'sistem/kota/sayac.json', gun = () => new Date().toISOString().slice(0, 10);
// R2 aynı nesneye saniyede bir yazma kabul eder: fazlasında put istisna atar; koşul tutmazsa null döner. İkisi de yeniden denenir (en çok ~5 sn).
async function sayacGuncelle(depo, degis, sureMs = 5000) {
  const bitis = Date.now() + sureMs; let son = null;
  for (let i = 0; ; i++) {
    const o = await depo.get(KOTA_NESNESI), g = gun();
    const v = o ? await o.json() : { bayt: 0, n: 0 };
    if (v.gun !== g) Object.assign(v, { gun: g, gunN: 0, gunBayt: 0 });
    const y = degis(v);
    if (!y) return false;
    let cakisti = false;
    try {
      if (await depo.put(KOTA_NESNESI, JSON.stringify(y), { httpMetadata: { contentType: 'application/json' }, onlyIf: o ? { etagMatches: o.etag } : { etagDoesNotMatch: '*' } })) return true;
      cakisti = true;
    } catch (e) { son = e; }
    const ara = cakisti ? Math.random() * 40 * 2 ** Math.min(i + 1, 5) : 1000 + Math.random() * 400;      // yarışan yüklemeler aynı anda yeniden denemesin
    if (Date.now() + ara > bitis) throw son || new Error('sayaç yarışı');
    await new Promise((z) => setTimeout(z, ara));
  }
}
export const kotaAyir = (depo, k, bayt) => sayacGuncelle(depo, (v) => (v.bayt + bayt > k.toplamBayt || v.gunN + 1 > k.gunAdet || v.gunBayt + bayt > k.gunBayt ? null
  : { ...v, n: v.n + 1, bayt: v.bayt + bayt, gunN: v.gunN + 1, gunBayt: v.gunBayt + bayt }));
// ayrildigi: ayırmanın yapıldığı gün (gece yarısından sonra iade yeni günün sayacından düşülmez)
export async function kotaIade(depo, bayt, ayrildigi) {
  const az = (a, b) => Math.max(0, a - b);
  try { await sayacGuncelle(depo, (v) => { const ayni = v.gun === ayrildigi; return { ...v, n: az(v.n, 1), bayt: az(v.bayt, bayt), gunN: ayni ? az(v.gunN, 1) : v.gunN, gunBayt: ayni ? az(v.gunBayt, bayt) : v.gunBayt }; }); }
  catch (e) { /* sayaç yalnız üst sınır: iade edilemezse kota biraz erken dolar */ }
}

// onay başlığı URI kodlu gelir (HTTP başlığı yalnız Latin-1 taşır; şart sürümünde "ı" var)
const cozBaslik = (v) => { try { return decodeURIComponent(v || ''); } catch (e) { return ''; } };
// PUT /api/arsiv/y/<yol>
export async function yukle(context, yol) {
  const { request } = context, o = ortam(context.env);
  if (!o.arsivBayrak || !o.arsivDepo) return hata('arsiv-kapali', 503);
  if (!ayniKoken(request)) return hata('köken', 403);
  const k = yuklemeKurallari(yol, { onay: cozBaslik(request.headers.get('x-ls19-onay')), tur: request.headers.get('content-type'), uzunluk: request.headers.get('content-length') });
  if (k.hata) return hata(k.hata, k.status);
  if (!request.body) return hata('gövde', 400);
  let govde = request.body;
  if (k.kayit) {                                                                     // kayıt küçük (≤ 64 kB): ayrıştırıp denetle
    let txt;
    try { txt = await request.text(); } catch (e) { return hata('gövde', 400); }
    if (new TextEncoder().encode(txt).byteLength !== k.bayt) return hata('boy', 400);
    let m = null; try { m = JSON.parse(txt); } catch (e) { m = null; }
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.id !== k.id || !m.onay || m.onay.surum !== SART_SURUM) return hata('kayit', 400);
    govde = txt;
  }
  const depo = o.arsivDepo, kt = kotalar(context.env);
  const ayrildigi = gun(); let ayrildi = false;
  try { ayrildi = await kotaAyir(depo, kt, k.bayt); } catch (e) { return hata('kota', 503); }
  if (!ayrildi) return hata('arsiv-dolu', 507);
  try {
    let akis = govde;
    if (typeof govde !== 'string') {                                               // tam bildirilen uzunlukta akmalı (fazlası ya da eksiği hata)
      const f = new FixedLengthStream(k.bayt);
      govde.pipeTo(f.writable).catch(() => {});
      akis = f.readable;
    }
    const yazildi = await depo.put(k.anahtar, akis, { httpMetadata: { contentType: k.tur }, customMetadata: { onay_surum: k.onay.surum, onay_t: String(k.onay.onay) },
      onlyIf: { etagDoesNotMatch: '*' } });                                         // anahtar yeni olmalı (rastgele sonek; çakışırsa yazılmaz)
    if (!yazildi) throw new Error('anahtar çakıştı');
  } catch (e) {
    await kotaIade(depo, k.bayt, ayrildigi);
    return hata('yükleme', 500);
  }
  const u = new URL(request.url), url = `${u.origin}/api/arsiv/d/${k.anahtar}`;
  return json({ url, pathname: k.anahtar, contentType: k.tur }, { status: 201 });
}

// GET /api/arsiv/d/<anahtar> — yalnız model dosyaları; değişmez (anahtar rastgele sonekli), uzun süre önbelleklenir
export async function oku(context, anahtar) {
  const o = ortam(context.env);
  if (!o.arsivDepo) return hata('arsiv-kapali', 503);
  if (!OKUMA_YOL.test(anahtar)) return hata('yok', 404);
  const cache = typeof caches !== 'undefined' ? caches.default : null, ck = new Request(new URL(context.request.url).toString(), { method: 'GET' });
  if (cache) { const c = await cache.match(ck); if (c) return c; }
  const obj = await o.arsivDepo.get(anahtar);
  if (!obj) return hata('yok', 404);
  const ext = anahtar.split('.').pop();
  const r = new Response(obj.body, { headers: {
    'Content-Type': BICIMLER[ext].tur, 'Content-Length': String(obj.size), 'Cache-Control': 'public, max-age=31536000, immutable', ETag: obj.httpEtag,
    'Content-Disposition': `attachment; filename="model.${ext}"`, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer' } });
  if (cache && context.waitUntil) context.waitUntil(cache.put(ck, r.clone()));
  return r;
}
