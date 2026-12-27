// iki dillilik denetimleri: aramalar iki dildeki adları bulur, tekil/çoğul, tarih ve sayı biçimi, ekip rolleri, yer, üs ve kurum adları, tarayıcıya
// giden adresler. Verideki yeni bir değer (rol, üs, yer) sözlükte karşılıksız kalırsa burada görünür. Çalıştırma: node site/test/test_dil.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { al } from '../../web/test/site_yukle.js';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), oku = (f) => fs.readFileSync(path.join(SITE, f), 'utf8'), veri = (f) => JSON.parse(oku(`data/${f}`));
let hata = 0;
const check = (ad, ok, not = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${not ? ` — ${not}` : ''}`); if (!ok) hata++; };
const I = await al('lib/i18n.js'), en = I.t('en'), tr = I.t('tr'), G = await al('lib/gorevler.js'), S = await al('lib/sites.js'), C = await al('lib/country.js'), { rank } = await al('lib/search.js'), { orgText } = await al('lib/kurum.js');

// 1) aramalar
const bul = (q, lang) => G.findMissions(q, lang).map((m) => m.n);
check('görev araması: Türkçe ve İngilizce ad iki dilde de bulur, ad sayfanın dilinde', bul('james webb uzay', 'tr')[0] === 'James Webb Uzay Teleskobu' && /James Webb/.test(bul('james webb uzay', 'en')[0]) && /James Webb/.test(bul('james webb space', 'tr')[0]), bul('james webb uzay', 'en')[0]);
check('arama: Türkçe yazımla yabancı ad (Tereşkova, Çandra)', rank(['Valentina Tereshkova', 'x'], 'Tereşkova', (x) => [x]).length === 1 && rank(['Chandra'], 'Çandra', (x) => [x]).length === 1);
check('ülke araması: iki dildeki ad ve kısaltma', ['Türkiye', 'Turkey'].every((q) => rank([C.countryNames('TR')], q, (x) => x).length) && ['ABD', 'United States'].every((q) => rank([C.countryNames('US')], q, (x) => x).length));

// 2) sözcük ve sayı
check('İngilizcede tekil: 1 spaceflight, 2 spaceflights', en.as.nfN(1) === '1 spaceflight' && en.as.nfN(2) === '2 spaceflights' && tr.as.nfN(2) === '2 uzay uçuşu');
check('sayı: −0 yazılmaz, beş haneliler ayrılır, üstel gösterimde 10,0 olmaz', I.num('en', -0.004) === '0.00' && I.num('tr', 12345, 0) === '12.345' && I.sci('en', 9.9996e-5) === '1.0 × 10⁻⁴');
check('tarih: olmayan gün (31 Kasım) başka güne kaymaz', !/Dec|Ara/.test(I.dateText('en', '1998-11-31') + I.dateText('tr', '1998-11-31')));
for (const [ad, f, k] of [['görevler', 'lib/gorevler.js', 'MS_GCAT'], ['üsler', 'lib/sites.js', 'SITES_UPDATED'], ['gezegenler', 'lib/planets.js', 'PL_GCAT'], ['araçlar', 'lib/craft.js', 'CR_GCAT']]) { const v = (await al(f))[k]; check(`GCAT tarihi ISO: ${ad}`, /^\d{4}-\d\d-\d\d$/.test(v), v); }
check('keşif satırı: Türkçede "ve", kısaltılmış adın noktası ikilenmez', tr.hist.disc('Wilson, A. G. and Minkowski, R.', 'Palomar') === 'Keşfedildi. Keşfeden: Wilson, A. G. ve Minkowski, R. Yer: Palomar.' && en.hist.disc('Minkowski, R.', null) === 'Discovered by Minkowski, R.');

// 3) ekip rolleri, üsler, yerler
const roller = [...new Set(veri('insanli.json').flights.flatMap((f) => f.crew.map((c) => c[1])).filter(Boolean))];
const rol = (r) => tr.as.roles[r] || tr.as.roles[r.toLowerCase()], yok = roller.filter((r) => !rol(r));
check('ekip rolleri: verideki her rolün Türkçesi var', !yok.length, yok.join(', '));
check('kalkış yeri: üs, sitenin adıyla; uçaktan bırakılanlarda yer tutucu yazılmaz', G.MISSIONS.every((m) => !/Air launch to/.test(G.siteLabel(m, 'tr') + G.siteLabel(m, 'en'))) && G.siteLabel(G.missionById('1998-042'), 'tr') === 'Barents Denizi' && G.siteLabel(G.missionById('1998-042'), 'en') === 'Barents Sea');
check('uydu sayfasında üs: site adı ve ülke, iki dilde', S.satSite('tr', { siteCode: 'GIK-5', siteShort: 'Baykonur', site: 'x' }) === 'Baykonur, Kazakistan' && S.satSite('en', { siteShort: 'Baykonur', site: 'x' }) === 'Baikonur, Kazakhstan' && S.satSite('en', { siteCode: 'YOK', siteShort: 'Yok', site: 'GCAT adı' }) === 'GCAT adı');
const kisa = [...new Set(veri('satellites.json').objects.filter((o) => o.gcat).map((o) => o.gcat.launch.siteShort))].filter((x) => S.satSite('en', { siteShort: x, site: null }) == null);
check('modelli uyduların her üssü sitede', !kisa.length, kisa.join(', '));
const { placeName } = await al('lib/placeName.js');
const yerler = [...new Set(veri('craft.json').craft.flatMap((c) => (c.events || []).map((e) => e.at)).filter(Boolean))], ad2 = yerler.map((x) => [x, placeName(en, x), placeName(tr, x)]);
const ham = ad2.filter(([x, e, r]) => /[NSEW]\b/.test(r) || /Lost|Pacific|Indian|POR|IOR|Kazakhstan/.test(r) || (e === x && r === x && !/^[A-Z][a-z]+$/.test(x)));
check('araç olaylarının yerleri: koordinat ve yer adı iki dilde yazılır, sondaki "?" belirsizlik olarak kalır', !ham.length && placeName(tr, '118.0W 27.5N?') === '27,5° K, 118,0° B (?)' && placeName(en, '21 40S 165 22W') === '21.67° S, 165.37° W', ham.join(' | '));

// 4) kurumlar, bağlantılar
const org = Object.values(veri('satcat.json').orgs).flat().filter((x) => /^Unknown/.test(x || '')), kalan = [...new Set(org)].filter((x) => orgText('tr', x) === x);
check('uydu kurumları: "Unknown …" kayıtları ve Türk kurumları Türkçe sayfada Türkçe, İngilizcede değişmez', !kalan.length && orgText('tr', 'Istanbul Technical University (?)') === 'İstanbul Teknik Üniversitesi (?)' && orgText('en', 'MND') === 'MND' && orgText('tr', 'NASA') === 'NASA', kalan.join(', '));
check('Vikipedi bağlantısı kendi dilini söyler', I.wikiName('tr', 'https://fr.wikipedia.org/wiki/X') === 'Vikipedi (Fransızca)' && I.wikiName('en', 'https://en.wikipedia.org/wiki/X') === 'Wikipedia');
const cfg = await al('lib/config.js');
check('LS19 bağlantısı sitedeki dille açılır; görev listesi isteği sürüm taşır', cfg.ls19('tr').endsWith('/?lang=tr') && cfg.ls19('en', 'mode=lab').endsWith('/?mode=lab&lang=en') && /surumlu\(/.test(oku('components/MissionBrowser.jsx')) && /surumlu\(/.test(oku('components/useSiteAra.js')) && /surumlu\(`\/api\/missions/.test(oku('lib/canliAra.js')) && /import \{[^}]*surumlu/.test(oku('components/trajectoryScene3d.js')));

// 5) çeviriler
const T = Object.entries(veri('ceviri-tr.json').items).filter(([k]) => k.startsWith('as:')), kotu = T.filter(([, v]) => /[;,(] ?d\. \d|uçuş cerrahı|uçuş(?:un|unun) gazisi|Sefer'ün|UUİ|Yıldız Kenti|\(CCP\)/.test(v.tr)).map(([k]) => k);
check('özgeçmişler: kısaltma, terim ve ek kuralları', !kotu.length, kotu.slice(0, 5).join(' '));

console.log(hata ? `${hata} hata` : 'hepsi tamam'); process.exit(hata ? 1 : 0);
