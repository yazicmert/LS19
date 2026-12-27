// sayfalar arası bağlantıların denetimi (düz Node): node site/test/test_iliski.mjs
// şirket, üs, roket, görev, uydu ve asteroit eşlemeleri: her hedefin sayfası vardır, bilinen örnekler doğru yere gider, belirsiz ad bağlanmaz.
import fs from 'node:fs';
import { register } from 'node:module';

// kaynak JSON'u öznitelik yazmadan içe aktarır (Next böyle okur): Node'a burada öğretilir
register(`data:text/javascript,${encodeURIComponent(`export const load = (u, c, n) => u.endsWith('.json') ? n(u, { ...c, importAttributes: { type: 'json' } }) : n(u, c);`)}`);
const I = await import('../lib/iliski.js'), { COMPANIES } = await import('../lib/sirketler.js'), { SITES, siteOfLaunch } = await import('../lib/sites.js');
const { MISSIONS, missionById, orgOfCode } = await import('../lib/gorevler.js'), { visitsOf } = await import('../lib/ziyaret.js'), { SMALL } = await import('../lib/smallbodies.js');
const { rocketForLL2, rocketBySlug } = await import('../lib/rockets.js'), { ll2Site } = await import('../lib/iliskiKural.js');

let bad = 0;
const check = (ad, ok, not = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${ad}${ok || !not ? '' : ` — ${not}`}`); };
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), json = (f) => JSON.parse(src(`data/${f}`));
const D = json('sirketler.json').companies, CO = new Set(COMPANIES.map((c) => c.slug)), US = new Set(SITES.map((s) => s.slug));
const yanlis = (pairs, f) => pairs.filter(([a, b]) => f(a) !== b).map(([a, b]) => `${a} → ${f(a)}, beklenen ${b}`).join('; ');

check('eşlemedeki her şirketin sayfası var', D.every((c) => CO.has(c.slug)), D.filter((c) => !CO.has(c.slug)).map((c) => c.slug).join());
const ll2 = D.flatMap((c) => c.ll2 || []), ag = D.flatMap((c) => c.ag || []);
check('kaynak adı ve fırlatıcı kodu yalnız bir şirkette', new Set(ll2).size === ll2.length && new Set(ag).size === ag.length && ag.every(orgOfCode));
let y = yanlis([['SPX', 'spacex'], ['SPXS?', 'spacex'], ['ULAL', 'ula'], ['CALT', 'casc'], ['RLABN', 'rocket-lab'], ['NASA', null], ['', null]], I.companyOfCode);
check('GCAT kodu → şirket', !y, y);
y = yanlis([['SpaceX', 'spacex'], ['i-Space', 'ispace-cn'], ['ispace', null], ['National Aeronautics and Space Administration', null], ['Long Wall', 'abl']], I.companyOfLL2);
check('Launch Library kurumu → şirket (Japon ispace Çinli i-Space değildir)', !y, y);
y = yanlis([['SpaceX (?)', 'spacex'], ['Boeing', 'boeing'], ['NASA', null], ['Orbital Sciences', 'northrop-grumman'], ['OneWeb', 'oneweb']], I.companyOfName);
check('kurum adı → şirket', !y, y);

const yer = [['Kennedy Space Center, FL, USA', 'kennedy'], ['Cape Canaveral SFS, FL, USA', 'canaveral'], ['Baikonur Cosmodrome, Republic of Kazakhstan', 'baykonur'], ['Corn Ranch, Van Horn, TX, USA', null], ['Air launch to Suborbital flight', null], ['Haiyang Oriental Spaceport', null]];
y = yanlis(yer, (x) => I.siteOfLL2(x)); check('Launch Library yeri → üs; tanınmayan yer bağlanmaz', !y, y);
const W = 'Wenchang Space Launch Site, People\'s Republic of China';
check('Hainan ticari rampası ayrı üs', ll2Site(W, 'Commercial LC-1') === 'hainan-cls' && ll2Site(W, '201') === 'wenchang');
const kural = [...src('lib/iliskiKural.js').matchAll(/\['([a-z-]+)', \//g)].map((m) => m[1]);
check('üs tablosundaki her kimliğin sayfası var', kural.length > 30 && kural.every((s) => US.has(s)), kural.filter((s) => !US.has(s)).join());

y = yanlis([['Kii-based Advanced & Instant ROcket System', 'Kairos'], ['GSLV Mk III', 'LVM3'], ['Soyuz 2.1v/Volga', 'Soyuz-2-1V'], ['Ariane 5 ECA', undefined], ['Ariane 5 ECA+', 'Ariane 5ECA+'], ['Antares 230', undefined], ['Antares 230+', 'Antares 230+']], (x) => rocketForLL2(x)?.name);
check('roket adı: takma adlar bulunur, artılı sürüm artısıza bağlanmaz', !y, y);

const ozel = json('missions.json').missions;
check('asteroit görevi → görev kaydı: aynı gün kalkmış', ozel.every((m) => missionById(m.ms)?.d === m.launch), ozel.filter((m) => missionById(m.ms)?.d !== m.launch).map((m) => m.id).join());
check('görev → asteroitler: Lucy yedi, Cassini Masursky, OSIRIS-REx Bennu ve Apophis', visitsOf('2021-093').length === 7 && visitsOf('1997-061')[0].des === '2685' && visitsOf('2016-055').map((v) => v.des).join() === '101955,99942');
check('şekilli asteroit kendi sayfasına, öteki katalog sayfasına', visitsOf('2016-055')[0].path === '/asteroids/bennu' && visitsOf('1997-061')[0].path === '/sb/2685' && SMALL.length > 0);

const uyduYeri = json('satellites.json').objects.filter((s) => s.gcat && s.gcat.launch.siteShort), yersiz = uyduYeri.filter((s) => !siteOfLaunch(s.gcat.launch));
check('modelli uyduların kalktığı üssün sayfası var', yersiz.length === 0, yersiz.map((s) => s.name).join());
const kodlu = MISSIONS.filter((m) => !m.sub), adsiz = kodlu.filter((m) => m.ag.some((k) => !orgOfCode(k))).length;
check('görevlerin fırlatıcısı adıyla yazılır (en çok %1 kod kalır)', adsiz < kodlu.length * 0.01, `${adsiz}/${kodlu.length}`);
check('görevdeki roket ve üs kimliklerinin sayfası var', MISSIONS.every((m) => (!m.lvs || rocketBySlug(m.lvs)) && (!m.ss || US.has(m.ss))));

const kullan = { 'components/satRows.jsx': /<Kurumlar[\s\S]*rocketHref[\s\S]*<Us /, 'components/launchSections.jsx': /<Ll2Kurum[\s\S]*\/sat\/\$\{o\.norad\}[\s\S]*recordHref/, 'components/launchRows.jsx': /<Ll2Us/, 'components/missionSections.jsx': /<Kodlar[\s\S]*<AsteroidVisits/,
  'components/AsteroidRecord.jsx': /\/missions\/\$\{m\.ms\}/, 'app/[lang]/planets/craft/[id]/page.jsx': /<AsteroidVisits/, 'app/[lang]/rockets/[slug]/page.jsx': /<Upcoming/, 'app/[lang]/launches/sites/[slug]/page.jsx': /<Upcoming/, 'app/[lang]/companies/[slug]/page.jsx': /param="maker"/ };
const eksik = Object.entries(kullan).filter(([f, re]) => !re.test(src(f))).map(([f]) => f);
check('sayfalar eşlemeyi kullanıyor', !eksik.length, eksik.join());
if (bad) { console.error(`${bad} hata`); process.exit(1); }
