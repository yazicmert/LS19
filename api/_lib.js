// LS19 bulut (Vercel) veri vekili — ortak yardımcılar. Yerel karşılığı: web/sunucu.py (aynı uç noktalar, aynı biçim).
// Güncelleme düzeni: tarayıcı /api/surum'u 10 dakikada bir sorar. Buluttaki sürüm, kaynağın izinli yenileme aralığına
// göre zaman kovasıdır (CelesTrak 2 sa, JPL SBDB/Sentry 24 sa, fırlatma kataloğu 30 dk). Veri isteği ?v=<kova> taşır; Vercel CDN yanıtı o kova
// boyunca paylaşımlı önbellekte tutar, yani kaynağa kova başına (bölge başına) tek istek gider.
//
// CDN anahtarı bütün sorgu dizesidir: ?x=1, ?x=2… her biri işlevi yeniden çalıştırır. Kaynak kurallarını bu yüzden işlev de korur:
//   1. sorgu()  yalnız bilinen parametreleri kabul eder (fazlası 400); geçersiz ?v= sürümsüz adrese yönlendirilir
//   2. sun()    örnek belleği: aynı veri için aynı anda tek yükleme, süresi içinde kaynağa gidilmez, başarısız deneme de bir süre yinelenmez
//   3. getText  JPL'e sınırlı sıra; bütün denemeler işlev süresine (maxDuration 60 sn) sığan toplam bir bütçeyi paylaşır
import { gzipSync } from 'node:zlib';
import { UA, JPL_UA, isJpl, DATA_RAW_DEFAULT, PERIODS, KaynakHatasi, reddedildi, sinirliSira, gpGecerli } from './_ortak.js';
// platformdan bağımsız parçalar (sabitler, denetim, dönüştürme) _ortak.js'te; buradan da dışa aktarılır (mevcut içe aktarmalar bozulmasın)
export * from './_ortak.js';

// ---------------------------------------------------------------- yanıtlar
const basliklar = (sMaxAge, swr) => {
  const cc = sMaxAge > 0 ? `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}` : 'no-store';
  return { 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', 'Cache-Control': cc, 'CDN-Cache-Control': cc, Vary: 'Accept-Encoding' };
};
const sikistir = (body) => gzipSync(Buffer.from(typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body)), { level: 6 });
export function send(body, { status = 200, sMaxAge = 0, swr = 0, headers = {} } = {}) {
  return new Response(sikistir(body), { status, headers: { ...basliklar(sMaxAge, swr), ...headers } });
}
// hata: ziyaretçiye gösterilebilecek tek cümle; ayrinti: teknik neden (tarayıcı yalnız konsola yazar)
const govde = (msg, e) => ({ hata: msg, ...(e ? { ayrinti: kisa(e) } : {}) });
export const fail = (msg, status = 503, e = null) => send(govde(msg, e), { status, sMaxAge: 60, swr: 0 });
const kisa = (e) => String((e && e.message) || e).slice(0, 160);
// kaynak hatası → 503. Sıra doluysa CDN'e yazılmaz: sorun kaynakta değil, o andaki yoğunluktadır
const hataYaniti = (on, e) => (e && e.mesgul ? send(govde(on, e), { status: 503, headers: { 'Retry-After': '20' } }) : fail(on, 503, e));

// ---------------------------------------------------------------- girdi süzgeci
// izinli: bu ucun parametreleri; kaynak: PERIODS anahtarı (varsa ?v=<kova> da kabul edilir). → { q } ya da { yanit } (hemen döndürülecek)
export function sorgu(req, izinli, kaynak = null) {
  const u = new URL(req.url), q = u.searchParams;
  for (const k of new Set(q.keys())) {
    if (k === 'v' && kaynak) continue;
    if (!izinli.includes(k) || q.getAll(k).length > 1) return { yanit: fail('bilinmeyen parametre', 400) };
  }
  if (q.has('v')) {
    const kova = Math.floor(Date.now() / (PERIODS[kaynak] * 1000)), v = q.get('v');
    if (q.getAll('v').length > 1 || !/^\d{1,12}$/.test(v) || Math.abs(+v - kova) > 1) {               // sekme uyanınca bir önceki kova gelebilir
      q.delete('v');
      return { yanit: new Response(null, { status: 307, headers: { Location: u.pathname + (q.size ? '?' + q : ''), 'Cache-Control': 'no-store' } }) };
    }
  }
  return { q };
}

// ---------------------------------------------------------------- örnek belleği
const BELLEK = new Map(), UCUSTA = new Map(), BELLEK_BAYT = 48 * 1048576, HATA_S = 60;
let bellekBayt = 0, celestrakBekle = 0;
export function bellekTemizle() { BELLEK.clear(); UCUSTA.clear(); bellekBayt = 0; celestrakBekle = 0; }                     // yalnız testler
function sakla(key, k) {
  const eski = BELLEK.get(key); if (eski) { bellekBayt -= eski.boy; BELLEK.delete(key); }
  k.boy = (k.gz ? k.gz.length : 0) + 200;
  BELLEK.set(key, k); bellekBayt += k.boy;
  for (const [n, v] of BELLEK) { if (bellekBayt <= BELLEK_BAYT || n === key) break; BELLEK.delete(n); bellekBayt -= v.boy; }     // en eski yazılan önce
}
// sun(key, { ttl, swr, hata, loader }) → Response. loader(son) → { body, status?, headers?, ttl?, ek?, veriT? } (veriT: verinin kaynaktan alındığı an, X-LS19-T; verilmezse şimdi, bilinmiyorsa null); `son`: bir önceki başarılı kaydın `ek`i ve zamanı.
export async function sun(key, { ttl, swr = 0, hata, loader }) {
  const simdi = Date.now(), k = BELLEK.get(key);
  if (k && simdi < k.bitis) return k.hata ? hataYaniti(hata, k.hata) : yanitla(k, swr);
  let p = UCUSTA.get(key);
  if (!p) {
    p = (async () => {
      const son = k && k.son ? k.son : null;
      try {
        const r = await loader(son), t = Date.now(), omur = r.ttl || ttl;
        const y = { gz: sikistir(r.body), status: r.status || 200, headers: { ...(r.veriT === null ? {} : { 'X-LS19-T': String(r.veriT ?? t) }), ...r.headers }, bitis: t + omur * 1000, son: r.ek === undefined ? son : { t, ek: r.ek } };
        sakla(key, y); return y;
      } catch (e) {
        if (!e.mesgul) sakla(key, { hata: e, bitis: Date.now() + HATA_S * 1000, son });
        throw e;
      }
    })().finally(() => UCUSTA.delete(key));
    UCUSTA.set(key, p);
  }
  try { return yanitla(await p, swr); } catch (e) { return hataYaniti(hata, e); }
}
const yanitla = (k, swr) => new Response(k.gz, { status: k.status, headers: { ...basliklar(Math.max(1, Math.ceil((k.bitis - Date.now()) / 1000)), swr), ...k.headers } });

// ---------------------------------------------------------------- kaynak istekleri
const jplSira = sinirliSira(), BUTCE_MS = 45000;
// o: { tries, timeoutMs, headers, bitis } — bitis: bütün denemelerin (ve JPL sırasında beklemenin) biteceği an; birden çok sorgu aynı bitişi paylaşabilir
export async function getText(url, o = {}) {
  const s = { bitis: Date.now() + BUTCE_MS, ...o };
  return isJpl(url) ? jplSira(() => fetchText(url, s)) : fetchText(url, s);
}
async function fetchText(url, { tries = 3, timeoutMs = 50000, headers = {}, bitis }) {
  let son = null;
  for (let i = 0; i < tries; i++) {
    const kalan = bitis - Date.now();
    if (kalan < 1000) throw son || new KaynakHatasi('süre doldu');
    try {
      const r = await fetch(url, { headers: { ...(isJpl(url) ? JPL_UA : UA), ...headers }, signal: AbortSignal.timeout(Math.min(timeoutMs, kalan)) });
      if (r.ok) return await r.text();
      await r.body?.cancel();
      son = new KaynakHatasi('HTTP ' + r.status, r.status);
      if (![429, 502, 503, 504].includes(r.status)) throw son;                                  // kalıcı yanıt: yeniden denenmez
      const bekle = 2000 + 3000 * i;
      if (i < tries - 1 && bitis - Date.now() > bekle + 1000) await new Promise((z) => setTimeout(z, bekle)); else throw son;
    } catch (e) {
      if (e === son) throw e;
      son = e;                                                                                  // ağ hatası ya da zaman aşımı: kalan süre varsa yeniden dene
    }
  }
  throw son;
}
export const getJson = async (url, o) => JSON.parse(await getText(url, o));

// ---------------------------------------------------------------- CelesTrak
// CelesTrak bazı bulut IP'lerini (Vercel dahil) engelliyor. Yedek: GitHub Actions'ın 2 saatte bir CelesTrak'tan çekip ÖZEL bir depoya
// (yazicmert/LS19-data, "data" dalı) yazdığı kopya. Kopya herkese açık yeniden dağıtılmaz; yalnız bu vekil okur: salt okunur jeton
// LS19_VERI_TOKEN (Vercel ortam değişkeni). Jeton yoksa kopya okunamaz, yalnız CelesTrak denenir. LS19_DATA_RAW ile değiştirilebilir.
export const DATA_RAW = process.env.LS19_DATA_RAW || DATA_RAW_DEFAULT;
export const dataAuth = () => (process.env.LS19_VERI_TOKEN ? { Authorization: 'token ' + process.env.LS19_VERI_TOKEN } : {});
// CelesTrak 403/429 verdiyse bu örnek 30 dakika hiçbir CelesTrak adresini sormaz: çok hata IP engelini uzatır
export async function celestrakGetir(url, o = {}) {
  if (Date.now() < celestrakBekle) throw new KaynakHatasi('CelesTrak bu adresi reddetti; 30 dakika beklenir', 403);
  try { return await getText(url, { tries: 1, timeoutMs: 15000, ...o }); }
  catch (e) { if (reddedildi(e)) celestrakBekle = Date.now() + 30 * 60e3; throw e; }
}
// önce CelesTrak, olmazsa özel depodaki kopya; { txt, kaynak, t } (t: verinin CelesTrak'tan indiği an, ms; bilinmiyorsa null)
export async function celestrakOrMirror(url, mirrorFile) {
  const bitis = Date.now() + BUTCE_MS; let ilk;
  try {
    const txt = await celestrakGetir(url, { bitis });
    if (gpGecerli(txt)) return { txt, kaynak: 'CelesTrak', t: Date.now() };
    ilk = new KaynakHatasi('beklenmeyen yanıt');
  } catch (e) { ilk = e; }
  let txt;
  try { txt = await getText(DATA_RAW + mirrorFile, { tries: 2, timeoutMs: 20000, headers: dataAuth(), bitis }); if (!gpGecerli(txt)) throw new KaynakHatasi('kopya boş'); }
  catch (e) { throw new KaynakHatasi(`${kisa(ilk).slice(0, 60)} · kopya: ${kisa(e).slice(0, 60)}`); }
  let t = null;
  try { const m = JSON.parse(await getText(DATA_RAW + 'meta.json', { tries: 1, timeoutMs: 8000, headers: dataAuth(), bitis })); const x = m.indirme?.[mirrorFile] ?? m.t; if (Number.isFinite(x)) t = x; } catch (e) { /* üst bilgi isteğe bağlı */ }
  return { txt, kaynak: 'CelesTrak kopyası', t };
}
