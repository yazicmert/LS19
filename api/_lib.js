// LS19 bulut (Vercel) veri vekili — ortak yardımcılar. Yerel karşılığı: web/sunucu.py (aynı uç noktalar, aynı biçim).
// Güncelleme düzeni: tarayıcı /api/surum'u 10 dakikada bir sorar. Buluttaki sürüm, kaynağın izinli yenileme aralığına
// göre zaman kovasıdır (CelesTrak 2 sa, JPL SBDB/Sentry 24 sa, fırlatma kataloğu 30 dk). Veri isteği ?v=<kova> taşır; Vercel CDN yanıtı o kova
// boyunca paylaşımlı önbellekte tutar, yani kaynağa kova başına (bölge başına) tek istek gider.
import { gzipSync } from 'node:zlib';
import { UA, JPL_UA, isJpl, DATA_RAW_DEFAULT } from './_ortak.js';
// platformdan bağımsız parçalar (sabitler, denetim, dönüştürme) _ortak.js'te; buradan da dışa aktarılır (mevcut içe aktarmalar bozulmasın)
export * from './_ortak.js';
// CelesTrak bazı bulut IP'lerini (Vercel dahil) engelliyor. Yedek: GitHub Actions'ın 2 saatte bir CelesTrak'tan çekip ÖZEL bir depoya
// (yazicmert/LS19-data, "data" dalı) yazdığı kopya. Kopya herkese açık yeniden dağıtılmaz; yalnız bu vekil okur: salt okunur jeton
// LS19_VERI_TOKEN (Vercel ortam değişkeni). Jeton yoksa kopya okunamaz, yalnız CelesTrak denenir. LS19_DATA_RAW ile değiştirilebilir.
export const DATA_RAW = process.env.LS19_DATA_RAW || DATA_RAW_DEFAULT;
export const dataAuth = () => (process.env.LS19_VERI_TOKEN ? { Authorization: 'token ' + process.env.LS19_VERI_TOKEN } : {});
// önce CelesTrak, olmazsa özel depodaki kopya; { txt, kaynak, yas }
export async function celestrakOrMirror(url, mirrorFile) {
  try {
    const txt = await getText(url, { tries: 1, timeoutMs: 15000 });
    const arr = JSON.parse(txt);
    if (Array.isArray(arr) && arr.length) return { txt, kaynak: 'CelesTrak', yas: 0 };
    throw new Error('beklenmeyen yanıt');
  } catch (e1) {
    const txt = await getText(DATA_RAW + mirrorFile, { tries: 2, timeoutMs: 30000, headers: dataAuth() });
    const arr = JSON.parse(txt);
    if (!Array.isArray(arr) || !arr.length) throw new Error('kopya boş (' + String(e1.message || e1).slice(0, 60) + ')');
    let yas = 0;
    try { const m = JSON.parse(await getText(DATA_RAW + 'meta.json', { tries: 1, timeoutMs: 8000, headers: dataAuth() })); yas = Math.max(0, Math.round((Date.now() - m.t) / 1000)); } catch (e) { /* üst bilgi isteğe bağlı */ }
    return { txt, kaynak: 'CelesTrak (2 saatlik kopya)', yas };
  }
}
const jplSerial = (() => { let tail = Promise.resolve(); return (fn) => { const p = tail.then(fn, fn); tail = p.catch(() => {}); return p; }; })();

export function send(body, { status = 200, sMaxAge = 0, swr = 0, headers = {} } = {}) {
  const buf = Buffer.from(typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body));
  const cc = sMaxAge > 0 ? `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}` : 'no-store';
  return new Response(gzipSync(buf, { level: 6 }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8',
    'Content-Encoding': 'gzip', 'Cache-Control': cc, 'CDN-Cache-Control': cc, Vary: 'Accept-Encoding', ...headers } });
}
export const fail = (msg, status = 503) => send({ hata: msg }, { status, sMaxAge: 60, swr: 0 });

export async function getText(url, o = {}) { return isJpl(url) ? jplSerial(() => fetchText(url, o)) : fetchText(url, o); }
async function fetchText(url, { tries = 3, timeoutMs = 50000, headers = {} } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { ...(isJpl(url) ? JPL_UA : UA), ...headers }, signal: AbortSignal.timeout(timeoutMs) });
      if ([429, 502, 503, 504].includes(r.status) && i < tries - 1) { await new Promise((z) => setTimeout(z, 2000 + 3000 * i)); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) { last = e; if (i === tries - 1) throw e; }
  }
  throw last;
}
export const getJson = async (url, o) => JSON.parse(await getText(url, o));

