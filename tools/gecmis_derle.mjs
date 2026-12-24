// LS19 geçmiş yörünge özeti: halka açık CelesTrak verisinin git geçmişinden (github.com/jtmiclat/celestrak-historical, 12 saatte bir)
// her uydunun yarı büyük eksen a(t) serisini çıkarır; manevra (yükseltme) sıçramalarını ve bozunma eğimini bulur ->
// web/data/gecmis.json (yalnız türetilmiş özetler ve aday cisimlerin seyreltilmiş a(t) serileri).
// Space-Track kullanılmaz (şartları yeniden dağıtımı kısıtlar); yalnız kamuya açık CelesTrak verisi.
//
// Kullanım (Node 20+):   node tools/gecmis_derle.mjs [--adim-gun 7] [--pencere-gun 0] [--cikti web/data/gecmis.json] [--onbellek /tmp/gecmis]
//   --pencere-gun N: yalnız son N günü kullan (0 = tüm kayıt). Haftalık GitHub Action (.github/workflows/gecmis.yml) 425 ile ~14 aylık kayan pencere tutar.
// GitHub API hız sınırı için isteğe bağlı: GITHUB_TOKEN ortam değişkeni.
// Yarım ya da bozuk indirme sonuca karışmaz: gövde TLE sağlamalarıyla ayrıştırılır, kaydı az olan görüntü "atlandı" sayılır ve önbelleğe yazılmaz;
// dosya, içeriği önceki dosyayla karşılaştırılmadan değiştirilmez (test/test_verikaynak.js).
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { analyzeHistory, expectedDecayKmDay, expectedOverSegment, controlFromHistory } from '../web/js/impact.js';

const REPO = 'jtmiclat/celestrak-historical', FILE = 'raw-data/tle-data.txt', MU = 398600.4418, RE = 6378.135, GUN = 864e5;
const PARALEL = 4, DENEME = 3;
export const SINIR = {
  kayit: 1000,           // bir anlık görüntüde en az kayıt (etkin uydu listesi 2020'den beri bunun çok üstünde)
  komsu: 0.5,            // … ve görüntülerin ortanca kayıt sayısının en az yarısı
  atlanan: 0.2,          // okunamayan görüntülerin en büyük payı
  uydu: 5000,            // seride en az uydu
  oncekine: 0.7,         // önceki dosyadaki uydu ve seri sayısının en az bu kadarı
};

// Alpha-5 katalog numarası (A0001 = 100001 …)
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const catNo = (s) => { s = s.trim(); return /^[A-Z]/.test(s) ? (10 + ALPHA.indexOf(s[0])) * 10000 + +s.slice(1) : +s; };
const expo = (s) => { const m = /^\s*([+-]?)(\d+)([+-]\d)\s*$/.exec(s); return m ? +(m[1] + '0.' + m[2]) * 10 ** +m[3] : 0; };
const saglama = (l) => { let s = 0; for (let i = 0; i < 68; i++) { const c = l.charCodeAt(i); if (c >= 48 && c <= 57) s += c - 48; else if (c === 45) s++; } return l.length >= 69 && s % 10 === l.charCodeAt(68) - 48; };

// TLE metni -> Map(katalog no -> { t, a, e, bstar, n }). Sağlaması tutmayan (kesik, bozuk) satırlar alınmaz.
export function parse(txt) {
  const L = txt.split(/\r?\n/), out = new Map();
  for (let i = 0; i + 1 < L.length; i++) {
    const l1 = L[i], l2 = L[i + 1];
    if (l1[0] !== '1' || l2[0] !== '2' || l1.slice(2, 7) !== l2.slice(2, 7) || !saglama(l1) || !saglama(l2)) continue;
    const id = catNo(l1.slice(2, 7)), yy = +l1.slice(18, 20), doy = +l1.slice(20, 32), n = +l2.slice(52, 63);
    i++;
    if (!(n > 0) || !Number.isFinite(id) || !Number.isFinite(doy)) continue;
    out.set(id, { t: Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (doy - 1) * GUN, a: Math.cbrt(MU / (n * 2 * Math.PI / 86400) ** 2), e: +('0.' + l2.slice(26, 33).trim()), bstar: expo(l1.slice(53, 61)), n });
  }
  return out;
}

// Zaman sırasındaki işlemelerden örneklenecekler: her adımda bir (yarım gün payla) + son 6 görüntü (güncel eğim için)
export function sec(all, adimGun) {
  const picks = new Set(all.slice(-6));
  let next = -Infinity;
  for (const c of all) if (c.t >= next) { picks.add(c); next = c.t + adimGun * GUN - GUN / 2; }
  return [...picks].sort((a, b) => a.t - b.t);
}

// Görüntüleri paralel okur; sonuçlar seçim sırasındadır (okunamayan: null), indirmelerin hangi sırayla bittiği sonucu etkilemez
export async function oku(picks, getir, { paralel = PARALEL, deneme = DENEME, bildir = () => {} } = {}) {
  const snaps = new Array(picks.length).fill(null);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(paralel, picks.length) }, async () => {
    while (next < picks.length) {
      const i = next++;
      for (let k = 1; k <= deneme && !snaps[i]; k++) {
        try { snaps[i] = await getir(picks[i]); } catch (e) { if (k === deneme) bildir(`ATLANDI ${e.message}`); }
      }
      if (++done % 10 === 0) bildir(`  ${done}/${picks.length}`);
    }
  }));
  // komşularına göre yarım kalan görüntü (sağlam satırları olsa da) kullanılmaz: eksik uydular "listeden düştü" gibi görünürdü
  const sizes = snaps.filter(Boolean).map((s) => s.size).sort((a, b) => a - b), orta = sizes.length ? sizes[sizes.length >> 1] : 0;
  return snaps.map((s, i) => { if (s && s.size < orta * SINIR.komsu) { bildir(`ATLANDI ${picks[i].sha.slice(0, 8)}: ${s.size} kayıt (ortanca ${orta})`); return null; } return s; });
}

// id -> zaman sırasında { t, a, e, bstar } örnekleri; aynı çağ (yeni öğe yayımlanmamış) bir kez sayılır
export function seriler(snaps) {
  const series = new Map();
  for (const snap of snaps) if (snap) for (const [id, s] of snap) { const a = series.get(id); if (a) a.push(s); else series.set(id, [s]); }
  for (const [id, S] of series) series.set(id, S.sort((a, b) => a.t - b.t).filter((s, i) => i === 0 || s.t !== S[i - 1].t));
  return series;
}

export function ozetle(picks, series, adimGun) {
  const sats = {}, seri = {}, t0 = picks[0].t;
  for (const [id, S] of series) {
    const last = S[S.length - 1];
    if (last.a - RE > 1500) continue;                                                       // çok yüksek yörünge: bozunma ihmal edilebilir
    const r = analyzeHistory(S);
    if (r.durum === 'short') continue;
    const exp = expectedDecayKmDay(last.a, last.e, last.bstar);
    const row = { n: r.n, spanDays: r.spanDays, boostCount: r.boostCount, lastBoostMs: r.lastBoostMs, slopeKmDay: r.slopeKmDay, expKmDay: exp, rms: r.slopeRms };
    const beklenen = expectedOverSegment({ expKmDay: exp, segDays: r.segDays, aLast: last.a, epochDay: last.t / 864e5 }, last.e); if (beklenen) { row.expKmDay = beklenen.exp; row.rmsModel = beklenen.rms; }      // tarayıcıdaki sınıfla aynı (impact.js histRow)
    sats[id] = [r.n, +r.spanDays.toFixed(1), r.boostCount, r.lastBoostMs ? Math.round(r.lastBoostMs / 864e5) : 0, +r.slopeKmDay.toFixed(5), +r.slopeRms.toFixed(3), +last.a.toFixed(3), Math.round(last.t / 864e5), +exp.toFixed(5), +r.segDays.toFixed(1)];
    // serbest bozunanlar için a(t) (grafik): ortak zaman ekseni, eksik örnekler null
    if (controlFromHistory(row).klass === 'free' && r.slopeKmDay < -0.002) {
      const arr = new Array(picks.length).fill(null); let k = 0;
      for (const s of S) { while (k < picks.length - 1 && Math.abs(picks[k + 1].t - s.t) < Math.abs(picks[k].t - s.t)) k++; arr[k] = +s.a.toFixed(2); }
      seri[id] = arr;
    }
  }
  const meta = { kaynak: 'CelesTrak (halka açık) · github.com/jtmiclat/celestrak-historical git geçmişi', ornek: picks.length, ilk: new Date(t0).toISOString(), son: new Date(picks[picks.length - 1].t).toISOString(), adimGun, eksen: picks.map((c) => Math.round((c.t - t0) / 864e3) / 100), t0Gun: Math.round(t0 / GUN),
    alanlar: ['örnek sayısı', 'kapsanan gün', 'manevra sayısı', 'son manevra (gün, Unix)', 'gözlenen eğim km/gün', 'eğim RMS km', 'son a km', 'son epoch (gün, Unix)', 'B*ten beklenen bozunma km/gün', 'manevrasız dilim (gün)'], uretim: new Date().toISOString() };
  return { meta, sats, seri };
}

// Yazılmadan önceki denetim; sorunların listesi (boş: yazılabilir). onceki: bugünkü dosya ya da null
export function sorunlar({ picks, snaps, series, sonuc, onceki }) {
  const out = [], atlanan = snaps.filter((s) => !s).length, say = (o) => Object.keys(o || {}).length;
  if (picks.length - atlanan < 3 || atlanan > SINIR.atlanan * picks.length) out.push(`${picks.length} anlık görüntüden ${atlanan} tanesi okunamadı`);
  if (series.size < SINIR.uydu) out.push(`yalnız ${series.size} uydu`);
  if (onceki) {
    for (const [k, ad] of [['sats', 'uydu özeti'], ['seri', 'a(t) serisi']]) if (say(sonuc[k]) < SINIR.oncekine * say(onceki[k])) out.push(`${ad} ${say(onceki[k])} → ${say(sonuc[k])}`);
    if (Date.parse(sonuc.meta.son) < Date.parse(onceki.meta && onceki.meta.son)) out.push(`son görüntü öncekinden eski (${sonuc.meta.son} < ${onceki.meta.son})`);
  }
  return out;
}

const HTTP = { 'User-Agent': 'LS19-gecmis' };
async function commits(pencereGun) {
  const out = [], headers = { ...HTTP, ...(process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {}) };
  for (let p = 1; ; p++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/commits?per_page=100&page=${p}`, { headers });
    if (!r.ok) throw new Error('GitHub API ' + r.status);
    const j = await r.json();
    for (const c of j) out.push({ sha: c.sha, t: Date.parse(c.commit.committer.date) });
    if (j.length < 100 || (pencereGun > 0 && out[out.length - 1].t < out[0].t - pencereGun * GUN)) break;       // yeniden eskiye gelir
  }
  if (!out.length) throw new Error('kaynak deponun geçmişi boş');
  out.sort((a, b) => a.t - b.t);
  const cut = pencereGun > 0 ? out[out.length - 1].t - pencereGun * GUN : -Infinity;
  return out.filter((c) => c.t >= cut);
}
// Bir görüntü: önbellekten ya da ağdan. Önbelleğe yalnız ayrıştırılıp yeterli kaydı çıkan gövde, geçici adla yazılıp taşınarak girer
export function goruntu(onbellek, { fetchImpl = fetch } = {}) {
  const ac = (txt, ad) => { const m = parse(txt); if (m.size < SINIR.kayit) throw new Error(`${ad}: ${m.size} geçerli kayıt (en az ${SINIR.kayit})`); return m; };
  return async (c) => {
    const ad = c.sha.slice(0, 8), f = path.join(onbellek, c.sha.slice(0, 12) + '.txt');
    if (fs.existsSync(f)) { try { return ac(fs.readFileSync(f, 'utf8'), ad); } catch (e) { fs.rmSync(f); } }        // eski, bozuk önbellek kaydı yeniden indirilir
    const r = await fetchImpl(`https://raw.githubusercontent.com/${REPO}/${c.sha}/${FILE}`, { headers: HTTP, signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`${ad}: HTTP ${r.status}`);
    const txt = await r.text(), m = ac(txt, ad);
    fs.writeFileSync(f + '.yeni', txt); fs.renameSync(f + '.yeni', f);
    return m;
  };
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const adim = +arg('adim-gun', 7), pencere = +arg('pencere-gun', 0), OUT = arg('cikti', 'web/data/gecmis.json'), CACHE = arg('onbellek', path.join(process.env.TMPDIR || '/tmp', 'ls19-gecmis'));
  if (!(adim > 0) || !(pencere >= 0)) throw new Error('--adim-gun ve --pencere-gun sayı olmalı');
  fs.mkdirSync(CACHE, { recursive: true });
  const all = await commits(pencere), picks = sec(all, adim);
  console.log(`${all.length} anlık görüntü; ${picks.length} tanesi indirilecek (adım ${adim} gün)`);
  const snaps = await oku(picks, goruntu(CACHE), { bildir: (m) => console.log(m) }), series = seriler(snaps), sonuc = ozetle(picks, series, adim);
  let onceki = null; try { onceki = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { /* ilk üretim */ }
  const sorun = sorunlar({ picks, snaps, series, sonuc, onceki });
  if (sorun.length) throw new Error(`veri yetersiz: ${sorun.join('; ')}; dosya yazılmadı`);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT + '.yeni', JSON.stringify(sonuc)); fs.renameSync(OUT + '.yeni', OUT);
  console.log(`yazıldı: ${OUT} · ${Object.keys(sonuc.sats).length} uydu özeti, ${Object.keys(sonuc.seri).length} seri · ${(fs.statSync(OUT).size / 1024).toFixed(0)} kB`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error('HATA:', e.message); process.exit(1); });
