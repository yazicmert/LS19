// Fırlatma veritabanı: 1957'den bugüne tüm yörüngesel ve derin uzay fırlatmaları -> web/data/launchdb.json (sütunlu, küçük).
// Kaynak: GCAT — General Catalog of Artificial Space Objects, Jonathan C. McDowell (planet4589.org/space/gcat), lisans CC-BY-4.0:
// kaynak gösterilerek serbestçe kullanılabilir ("Data from J. McDowell, planet4589.org"). Üç tablo: launch.tsv (fırlatma kaydı; sonda
// roketleri dahil ~76.000 satır), orgs.tsv (kuruluşlar: kısa ad, ülke), sites.tsv (fırlatma yerleri: ad, ülke, konum).
// Süzgeç: LaunchCode ilk harfi O (yörünge) ya da D (derin uzay), ikinci harfi S (başarılı) ya da F (başarısız); ekteki sayı McDowell'in
// başarı oranıdır (OS75 = 0,75; 0,75'in altı başarısız sayılır). Yaklaşan ve son günlerin fırlatmaları ayrıca canlı LL2'den gelir (launchdata.js).
// Kullanım (depo kökünden):
//   node tools/firlatma_db.mjs                       GCAT'ten indirir
//   node tools/firlatma_db.mjs <klasör>              önceden indirilmiş TSV'lerden (vekilli ortamlarda; FILES'taki dosya adları)
// Yükler (uydu, uzay aracı, kapsül) fırlatma yılına göre web/data/payloads/<yıl>.json'a, yük aileleri (ad kökü -> amaç, program, sahip; canlı
// fırlatmanın adından çıkarım için, js/payloadresolve.js) web/data/payload_families.json'a yazılır; amaç GCAT yük kataloğundan
// (Category, Discipline, Program, Class), güncel durum GCAT güncel kataloğundan. Vikipedi maddeleri Wikidata'dan (CC0) eşlenir:
// NORAD (P377) ya da COSPAR (P247) numarası olan ve tr/en Vikipedi maddesi bulunan nesneler. Wikidata'ya ulaşılamazsa var olan
// yük dosyalarındaki eşleme korunur. --wikidata <dosya.json> önceden indirilmiş SPARQL yanıtını kullanır. Vekilli ortamda Node'un fetch'i
// vekili ancak NODE_USE_ENV_PROXY=1 ile kullanır.
// Parçalar: firlatma_gcat.mjs (tablo okuma), firlatma_liste.mjs (fırlatmalar), firlatma_yuk.mjs + firlatma_durum.mjs (yükler), firlatma_wiki.mjs (Vikipedi),
// firlatma_aile.mjs (aileler, arama sözcükleri); burada birleştirme, denetim ve yazma.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { gcatOkuyucu, tsv } from './firlatma_gcat.mjs';
import { firlatmaListesi } from './firlatma_liste.mjs';
import { wikiEslemesi } from './firlatma_wiki.mjs';
import { anaAmac, tablolariOku, yilDosyalari, yukleriKur } from './firlatma_yuk.mjs';
import { aramaSozcukleri, yukAileleri } from './firlatma_aile.mjs';
import { kumeYaz, firlatmaSorunlari } from './dosya_yaz.mjs';

const args = process.argv.slice(2), wdAt = args.indexOf('--wikidata'), wdFile = wdAt >= 0 ? args.splice(wdAt, 2)[1] : null;
const VERI_URL = new URL('../web/data/', import.meta.url), VERI = fileURLToPath(VERI_URL), oku = gcatOkuyucu(args[0]);
const yilOf = (t) => new Date(t * 1000).getUTCFullYear();

// ---------------------------------------------------------------- fırlatmalar ve yükler
const [launchTxt, orgsTxt, sitesTxt] = await Promise.all(['launch', 'orgs', 'sites'].map(oku)), orgs = tsv(orgsTxt);
const { cols, lv, site, ag, atlanan } = firlatmaListesi(tsv(launchTxt), orgs, tsv(sitesTxt));
const K = await tablolariOku(oku), wiki = await wikiEslemesi(new URL('payloads/', VERI_URL), wdFile);
const { by, n: nYuk, nAct, nWiki } = yukleriKur(K, orgs, new Set(cols.tag), wiki);
const yearOf = new Map(cols.tag.map((tg, i) => [tg, yilOf(cols.t[i])])), yukler = cols.tag.map((tg) => by.get(tg) || []);

cols.am = yukler.map(anaAmac);                                                                                      // ana yükün amacı
cols.kg = cols.kg.map((k, i) => (k && yukler[i].some((o) => o.kg > 1.02 * k) ? null : k));                          // GCAT'in fırlatma satırındaki yük kütlesi yaklaşıktır; tek bir yükten bile küçükse çelişkilidir, yazılmaz
cols.mis = cols.mis.map((m, i) => (m === '?' && yukler[i].find((o) => o.ad !== '?')?.ad) || m);                      // adı yazılmamış fırlatma: ilk yükünün adı
cols.ny = yukler.map((list) => list.length);                                                                        // yük sayısı
cols.yn = yukler.map((list, i) => aramaSozcukleri(list, cols.mis[i], cols.pl[i]));                                   // aramada yük adları ve programlar
const yuksuz = cols.ny.filter((x) => !x).length;

// ---------------------------------------------------------------- denetim ve yazma
// Çıktılar önce bellekte hazırlanır ve önceki veritabanıyla karşılaştırılır; GCAT hata sayfası ya da kesik tablo döndürdüyse hiçbir dosyaya dokunulmaz
function oncekiDb() {
  try { return JSON.parse(fs.readFileSync(path.join(VERI, 'launchdb.json'), 'utf8')); } catch { return null; }
}
const eskiDb = oncekiDb(), onceki = eskiDb && { firlatma: eskiDb.meta.n, yuk: eskiDb.c.ny.reduce((s, x) => s + x, 0) };
const sorun = firlatmaSorunlari({ firlatma: cols.t.length, yuk: nYuk, yuksuz }, onceki);
if (sorun.length) { console.error(`HATA: GCAT verisi yetersiz: ${sorun.join('; ')}. Dosyalar değiştirilmedi.`); process.exit(1); }

const bul = (re) => (re.exec(launchTxt) || [])[1] || null, surum = bul(/Release\s+(\d+\.\d+(?:\.\d+)?)/), veri = bul(/# Updated (\d{4} \w{3}\s+\d+)/);
const META = { kaynak: 'GCAT — General Catalog of Artificial Space Objects, J. C. McDowell', url: 'https://planet4589.org/space/gcat', lisans: 'CC-BY-4.0',
  atif: 'Data from J. McDowell, planet4589.org', surum, veri, derlendi: new Date().toISOString().slice(0, 10) };
const aileler = yukAileleri(by, yearOf);
const yillar = Object.fromEntries(yilDosyalari(by, yearOf).map(([y, file]) => [`payloads/${y}.json`, JSON.stringify({ meta: { ...META, wiki: wiki.note, yil: y }, ...file })]));
kumeYaz(VERI, {
  'launchdb.json': JSON.stringify({ meta: { ...META, n: cols.t.length }, lv, site, ag, c: cols }),
  'payload_families.json': JSON.stringify({ meta: { ...META, alanlar: ['amaç', 'araştırma', 'program', 'sınıf', 'sahip', 'ülke', 'sayı', 'ilk yıl', 'son yıl'] }, f: aileler }),
  ...yillar,
}, { eskisi: /^payloads\/\d{4}\.json$/ });

// ---------------------------------------------------------------- özet
const metinler = Object.values(yillar), bayt = metinler.reduce((s, x) => s + x.length, 0), buYil = new Date().getUTCFullYear();
console.log(`yük aileleri: ${Object.keys(aileler).length}`);
console.log(`yükler: ${nYuk} (${nAct} etkin, ${nWiki} Vikipedi maddesi; ${wiki.note}), ${metinler.length} yıl dosyası, ${(bayt / 1024).toFixed(0)} KB; yüksüz fırlatma ${yuksuz}`);
console.log(`${cols.t.length} fırlatma (${cols.r.filter((r) => r === 'F').length} başarısız), ${lv.length} roket, ${site.length} fırlatma yeri, ${ag.length} kuruluş; ${buYil}: ${cols.t.filter((t) => yilOf(t) === buYil).length}; atlanan ${atlanan}; GCAT ${surum || '?'} (${veri || '?'})`);
