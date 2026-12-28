// Arayüz dili (js/i18n.js, js/i18n/en.js) — Node 20+: cd web && node test/test_i18n.js
//  1) Kapsam: tools/i18n_cikar.mjs'in index.html ve js/*.js'ten çıkardığı her Türkçe metnin sözlükte karşılığı var (ya da bilerek "same" listesinde).
//  2) Artık girdi yok: sözlükteki her anahtar kaynakta hâlâ geçiyor (elle eklenenler "manual"da) — yazım hatalı anahtar burada yakalanır.
//  3) Yer tutucular: anahtar ve karşılıkta aynı {n} kümesi.
//  4) Çevirmen: tam eşleşme, uç boşluklar, kalıplar (boş yer tutucu, sıra değişimi, özyineleme), " · "/" — "/cümle/parantez bölme, yüzde,
//     sayı şekli önbelleği, t() doldurma.
//     İngilizcede 1 değeriyle tekil ad, tek tek anahtarların yer tutuculu eşleşmesi.
//  5) Node'da dil Türkçe: sözlük yüklenmedikçe metinler aynen kalır (öteki testler Türkçe çıktıyı denetler).
//  6) Sezgiden bağımsız kapsam: ekrana yazılan her sabit metin (extractSinks) çevrilir ya da aşağıdaki DILSIZ listesindedir (birim, kısaltma, özel ad).
//  7) Yazım: İngilizcede tek yazım (İngiliz), Türkçede ondalık virgül ve değere yapışan bulunma/ayrılma eki yok; günlük iletilerinde yerel sayı biçimi.
import { designSrc } from './labsrc.js';
import fs from 'fs';
import { extractKeys, extractJs, extractSinks, isTurkish } from '../../tools/i18n_cikar.mjs';
import EN, { manual, same } from '../js/i18n/en.js';
import * as I from '../js/i18n.js';

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const show = (a) => a.slice(0, 8).map((x) => JSON.stringify(x)).join(', ') + (a.length > 8 ? ` … (+${a.length - 8})` : '');

// ---------------------------------------------------------------- 5) Node varsayılanı
check('Node\'da dil Türkçe, yerel ayar tr-TR', I.lang === 'tr' && I.LOC === 'tr-TR' && !I.isEn);
check('Türkçede ağ hatası Türkçe', I.hataMetni('Failed to fetch') === 'ağ bağlantısı kurulamadı');
check('sözlüksüz t() metni aynen döndürür', I.t('Görev süresi') === 'Görev süresi' && I.t('{0} gün', 3) === '3 gün');
check('yön harfleri ve pusula Türkçe', I.ns(1) === 'K' && I.ns(-1) === 'G' && I.ew(1) === 'D' && I.ew(-1) === 'B' && I.compass16(0) === 'K' && I.compass16(225) === 'GB' && I.compass16(-22.5) === 'KKB');

// ---------------------------------------------------------------- 1–3) sözlük kapsamı
const byFile = extractKeys();
const keys = new Set(Object.values(byFile).flat());
const keep = new Set(same), man = new Set(Object.keys(manual));
const missing = [...keys].filter((k) => !(k in EN) && !keep.has(k));
check(`her Türkçe metnin İngilizcesi var (${keys.size} metin)`, missing.length === 0, missing.length ? show(missing) + ' — node tools/i18n_cikar.mjs --eksik' : '');
const orphan = Object.keys(EN).filter((k) => !keys.has(k) && !man.has(k));
// karşılıkta Türkçe birim ve kısaltma kalmasın (AM saat eki olabilir: yalnız sayı + AM + ayraç aranır)
const kalan = Object.entries(EN).filter(([, v]) => typeof v === 'string' && /(^|[\s(])(sa|dk|AB|3B|vd\.)(?=$|[\s),;:/])/.test(v)); check('İngilizce karşılıklarda Türkçe birim ya da kısaltma yok (sa, dk, AB, 3B, vd.)', kalan.length === 0, show(kalan.map((x) => x[1])));
{ const kb = fs.readFileSync(new URL('../js/astui.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../js/pickcard.js', import.meta.url), 'utf8'); const { kaynakAdi } = await import('../js/labtext.js'); check('şekil künyeleri İngilizcede çevrilir, yazar adları kalır', ['Ostro vd. radar modeli (ana gövde)', 'Radar modeli', 'Rosetta OSIRIS modeli', 'NASA Eyes · Shepard vd. 2021 radar + uyarlamalı optik şekli; yüzey dokusu temsilî'].map((x) => kaynakAdi(x, true)).join('|') === 'Ostro et al. radar model (primary body)|Radar model|Rosetta OSIRIS model|NASA Eyes · Shepard et al. 2021 radar + adaptive-optics shape; illustrative surface texture');
  check('kartlarda birimler dilden gelir (UNIT)', !/\} (sa|dk|AM|AB)[`)\s]/.test(kb)); }
check('sözlükte artık (kaynakta olmayan) anahtar yok', orphan.length === 0, show(orphan));
const sameIn = [...keep].filter((k) => k in EN);
check('"same" listesindekiler sözlükte değil', sameIn.length === 0, show(sameIn));
const ph = (s) => [...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort().join(',');
const badPh = Object.entries(EN).filter(([k, v]) => ph(k) !== ph(v)).map(([k]) => k);
check('yer tutucular anahtar ve karşılıkta aynı', badPh.length === 0, show(badPh));
const empty = Object.entries(EN).filter(([, v]) => typeof v !== 'string' || !v.trim()).map(([k]) => k);
check('boş karşılık yok', empty.length === 0, show(empty));
const stillTr = Object.entries(EN).filter(([, v]) => /[çğışÇĞŞ]/.test(v.replace(/Açıkmeşe|Ďurech|Öpik|Diyarbakır|Rümker/g, ''))).map(([k]) => k);
check('İngilizce karşılıklarda Türkçe harf kalmadı (özel adlar dışında)', stillTr.length === 0, show(stillTr));
{
  // brifing adım sekmeleri (Türkçe harfsiz kısa sözcükler: "Neyle?", "Brifing", "Hangisi?") sezgiden kaçabiliyordu: adım adları ayrıca denetlenir
  const steps = [];
  for (const [f, n] of [['brifingtext', 'BRIEF_STEPS'], ['brifsaptirmatext', 'DF_STEPS'], ['brifcarpmatext', 'CP_STEPS'], ['briflagrangetext', 'LG_STEPS']]) {
    const m = await import(`../js/${f}.js`); for (const x of m[n] || []) steps.push(x.t, x.s);
  }
  const noEn = steps.filter((x) => !EN[I.normKey(x)]);
  check(`brifing adım adlarının İngilizcesi var (${steps.length} ad)`, steps.length >= 30 && noEn.length === 0, show(noEn));
}
check('Türkçe sezgisi: Türkçe harfsiz sözcükleri de tanır', isTurkish('Periyot') && isTurkish('Motor') && !isTurkish('Falcon 9 Block 5') && !isTurkish('LH2/LOX'));

// ---------------------------------------------------------------- 4) çevirmen
I.useDictionary({
  'Görev süresi': 'Mission time',
  'Kalan {0}': 'Remaining {0}',
  '{0} gün': '{0} days',
  '{0} · {1} ({2} fırlatma{3})': '{0} · {1} ({2} launches{3})',
  ', etkin değil': ', inactive',
  '{0} rampasından {1} fırlatıldı': '{1} launched from pad {0}',
  'İki kademe': 'Two stages',
  '· yörünge kademesi {0} km irtifada ayrılır': '· orbit stage separates at {0} km altitude',
  'Fazlama {0}: kaydırma 13 dk': 'Phasing {0}: shift 13 min',
  'Ay': 'Moon',
  'Varsayılan araç.': 'Default vehicle.',
  'Bu görevde: yük {0} kg.': 'On this mission: payload {0} kg.',
  '(olanaksız)': '(impossible)',
  '{0} (varsayılan)': '{0} (default)',
  'Merlin 1D Vakum': 'Merlin 1D Vacuum',
});
const tt = I.translateText;
check('tam eşleşme, uç boşluklar korunur', tt('Görev süresi') === 'Mission time' && tt('  Görev   süresi \n') === '  Mission time \n');
check('karşılığı olmayan metin aynen kalır', tt('Falcon 9') === 'Falcon 9' && tt('1.234,5 km') === '1.234,5 km' && tt('') === '');
check('kalıp ve özyineleme ("Kalan {0}" + "{0} gün")', tt('Kalan 5 gün') === 'Remaining 5 days', tt('Kalan 5 gün'));
check('boş yer tutucu ("…fırlatma{3})" etkin rampada boş)', tt('KSC · LC-39B (12 fırlatma)') === 'KSC · LC-39B (12 launches)' && tt('KSC · LC-39A (3 fırlatma, etkin değil)') === 'KSC · LC-39A (3 launches, inactive)');
check('yer tutucu sırası değişebilir', tt('LC-39B rampasından Saturn V fırlatıldı') === 'Saturn V launched from pad LC-39B');
check('" · " ile birleşen parçalar ayrı çevrilir', tt('İki kademe · Optimal') === 'Two stages · Optimal');
check('"· parça" anahtarı bölünmüş metinde öneksiz de bulunur', tt('İki kademe · yörünge kademesi 15 km irtifada ayrılır') === 'Two stages · orbit stage separates at 15 km altitude');
check('ardışık cümleler ayrı çevrilir', tt('Varsayılan araç. Bu görevde: yük 3.600 kg.') === 'Default vehicle. On this mission: payload 3.600 kg.', tt('Varsayılan araç. Bu görevde: yük 3.600 kg.'));
check('" — " parçaları ve "baş (parantez)" ayrı çevrilir', tt('KSC (varsayılan) — 28° N') === 'KSC (default) — 28° N' && tt('Falcon 9 (Merlin 1D Vakum)') === 'Falcon 9 (Merlin 1D Vacuum)', tt('Falcon 9 (Merlin 1D Vakum)'));
check('"etiket: değer" ayrı çevrilir', tt('İki kademe: 6.200 kg') === 'Two stages: 6.200 kg', tt('İki kademe: 6.200 kg'));
check('yüzde işareti sona geçer ("%112 (olanaksız)")', tt('%112 (olanaksız)') === '112% (impossible)', tt('%112 (olanaksız)'));
check('sayılar değişince şekil önbelleği doğru kalıbı verir', tt('Kalan 7 gün') === 'Remaining 7 days' && tt('Kalan 12 gün') === 'Remaining 12 days');
check('sabit metninde rakam olan kalıp, önbellekte "yok" kaydı olsa da bulunur', tt('Fazlama 2: kaydırma 14 dk') === 'Fazlama 2: kaydırma 14 dk' && tt('Fazlama 2: kaydırma 13 dk') === 'Phasing 2: shift 13 min');
check('t() çevirip doldurur', I.t('{0} gün', 3) === '3 days' && I.t('Görev süresi') === 'Mission time');
check('büyük/küçük harf duyarlı tam eşleşme ("Ay" ≠ "ay")', tt('Ay') === 'Moon' && tt('ay') === 'ay');
I.useDictionary(null);
check('sözlük kaldırılınca çeviri durur', tt('Görev süresi') === 'Görev süresi' && !I.hasDictionary());

// tüm sözlükle: her anahtar kendi karşılığına çevrilir (kalıp anahtarları dahil; daha uzun bir kalıp araya girmesin)
I.useDictionary(EN);
check('"; " ile birleşen nedenler ayrı çevrilir', tt('hız zarfı aşıldı (dikey sınır 2.23 m/s, yatay 1.22 m/s); araç devrildi (yön 25°)') === 'velocity envelope exceeded (vertical limit 2.23 m/s, horizontal 1.22 m/s); vehicle tipped over (direction 25°)');
check('işaretli yüzde İngilizcede arkaya geçer', tt('+%12') === '+12%' && tt('%85') === '85%');
{
  const A = await import('../js/aytext.js'), H = await import('../js/labtext.js');
  const csv = A.ayHistoryCsv([{ at: 0, launch: '2026-10-13', setup: 'İki kademe · Optimal', site: 'Apollo 11 · Huzur Denizi', title: 'İniş başarılı', link: '' }]), h = H.historyCsv([]);
  check('geçmiş CSV dosyaları İngilizcede İngilizce (başlık ve değerler)', csv.startsWith('date,launch,') && csv.includes(',Two stages · Optimal,Apollo 11 · Sea of Tranquility,Landing successful,') && !isTurkish(csv) && h.startsWith('date,target,') && h.trim().endsWith(',scenario,result,link'), csv);
}
{
  // tasarlanamayan tarih ya da roket: design*.js ve halo.js'teki her hata şablonu, ekrandaki üç biçimiyle (kart, açılış örtüsü, günlükteki yeniden deneme) İngilizcede Türkçesiz
  const src = designSrc() + '\n' + fs.readFileSync(new URL('../js/halo.js', import.meta.url), 'utf8');
  const doldur = (x) => x.replace(/\$\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (m, e) => (/rocketOf|r\.name/.test(e) ? 'Falcon 9 Block 5' : /stage\.name/.test(e) ? 'Falcon 9 ikinci kademe' : /site\.(short|name)/.test(e) ? 'KSC LC-39B' : '12'));
  const T = [...new Set([...src.matchAll(/new Error\((['`])((?:\\.|(?!\1).)*)\1\)/g)].map((m) => doldur(m[2])).filter((x) => !/aydınlanma penceresi denendi/.test(x)))];
  T.push("Genel TLI kademesi bu aracı Ay'a gönderemez: 50000 kg yük için TLI yakışı 67 dakika sürer (en çok 35); üst kademenin itkisi 100 kN. Daha hafif araç ya da daha güçlü roket seç");
  const cikti = [], son = 'Apollo 11 · Huzur Denizi için 2 aydınlanma penceresi denendi';
  for (const m of T) for (const x of [m, `${m}: ${son}`]) {
    const h = I.hataMetni(x); cikti.push(I.t('Bu tarih için tasarım başarısız: {0}', h), I.t('Tasarım başarısız: {0}', h), I.t('Bu seçimlerle görev tasarlanamadı: {0}', h));
    if (x === m) cikti.push(I.translateText(`Bu aydınlanma penceresinde görev kurulamadı (${m}); sonraki pencere deneniyor (2027-04-03 sonrası)`));
  }
  const { PROFILES, designMission } = await import('../js/design.js');
  for (const cfg of [...Object.values(PROFILES).map((p) => p.cfg), { ...PROFILES.NRHO.cfg, moonSite: 'A15', rocket: 'F9', site: { id: 1, name: 'KSC LC-39B', lat: 28.6, lon: -80.6 } }])
    try { designMission(0, (m) => { cikti.push(I.translateText(m)); throw new Error('dur'); }, cfg); } catch (e) { if (e.message !== 'dur') throw e; }
  const kalan = cikti.filter((x) => /[çğışöüÇĞŞÖÜİ]/.test(x) || /\b(tur|park|için|kademe|rampa|tasarım)\b(?! \d)/i.test(x.replace(/Earth parking/g, '')) || /\bBu\b/.test(x) || /\b1 orbits/.test(x));
  check(`tasarlanamayan görevin hata metinleri ve günlüğün ilk satırı İngilizcede Türkçesiz (${T.length} şablon, ${cikti.length} metin)`, T.length >= 16 && kalan.length === 0, show(kalan));
  check('tarayıcının ağ hatası iki dilde de çevrilir; tekil biçim', I.hataMetni(new TypeError('Failed to fetch')) === 'no network connection' && I.t('LLO {0} km, {1} tur', 100, 1) === 'LLO 100 km, 1 orbit' && I.translateText('21 fırsat · x').startsWith('21 opportunities')
    && I.translateText('1 asteroit') === '1 asteroid' && I.translateText('21 asteroit') === '21 asteroids' && I.translateText('1 cisim 1 yılda') === '1 object within 1 year' && I.t('kalan {0}', '00:00:05') === '00:00:05 to go');
}
const self = Object.entries(EN).filter(([k, v]) => !/\{\d+\}/.test(k) && I.translateText(k) !== v).map(([k]) => k);
check('sözlükteki sabit anahtarlar kendi karşılığına çevrilir', self.length === 0, show(self));
const sample = I.translateText('{0} gün'.replace('{0}', '42'));
check('gerçek sözlükle "{0} gün" kalıbı', sample === '42 days', sample);

// kalıplar: her yer tutuculu anahtar doldurulunca kendi karşılığını verir (başka kalıp araya girmez)
{
  const dol = (s, v) => s.replace(/\{(\d+)\}/g, (m, n) => v(+n)), kotu = [];
  for (const v of [(n) => String(7 + 13 * n), (n) => 'Xq' + 'abcdef'[n % 6] + 'z']) for (const [k, e] of Object.entries(EN)) if (/\{\d+\}/.test(k) && I.normKey(I.translateText(dol(k, v))) !== I.normKey(dol(e, v))) kotu.push(k);
  check('yer tutuculu her anahtar sayı ve adla doldurulunca kendi karşılığını verir', kotu.length === 0, show(kotu));
}
check('İngilizcede 1 tekil ad alır', I.translateText('1 gün') === '1 day' && I.translateText('kalan 1 gün') === '1 day to go' && I.t('{0} gün', 1) === '1 day' && I.t('{0} gün', '1') === '1 day');
check('parantezli ad: rampa listesinde tekil, iç içe parantez çevrilir', I.translateText('Sea Launch · Novomoskovsk (K-407) (1 fırlatma, etkin değil)').includes('(1 launch,') &&
  I.translateText('0.238 mm/s (yörünge boyunca (ileri))') === '0.238 mm/s (along the orbit (forward))', I.translateText('0.238 mm/s (yörünge boyunca (ileri))'));
check('1,5 / 11 / 21 / 0 çoğul kalır', ['1.5', '11', '21', '0', '1,001'].every((x) => I.translateText(x + ' gün') === x + ' days' && I.t('{0} gün', x) === x + ' days'));

// ---------------------------------------------------------------- 6) ekrana yazılan sabit metinler (sezgisiz)
{
  // çevrilmeyenler: birimler, evre ve yakış kısaltmaları, özel adlar, iki dilde aynı yazılanlar
  const DILSIZ = new Set(('km kg kN mm TNT Δv Hz fps ms dpr GB MB KB UTC TR EN Esc COSPAR NORAD Wikidata Palermo Torino NRHO CC BY SA WGS JSON Program nominal bE TLI SEP SEP2 LOI PDI ZIP LS19 GPU ' +
    'hypo real').split(' '));                                      // hypo/real: seçenek değeri (ekranda yanındaki ad görünür)
  const kac = [];
  for (const f of fs.readdirSync(new URL('../js/', import.meta.url), { recursive: true }).filter((x) => x.endsWith('.js') && x !== 'i18n.js')) {
    for (const { satir, k } of extractSinks(fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8'))) {
      if (k in EN || keep.has(k) || I.translateText(k) !== k) continue;
      const kalan = (k.replace(/\{\d+\}/g, ' ').match(/[\p{L}][\p{L}\d]+/gu) || []).filter((w) => !DILSIZ.has(w));
      if (kalan.length) kac.push(`${f}:${satir} ${k}`);
    }
  }
  check('ekrana yazılan sabit metinlerin hepsi çevrilir', kac.length === 0, show(kac));
  // bulut işlevlerinin hata iletileri arayüzde "veri alınamadı: …" satırına düşer
  const GORUNMEZ = new Set(['gövde', 'köken', 'yükleme', 'sayaç yarışı', 'anahtar çakıştı', 'Ana kuşak (H<13,5) + Jüpiter Truvalıları (H<13)', '{0}CelesTrak kopyası']);     // arşiv kodları, küme açıklaması, kaynak başlığı
  const sunucu = [];
  for (const d of ['../../api/', '../../deploy/cloudflare/src/']) for (const f of fs.readdirSync(new URL(d, import.meta.url)).filter((x) => x.endsWith('.js'))) {
    for (const k of extractJs(fs.readFileSync(new URL(d + f, import.meta.url), 'utf8'))) {
      if (/^LS19\/|^\/|\/$|\/api\/|\.json$|^[a-z]+:\S/.test(k) || GORUNMEZ.has(k) || I.translateText(/: ?$/.test(k) ? k + ' x' : k) !== (/: ?$/.test(k) ? k + ' x' : k)) continue;
      sunucu.push(f + ' ' + k);
    }
  }
  check('sunucu hata iletilerinin İngilizcesi var', sunucu.length === 0, show(sunucu));
}

// ---------------------------------------------------------------- 7) yazım
{
  const ABD = /\b(center|centers|centered|color|colors|defense|maneuver\w*|catalog|catalogs|kilometers?|fueled|gray|aluminum|reentry|toward|cutoff|lift-off|Tranquillity|modeled|canceled|license)\b/i;
  const ozel = /Space (Flight )?Center/g;                          // resmî kurum adları
  const abd = Object.values(EN).filter((v) => ABD.test(v.replace(ozel, '')));
  check('İngilizce karşılıklarda tek yazım (İngiliz)', abd.length === 0, show(abd));
  const surum = /\bMSIS \d\.\d|CC BY(-SA)? \d\.\d|LGPL-\d\.\d/g;
  const nokta = [...keys].filter((k) => k in EN && /(?<![\d.,A-Za-z])\d+\.\d{1,2}(?![\d.])/.test(k.replace(surum, '')));
  check('Türkçe metinde ondalık virgül', nokta.length === 0, show(nokta));
  // ek, değerin okunuşuna göre değişir ("20:40'ta", "20:30'da"; "%6'sı", "%5'i"): değere ek yapıştırılmaz (birimden sonra serbest: "5 kg'lık")
  const EK = new Set(["Hız değişimi {0} mm/s: geçiş noktası {1} kayar (yakalama yarıçapının %{2}'i)."]);
  const ekli = [...keys].filter((k) => /\{\d+\}['’](\p{L}+)/u.test(k) && !EK.has(k));
  check('yer tutucuya Türkçe ek yapışmıyor', ekli.length === 0, show(ekli));
  // günlük ve hata iletileri sayıyı fmt ile yazar (toFixed Türkçede "110.0 km" bırakır)
  const ham = ['mission', 'design', 'landnav', 'worker'].flatMap((f) => fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8').split('\n').map((l, i) => [f, i + 1, l])
    .filter(([, , l]) => /\b(log|note)\(|new Error\(/.test(l) && /\$\{[^}]*\.toFixed\(/.test(l) && !l.includes('console.'))).map(([f, i]) => `${f}.js:${i}`);
  check('günlük iletilerinde sayılar arayüz diliyle biçimlenir', ham.length === 0, show(ham));
}
I.useDictionary(null);

console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
