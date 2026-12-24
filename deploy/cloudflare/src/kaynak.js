// Dış kaynak istekleri (Workers fetch): kimlikli User-Agent, zaman aşımı, sınırlı yeniden deneme, JPL için sıra.
// Gövde AYRIŞTIRILMAZ: baytlar olduğu gibi döner (ArrayBuffer). Büyük veri (CelesTrak kopyası ~7 MB) ayrıştırılırsa 10 ms CPU sınırı aşılır;
// tarayıcı ham OMM dizisini de, sütunlu biçimi de açar (web/js/gpdata.js ommFromColumns).
import { UA, JPL_UA, isJpl, KaynakHatasi, reddedildi, sinirliSira } from '../../../api/_ortak.js';
import { kaynakAdresi } from './ortam.js';
import { hataOku, hataYaz } from './onbellek.js';

// JPL SSD API'leri eşzamanlı istekleri reddedebilir: bu yalıtım (isolate) içinde aynı anda tek JPL isteği. Bu, KÜRESEL bir sıra değildir:
// farklı Cloudflare veri merkezlerindeki yalıtımlar ayrı sıradadır. Ağır JPL sorguları (asteroit kümeleri, Sentry) bu yüzden Workers'ta değil,
// tek bir GitHub Actions işinde sırayla yapılır (deploy/cloudflare/veri/yayimla.mjs); burada yalnız tekil, küçük sorgular kalır (sbdb, horizons).
// Sıra sınırlıdır (_ortak.js sinirliSira): dolunca ya da bekleme uzayınca 503; yavaş bir JPL yanıtı arkasındakileri sonsuza dek bekletmez.
const jplSira = sinirliSira();
export { KaynakHatasi };

// CelesTrak hatasının kaydı bu veri merkezinin Cache API'sinde durur (onbellek.js hataYaz), kopyanın hatasından ayrıdır: kopya bir dakika sonra yeniden
// denenirken CelesTrak denenmez. 403/429: `bekle.ret` boyunca HİÇBİR CelesTrak adresi sorulmaz (çok hata IP engelini uzatır); başka hata
// (zaman aşımı, 522): yalnız o adres, `sure` saniye sorulmaz.
export async function celestrakIle(b, url, sure, is) {
  const tek = 'celestrak:' + url;
  const kayitli = await hataOku(b.host, 'celestrak') || await hataOku(b.host, tek); if (kayitli) throw kayitli;
  try { return await is(); }
  catch (e) { await hataYaz(b.host, reddedildi(e) ? 'celestrak' : tek, e, { ret: b.o.bekle.ret, hata: sure }); throw e; }
}

// getir(o, url, { tries, timeoutMs, headers, identity }) → { buf: ArrayBuffer, status, headers }
//   redirect: 'manual' → yönlendirme izlenmez, hata sayılır (jetonlu istek yalnız sorulan adrese gider)
//   identity: kaynaktan sıkıştırmasız iste (çalışma zamanının gzip açması CPU harcamasın; yanıtı Cloudflare'in kenarı sıkıştırır)
export async function getir(o, url, opts = {}) {
  return isJpl(url) ? jplSira(() => getir1(o, url, opts)) : getir1(o, url, opts);
}
async function getir1(o, url, { tries = 2, timeoutMs = 25000, headers = {}, identity = false, kabul = [200], redirect = 'follow' } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const h = { ...(isJpl(url) ? JPL_UA : UA), ...headers };
      if (identity) h['Accept-Encoding'] = 'identity';
      const r = await fetch(kaynakAdresi(o, url), { headers: h, signal: AbortSignal.timeout(timeoutMs), redirect });
      if ([429, 502, 503, 504].includes(r.status) && i < tries - 1) { await r.body?.cancel(); await new Promise((z) => setTimeout(z, 1500 + 2500 * i)); continue; }
      if (!kabul.includes(r.status)) { await r.body?.cancel(); throw new KaynakHatasi('HTTP ' + r.status, r.status); }
      return { buf: await r.arrayBuffer(), status: r.status, headers: r.headers };
    } catch (e) { last = e; if (i === tries - 1) throw e; }
  }
  throw last;
}

// akışlı getir: gövde okunmaz, akış olarak döner (büyük gövdeler; onbellek.js akisli). Yeniden deneme yalnız yanıt başlığı gelmeden önce.
export async function getirAkis(o, url, { tries = 2, timeoutMs = 30000, headers = {}, identity = true, redirect = 'follow' } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const h = { ...(isJpl(url) ? JPL_UA : UA), ...headers };
      h['Accept-Encoding'] = identity ? 'identity' : 'gzip';        // gzip: gövde açılmadan iletilir (onbellek.js meta.ce)
      const r = await fetch(kaynakAdresi(o, url), { headers: h, signal: AbortSignal.timeout(timeoutMs), redirect });
      if ([429, 502, 503, 504].includes(r.status) && i < tries - 1) { await r.body?.cancel(); await new Promise((z) => setTimeout(z, 1500 + 2500 * i)); continue; }
      if (r.status !== 200 || !r.body) { await r.body?.cancel(); throw new KaynakHatasi('HTTP ' + r.status, r.status); }
      return { body: r.body, status: r.status, headers: r.headers };
    } catch (e) { last = e; if (i === tries - 1) throw e; }
  }
  throw last;
}

const dec = new TextDecoder();
export const metin = (buf) => dec.decode(buf);
// ilk anlamlı bayt (boşluk atlanır): ayrıştırmadan "JSON dizisi mi / nesne mi" denetimi
export function ilkBayt(buf) {
  const v = new Uint8Array(buf, 0, Math.min(buf.byteLength, 64));
  for (const b of v) if (b !== 0x20 && b !== 0x0a && b !== 0x0d && b !== 0x09 && b !== 0xef && b !== 0xbb && b !== 0xbf) return String.fromCharCode(b);
  return '';
}
export const gzipMi = (buf) => buf.byteLength > 18 && new Uint8Array(buf, 0, 2)[0] === 0x1f && new Uint8Array(buf, 0, 2)[1] === 0x8b;
