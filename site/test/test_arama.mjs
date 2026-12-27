// site araması (lib/siteAra.js, aramaTur.js, teleskoplar.js, aletAra.js, firlatmaAra.js): gerçek dizinle uçtan uca, ağ yok — node test/test_arama.mjs
//  1) her kayıt türü bulunur ve doğru sayfaya gider  2) tür sözcükleri iki dilde  3) tam ad üstte, eski aramalar bozulmadı  4) sonuç yok  5) canlı uçlar
import fs from 'node:fs';
import { al, SITE } from '../../web/test/site_yukle.js';

let hata = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? '✓' : '✗ HATA'} ${ad}${ok || !ek ? '' : ` — ${ek}`}`); if (!ok) hata++; };
globalThis.fetch = async () => { throw new Error('sınamada gerçek ağ yok'); };

const A = await al('lib/siteAra.js'), { turOf, TURLER } = await al('lib/aramaTur.js'), I = await al('lib/i18n.js'), C = await al('lib/country.js');
const { TELESKOPLAR } = await al('lib/teleskoplar.js'), { aletBul } = await al('lib/aletAra.js'), { firlatmaBul } = await al('lib/firlatmaAra.js'), { findMissions } = await al('lib/gorevler.js');
const canliUc = await al('lib/canliAra.js'), yanit = await (await al('app/search.json/route.js')).GET().text(), data = JSON.parse(yanit);
const DICT = { clsName: I.clsName, num: I.num, countryLabel: C.countryLabel, countryNames: C.countryNames, gezegenler: (s) => ['en', 'tr'].map((l) => I.t(l).pl.names[s]) };
const baglam = (q, lang, live = {}) => ({ ...DICT, lang, L: I.t(lang), data, live, q });
// görevler ve aletler sunucudaki işlevlerin kendisiyle: tarayıcıdaki canlı yanıtın aynısı
const sor = (q, lang = 'en') => A.kumeler(baglam(q, lang, { missions: { q, rows: findMissions(q, lang) }, instruments: { q, rows: aletBul(q, lang) } }));
const duz = (k) => k.flatMap(([g, r]) => r.map((x) => ({ g, ...x }))), ilk = (q, lang) => duz(sor(q, lang))[0] || {};

// 1) türler
const TURDEN = [['te', 'James Webb', '/missions/2021-130'], ['ast', 'Itokawa', '/asteroids/itokawa'], ['ms', 'Apollo 11', '/missions/1969-059'], ['pr', 'Voskhod', '/missions/programs/voskhod'], ['as', 'Gagarin', '/astronauts/yuri-gagarin'], ['sat', 'ISS', '/satellites/25544'],
  ['al', 'NIRCam', '/missions/2021-130'], ['pl', 'Saturn', '/planets/saturn'], ['sb', 'Arrokoth', '/planets/small-bodies/arrokoth'], ['mo', 'Enceladus', '/planets/saturn/enceladus'], ['cr', 'Perseverance', '/planets/craft/2020-052'], ['rk', 'Falcon 9', '/rockets/falcon9'],
  ['co', 'SpaceX', '/companies/spacex'], ['ls', 'Plesetsk', '/launches/sites/plesetsk'], ['cc', 'Japan', '/satellites?country=JP'], ['page', 'Sources', '/sources']];
const eksik = TURDEN.filter(([g, q, p]) => !duz(sor(q)).some((x) => x.g === g && x.href === `/en${p}`)).map(([g, q]) => `${g}:${q}`);
check('her kayıt türü bulunur, kendi kümesinde ve doğru adreste', !eksik.length, eksik.join(', '));
check('her kümenin iki dilde adı var; adresler dilin altında ve listede tek', ['en', 'tr'].every((l) => A.SIRA.every((g) => I.t(l).search.groups[g]) && ['moon', 'rocket', 'Hubble', 'mars'].every((q) => { const h = duz(sor(q, l)).map((x) => x.href); return h.every((x) => x.startsWith(`/${l}`)) && new Set(h).size === h.length; })));
const kayit = TELESKOPLAR.filter((x) => !/^\/(satellites|sat|missions)\/[\w-]+$/.test(x.p) || !x.en || !x.tr);
check('teleskop dizini: veri dosyasındaki her teleskop var, tekrar yok, her birinin adı ve sayfası var', JSON.parse(fs.readFileSync(`${SITE}/data/teleskop.json`, 'utf8')).telescopes.every((t) => TELESKOPLAR.some((x) => x.id === t.key)) && new Set(TELESKOPLAR.map((x) => x.p)).size === TELESKOPLAR.length && !kayit.length && TELESKOPLAR.length >= 20, JSON.stringify(kayit));

// 2) tür sözcükleri
const SOZ = [['telescope', 'te', 'satellites/20580'], ['teleskop', 'te', 'satellites/20580'], ['TELESKOPLAR', 'te', 'satellites/20580'], ['rocket', 'rk', 'rockets'], ['roketler', 'rk', 'rockets'], ['satellites', 'sat', 'satellites'], ['UYDU', 'sat', 'satellites'], ['planet', 'pl', 'planets'], ['gezegen', 'pl', 'planets'],
  ['asteroit', 'ast', 'asteroids'], ['görev', 'ms', 'missions'], ['GÖREVLER', 'ms', 'missions'], ['astronot', 'as', 'astronauts'], ['ŞİRKET', 'co', 'companies'], ['sirket', 'co', 'companies'], ['spacecraft', 'cr', 'planets/craft'], ['fırlatma', 'lc', 'launches'], ['FIRLATMA', 'lc', 'launches'], ['launch site', 'ls', 'launches/sites'], ['roke', 'rk', 'rockets']];
const yanlis = SOZ.filter(([q, g, p]) => ['en', 'tr'].some((l) => { const x = ilk(q, l); return x.g !== g || x.href !== `/${l}/${p}`; })).map(([q]) => `${q} → ${ilk(q).g} ${ilk(q).href}`);
check('tür sözcüğü iki dilde, çoğul ve büyük harfle: o türün kümesi ve dizin sayfası en üstte', !yanlis.length, yanlis.join(', '));
check('"telescope" yalnız adında geçeni değil öteki teleskopları da getirir', ['Euclid', 'Chandra'].every((ad) => sor('telescope')[0][1].some((x) => x.name.startsWith(ad))));
check('"moon" ve "ay": önce Ay’ın sayfası, sonra gezegenlerin uyduları', ['moon', 'ay', 'AY'].every((q) => ilk(q, 'tr').href === '/tr/planets/moon' && duz(sor(q, 'tr')).some((x) => x.href === '/tr/planets/saturn/titan')));
const bos = Object.entries(A.YEREL).flatMap(([g, K]) => (K.one || []).filter((id) => !data[g].some((o) => o.id === id)).map((id) => `${g}/${id}`));
check('öne çıkan kayıtların ve örneklerin hepsi dizinde', !bos.length && A.ornekler(baglam('', 'tr'))[0][1].length === 6, bos.join(', '));
check('her türün tanımı bilinen bir kümeye bağlı; kısa ya da ilgisiz sözcük tür sayılmaz', TURLER.every((t) => A.SIRA.includes(t.g)) && ['us', 'Apophis', 'ISS', '433', 'mars', 'roc', ''].every((q) => turOf(q) === null));

// 3) tam ad ve eski aramalar
const TAM = [['Apophis', '/asteroids/apophis'], ['433', '/asteroids/eros'], ['Bennu', '/asteroids/bennu'], ['BENNU', '/asteroids/bennu'], ['ISS', '/satellites/25544'], ['Hubble', '/satellites/20580'], ['hubble telescope', '/satellites/20580'], ['20580', '/satellites/20580'], ['Mars', '/planets/mars'], ['ITOKAWA', '/asteroids/itokawa'], ['ıtokawa', '/asteroids/itokawa']];
const kotu = TAM.filter(([q, p]) => ['en', 'tr'].some((l) => ilk(q, l).href !== `/${l}${p}`)).map(([q]) => `${q} → ${ilk(q).href}`);
check('ad, numara ve gösterim aramaları: tam eşleşme en üstte (harf ve aksan farkı önemsiz)', !kotu.length, kotu.join(', '));
check('canlı katalogda da olan yerel kayıt iki kez çıkmaz', duz(A.kumeler(baglam('eros', 'en', { sb: { q: 'eros', rows: [{ des: '433', full: '433 Eros (A898 PA)' }, { des: '9999', full: '9999 Wiles' }] } }))).filter((x) => /eros/i.test(x.name) && /asteroids|\/sb\//.test(x.href)).length === 1);

// 4) sonuç yok
check('eşleşme yoksa küme de liste bağlantısı da yok; iletiler iki dilde sorguyu taşır', ['en', 'tr'].every((l) => { const k = sor('zzzz', l); return k.length === 0 && A.listeler(baglam('zzzz', l), k).length === 0 && I.t(l).search.none('zzzz').includes('zzzz'); }));
check('ad aramasında süzülmüş liste bağlantıları var, tür sözcüğünde yok', A.listeler(baglam('eros', 'en'), sor('eros')).length === 3 && A.listeler(baglam('rocket', 'en'), sor('rocket')).length === 0);

// 5) canlı uçlar
const W = aletBul('Lockheed Martin'), K = aletBul('kamera', 'tr');
check('aletler: adıyla, yapan kurumla ve tür sözcüğüyle; en çok 6 satır, gezegen araçlarınınki de', W.length > 0 && W.every((x) => /Lockheed Martin/.test(x.by) || /Lockheed/.test(x.n)) && K.length > 0 && K.length <= 6 && aletBul('aletler', 'tr').length === 6 && aletBul('Composite Infrared Spectrometer')[0]?.of === 'Cassini' && aletBul('').length === 0 && aletBul('x'.repeat(41)).length === 0, JSON.stringify([W[0], K[0]]));
check('kaydı olan gezegen aracının aleti bir kez çıkar, araç sayfasına gider', ['LORRI', 'PolyCam', 'DFMI'].every((q) => aletBul(q).filter((x) => x.p.startsWith('/planets/craft/')).length === 1) && aletBul('LORRI').some((x) => x.p === '/planets/craft/2006-001' && x.by));
const L1 = (n, v) => ({ id: n, name: n, vehicle: v, provider: 'P', mission: { name: n, doubt: n === 'Demo Two' ? { kind: 'group', text: null } : null }, pad: { name: 'A', location: 'B' }, programs: [], net: '2027-01-05T10:00:00Z', precision: { kind: 'day' } }), getir = async () => ({ ok: true, launches: [L1('Demo One', 'Vega-C'), L1('Demo Two', 'Falcon 9')] });
check('fırlatmalar: roketle ve tür sözcüğüyle, kesin olmayan parça sözle; kaynak hatası yukarı gider', (await firlatmaBul('falcon', 'en', 5, getir)).map((x) => x.n).join() === 'Falcon 9 | Demo Two' && (await firlatmaBul('falcon', 'tr', 5, getir))[0].d.endsWith(I.t('tr').launch.doubt.group(null)) && (await firlatmaBul('fırlatma', 'tr', 5, getir)).length === 2 && await firlatmaBul('x', 'en', 5, async () => { throw new Error('429'); }).then(() => false, () => true));
const uclar = Object.values(canliUc.UCLAR).map((f) => f('a%20b', 'tr'));
check('her canlı ucun rotası var ve sorguyu taşır; yanıt bekleyen sorgu "sonuç yok" sayılmaz', uclar.every((u) => /find=a%20b/.test(u) && fs.existsSync(`${SITE}/app${u.split('?')[0]}/route.js`)) && canliUc.bekliyor({}, 'ab') && !canliUc.bekliyor({}, 'a') && canliUc.yanitsiz({ sb: { q: 'ab', failed: true } }, 'ab'));
check('istemciye inen dizin küçük: en çok 130 KB, aletler ve görevler içinde değil', yanit.length < 130_000 && !data.al && !data.ms, `${yanit.length}`);
console.log(hata ? `\n${hata} HATA` : '\nArama denetimleri geçti');
process.exit(hata ? 1 : 0);
