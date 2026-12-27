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

// Tek istek yolu: kimlikli başlık, zaman aşımı, 429/502/503/504'te bekleyip yeniden deneme. oku(yanıt): gövdeyi alma biçimi; denemenin içindedir,
// yarıda kopan gövde de yeniden denenir. kodlama: Accept-Encoding (boş: çalışma zamanının varsayılanı).
//   redirect: 'manual' → yönlendirme izlenmez, hata sayılır (jetonlu istek yalnız sorulan adrese gider)
async function iste(o, url, oku, { tries = 2, timeoutMs, headers = {}, kodlama = '', redirect = 'follow' }) {
  for (let i = 0; ; i++) {
    const son = i >= tries - 1;
    try {
      const h = { ...(isJpl(url) ? JPL_UA : UA), ...headers, ...(kodlama ? { 'Accept-Encoding': kodlama } : {}) };
      const r = await fetch(kaynakAdresi(o, url), { headers: h, signal: AbortSignal.timeout(timeoutMs), redirect });
      if ([429, 502, 503, 504].includes(r.status) && !son) { await r.body?.cancel(); await new Promise((z) => setTimeout(z, 1500 + 2500 * i)); continue; }
      if (r.status !== 200) { await r.body?.cancel(); throw new KaynakHatasi('HTTP ' + r.status, r.status); }
      return await oku(r);
    } catch (e) { if (son) throw e; }
  }
}
// getir → { buf: ArrayBuffer }. identity: kaynaktan sıkıştırmasız iste (çalışma zamanının gzip açması CPU harcamasın; yanıtı Cloudflare'in kenarı sıkıştırır)
export async function getir(o, url, { identity = false, timeoutMs = 25000, ...secim } = {}) {
  const is = () => iste(o, url, async (r) => ({ buf: await r.arrayBuffer() }), { timeoutMs, kodlama: identity ? 'identity' : '', ...secim });
  return isJpl(url) ? jplSira(is) : is();
}
// getirAkis → { body: ReadableStream, headers }: gövde okunmaz (büyük gövdeler; onbellek.js akisli), yeniden deneme yalnız yanıt başlığı gelmeden önce.
// identity: false → gzip: gövde açılmadan iletilir (onbellek.js meta.ce)
export async function getirAkis(o, url, { identity = true, timeoutMs = 30000, ...secim } = {}) {
  return iste(o, url, (r) => { if (!r.body) throw new KaynakHatasi('boş yanıt', 200); return { body: r.body, headers: r.headers }; },
    { timeoutMs, kodlama: identity ? 'identity' : 'gzip', ...secim });
}

const dec = new TextDecoder();
export const metin = (buf) => dec.decode(buf);
