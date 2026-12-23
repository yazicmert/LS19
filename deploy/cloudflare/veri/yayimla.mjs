// Cloudflare için hazır veri kümeleri: kaynaklardan TEK merkezden (GitHub Actions) çekilir, küçük biçime çevrilir, gzip'lenir.
// Pages Functions bunları ayrıştırmadan, olduğu gibi aktarır (deploy/cloudflare/src/uclar.js hazirKume). Böylece:
//   · istek başına CPU: JSON ayrıştırma/dönüştürme/sıkıştırma Workers'ta yapılmaz (10 ms sınırı)
//   · kaynak kuralları küresel olarak korunur: JPL sorguları tek iş içinde SIRAYLA (aynı anda tek istek), Launch Library 2 çalıştırma başına 2 istek
//     (anahtarsız sınır IP başına saatte 15), Cloudflare'in yüzlerce veri merkezinden ayrı ayrı değil
//   · dönüşüm Vercel ve yerel sunucuyla aynıdır (api/_ortak.js compactSbdb/compactSentry, web/js/launchdata.js buildCatalog)
// Yalnız herkese açık kaynaklar: JPL SBDB/Sentry (kamu malı, ABD hükümeti), Launch Library 2 (The Space Devs; anahtarsız herkese açık API,
// kaynak adı yanıtta), RocketLaunch.Live (yedek; "Data by RocketLaunch.Live"). Özel LS19-data kopyası (CelesTrak) BURAYA GİRMEZ: o yalnız
// çalışma zamanında, şifreli sır LS19_VERI_TOKEN ile işlevden okunur ve hiçbir yere yeniden yayımlanmaz.
//
//   node deploy/cloudflare/veri/yayimla.mjs <çıktı klasörü> [--kume launches,sentry,asteroids_neo,asteroids_mb,horizons | vade] [--onceki manifest.json]
//     vade: fırlatma kataloğu + süresi gelmiş JPL kümeleri (vadesiGelen). Zamanlanmış iş bunu kullanır: GitHub hangi zamanlamayı atlarsa atlasın,
//     koşan ilk iş günlük kümeleri de yeniler
//     horizons: Canlı Gökyüzü'nün Ay uyduları (bugünün ve yarının sorgusu, 6 araç); alınamazsa işlev canlı sorar, bu yüzden iş başarısız sayılmaz
//
// Çıktı: <ad>-<içerik özeti 12>.json.gz dosyaları ve manifest.json { surum: 1, uretim, dosyalar: { ad: { dosya, bayt, sha256, t, n, kaynak } } }.
// Bir küme alınamazsa önceki manifestteki kaydı korunur (bayat ama geçerli veri); hiç kaydı yoksa çıkış kodu 1. Yarım yanıt da alınamamış sayılır:
// JPL'in bildirdiği kayıt sayısı (count) tutmalı ve küme öncekinin onda birinden fazla küçülmemelidir (AZALMA).
// --onceki verilip dosya okunamazsa ve yalnız bazı kümeler üretiliyorsa durulur (çıkış 1): eksik manifest öteki kümelerin yayından silinmesine yol açar.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { UA, JPL_UA, isJpl, PERIODS, compactSbdb, sbdbSetQueries, asteroidBody, compactSentry, sentryBody, SENTRY_URL, HZ_TARGETS, HZ_ADIM, horizonsQuery, horizonsHazirAd, horizonsAralik } from '../../../api/_ortak.js';
import { LL2_UPCOMING, LL2_PREVIOUS, RLL_NEXT, LL2_ESKI_MS, launchCatalogOf } from '../../../web/js/launchdata.js';
import { KARMA_MS } from '../src/firlatma.js';
import { CF_VERI_DEFAULT } from '../src/ortam.js';

export const KUMELER = ['launches', 'sentry', 'asteroids_neo', 'asteroids_mb'];
export const EK_KUMELER = ['horizons'];
// JPL kümeleri günlük: 20 saatten eskiyse yenilenir (iş her gün aynı dakikada koşmaz; 24 saat denseydi yenileme her gün biraz daha geç kalırdı)
export const VADE_MS = 20 * 3600e3;
export function vadesiGelen(onceki, now = Date.now()) {
  const d = (onceki && onceki.dosyalar) || {}, eski = (ad) => !d[ad] || !(now - d[ad].t < VADE_MS);
  return ['launches', ...KUMELER.filter((ad) => ad !== 'launches' && eski(ad)), ...(horizonsIsleri(now).some((h) => eski(h.ad)) ? ['horizons'] : [])];
}
// Ay uyduları sorgusu dünün 0h'sinden başlar (web/js/app.js loadMoonSats): bugün ve yarın açılacak sayfaların soracağı kümeler
export const horizonsIsleri = (now = Date.now()) => [now - 864e5, now].flatMap((g) => [...HZ_TARGETS].map((cmd) => { const [start, stop] = horizonsAralik(g); return { ad: horizonsHazirAd(cmd, start, stop, HZ_ADIM), cmd, start, stop }; }));

// yarım yanıt denetimi: kaynağın bildirdiği sayı ve önceki yayın. Küme gerçekten küçüldüyse 10 gün sonra kabul edilir (yayın kilitlenip kalmasın)
export const AZALMA = 0.9, AZALMA_MS = 10 * 86400e3;
const tamMi = (j) => { if (!j || !Array.isArray(j.data) || (j.count != null && Number(j.count) !== j.data.length)) throw new Error(`yarım yanıt (${(j && j.data && j.data.length) || 0}/${(j && j.count) ?? '?'})`); return j; };
const azalmaDenetle = (n, onceki) => { if (onceki && n < AZALMA * onceki.n && Date.now() - onceki.t < AZALMA_MS) throw new Error(`küme küçüldü (${onceki.n} → ${n})`); };

const bekle = (ms) => new Promise((z) => setTimeout(z, ms));

// yalnız yerel testler: kaynak adresini sahte sunucuya çevir (Workers tarafındaki ortam.js kaynakAdresi ile aynı kural)
const adres = (url, env = process.env) => {
  const t = String(env.LS19_TEST_UPSTREAM || '').trim();
  if (!t) return url;
  const u = new URL(url);
  return t.replace(/\/?$/, '/') + u.host + u.pathname + u.search;
};

let jplSon = 0;
async function getJson(url, { tries = 3, timeoutMs = 60000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    if (isJpl(url)) { const g = jplSon + 1500 - Date.now(); if (g > 0) await bekle(g); }   // JPL: sırayla ve araya kısa bekleme
    try {
      const r = await fetch(adres(url), { headers: { ...(isJpl(url) ? JPL_UA : UA), Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
      if ([429, 502, 503, 504].includes(r.status) && i < tries - 1) { await r.body?.cancel(); await bekle(3000 + 5000 * i); continue; }
      if (!r.ok) { await r.body?.cancel(); throw new Error('HTTP ' + r.status); }
      return await r.json();
    } catch (e) { last = e; if (i === tries - 1) throw e; }
    finally { if (isJpl(url)) jplSon = Date.now(); }
  }
  throw last;
}

// her küme: () → { govde, n, kaynak, t }
export const URETICI = {
  async asteroids_neo(onceki) { return asteroitKumesi('neo', onceki); },
  async asteroids_mb(onceki) { return asteroitKumesi('mb', onceki); },
  async sentry(onceki) {
    const data = compactSentry(tamMi(await getJson(SENTRY_URL)));
    if (data.length < 10) throw new Error('Sentry listesi eksik');
    azalmaDenetle(data.length, onceki);
    const t = Date.now();
    return { govde: sentryBody(data, t), n: data.length, kaynak: 'JPL Sentry', t };
  },
  // onceki: manifestteki kayıt. LL2 eksik kalırsa yayındaki LL2 kataloğu 3 gün korunur ("koru" kararı hata fırlatarak verilir): 5 kayıtlık yedek onun yerine
  // yazılmaz, işlev yedeği zaten kendisi alıp eldeki katalogla birleştirir (src/firlatma.js). Yalnız geçmiş listesi gelmediyse o bölüm yayındakinden alınır.
  async launches(onceki) {
    const al = (u) => getJson(u, { tries: 2, timeoutMs: 30000 }).catch(() => undefined);
    const up = await al(LL2_UPCOMING), prev = up ? await al(LL2_PREVIOUS) : undefined;
    const tam = up && Array.isArray(up.results) && prev && Array.isArray(prev.results);
    const elde = !tam && onceki && /Launch Library/.test(onceki.kaynak || '') ? onceki : null, yas = elde ? Date.now() - elde.t : 0;
    if (elde && (yas < LL2_ESKI_MS || (yas < KARMA_MS && !(up && Array.isArray(up.results) && up.results.length)))) throw new Error(`LL2 yanıtı eksik; yayındaki katalog ${(yas / 3600e3).toFixed(1)} saatlik`);
    const son = elde && yas < KARMA_MS ? await yayindaki(elde) : null;
    const { cat } = await launchCatalogOf({ up, prev, son, rll: () => getJson(RLL_NEXT, { tries: 2, timeoutMs: 30000 }) });
    if (elde && yas < KARMA_MS && cat.kod !== 'll2') throw new Error('LL2 yanıtı boş; yayındaki katalog korunuyor');
    return { govde: cat, n: cat.yaklasan.length + cat.gecmis.length, kaynak: cat.kaynak, t: cat.t };
  },
};
// yayındaki kümenin gövdesi (içerik özeti denetlenir); alınamazsa null
async function yayindaki(d) {
  try {
    const kok = String(process.env.LS19_CF_VERI || CF_VERI_DEFAULT).trim().replace(/\/?$/, '/'), r = await fetch(adres(kok + d.dosya), { headers: UA, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = Buffer.from(await r.arrayBuffer());
    return crypto.createHash('sha256').update(b).digest('hex') === d.sha256 ? JSON.parse(zlib.gunzipSync(b)) : null;
  } catch (e) { return null; }
}
async function asteroitKumesi(set, onceki) {
  const parts = [];
  for (const u of sbdbSetQueries(set)) parts.push(tamMi(await getJson(u, { timeoutMs: 120000 })));        // JPL: sırayla
  const cols = compactSbdb(parts);
  if (cols.a.length < 100) throw new Error('SBDB yanıtı eksik');
  azalmaDenetle(cols.a.length, onceki);
  const t = Date.now();
  return { govde: asteroidBody(set, cols, t), n: cols.a.length, kaynak: 'JPL SBDB', t };
}

export async function yayimla(cikti, { kumeler = KUMELER, onceki = null, log = console.log } = {}) {
  fs.mkdirSync(cikti, { recursive: true });
  const m = { surum: 1, uretim: Date.now(), dosyalar: { ...((onceki && onceki.surum === 1 && onceki.dosyalar) || {}) } };
  const sonuc = { yeni: [], korunan: [], eksik: [], canli: [] };
  for (const ad of kumeler) if (!URETICI[ad] && !EK_KUMELER.includes(ad)) throw new Error('bilinmeyen küme: ' + ad);
  // Horizons: iki günün altışar kümesi, yalnız eksik ya da VADE_MS'ten eski olanlar sorulur; günü geçen kümeler manifestten düşer
  const hz = horizonsIsleri(), hzVar = kumeler.includes('horizons'), hzSor = hz.filter((h) => !m.dosyalar[h.ad] || !(Date.now() - m.dosyalar[h.ad].t < VADE_MS));
  for (const ad of Object.keys(m.dosyalar)) if (ad.startsWith('hz_') && !hz.some((h) => h.ad === ad)) delete m.dosyalar[ad];
  const isler = [...kumeler.filter((ad) => ad !== 'horizons').map((ad) => ({ ad, uret: URETICI[ad] })), ...(hzVar ? hzSor.map((h) => ({ ad: h.ad, uret: () => horizonsKumesi(h) })) : [])];
  for (const { ad, uret } of isler) {
    try {
      const r = await uret(m.dosyalar[ad]);
      const ham = Buffer.from(JSON.stringify(r.govde));
      const gz = zlib.gzipSync(ham, { level: 9 });
      const sha = crypto.createHash('sha256').update(gz).digest('hex');
      const dosya = `${ad}-${sha.slice(0, 12)}.json.gz`;
      fs.writeFileSync(path.join(cikti, dosya), gz);
      m.dosyalar[ad] = { dosya, bayt: gz.length, ham: ham.length, sha256: sha, t: r.t, n: r.n, kaynak: r.kaynak, aralik_s: periyot(ad) };
      sonuc.yeni.push(ad);
      log(`${ad}: ${r.n} kayıt, ${(ham.length / 1024).toFixed(0)} kB → gzip ${(gz.length / 1024).toFixed(0)} kB (${dosya})`);
    } catch (e) {
      if (m.dosyalar[ad]) { sonuc.korunan.push(ad); log(`${ad}: alınamadı (${String(e.message || e).slice(0, 120)}); önceki kayıt korunuyor`); }
      else if (ad.startsWith('hz_')) { sonuc.canli.push(ad); log(`${ad}: alınamadı (${String(e.message || e).slice(0, 120)}); işlev canlı sorar`); }
      else { sonuc.eksik.push(ad); log(`${ad}: alınamadı ve önceki kayıt yok (${String(e.message || e).slice(0, 120)})`); }
    }
  }
  fs.writeFileSync(path.join(cikti, 'manifest.json'), JSON.stringify(m, null, 1));
  return { manifest: m, ...sonuc };
}
async function horizonsKumesi({ cmd, start, stop }) {
  const govde = await horizonsQuery(cmd, start, stop, HZ_ADIM, getJson);
  return { govde, n: govde.satirlar ? govde.satirlar.length : 0, kaynak: 'JPL Horizons', t: Date.now() };
}
const periyot = (ad) => (ad.startsWith('hz_') ? 86400 : ad === 'launches' ? PERIODS.launch : ad === 'sentry' ? PERIODS.sentry : PERIODS[ad.split('_')[1]]);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), cikti = a.find((x, i) => !x.startsWith('--') && !['--kume', '--onceki'].includes(a[i - 1]));
  const opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  if (!cikti) { console.log('kullanım: node deploy/cloudflare/veri/yayimla.mjs <çıktı> [--kume a,b] [--onceki manifest.json]'); process.exit(2); }
  let kumeler = opt('--kume') ? opt('--kume').split(',').map((s) => s.trim()).filter(Boolean) : KUMELER;
  const vade = kumeler.length === 1 && kumeler[0] === 'vade'; if (vade) kumeler = ['launches'];
  let onceki = null;
  if (opt('--onceki')) {
    try { onceki = JSON.parse(fs.readFileSync(opt('--onceki'), 'utf8')); if (!onceki || onceki.surum !== 1 || !onceki.dosyalar) throw new Error('biçim'); }
    catch (e) {
      if (!KUMELER.every((k) => kumeler.includes(k))) { console.log(`önceki manifest okunamadı (${String(e.message || e).slice(0, 80)}): yalnız ${kumeler.join(', ')} üretilirse öteki kümeler yayından düşer; durduruldu`); process.exit(1); }
      onceki = null;
    }
  }
  if (vade) { kumeler = vadesiGelen(onceki); console.log('süresi gelenler: ' + kumeler.join(', ')); }
  const r = await yayimla(path.resolve(cikti), { kumeler, onceki });
  console.log(`yeni: ${r.yeni.join(', ') || '-'} · korunan: ${r.korunan.join(', ') || '-'} · eksik: ${r.eksik.join(', ') || '-'}`);
  process.exit(r.eksik.length ? 1 : 0);
}
