// LS19 bulut (Vercel) veri vekili — ortak yardımcılar. Yerel karşılığı: web/sunucu.py (aynı uç noktalar, aynı biçim).
// Güncelleme düzeni: tarayıcı /api/surum'u 10 dakikada bir sorar. Buluttaki sürüm, kaynağın izinli yenileme aralığına
// göre zaman kovasıdır (CelesTrak 2 sa, JPL SBDB/Sentry 24 sa, fırlatma kataloğu 30 dk). Veri isteği ?v=<kova> taşır; Vercel CDN yanıtı o kova
// boyunca paylaşımlı önbellekte tutar, yani kaynağa kova başına (bölge başına) tek istek gider.
import { gzipSync } from 'node:zlib';

export const PERIODS = { gp: 7200, neo: 86400, mb: 86400, sentry: 86400, launch: 1800 };      // launch: web/js/launchdata.js LAUNCH_PERIOD_S
// CelesTrak bazı bulut IP'lerini (Vercel dahil) engelliyor. Yedek: GitHub Actions'ın 2 saatte bir CelesTrak'tan çekip ÖZEL bir depoya
// (yazicmert/LS19-data, "data" dalı) yazdığı kopya. Kopya herkese açık yeniden dağıtılmaz; yalnız bu vekil okur: salt okunur jeton
// LS19_VERI_TOKEN (Vercel ortam değişkeni). Jeton yoksa kopya okunamaz, yalnız CelesTrak denenir. LS19_DATA_RAW ile değiştirilebilir.
export const DATA_RAW = process.env.LS19_DATA_RAW || 'https://raw.githubusercontent.com/yazicmert/LS19-data/data/';
export const dataAuth = () => (process.env.LS19_VERI_TOKEN ? { Authorization: 'token ' + process.env.LS19_VERI_TOKEN } : {});
export const SUP_FILES = new Set(['iss', 'starlink', 'oneweb', 'planet', 'gps', 'glonass', 'intelsat', 'ses', 'kuiper', 'ast', 'cpf']);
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
// OMM listesi (CelesTrak JSON: her uydu için 17 alanlı nesne) -> sütunlu JSON { n, cols: { ALAN: [değerler] } }: alan adları bir kez yazılır.
// Etkin liste (~16.900 uydu) ham 7,1 -> 2,7 MB, gzip 1,07 -> 0,74 MB; tarayıcıda ayrıştırma da kısalır. İstemci: web/js/gpdata.js ommFromColumns.
// Bir nesnede olmayan alan null yazılır (açılırken atlanır). Yerel karşılığı: web/sunucu.py omm_columns (aynı çıktı).
export function ommColumns(arr) {
  const keys = [];
  for (const o of arr) for (const k of Object.keys(o)) if (!keys.includes(k)) keys.push(k);
  const cols = {};
  for (const k of keys) cols[k] = arr.map((o) => (o[k] === undefined ? null : o[k]));
  return { n: arr.length, cols };
}
export const CHECK_S = 600;
// CelesTrak toplu grupları (ör. active) tanıtıcı ve iletişim adresli bir User-Agent ister; adres olmadan 403 verebiliyor
export const UA = { 'User-Agent': 'LS19/1.1 (Look Star 19 egitim simulasyonu; +https://github.com/yazicmert/LS19)' };
// JPL SSD API'leri (ssd-api / ssd.jpl.nasa.gov) istek yapanın kimliğini ve iletişim adresini ister, eşzamanlı istekleri reddedebilir:
// kimlikli başlık ve aynı anda tek istek (bu süreç içinde sıra)
export const JPL_UA = { 'User-Agent': 'LS19/1.1 (Look Star 19 egitim simulasyonu; https://lookstar19.org; Muzaffer Mert <info@lookstar19.org>)' };
export const isJpl = (url) => /^https:\/\/[^/]*\.jpl\.nasa\.gov\//.test(url);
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

const num = (x, sig = 12) => { if (x === null || x === undefined || x === '') return null; const v = Number(x); return Number.isFinite(v) ? Number(v.toPrecision(sig)) : null; };
export const SB_FIELDS = 'pdes,name,class,pha,H,diameter,albedo,epoch,a,e,i,om,w,ma,moid,rot_per,spec_B,spec_T,condition_code,data_arc,GM';
export const SBQ = 'https://ssd-api.jpl.nasa.gov/sbdb_query.api?';
// sbdb_query yanıtlarını sütunlu, küçük JSON'a çevir (sunucu.py compact_sbdb ile aynı)
export function compactSbdb(parts) {
  const K = ['des', 'name', 'cls', 'pha', 'H', 'D', 'alb', 'ep', 'a', 'e', 'i', 'om', 'w', 'ma', 'moid', 'rot', 'spec', 'cc', 'arc', 'gm'], cols = {};
  for (const k of K) cols[k] = [];
  for (const j of parts) {
    const f = Object.fromEntries(j.fields.map((n, k) => [n, k]));
    for (const r of j.data || []) {
      const g = (n) => r[f[n]];
      if (g('a') == null || g('e') == null || Number(g('e')) >= 1) continue;
      cols.des.push(g('pdes')); cols.name.push(g('name') || ''); cols.cls.push(g('class')); cols.pha.push(g('pha') === 'Y' ? 1 : 0);
      cols.H.push(num(g('H'), 5)); cols.D.push(num(g('diameter'), 5)); cols.alb.push(num(g('albedo'), 3));
      cols.ep.push(num(g('epoch'), 10)); cols.a.push(num(g('a'))); cols.e.push(num(g('e'))); cols.i.push(num(g('i')));
      cols.om.push(num(g('om'))); cols.w.push(num(g('w'))); cols.ma.push(num(g('ma'))); cols.moid.push(num(g('moid'), 6));
      cols.rot.push(num(g('rot_per'), 6)); cols.spec.push(g('spec_B') || g('spec_T') || ''); cols.cc.push(g('condition_code') || '');
      cols.arc.push(num(g('data_arc'), 7)); cols.gm.push(num(g('GM'), 6));
    }
  }
  return cols;
}
export function compactSentry(j) {
  return (j.data || []).map((s) => ({ des: s.des, ip: num(s.ip, 4), ps: num(s.ps_max, 3), ts: s.ts_max, range: s.range, n: s.n_imp,
    D: num(s.diameter, 3), vinf: num(s.v_inf, 4), last_obs: s.last_obs }));
}
