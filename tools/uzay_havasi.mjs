// CelesTrak uzay havası dosyasından (SW-All.txt, CSSI biçimi) aylık F10.7 tablosu üretir: web/data/f107.json.
// Kaynak: https://celestrak.org/SpaceData/SW-All.txt (biçim: https://celestrak.org/SpaceData/SpaceWx-format.php). CelesTrak'ın koşulu: lisans yok,
// yalnız kaynak adresi belirtilsin; dosya en sık 3 saatte bir indirilsin (haftalık iş akışı bunun çok altında kalır).
// Tablo: gözlenen aylar (günlük gözlenen F10.7'nin ay ortalaması) + CelesTrak'ın aylık tahmini (gözlenen son günden sonraki aylar).
// impact.js setSolarTable bu tabloyu kullanır; tablo yoksa ya da tarih tablonun dışındaysa ortalama çevrim biçimine düşer.
// Bütün diziler takvimle yürür: her ay ve her gün için bir kayıt vardır, ölçüm yoksa null (okuyan, diziyi ilk günden sayarak dizinler; bir
// gün atlanırsa sonrakilerin hepsi kayardı).
// Kullanım: node tools/uzay_havasi.mjs --girdi SW-All.txt [--cikti web/data/f107.json] [--kesim 2025-07-20]
//   --kesim: bu tarihten sonraki gözlemleri atar (geçmişe dönük sınama: o gün elde olacak tablo)
// Çıkış: 0 yazıldı · 2 kullanım hatası · 3 kaynak bozuk ya da eksik (eski tabloya dokunulmaz)
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const GUN_SAYISI = 1100;                                               // günlük dizinin uzunluğu (~3 yıl)
export const SINIR = { gozlemAy: 800, tahminAy: 120, sonGozlemGun: 30, bosGun: 0.05 };
const GUN = 864e5, r1 = (x) => Math.round(x * 10) / 10, iki = (n) => String(n).padStart(2, '0');
const gunNo = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / GUN), gunAdi = (n) => new Date(n * GUN).toISOString().slice(0, 10);
const ayNo = (s) => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; }, ayAdi = (k) => `${Math.floor(k / 12)}-${iki(k % 12 + 1)}`;
const arasinda = (x, a, b) => (x > a && x < b ? x : null);
const ort = (v) => (v && v.length ? r1(v.reduce((s, x) => s + x, 0) / v.length) : null);

function bolum(satirlar, ad) {
  const a = satirlar.indexOf('BEGIN ' + ad), b = satirlar.indexOf('END ' + ad);
  return a >= 0 && b > a ? satirlar.slice(a + 1, b).map((l) => l.trim().split(/\s+/)) : [];
}
// SW-All.txt -> { guncelleme, gunler: Map(gün no -> { f, f81, ap }), tahmin: Map(ay no -> f) }
export function ayristir(txt, kesim = '') {
  const L = txt.split(/\r?\n/), gunler = new Map(), tahmin = new Map();
  for (const p of bolum(L, 'OBSERVED')) {
    const gun = p.length >= 6 ? gunNo(`${p[0]}-${p[1]}-${p[2]}`) : NaN;
    if (!Number.isFinite(gun) || (kesim && gun > gunNo(kesim))) continue;
    // sondan 3. alan gözlenen F10.7, sondan 2. onun 81 günlük merkezli ortalaması; eksik değerler 0 ya da boş yazılır. 23. alan günlük ortalama Ap
    // Tam satır 33 alandır; F10.7'si okunamayan kısa satırda alanların yeri bilinemez, o gün ölçümsüz sayılır
    const f = arasinda(+p[p.length - 3], 30, 500);
    if (f == null && p.length < 33) continue;
    gunler.set(gun, { f, f81: arasinda(+p[p.length - 2], 30, 500) ?? f, ap: arasinda(+p[22], -1, 400) });
  }
  for (const p of bolum(L, 'MONTHLY_PREDICTED')) { const f = +p[p.length - 3]; if (f > 30) tahmin.set(ayNo(`${p[0]}-${p[1]}`), f); }
  return { guncelleme: (L.find((l) => l.startsWith('UPDATED')) || '').replace('UPDATED', '').trim(), gunler, tahmin };
}

export function tablo({ guncelleme, gunler, tahmin }) {
  const olculen = [...gunler].filter(([, d]) => d.f != null).map(([n]) => n).sort((a, b) => a - b);
  if (!olculen.length) return null;
  const son = olculen[olculen.length - 1], ayF = new Map(), ayAp = new Map(), ekle = (m, k, x) => { if (x == null) return; const v = m.get(k); if (v) v.push(x); else m.set(k, [x]); };
  for (const [n, d] of gunler) { const k = ayNo(gunAdi(n)); ekle(ayF, k, d.f); ekle(ayAp, k, d.ap); }
  const ilk = ayNo(gunAdi(olculen[0])); let sonAy = ayNo(gunAdi(son));
  if (ayF.get(sonAy).length < 15) sonAy--;                                    // ayın ortası geçmemişse gözlem yerine tahmin kullanılır
  const f = [], ap = [];
  for (let k = ilk; k <= sonAy; k++) { f.push(ort(ayF.get(k))); ap.push(ort(ayAp.get(k))); }       // tahmin aylarında Ap yoktur: impact.js son 12 ayın ortalamasını kullanır
  const gozlenenAy = f.length, sonTahmin = Math.max(sonAy, ...tahmin.keys());
  for (let k = sonAy + 1; k <= sonTahmin; k++) f.push(tahmin.get(k) ?? null);
  // F10.7 yavaş değişir: ölçümsüz aylar komşu ayların arasında doğrusal doldurulur
  for (let k = 1; k < f.length; k++) if (f[k] == null) { let j = k + 1; while (f[j] == null) j++; f[k] = r1(f[k - 1] + (f[j] - f[k - 1]) / (j - k + 1)); }
  // son ~3 yılın günlük değerleri: MSIS'in iki girdisi ayrı ayrı — 81 günlük ortalama F10.7 (taban termosfer sıcaklığı) ve günlük Ap (fırtına
  // ısınması). Yoğunluk Ap'ye doğrusal olmayan biçimde bağlı olduğundan aylık ortalama, fırtınalı aylarda ortalama yoğunluğu düşük verir
  // (docs/fizik_denetimi.md §4.2e). impact.js bu aralıkta günlük değeri kullanır; ölçümü olmayan günde o ayın ortalamasına döner.
  const bas = Math.max(olculen[0], son - GUN_SAYISI + 1), f81 = [], gunAp = [];
  for (let n = bas; n <= son; n++) { const d = gunler.get(n); f81.push(d && d.f81 != null ? r1(d.f81) : null); gunAp.push(d ? d.ap : null); }
  return { kaynak: 'CelesTrak SW-All.txt (https://celestrak.org/SpaceData/SW-All.txt)', guncelleme, sonGozlem: gunAdi(son), ilkAy: ayAdi(ilk), gozlenenAy,
    aciklama: 'f: aylık ortalama F10.7 (sfu, gözlenen 10,7 cm akısı); ilk gozlenenAy değer gözlem, sonrası CelesTrak aylık tahmini. ap: gözlenen ayların ortalama günlük Ap değeri. gunluk: son ~3 yılın günlük 81 günlük ortalama F10.7 ve günlük Ap değeri',
    f, ap, gunluk: { ilkGun: gunAdi(bas), f81, ap: gunAp } };
}

// Yazılmadan önceki denetim: sorunların listesi (boş: yazılabilir). simdi null ise tazelik sorulmaz (--kesim)
export function sorunlar(T, simdi = Date.now()) {
  if (!T) return ['günlük gözlem bulunamadı (dosya SW-All.txt biçiminde değil)'];
  const out = [], tahminAy = T.f.length - T.gozlenenAy, bos = T.gunluk.f81.filter((x) => x == null).length;
  if (T.gozlenenAy < SINIR.gozlemAy) out.push(`gözlem ${T.gozlenenAy} ay (en az ${SINIR.gozlemAy})`);
  if (tahminAy < SINIR.tahminAy) out.push(`tahmin ${tahminAy} ay (en az ${SINIR.tahminAy})`);
  if (simdi != null && simdi / GUN - gunNo(T.sonGozlem) > SINIR.sonGozlemGun) out.push(`son gözlem ${T.sonGozlem} (${SINIR.sonGozlemGun} günden eski)`);
  if (bos > SINIR.bosGun * T.gunluk.f81.length) out.push(`son ${T.gunluk.f81.length} günün ${bos} tanesinde ölçüm yok`);
  return out;
}

function main() {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const IN = arg('girdi', ''), OUT = arg('cikti', 'web/data/f107.json'), CUT = arg('kesim', '');
  if (!IN || !fs.existsSync(IN) || (CUT && !/^\d{4}-\d{2}-\d{2}$/.test(CUT))) { console.error('Kullanım: node tools/uzay_havasi.mjs --girdi SW-All.txt [--cikti web/data/f107.json] [--kesim YYYY-AA-GG]'); return 2; }
  const T = tablo(ayristir(fs.readFileSync(IN, 'utf8'), CUT)), sorun = sorunlar(T, CUT ? null : Date.now());
  if (sorun.length) { console.error(`HATA: ${IN} kullanılamaz: ${sorun.join('; ')}. Tablo yazılmadı.`); return 3; }
  fs.writeFileSync(OUT + '.yeni', JSON.stringify(T)); fs.renameSync(OUT + '.yeni', OUT);
  console.log(`yazıldı: ${OUT} · ${T.ilkAy} → ${ayAdi(ayNo(T.ilkAy) + T.f.length - 1)} (${T.gozlenenAy} ay gözlem, ${T.f.length - T.gozlenenAy} ay tahmin; son gözlem ${T.sonGozlem}) · ${(fs.statSync(OUT).size / 1024).toFixed(1)} kB`);
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
