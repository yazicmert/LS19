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
//   node deploy/cloudflare/veri/yayimla.mjs <çıktı klasörü> [--kume launches,sentry,asteroids_neo,asteroids_mb] [--onceki manifest.json]
//
// Çıktı: <ad>-<içerik özeti 12>.json.gz dosyaları ve manifest.json { surum: 1, uretim, dosyalar: { ad: { dosya, bayt, sha256, t, n, kaynak } } }.
// Bir küme alınamazsa önceki manifestteki kaydı korunur (bayat ama geçerli veri); hiç kaydı yoksa çıkış kodu 1.
// --onceki verilip dosya okunamazsa ve yalnız bazı kümeler üretiliyorsa durulur (çıkış 1): eksik manifest öteki kümelerin yayından silinmesine yol açar.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { UA, JPL_UA, isJpl, PERIODS, compactSbdb, sbdbSetQueries, asteroidBody, compactSentry, sentryBody, SENTRY_URL } from '../../../api/_ortak.js';
import { LL2_UPCOMING, LL2_PREVIOUS, RLL_NEXT, LL2_ESKI_MS, launchCatalogOf } from '../../../web/js/launchdata.js';

export const KUMELER = ['launches', 'sentry', 'asteroids_neo', 'asteroids_mb'];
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
  async asteroids_neo() { return asteroitKumesi('neo'); },
  async asteroids_mb() { return asteroitKumesi('mb'); },
  async sentry() {
    const data = compactSentry(await getJson(SENTRY_URL));
    if (data.length < 10) throw new Error('Sentry listesi eksik');
    const t = Date.now();
    return { govde: sentryBody(data, t), n: data.length, kaynak: 'JPL Sentry', t };
  },
  // onceki: manifestteki kayıt. LL2 eksik kalırsa ve yayındaki LL2 kataloğu 2 saatten yeniyse o korunur (launchdata.js launchCatalogOf ile aynı kural;
  // burada eski kataloğun içeriği değil yalnız kaydı var, bu yüzden "koru" kararı hata fırlatarak verilir)
  async launches(onceki) {
    const al = (u) => getJson(u, { tries: 2, timeoutMs: 30000 }).catch(() => undefined);
    const up = await al(LL2_UPCOMING), prev = up ? await al(LL2_PREVIOUS) : undefined;
    const tam = up && Array.isArray(up.results) && prev && Array.isArray(prev.results);
    if (!tam && onceki && /Launch Library/.test(onceki.kaynak || '') && Date.now() - onceki.t < LL2_ESKI_MS) throw new Error('LL2 yanıtı eksik; yayındaki katalog 2 saatten yeni');
    const { cat } = await launchCatalogOf({ up, prev, rll: () => getJson(RLL_NEXT, { tries: 2, timeoutMs: 30000 }) });
    return { govde: cat, n: cat.yaklasan.length + cat.gecmis.length, kaynak: cat.kaynak, t: cat.t };
  },
};
async function asteroitKumesi(set) {
  const parts = [];
  for (const u of sbdbSetQueries(set)) parts.push(await getJson(u, { timeoutMs: 120000 }));        // JPL: sırayla
  const cols = compactSbdb(parts);
  if (cols.a.length < 100) throw new Error('SBDB yanıtı eksik');
  const t = Date.now();
  return { govde: asteroidBody(set, cols, t), n: cols.a.length, kaynak: 'JPL SBDB', t };
}

// Kaynak yarım yanıt verirse (ör. iki sorgudan biri boş) iyi veri onunla değişmesin: yeni küme yayındakinin en az bu oranı kadar olmalı
// (celestrak_kopya.py ile aynı düşünce). Asteroit kümeleri yalnız büyür; Sentry'den cisim düşebilir. Küme bilerek küçültülecekse --onceki verilmeden çalıştırılır.
export const KUCULME = { asteroids_neo: 0.9, asteroids_mb: 0.9, sentry: 0.5 };

export async function yayimla(cikti, { kumeler = KUMELER, onceki = null, log = console.log } = {}) {
  fs.mkdirSync(cikti, { recursive: true });
  const m = { surum: 1, uretim: Date.now(), dosyalar: { ...((onceki && onceki.surum === 1 && onceki.dosyalar) || {}) } };
  const sonuc = { yeni: [], korunan: [], eksik: [] };
  for (const ad of kumeler) {
    if (!URETICI[ad]) throw new Error('bilinmeyen küme: ' + ad);
    try {
      const onc = m.dosyalar[ad], r = await URETICI[ad](onc), enAz = onc && KUCULME[ad] ? Math.floor(KUCULME[ad] * (onc.n || 0)) : 0;
      if (r.n < enAz) throw new Error(`${r.n} kayıt (yayında ${onc.n}; en az ${enAz})`);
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
      else { sonuc.eksik.push(ad); log(`${ad}: alınamadı ve önceki kayıt yok (${String(e.message || e).slice(0, 120)})`); }
    }
  }
  fs.writeFileSync(path.join(cikti, 'manifest.json'), JSON.stringify(m, null, 1));
  return { manifest: m, ...sonuc };
}
const periyot = (ad) => (ad === 'launches' ? PERIODS.launch : ad === 'sentry' ? PERIODS.sentry : PERIODS[ad.split('_')[1]]);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), cikti = a.find((x, i) => !x.startsWith('--') && !['--kume', '--onceki'].includes(a[i - 1]));
  const opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  if (!cikti) { console.log('kullanım: node deploy/cloudflare/veri/yayimla.mjs <çıktı> [--kume a,b] [--onceki manifest.json]'); process.exit(2); }
  const kumeler = opt('--kume') ? opt('--kume').split(',').map((s) => s.trim()).filter(Boolean) : KUMELER;
  let onceki = null;
  if (opt('--onceki')) {
    try { onceki = JSON.parse(fs.readFileSync(opt('--onceki'), 'utf8')); if (!onceki || onceki.surum !== 1 || !onceki.dosyalar) throw new Error('biçim'); }
    catch (e) {
      if (!KUMELER.every((k) => kumeler.includes(k))) { console.log(`önceki manifest okunamadı (${String(e.message || e).slice(0, 80)}): yalnız ${kumeler.join(', ')} üretilirse öteki kümeler yayından düşer; durduruldu`); process.exit(1); }
      onceki = null;
    }
  }
  const r = await yayimla(path.resolve(cikti), { kumeler, onceki });
  console.log(`yeni: ${r.yeni.join(', ') || '-'} · korunan: ${r.korunan.join(', ') || '-'} · eksik: ${r.eksik.join(', ') || '-'}`);
  process.exit(r.eksik.length ? 1 : 0);
}
