// /api/arsiv — "Kendi uydum" arşivi (web/js/usersat.js uydumArsivle). Tarayıcı dosyayı Vercel Blob'a doğrudan yükler (40 MB'a dek; işlev gövde sınırına takılmaz);
// bu uç yalnız kısa ömürlü yükleme anahtarı verir ve kuralları uygular:
//   · Arşiv yalnız açıkça açılınca çalışır: Vercel'de Blob deposu bağlı ve LS19_ARSIV=1. Değilse 503; tarayıcı modeli saklar, sonra yeniden dener.
//   · İki kip (GET kip): 'anahtar' — depo okuma-yazma anahtarıyla bağlı (BLOB_READ_WRITE_TOKEN): istemci anahtarı (handleUpload, tarayıcıda upload);
//     'oidc' — yeni depolar yalnız BLOB_STORE_ID ile bağlanır, işlev Vercel'in OIDC kimliğiyle imzalı yükleme adresi üretir (issueSignedToken + handleUploadPresigned,
//     tarayıcıda uploadPresigned). Kurallar iki kipte aynı.
//   · Yol arsiv/<16 onaltılık>/model.<uzantı> ya da meta.json; içerik türü ve boyut biçime göre; ad sonuna rastgele sonek (üzerine yazılamaz).
//   · Onay güncel şart sürümüyle (web/js/usersart.js SART_SURUM) verilmiş olmalı.
//   · Origin başlığı zorunlu ve bu sitenin kendisi olmalı (başka sitenin sayfası ve başlıksız istemci anahtar alamaz).
//   · Kota: günlük adet ve bayt, toplam bayt (Cloudflare R2 sürümüyle aynı sınırlar: LS19_ARSIV_GUNLUK_ADET/_GUNLUK_BAYT/_TOPLAM_BAYT). Dolunca
//     507 'arsiv-dolu'. Depodaki dosyalar ile bu örneğin verip henüz yüklenmemiş saydığı anahtarlar (en büyük boylarıyla) sayılır; anahtar 15 dakika geçerlidir.
//   Yükleme bitti geri çağrısı kullanılmaz (kayıt tarayıcıdan ikinci dosya olarak gelir).
// GET: { acik, kip } — tarayıcı yüklemeye girişmeden önce sorar.
import { handleUpload, handleUploadPresigned } from '@vercel/blob/client';
import { issueSignedToken, list } from '@vercel/blob';
import { SART_SURUM, SINIR, BICIMLER, ARSIV_YOL } from '../web/js/usersart.js';

// Blob anahtarı: BLOB_READ_WRITE_TOKEN ya da depo bağlanırken ön ek seçildiyse <ÖNEK>_BLOB_READ_WRITE_TOKEN
export const anahtarAdi = (env = process.env) => (env.BLOB_READ_WRITE_TOKEN ? 'BLOB_READ_WRITE_TOKEN' : Object.keys(env).sort().find((k) => /^[A-Z0-9_]+_BLOB_READ_WRITE_TOKEN$/.test(k) && env[k]) || null);
// LS19_ARSIV: 1 / true / evet (boşluk ve tırnak yok sayılır)
export const bayrak = (env = process.env) => /^(1|true|evet)$/i.test(String(env.LS19_ARSIV || '').trim().replace(/^["']|["']$/g, ''));
export const kip = (env = process.env) => (anahtarAdi(env) ? 'anahtar' : env.BLOB_STORE_ID ? 'oidc' : null);
const acik = () => !!kip() && bayrak();
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// denetim: arşiv neden kapalı (değer değil, yalnız var/yok): bayrak, anahtar (var | oidc: yalnız BLOB_STORE_ID, okuma-yazma anahtarı yok | yok), dağıtım ortamı
export function GET() {
  const k = anahtarAdi();
  return json({ acik: acik(), surum: SART_SURUM, kip: kip(), denetim: { LS19_ARSIV: bayrak(), anahtar: k ? 'var' : process.env.BLOB_STORE_ID ? 'oidc' : 'yok', ortam: process.env.VERCEL_ENV || 'yerel' } });
}

// yol ve istemci yükü → yükleme anahtarının kuralları (yoksa hata fırlatır); dışa açık: test/test_api.js
export function kurallar(pathname, clientPayload) {
  if (!ARSIV_YOL.test(pathname || '')) throw new Error('yol');
  let p = null; try { p = JSON.parse(clientPayload || 'null'); } catch (e) { p = null; }
  if (!p || p.surum !== SART_SURUM || !Number.isFinite(p.onay)) throw new Error('onay');
  const kayit = pathname.endsWith('/meta.json'), ext = kayit ? null : pathname.split('.').pop();
  return {
    allowedContentTypes: kayit ? ['application/json'] : [BICIMLER[ext].tur, 'application/octet-stream'],
    maximumSizeInBytes: kayit ? SINIR.kayit : SINIR.bayt,
    addRandomSuffix: true,
    tokenPayload: JSON.stringify({ surum: p.surum, onay: p.onay }),
  };
}

// ---------------------------------------------------------------- kota
const sayi = (v, d) => { const t = String(v ?? '').trim(), n = Number(t); return t && Number.isFinite(n) && n >= 0 ? n : d; };
export const kotalar = (env = process.env) => ({ gunAdet: sayi(env.LS19_ARSIV_GUNLUK_ADET, 50), gunBayt: sayi(env.LS19_ARSIV_GUNLUK_BAYT, 500e6), toplamBayt: sayi(env.LS19_ARSIV_TOPLAM_BAYT, 8e9) });
const ANAHTAR_MS = 15 * 60e3;
let sayim = null, verilen = [];                                                // sayim: { t, gun, gunN, gunBayt, bayt } · verilen: [{ t, bayt }]
export function kotaTemizle() { sayim = null; verilen = []; }                  // yalnız testler
async function depoSay(listele, now) {
  const gun = new Date(now).toISOString().slice(0, 10), s = { t: now, gun, gunN: 0, gunBayt: 0, bayt: 0 };
  for (let cursor, i = 0; i < 20; i++) {
    const r = await listele({ prefix: 'arsiv/', limit: 1000, cursor });
    for (const b of r.blobs) { s.bayt += b.size; if (new Date(b.uploadedAt).toISOString().slice(0, 10) === gun) { s.gunN++; s.gunBayt += b.size; } }
    if (!r.hasMore) return s;
    cursor = r.cursor;
  }
  return { ...s, bayt: Infinity };                                             // 20.000'den çok dosya: sayılamıyorsa dolu say
}
// yer varsa ayırır (true); depo sayımı en çok bir dakika bellekte kalır
export async function kotaAyir(bayt, k = kotalar(), listele = (o) => list({ ...o, token: process.env[anahtarAdi()] }), now = Date.now()) {
  if (!sayim || now - sayim.t > 60e3 || sayim.gun !== new Date(now).toISOString().slice(0, 10)) sayim = await depoSay(listele, now);
  verilen = verilen.filter((v) => now - v.t < ANAHTAR_MS);
  const bek = verilen.reduce((a, v) => a + v.bayt, 0);
  if (sayim.gunN + verilen.length + 1 > k.gunAdet || sayim.gunBayt + bek + bayt > k.gunBayt || sayim.bayt + bek + bayt > k.toplamBayt) return false;
  verilen.push({ t: now, bayt }); return true;
}
// kurallar + kota (iki kip de buradan geçer)
async function izin(pathname, clientPayload) {
  const k = kurallar(pathname, clientPayload);
  if (!(await kotaAyir(k.maximumSizeInBytes))) throw new Error('arsiv-dolu');
  return { ...k, validUntil: Date.now() + ANAHTAR_MS };
}

export async function POST(request) {
  let body; try { body = await request.json(); } catch (e) { return json({ error: 'gövde' }, 400); }
  const tur = body && body.type, istek = tur === 'blob.generate-client-token' || tur === 'blob.generate-presigned-url';
  if (istek) {
    if (!acik()) return json({ error: 'arsiv-kapali' }, 503);
    let ok = false; try { ok = new URL(request.headers.get('origin')).host === new URL(request.url).host; } catch (e) { ok = false; }
    if (!ok) return json({ error: 'köken' }, 403);
  }
  try {
    if (tur === 'blob.generate-presigned-url' || (!istek && kip() === 'oidc')) {
      // OIDC: depo kimliği + işlevin OIDC belirteci; yalnız bu yol ve 'put', 15 dakika. Geri çağrı kullanılmadığından imza anahtarı gerekmez (kütüphane yine ister).
      const r = await handleUploadPresigned({
        body, request, webhookPublicKey: process.env.BLOB_WEBHOOK_PUBLIC_KEY || 'kullanilmiyor',
        getSignedToken: async (pathname, clientPayload) => {
          const k = await izin(pathname, clientPayload);
          const token = await issueSignedToken({ pathname, operations: ['put'], allowedContentTypes: k.allowedContentTypes, maximumSizeInBytes: k.maximumSizeInBytes, validUntil: k.validUntil });
          return { token, urlOptions: { allowedContentTypes: k.allowedContentTypes, maximumSizeInBytes: k.maximumSizeInBytes, addRandomSuffix: true } };
        },
      });
      return json(r);
    }
    const r = await handleUpload({
      body, request, token: process.env[anahtarAdi()],
      onBeforeGenerateToken: izin,
    });
    return json(r);
  } catch (e) {
    const m = String((e && e.message) || e);
    if (m === 'arsiv-dolu') return json({ error: m }, 507);
    if (!/^(yol|onay)$/.test(m)) console.error('arsiv:', m);                         // Vercel günlüğünde neden görünsün (anahtar/belirteç değeri yazılmaz)
    return json({ error: /^(yol|onay)$/.test(m) ? m : 'yükleme' }, /^(yol|onay)$/.test(m) ? 400 : 500);
  }
}
