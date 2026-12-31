// lookstar19 sitesi (site/) saf modülleri ve verisi — Node 20+: cd web && node test/test_site.js
//  veri: 33 cisim, alanlar, modeller sürüm paketinde; arama ve kısa ad; iki dil sözlüğü aynı yapıda; biçimlendirme (TR ondalık virgül);
//  fırlatma eşlemesi (resmî yayın önce, "Unknown" gösterilmez), sıradaki fırlatma, veri alınamazsa derlemede not / yayında eski sayfa;
//  fırlatma ayrıntısı (kaydedilmiş LL2 örnekleri: açıklanmamış yük, kademe/iniş, mürettebat, yörünge biçimi, bağlantı süzgeci, GCAT, CelesTrak GP);
//  sayfa dosyaları ve sabitler; yayın altyapısı (meta veri, güvenlik başlıkları, Vercel ayarı, 404, yazı tipi).
import fs from 'node:fs';

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const rd = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
// site aramasının kaynağı: bileşenler ve ortak mantık (sonuçların kendisi site/test/test_arama.mjs'te sınanır)
const araKodu = ['components/SiteSearch.jsx', 'components/AramaKutusu.jsx', 'components/useSiteAra.js', 'lib/siteAra.js', 'lib/canliAra.js'].map((f) => rd(`../../site/${f}`)).join('\n');

// 1) veri
const data = JSON.parse(rd('../../site/data/asteroids.json')), O = data.objects;
const fin = (x) => Number.isFinite(x);
check('veri: 33 cisim, kimlikler tekil, alınma tarihi ve kaynak yazılı', O.length === 33 && new Set(O.map((o) => o.id)).size === 33 && /^\d{4}-\d\d-\d\d$/.test(data.retrieved) && /JPL/.test(data.source));
check('veri: her cismin yörünge elementleri, epok ve MOID sayı', O.every((o) => ['a', 'e', 'i', 'om', 'w', 'ma', 'q', 'ad', 'per'].every((k) => fin(o.elements[k])) && fin(o.epoch.jd) && fin(o.moid) && o.elements.e >= 0 && o.elements.e < 1));
check('veri: model bilgisi (yöntem, boyutlar, üçgen, iki dilde kaynak)', O.every((o) => ['radar', 'spacecraft'].includes(o.model.method) && o.model.dims.length === 3 && o.model.dims.every((x) => x > 0) && o.model.tris > 0 && o.model.source.tr && o.model.source.en && !/ vd\.|modeli/.test(o.model.source.en)));
const man = JSON.parse(rd('../../varliklar.json')), files = man.paketler.asteroit.dosyalar;
check('veri: her şekil modeli sürüm paketinde (scripts/modeller.mjs indirir, özetini denetler)', O.every((o) => files[`web/models/ast/${o.model.key}.glb`]));
const kat = JSON.parse(rd('../models/ast/katalog.json'));
check('veri: LS19 kataloğundaki her model sitede', Object.values(kat).every((m) => O.some((o) => o.model.key === m.key)) && Object.keys(kat).length === O.length);

// 2) arama ve kısa ad
const { matchObjects, shortName } = await import('../../site/lib/asteroids-match.js');
const ids = (q) => matchObjects(O, q).map((o) => o.id);
check('arama: numara, ad, geçici gösterim; boşluk ve büyük harf duyarsız; başlayan önce', ids('433')[0] === 'eros' && ids('BENNU')[0] === 'bennu' && ids('1998 ky')[0] === '1998ky26' && ids('1998ky26')[0] === '1998ky26' && ids('zzz').length === 0 && ids('').length === 33);
const by = (id) => O.find((o) => o.id === id);
check('kısa ad: adlı cisim adıyla, adsız numaralı parantezsiz geçici gösterimle', shortName(by('apophis')) === 'Apophis' && shortName(by('a8567')) === '1996 HW1' && shortName(by('1998ky26')) === '1998 KY26' && shortName(by('kw4a')) === 'Moshup');

// 3) iki dil
const I = await import('../../site/lib/i18n.js');
const shape = (x) => (typeof x === 'function' ? 'fn' : Array.isArray(x) ? `[${x.length}:${x.map(shape).join(',')}]` : x && typeof x === 'object' ? `{${Object.keys(x).sort().map((k) => k + ':' + shape(x[k])).join(',')}}` : typeof x);
const en = I.t('en'), tr = I.t('tr'), noCls = (o) => { const c = { ...o }; delete c.cls; return c; };
check('dil: İngilizce ve Türkçe sözlükler aynı yapıda (her metin iki dilde)', shape(noCls(en)) === shape(noCls(tr)));
check('dil: Türkçe sınıf adları; bilinmeyen sınıf kaynağın adıyla', I.clsName('tr', { code: 'MBA', name: 'Main-belt Asteroid' }) === 'Ana kuşak' && I.clsName('en', { code: 'MBA', name: 'Main-belt Asteroid' }) === 'Main-belt Asteroid' && I.clsName('tr', { code: 'XYZ', name: 'Other' }) === 'Other');
check('biçim: Türkçede ondalık virgül, İngilizcede nokta; anlamlı basamak', I.num('tr', 1.12643, 4) === '1,1264' && I.num('en', 1.12643, 4) === '1.1264' && I.sig('en', 0.0001079, 3) === '0.000108' && I.sig('en', 939.4, 3) === '939' && I.num('en', null) === null);
check('biçim: tarih ve saat UTC', I.date('en', '2026-11-26') === '26 Nov 2026' && /^27 Nov 2026, 00:05 UTC$/.test(I.dateTime('en', '2026-11-27T00:05:00Z')));
check('kaynaklar: her satır https bağlantılı, iki dilde aynı sayıda', en.src.rows.length === tr.src.rows.length && [...en.src.rows, ...tr.src.rows].every((r) => /^https:\/\//.test(r[3])));
// lisans bağlantısı lisansın kendisine gider; sağlayıcı sayfası (varsa) adın bağlantısıdır. Lisanstan bahseden her satır CC sayfasına bağlanır
check('kaynaklar: lisans satırları lisans metnine bağlı, iki dilde aynı sağlayıcılar', [...en.src.rows, ...tr.src.rows].every((r) => (r[4] === undefined || /^https:\/\//.test(r[4])) && (!/^CC (BY|0)[^;]*$/.test(r[2]) || /creativecommons\.org\/(licenses|publicdomain)\//.test(r[3])))
  && en.src.rows.every((r, k) => r[3] === tr.src.rows[k][3].replace(/deed\.tr$/, '') && r[4] === tr.src.rows[k][4])
  && ['Solar System Scope', 'Wikipedia', 'Natural Earth', 'JPL Horizons API', 'NASA NSSDCA Master Catalog'].every((n) => en.src.rows.some((r) => r[0] === n))
  && en.src.rows.some((r) => r[0].startsWith('NASA Eyes') && /jpl-image-use-policy/.test(r[3]) && !/public domain/.test(r[2])) && typeof en.src.full === 'string' && typeof tr.src.full === 'string');
check('astronot özgeçmişleri: CC BY-SA 4.0 notu ve lisans bağlantısı iki dilde', [en, tr].every((L) => L.as.lic === 'CC BY-SA 4.0' && /creativecommons\.org\/licenses\/by-sa\/4\.0\//.test(L.as.licUrl) && L.as.bioNote) && /Vikipedi/.test(tr.as.mtNote));

// 4) fırlatmalar
const Lc = await import('../../site/lib/launches.js');
const raw = {
  id: 'x', name: 'Falcon 9 | Test', net: '2026-11-29T04:39:00Z', status: { abbrev: 'Go', name: 'Go for Launch' }, webcast_live: false,
  rocket: { configuration: { full_name: 'Falcon 9 Block 5' } }, launch_service_provider: { name: 'SpaceX' },
  mission: { name: 'Test', type: 'Unknown', orbit: { name: 'Unknown' } }, pad: { name: 'SLC-4E', location: { name: 'Vandenberg' } },
  vid_urls: [{ url: 'https://example.org/b', type: { id: 2 }, priority: 10 }, { url: 'http://insecure', type: { id: 1 } }, { url: 'https://example.org/a', type: { id: 1 }, priority: 1, title: 'Official' }],
};
const m = Lc.mapLaunch(raw);
check('fırlatma: resmî yayın önce, https olmayan atılır', m.streams.length === 2 && m.streams[0].url === 'https://example.org/a' && m.streams[0].official && !m.streams[1].official);
check('fırlatma: kaynağın "Unknown" değerleri gösterilmez', m.mission.orbit === null && m.mission.type === null && m.vehicle === 'Falcon 9 Block 5');
const now = Date.parse('2026-11-28T00:00:00Z');
const L = [{ net: '2026-11-27T00:00:00Z', status: { abbrev: 'Go' } }, { net: '2026-11-28T06:00:00Z', status: { abbrev: 'Success' } }, { net: '2026-11-29T00:00:00Z', status: { abbrev: 'Go' } }];
check('fırlatma: sıradaki, zamanı geçmemiş ve sonuçlanmamış ilk kayıt', Lc.nextLaunch(L, now) === L[2] && Lc.nextLaunch([], now) === null);
check('fırlatma: Launch Library 2 ucu LS19 ile aynı sürüm; 30 dk yenileme', /ll\.thespacedevs\.com\/2\.3\.0\/launches\/upcoming\//.test(Lc.LL2_UPCOMING) && Lc.REVALIDATE === 1800);
const fakeFetch = (res) => async (url, opt) => { fakeFetch.last = opt; if (res instanceof Error) throw res; return res; };
const okRes = (j) => ({ ok: true, status: 200, json: async () => j });
const good = await Lc.getUpcoming({ fetchImpl: fakeFetch(okRes({ results: [raw, { ...raw, id: 'y', net: 'TBD' }, { ...raw, id: 'z', name: null }] })), atBuild: false });
check('fırlatma verisi: geçerli yanıt; zamanı ya da adı olmayan kayıt atılır; zaman aşımı sinyali ve önbellek süresi istekte',
  good.ok && good.launches.length === 1 && good.launches[0].id === 'x' && fakeFetch.last.signal instanceof AbortSignal && fakeFetch.last.next.revalidate === 1800 && Lc.TIMEOUT_MS <= 15000);
const atBuild = await Promise.all([{ ok: false, status: 429 }, new Error('timeout'), okRes({ detail: 'x' })].map((r) => Lc.getUpcoming({ fetchImpl: fakeFetch(r), atBuild: true })));
check('fırlatma verisi derlemede alınamazsa: sayfa "veri yok" notuyla derlenir (429, zaman aşımı, beklenmeyen biçim)', atBuild.every((x) => x.ok === false && x.launches.length === 0) && atBuild[0].status === 'HTTP 429');
const thrown = await Promise.all([{ ok: false, status: 429 }, new Error('timeout')].map((r) => Lc.getUpcoming({ fetchImpl: fakeFetch(r), atBuild: false }).then(() => null, (e) => e.message)));
check('fırlatma verisi yayında alınamazsa hata fırlatılır (Next son başarılı sayfayı sunmaya devam eder)', thrown.every((m) => m && /Launch Library 2/.test(m)));

// 4b) fırlatma ayrıntısı (/launches/[id]): kaydedilmiş Launch Library 2 örnekleri (fixtures/ll2_ayrinti.json: Long March 6C "Unknown Payload",
// Cygnus NG-25, USSF-380, Starlink, SatNet "TBD?", Shenzhou 24, Yaogan 49) ve CelesTrak GP örneği (fixtures/gp_firlatma.json)
const LD = await import('../../site/lib/launch-detail.js');
const ld_FX = JSON.parse(rd('./fixtures/ll2_ayrinti.json')).results, ld_fx = (re) => ld_FX.find((r) => re.test(r.name));
check('yük durumu: "Unknown Payload"/TBD açıklanmamış, "…TBD?" kısmen, ad bilinir',
  ['Unknown Payload', 'TBD', 'unknown', '', null].every((n) => Lc.payloadState(n) === 'unknown') && Lc.payloadState('SatNet LEO Group TBD?') === 'partial' && Lc.payloadState('Starlink Group 15-21') === 'known');
const ld_cz = LD.mapLaunchDetail(ld_fx(/Long March 6C/)), ld_czc = Lc.mapLaunch(ld_fx(/Long March 6C/));
check('bilinmeyen yük: ad, tür, yörünge ("N/A"), açıklama ("Details TBD.") gösterilmez; kaynağın bildikleri (fırlatıcı, araç, rampa, pencere, güncellemeler) kalır',
  ld_cz.payload === 'unknown' && ld_cz.mission.name === null && ld_cz.mission.type === null && ld_cz.mission.orbit === null && ld_cz.mission.description === null
  && ld_czc.payload === 'unknown' && ld_czc.mission.name === null && ld_cz.provider.abbrev === 'CASC' && ld_cz.provider.countries[0].code === 'CN' && ld_cz.vehicle.name === 'Long March 6C'
  && ld_cz.pad.tz === 'Asia/Shanghai' && Math.abs(ld_cz.pad.lat - 38.86) < 0.01 && ld_cz.windowStart < ld_cz.windowEnd && ld_cz.updates.length === 2 && ld_cz.updates[0].on > ld_cz.updates[1].on && /NOTAM/.test(ld_cz.updates[1].comment));
check('bilinmeyen yük: iki dilde "açıklanmadı" metni, başlık araçtan; GCAT bağlamı (aynı aracın önceki uçuşları) yükü değil',
  /Unknown Payload/.test(en.launch.unknownNote('Long March 6C', 'CASC')) && /tahmin edilmez/.test(tr.launch.unknownNote('Long March 6C', 'CASC')) && en.launch.unknownTitle('Long March 6C') === 'Long March 6C launch'
  && /not the payload/.test(en.launch.gcatLead('X', 2)) && /yükü değildir/.test(tr.launch.gcatLead('X', 2)));
const ld_cyg = LD.mapLaunchDetail(ld_fx(/Cygnus/));
check('kademe: B1096 9. uçuş, yeniden kullanım, önceki uçuş ve arada geçen süre, RTLS iniş LZ-40 (0,3 km); programlar CRS ve ISS',
  ld_cyg.stages.length === 1 && ld_cyg.stages[0].serial === 'B1096' && ld_cyg.stages[0].flight === 9 && ld_cyg.stages[0].reused === true && ld_cyg.stages[0].turnaround === 47 * 86400 + 5 * 3600 + 13 * 60 + 16
  && ld_cyg.stages[0].landing.abbrev === 'RTLS' && ld_cyg.stages[0].landing.locAbbrev === 'LZ-40' && ld_cyg.stages[0].landing.downrange === 0.3 && ld_cyg.stages[0].landing.success === null
  && ld_cyg.programs.map((p) => p.name).join() === 'Commercial Resupply Services,International Space Station' && ld_cyg.vehicle.leo === 22800 && ld_cyg.vehicle.reusable === true);
check('geri sayım çizelgesi T−0’a göre sıralı (saniye); resmî yayın önce; Flight Club bağlantısı',
  ld_cyg.timeline.length > 10 && ld_cyg.timeline.every((e, k, a) => !k || a[k - 1].t <= e.t) && ld_cyg.timeline[0].t === -2280 && ld_cyg.links.vid[0].official && /^https:\/\/flightclub\.io\//.test(ld_cyg.links.flightclub));
const slc = Lc.mapLaunch(ld_fx(/Starlink/)), ld_us = LD.mapLaunchDetail(ld_fx(/USSF-380/));
check('müşteri ve program: USSF (devlet, US), Starlink programı; atanmamış itici seri no gösterilmez; liste satırı açıklama taşımaz',
  ld_us.mission.agencies[0].name === 'United States Space Force' && ld_us.mission.agencies[0].type === 'Government' && ld_us.mission.agencies[0].countries[0].code === 'US' && ld_us.stages[0].landing.abbrev === 'ASDS'
  && slc.programs.includes('Starlink') && slc.booster.serial === null && slc.booster.landing === 'ASDS' && !('description' in Lc.listRow(slc).mission) && Lc.listRow(slc).streams.every((s) => !('title' in s)));
const ld_sz = LD.mapLaunchDetail(ld_fx(/Shenzhou/));
check('uzay aracı ve mürettebat (Shenzhou 24): komutan önce, insan taşımaya uygun, Tiangong; uluslararası tanıtıcı 2026-266',
  ld_sz.spacecraft.length === 1 && ld_sz.spacecraft[0].name === 'Shenzhou 24' && ld_sz.spacecraft[0].humanRated === true && /Tiangong/.test(ld_sz.spacecraft[0].destination)
  && ld_sz.spacecraft[0].crew.length === 3 && ld_sz.spacecraft[0].crew[0].role === 'Commander' && ld_sz.designator === '2026-266' && Lc.mapLaunch(ld_fx(/Shenzhou/)).crew === 3);
check('yörünge biçimi: yer tutucular atılır, kısaltma ve Dünya dışı gök cismi; Türkçe adlar; tipik değerler iki dilde aynı sınıflar için',
  LD.orbitOf({ name: 'Unknown', abbrev: 'N/A' }) === null && LD.orbitOf(null) === null && JSON.stringify(LD.orbitOf({ name: 'Low Earth Orbit', abbrev: 'LEO', celestial_body: { name: 'Earth' } })) === '{"name":"Low Earth Orbit","abbrev":"LEO","body":null}'
  && LD.orbitOf({ name: 'Lunar Orbit', abbrev: 'LO', celestial_body: { name: 'Moon' } }).body === 'Moon' && I.ll2tr('tr', 'orbit', 'SSO', 'Sun-Synchronous Orbit') === 'Güneş eşzamanlı yörünge'
  && I.ll2tr('en', 'orbit', 'SSO', 'Sun-Synchronous Orbit') === 'Sun-Synchronous Orbit' && I.ll2tr('tr', 'orbit', 'XYZ', 'Odd Orbit') === 'Odd Orbit'
  && Object.keys(en.launch.orbitTypical).join() === Object.keys(tr.launch.orbitTypical).join() && LD.minInclination(-28.5) === 28.5 && LD.minInclination(null) === null);
check('ISO süre: gün/saat/dakika/saniye, eksi işaret, kesirli saniye; tanınmayan null',
  LD.isoDur('P47DT5H13M16S') === 4079596 && LD.isoDur('-PT38M') === -2280 && LD.isoDur('PT1H2M3.5S') === 3723.5 && LD.isoDur('P') === null && LD.isoDur('38 min') === null && LD.isoDur(null) === null);
const ld_evil = { ...ld_fx(/Cygnus/), info_urls: [{ url: 'javascript:alert(1)' }, { url: 'data:text/html,x' }, { url: '//evil.example' }, { url: 'ftp://x.example/a' }, { url: 'https://user:pw@x.example/' }, { url: 'http://ok.example/p' }, { url: ' https://ok.example/q ' }],
  vid_urls: [{ url: 'vbscript:x' }], flightclub_url: 'javascript:x', pad: { ...ld_fx(/Cygnus/).pad, map_url: 'data:x', wiki_url: 'https://en.wikipedia.org/wiki/X' }, mission: { ...ld_fx(/Cygnus/).mission, info_urls: [], vid_urls: [] } };
const ld_ev = LD.mapLaunchDetail(ld_evil);
check('bağlantılar: yalnız http(s) ve geçerli ana makine; javascript:, data:, "//", ftp:, kullanıcı adı taşıyan adres atılır',
  ld_ev.links.info.map((x) => x.url).join() === 'http://ok.example/p,https://ok.example/q' && ld_ev.links.vid.length === 0 && ld_ev.links.flightclub === null && ld_ev.pad.map === null && ld_ev.pad.wiki === 'https://en.wikipedia.org/wiki/X'
  && Lc.safeUrl('JAVASCRIPT:alert(1)') === null && Lc.safeUrl('https://') === null && Lc.safeUrl(42) === null);
const ld_GP = JSON.parse(rd('./fixtures/gp_firlatma.json')), ld_yo = LD.launchObjects(ld_GP, '2026-267');
check('fırlatmadan sonra (CelesTrak GP): Yaogan 49 01 → 3 nesne (A, B, C), yerberi/yeröte ~490–500 km, i ≈ 35°; yanlış tanıtıcıda boş',
  ld_yo.length === 3 && ld_yo.map((o) => o.cospar).join() === '2026-267A,2026-267B,2026-267C' && ld_yo.every((o) => o.perigee > 480 && o.apogee < 510 && Math.abs(o.i - 35) < 0.1 && o.regime === 'LEO')
  && LD.launchObjects(ld_GP, '2026-26').length === 0 && LD.launchObjects(ld_GP, 'x').length === 0 && LD.launchObjects(null, '2026-267').length === 0 && LD.launchObjects(ld_GP, '2026-266').length === 1);
const ld_RKD = JSON.parse(rd('../../site/data/rockets.json')), ld_f9 = ld_RKD.vehicles.find((v) => v.name === 'Falcon 9'), ld_anyTag = ld_f9.launches[ld_f9.launches.length - 1].tag;
check('GCAT: tanıtıcıyla kayıt bulunur; aracın son uçuşları yeniden eskiye, en çok n', LD.gcatByTag(ld_RKD.vehicles, ld_anyTag).vehicle === 'Falcon 9' && LD.gcatByTag(ld_RKD.vehicles, null) === null && LD.gcatByTag(ld_RKD.vehicles, '1900-001') === null
  && LD.recentFlights(ld_f9, 6).length === 6 && LD.recentFlights(ld_f9, 6)[0].date >= LD.recentFlights(ld_f9, 6)[5].date && LD.recentFlights(null).length === 0);
// tek fırlatma: listede varsa ek istek yok; yoksa tek kayıt ucu; geçersiz kimlik kaynağa sorulmaz
const ld_calls = []; const ld_multi = (map) => async (url) => { ld_calls.push(url); const r = map(url); if (r instanceof Error) throw r; return r; };
const ld_listRes = okRes({ results: ld_FX.slice(0, 5) });
const ld_inList = await Lc.getLaunch(ld_FX[0].id, { fetchImpl: ld_multi(() => ld_listRes), atBuild: false });
const ld_n1 = ld_calls.length; ld_calls.length = 0;
const ld_single = await Lc.getLaunch(ld_FX[5].id, { fetchImpl: ld_multi((u) => (/upcoming/.test(u) ? ld_listRes : okRes(ld_FX[5]))), atBuild: false });
const ld_singleUrl = ld_calls[1]; ld_calls.length = 0;
const ld_gone = await Lc.getLaunch('00000000-0000-4000-8000-000000000000', { fetchImpl: ld_multi((u) => (/upcoming/.test(u) ? ld_listRes : { ok: false, status: 404 })), atBuild: false });
const ld_limited = await Lc.getLaunch('00000000-0000-4000-8000-000000000000', { fetchImpl: ld_multi((u) => (/upcoming/.test(u) ? ld_listRes : { ok: false, status: 429 })), atBuild: false });
ld_calls.length = 0; const ld_badId = await Lc.getLaunch('../../agencies', { fetchImpl: ld_multi(() => ld_listRes), atBuild: false });
check('tek fırlatma: listede → liste isteği (1 istek); listede yok → tek kayıt ucu (mode=detailed); 404 → bulunamadı; 429 → hata (eski sayfa kalır); geçersiz kimlik → istek yok',
  ld_inList.from === 'list' && ld_n1 === 1 && ld_single.from === 'single' && ld_singleUrl === Lc.LL2_LAUNCH(ld_FX[5].id) && /mode=detailed/.test(ld_singleUrl) && ld_gone.notFound === true && /429/.test(ld_limited.error)
  && ld_badId.notFound === true && ld_calls.length === 0 && Lc.isLaunchId(ld_FX[0].id) && !Lc.isLaunchId(ld_FX[0].id.toUpperCase() + 'x'));
check('ayrıntı sayfası: /launches/[id] ISR (30 dk), liste ve ana sayfadan bağlantı; dış bağlantılar noopener, görsel yok; GP kopyası sunucuda',
  /revalidate = 1800/.test(rd('../../site/app/[lang]/launches/[id]/page.jsx')) && /getLaunch/.test(rd('../../site/app/[lang]/launches/[id]/page.jsx'))
  && /launches\/\$\{l\.id\}/.test(rd('../../site/components/LaunchBrowser.jsx')) && /launches\/\$\{launch\.id\}/.test(rd('../../site/components/NextLaunch.jsx'))
  && ['LaunchDetail', 'launchSections'].every((f) => { const x = rd(`../../site/components/${f}.jsx`); return /rel="noopener noreferrer"/.test(x) && !/<img|dangerouslySetInnerHTML/.test(x); }) && /node:https/.test(rd('../../site/lib/launch-objects.js')));

// 5) sayfa dosyaları ve sabitler
const pages = ['app/[lang]/page.jsx', 'app/[lang]/asteroids/page.jsx', 'app/[lang]/asteroids/[id]/page.jsx', 'app/[lang]/launches/page.jsx', 'app/[lang]/sources/page.jsx'];
check('sayfalar: ana sayfa, dizin, cisim, fırlatmalar, kaynaklar', pages.every((p) => fs.existsSync(new URL(`../../site/${p}`, import.meta.url))));
const C = await import('../../site/lib/config.js'), A = await import('../../site/lib/asteroids-match.js');
check('sabitler: diller en/tr, varsayılan en; kök /en’e yönlenir', C.LANGS.join() === 'en,tr' && C.DEFAULT_LANG === 'en' && /destination: '\/en'/.test(rd('../../site/next.config.mjs')) && !!A);
check('LS19 bağlantısı: saptırma deneyi hedef parametresiyle (labtext.js LINK_KEYS)', /exp=saptirma&hedef=\$\{encodeURIComponent\(o\.des\)\}/.test(rd('../../site/lib/asteroids.js')) && /'hedef'/.test(rd('../js/labtext.js')));

// 5b) güvenilir veri: JPL SBDB belirsizlikleri ve çözüm künyesi, CAD yakın geçişleri, Sentry çarpma riski; doğrulama ve değişiklik raporu
const J = await import('../../site/lib/jpl.js');
check('veri: her cismin 1σ belirsizlikleri ve yörünge çözümü künyesi (çözüm no, tarih, gözlem sayısı, aralık)', O.every((o) => ['a', 'e', 'i', 'om', 'w', 'ma', 'q', 'ad', 'per'].every((k) => o.sigma[k] > 0)
  && o.solution.id && /^\d{4}-\d\d-\d\d$/.test(o.solution.date) && o.solution.nObs > 0 && /^\d{4}-\d\d-\d\d$/.test(o.solution.first) && /^\d{4}-\d\d-\d\d$/.test(o.solution.last) && o.solution.first <= o.solution.last));
check('veri: doğrulama her kayıtta temiz (q = a(1−e), Kepler dönemi, 3σ aralığı, sıralı geçişler, Sentry özeti)', O.every((o) => J.checkObject(o).length === 0), O.flatMap(J.checkObject).slice(0, 3).join('; '));
check('veri: her NEO için Sentry durumu (listede / çıkarılmış / yok); NEO olmayanlarda sorgu yok', O.every((o) => (o.neo ? ['listed', 'removed', 'none'].includes(o.sentry && o.sentry.status) : o.sentry === null))
  && data.cad.maxAu === 0.2 && data.cad.range.join() === '1900-01-01,2200-01-01' && Object.keys(data.apis).length === 3);
const bennu = by('bennu'), apo = by('apophis');
check('veri: Bennu Sentry listesinde (olasılık 0–1, olası çarpma > 0); Apophis listeden çıkarılmış (tarihli); Apophis 2029 geçişi 0,00026 au',
  bennu.sentry.status === 'listed' && bennu.sentry.ip > 0 && bennu.sentry.ip < 0.01 && bennu.sentry.nImp > 0 && apo.sentry.status === 'removed' && /^\d{4}-\d\d-\d\d$/.test(apo.sentry.removed)
  && apo.approaches.some((c) => c.date.startsWith('2029-04-13') && Math.abs(c.dist - 0.000254) < 2e-6));
// örnek yanıtlar (JPL belgelerindeki biçim)
const sb = { object: { des: '101955', fullname: '101955 Bennu (1999 RQ36)', prefix: null, neo: true, pha: true, orbit_class: { code: 'APO', name: 'Apollo' } },
  orbit: { epoch: '2455197.5', moid: '.00322', condition_code: '0', data_arc: '7693', orbit_id: '118', soln_date: '2021-01-07 08:23:10', producer: 'Farnocchia', n_obs_used: 554, n_del_obs_used: 58, n_dop_obs_used: 7, first_obs: '1999-09-11', last_obs: '2020-10-03', rms: '.29',
    elements: [['e', '.2037', '6.97E-11'], ['a', '1.1264', '1.97E-10'], ['q', '.89679', '2.3E-10'], ['i', '6.0349', '6.9E-9'], ['om', '2.0609', '5.6E-7'], ['w', '66.223', '6.4E-7'], ['ma', '101.70', '4.3E-8'], ['tp', '2455439.1', '1E-6'], ['per', '436.65', '1.1E-7'], ['n', '.8244', '2E-10'], ['ad', '1.3560', '2.4E-10']].map(([name, value, sigma]) => ({ name, value, sigma })) },
  phys_par: [{ name: 'H', value: '20.21' }, { name: 'diameter', value: '.484' }] };
const ms = J.mapSbdb(sb);
check('SBDB eşleme: değer ve 1σ ayrı; çözüm künyesi; ad', ms.elements.a === 1.1264 && ms.sigma.a === 1.97e-10 && ms.solution.id === '118' && ms.solution.date === '2021-01-07' && ms.solution.nDel === 58 && ms.name === 'Bennu' && ms.phys.diameter === 0.484);
const cad = J.mapCad({ fields: ['des', 'orbit_id', 'jd', 'cd', 'dist', 'dist_min', 'dist_max', 'v_rel', 'v_inf', 't_sigma_f', 'h'],
  data: [['99942', '206', '2462240.407', '2029-Apr-13 21:46', '0.000254', '0.0002540', '0.0002541', '7.42', '5.84', '< 00:01', '19.7'], ['x', '1', '2419302.38', '1911-Sep-22 21:18', '0.0141', '0.01409', '0.0142', '6.3', '6.3', '2_09:08', '20']] });
check('CAD eşleme: TDB tarihi ISO, 3σ aralığı, zaman sırası', cad.length === 2 && cad[0].date === '1911-09-22T21:18' && cad[1].date === '2029-04-13T21:46' && cad[1].distMin === 0.000254 && cad[0].tSigma === '2_09:08' && J.mapCad({ count: 0 }).length === 0);
const sl = J.mapSentry({ summary: { ip: '5.7e-4', ps_cum: '-1.40', ps_max: '-1.58', ts_max: null, n_imp: 157, cdate: '2021-07-14 11:24:00', method: 'MC' }, data: [{ date: '2178-09-24.48' }, { date: '2290-09-25' }] });
check('Sentry eşleme: listede (özet, yıl aralığı), çıkarılmış (tarih), bulunamadı (yok), tanınmayan yanıt (null)', sl.status === 'listed' && sl.ip === 5.7e-4 && sl.tsMax === null && sl.years.join() === '2178,2290' && sl.computed === '2021-07-14'
  && J.mapSentry({ error: 'specified object removed', removed: '2021-02-21 08:22:28' }).removed === '2021-02-21' && J.mapSentry({ error: 'specified object not found' }).status === 'none' && J.mapSentry({ error: 'server busy' }) === null);
const bad = { ...bennu, id: 'x', elements: { ...bennu.elements, q: bennu.elements.q * 1.01 }, approaches: [{ ...bennu.approaches[0], distMin: bennu.approaches[0].dist * 2 }], sentry: null };
check('doğrulama: tutarsız q, 3σ dışı uzaklık ve eksik Sentry durumu yakalanır', ((e) => e.some((x) => /q ≠/.test(x)) && e.some((x) => /3σ/.test(x)) && e.some((x) => /Sentry/.test(x)))(J.checkObject(bad)));
const nxt = (f) => ({ objects: O.map((o) => (o.id === 'bennu' ? f(structuredClone(o)) : o)) });
const c1 = J.compare(data, nxt((o) => { o.solution.id = '119'; o.sentry = { status: 'removed', removed: '2027-01-01' }; return o; }));
const c2 = J.compare(data, nxt((o) => { o.elements.a *= 1.000001; return o; })), c3 = J.compare(data, { objects: O.slice(1) });
check('değişiklik raporu: yeni çözüm ve Sentry durum değişimi yazılır; aynı çözümde element kayması ve cisim kaybı yazmayı durdurur',
  c1.stop.length === 0 && c1.notes.some((x) => /119/.test(x)) && c1.notes.some((x) => /Sentry durumu listed → removed/.test(x)) && c2.stop.length === 1 && c3.stop.some((x) => /azaldı/.test(x)) && J.compare(data, data).notes.length === 0);
const sp = J.splitApproaches(apo.approaches, data.retrieved);
check('yakın geçişler: verinin alındığı güne göre geçmiş / sıradaki', sp.past.every((c) => c.date < data.retrieved) && sp.next.every((c) => c.date >= data.retrieved) && sp.past.length + sp.next.length === apo.approaches.length);
check('biçim: bilimsel gösterim ve CAD zaman belirsizliği', I.sci('tr', 1.9673e-10) === '2,0 × 10⁻¹⁰' && I.sci('en', 0.0123) === '0.012' && I.tSigma('en', '< 00:01') === '< 1 min' && I.tSigma('tr', '2_09:08') === '2 gün 9 sa 8 dk' && I.tSigma('en', '13:02') === '13 h 2 min');
// fırlatma tarihinin kesinliği
const P = (n) => Lc.precisionOf(n);
check('fırlatma kesinliği: dakika/saniye kesin; saat; ay; çeyrek; yarıyıl; yıl; bilinmeyen güne yuvarlanır', P('Minute').kind === 'exact' && P('Second').kind === 'exact' && P(null).kind === 'exact' && P('Hour').kind === 'hour'
  && P('Month').kind === 'month' && P('Quarter 4').part === 4 && P('Half 1').kind === 'half' && P('Fiscal Year').kind === 'year' && P('Morning/Afternoon').kind === 'day' && P('Sometime').kind === 'day');
check('fırlatma tarihi kaynağın kesinliğinde yazılır (ay → "December 2026", çeyrek → "Q4 2026"; saat → "~13:00")', I.netLabel('en', '2026-12-31T00:00:00Z', P('Month')) === 'December 2026' && I.netLabel('tr', '2026-12-31T00:00:00Z', P('Month')) === 'Aralık 2026'
  && I.netLabel('en', '2026-12-31T00:00:00Z', P('Quarter 4')) === 'Q4 2026' && I.netLabel('en', '2026-11-27T13:00:00Z', P('Hour')) === '27 Nov 2026, ~13:00 UTC' && I.netLabel('en', '2026-11-27T00:05:00Z', P('Minute')) === '27 Nov 2026, 00:05 UTC');
const LP = [{ net: '2026-11-30T00:00:00Z', status: { abbrev: 'TBD' }, precision: P('Month') }, { net: '2026-12-01T01:45:00Z', status: { abbrev: 'Go' }, precision: P('Hour') }];
check('sıradaki fırlatma: tarihi yalnız ay düzeyinde bilinen atlanır (geri sayım yalnız saati bilinene)', Lc.nextLaunch(LP, now) === LP[1] && Lc.mapLaunch({ ...raw, net_precision: { name: 'Month' } }).precision.kind === 'month');

// 5c) uydular: CelesTrak GP + GCAT; türetilmiş yörünge, doğrulama, model paketi
const Sa = await import('../../site/lib/sat.js'), SD = JSON.parse(rd('../../site/data/satellites.json')), SO = SD.objects;
const ufiles = man.paketler.uydu.dosyalar;
check('uydu verisi: ≥ 30 uydu, NORAD tekil, her kayıt doğrulamadan geçer (GP elementleri, yerberi > 80 km, epok < 30 gün, GCAT, model)',
  SO.length >= 30 && new Set(SO.map((o) => o.id)).size === SO.length && SO.every((o) => Sa.checkSat(o, SD.retrieved).length === 0), SO.flatMap((o) => Sa.checkSat(o, SD.retrieved)).slice(0, 3).join('; '));
check('uydu verisi: her model "uydu" sürüm paketinde; temsilî ticari GEO modeli kullanılmaz; kaynak ve sürüm bilgisi yazılı', SO.every((o) => ufiles[`web/models/sats/${o.model.key}.glb.gz`]) && !SO.some((o) => o.model.key === 'ssl1300')
  && /CelesTrak/.test(SD.gp.source) && /GCAT/.test(SD.gcat.source) && /CC BY 4\.0/.test(SD.gcat.source));
const iss = SO.find((o) => o.id === '25544');
check('ISS: alçak yörünge, 51,6°, 380–450 km, ~92–94 dk; GCAT kaydının yalnız Zarya olduğu sayfada yazılı', iss && iss.derived.regime === 'LEO' && Math.abs(iss.elements.i - 51.6) < 0.2 && iss.derived.perigee > 380 && iss.derived.apogee < 450
  && iss.derived.period > 91 && iss.derived.period < 95 && iss.gcat.name === 'Zarya' && /Zarya/.test(iss.note.en) && /Zarya/.test(iss.note.tr));
const gpS = Sa.mapGp({ OBJECT_NAME: 'TEST', OBJECT_ID: '2017-073A', NORAD_CAT_ID: 43013, EPOCH: '2026-11-26T04:04:59.467872', MEAN_MOTION: 14.19552, ECCENTRICITY: 0.0001, INCLINATION: 98.72, RA_OF_ASC_NODE: 1, ARG_OF_PERICENTER: 2, MEAN_ANOMALY: 3, BSTAR: 1e-5 });
const geo = Sa.mapGp({ OBJECT_NAME: 'G', OBJECT_ID: '2016-071A', NORAD_CAT_ID: 41866, EPOCH: '2026-11-26T00:00:00', MEAN_MOTION: 1.00271, ECCENTRICITY: 0.0002, INCLINATION: 0.05 });
check('GP türetme: yarı büyük eksen Kepler yasasıyla; 98,7° ve ~824 km Güneş eşzamanlı (J2 düğüm kayması ≈ +0,986 °/gün); 1 tur/yıldız günü GEO',
  Math.abs(gpS.derived.a - 7205) < 2 && gpS.derived.sso && Math.abs(gpS.derived.nodal - 0.9856) < 0.05 && gpS.derived.regime === 'LEO' && geo.derived.regime === 'GEO' && Math.abs(geo.derived.apogee - 35786) < 40
  && gpS.epoch === '2026-11-26T04:04:59.467Z');
check('yörünge bölgesi: HEO (e ≥ 0,25), MEO, yüksek', Sa.regimeOf(1000, 70000, 0.8, 2000) === 'HEO' && Sa.regimeOf(20000, 20300, 0.005, 718) === 'MEO' && Sa.regimeOf(40000, 41000, 0.01, 1700) === 'HIGH');
check('GCAT tarihi ve TSV: saatli, saatsiz, belirsiz (?); başlık ve yorum satırları', Sa.gcatDate('1990 Apr 24 1233:52').iso === '1990-04-24' && Sa.gcatDate('1990 Apr 24 1233:52').time === '12:33' && Sa.gcatDate('2017 Nov 18').time === null
  && Sa.gcatDate('1998 Nov 20 0649?').uncertain && Sa.gcatDate('-') === null && Sa.parseTsv('#A\tB\n# yorum\n1\t x \n').length === 1 && Sa.parseTsv('#A\tB\n1\t x \n')[0].B === 'x');
const tbl = { launches: new Map([['2017-073', { Launch_Date: '2017 Nov 18 0947:36', LV_Type: 'Delta 7920-10C', Flight: 'D378', Launch_Site: 'V', Launch_Pad: 'SLC2W' }]]),
  orgs: new Map([['GSFC', { Name: 'NASA Goddard Space Flight Center', ShortName: 'GSFC' }], ['NOAA', { Name: 'National Oceanic and Atmospheric Administration', ShortName: 'NOAA' }]]), sites: new Map([['V', { Name: 'Vandenberg AFB, California', ShortName: 'Vandenberg' }]]) };
const gc = Sa.mapGcat({ JCAT: 'S43013', Satcat: '43013', Launch_Tag: '2017-073', Name: 'NOAA-20', Owner: 'GSFC/NOAA', Manufacturer: 'BALL', Mass: '   2200 ', DryMass: '-', Length: '  3.6 ' }, tbl);
check('GCAT eşleme: kurum adları (kısa ve tam), bilinmeyen kod olduğu gibi, "-" boş; fırlatma tablosundan araç ve yer', gc.owner.join() === 'NASA Goddard Space Flight Center,National Oceanic and Atmospheric Administration' && gc.ownerShort.join('/') === 'GSFC/NOAA'
  && gc.manufacturer.join() === 'BALL' && gc.mass === 2200 && gc.dryMass === null && gc.length === 3.6 && gc.launch.vehicle === 'Delta 7920-10C' && gc.launch.siteShort === 'Vandenberg' && gc.launch.date.time === '09:47');
const lost = Sa.compareSats(SD, { objects: SO.slice(0, Math.floor(SO.length * 0.6)) }), moved = Sa.compareSats(SD, { objects: SO.map((o) => (o.id === '25544' ? { ...o, derived: { ...o.derived, perigee: o.derived.perigee + 40 } } : o)) });
check('uydu karşılaştırma: toplu kayıp yazmayı durdurur; büyük yükseklik değişimi (manevra) rapora yazılır', lost.stop.length === 1 && moved.stop.length === 0 && moved.notes.some((x) => /yükseklik/.test(x)));
check('uydu sayfaları ve site haritası; haftalık iş akışı uyduları da yeniler', fs.existsSync(new URL('../../site/app/[lang]/satellites/[id]/page.jsx', import.meta.url)) && /SATS\.map/.test(rd('../../site/app/sitemap.js'))
  && /uydular\.mjs/.test(rd('../../.github/workflows/site-veri.yml')) && /satellites\.json/.test(rd('../../.github/workflows/site-veri.yml')) && /'uydu'/.test(rd('../../site/scripts/modeller.mjs')));

// 5d) değişken şemaları: her satır etiketi düğme; şema ve açıklama iki dilde
const VZsrc = rd('../../site/components/viz.jsx'), VTsrc = rd('../../site/components/VarTip.jsx');
const kinds = ['a', 'e', 'i', 'om', 'w', 'ma', 'q', 'Q', 'per', 'moid', 'H', 'D', 'rot', 'alb', 'U', 'arc', 'ip', 'ps', 'ts', 'sa', 'hp', 'ha', 'sper', 'n', 'bstar', 'nodal', 'mass', 'dims', 'net'];
check('şemalar: her değişkenin iki dilde açıklaması var', kinds.every((k) => en.viz[k] && tr.viz[k]) && en.viz.net('month') !== tr.viz.net('month') && /Earth’s centre/.test(en.viz.e('earth')));
check('şemalar: SVG aria-hidden, kutunun içinde (overflow hidden), anlamı açıklama taşır (aria-describedby); Esc kapatır, odak döner; tek açık',
  /aria-hidden="true"/.test(VZsrc) && /overflow="hidden"/.test(VZsrc) && /aria-describedby/.test(VTsrc) && /Escape/.test(VTsrc) && /focus\(\)/.test(VTsrc) && /closeOther/.test(VTsrc) && !/\bref=/.test(rd('../../site/app/[lang]/satellites/[id]/page.jsx')));
check('şemalar: asteroit, uydu ve fırlatma sayfalarına bağlı', /withViz\(orbitRows\(lang, o\), vz\)/.test(rd('../../site/components/AsteroidRecord.jsx')) && /withViz\(derived, vz\)/.test(rd('../../site/app/[lang]/satellites/[id]/page.jsx'))
  && /<Window kind=/.test(rd('../../site/components/NextLaunch.jsx')) && /prefers-reduced-motion[\s\S]*vt__pop\[data-open\] \{ animation: none; \}/.test(rd('../../site/app/globals.css')));

// 5e) süzgeçler ve site araması
const Se = await import('../../site/lib/search.js');
check('arama: Türkçe/İngilizce harf ve aksan duyarsız; boşluk, tire, parantez yok sayılır', Se.norm('İTOKAWA') === 'itokawa' && Se.norm('Güneş eşzamanlı') === 'guneseszamanli' && Se.norm('1998 KY26') === Se.norm('1998ky26') && Se.norm('(2008 EV5)') === '2008ev5' && Se.norm('Sentinel-6') === 'sentinel6');
const rk = Se.rank([{ n: 'Ryugu' }, { n: 'Bennu' }, { n: 'Didymos' }, { n: 'Ultima' }], 'u', (o) => [o.n]).map((o) => o.n);
check('arama: başlayan önce, sonra içeren; eşleşmeyen yok; boş sorgu tüm liste', rk.join() === 'Ultima,Ryugu,Bennu' && Se.rank([1, 2], '', () => ['x']).length === 2);
const srt = Se.sortBy([{ v: 3 }, { v: null }, { v: 1 }, { v: 2 }], (o) => o.v, 'desc').map((o) => o.v);
check('sıralama: azalan/artan; değeri olmayan her yönde sonda', srt.join() === '3,2,1,' && Se.sortBy([{ v: 'b' }, { v: 'a' }], (o) => o.v).map((o) => o.v).join() === 'a,b');
const D0 = { q: '', cls: '', neo: false, sort: 'num', dir: 'asc' };
check('süzgeç durumu adreste: yalnız varsayılandan farklılar yazılır, geri okunur', Se.writeParams({ ...D0, cls: 'APO', neo: true }, D0) === '?cls=APO&neo=1' && Se.writeParams(D0, D0) === ''
  && JSON.stringify(Se.readParams('?cls=APO&neo=1&x=9', D0)) === JSON.stringify({ ...D0, cls: 'APO', neo: true }));
check('süzgeç ve arama metinleri iki dilde; sayfalar ve /search.json bağlı', !!en.flt.ph.lch && !!tr.flt.ph.lch && en.search.launches('x') !== tr.search.launches('x')
  && /CatalogBrowser/.test(rd('../../site/app/[lang]/asteroids/page.jsx')) && /SatCatalogBrowser/.test(rd('../../site/app/[lang]/satellites/page.jsx')) && /LaunchBrowser/.test(rd('../../site/app/[lang]/launches/page.jsx'))
  && /SiteSearch/.test(rd('../../site/components/Masthead.jsx')) && /force-static/.test(rd('../../site/app/search.json/route.js')));

// 5f) roketler: GCAT ölçüleri, kademeler, fırlatma kaydı; LL2 adı eşleme; ölçülerden 3B yerleşim
const RD = JSON.parse(rd('../../site/data/rockets.json')), RV = RD.vehicles, RM = await import('../../site/lib/rockets-match.js'), R3 = await import('../../site/lib/rocket3d.js');
const f9 = RV.find((v) => v.name === 'Falcon 9'), fh = RV.find((v) => v.name === 'Falcon Heavy'), cz6a = RV.find((v) => v.name === 'Chang Zheng 6A');
check('roket verisi: ≥ 60 araç, adresler tekil; her birinin boyu, çapı, kademesi ve en az bir yörünge fırlatması var; kaynak CC BY 4.0', RV.length >= 60 && new Set(RV.map((v) => v.slug)).size === RV.length
  && RV.every((v) => v.spec.length > 0 && v.spec.diameter > 0 && v.spec.stages.some((x) => /^[1-9]$/.test(x.no)) && v.stats.total === v.launches.length && v.stats.total > 0) && /CC BY 4\.0/.test(RD.source));
check('roket kaydı: başarılı + başarısız ≤ toplam; tarihler sıralı; Falcon 9 ≥ 400 fırlatma, ilk 2010', RV.every((v) => v.stats.success + v.stats.failure <= v.stats.total && v.launches.every((l, k, a) => !k || a[k - 1].date <= l.date))
  && f9.stats.total >= 400 && f9.stats.first.startsWith('2010') && f9.slug === 'falcon9');
const names = RV.map((v) => v.name);
check('LL2 adı → GCAT: Long March → Chang Zheng, Kinetica → Lijian, Ceres → Gushenxing, blok eki atılır; tanınmayan null', RM.matchRocket('Long March 6A', names) === 'Chang Zheng 6A' && RM.matchRocket('Kinetica 1', names) === 'Lijian-1'
  && RM.matchRocket('Falcon 9 Block 5', names) === 'Falcon 9' && RM.matchRocket('Vega-C', names) === 'Vega C' && RM.matchRocket('Soyuz 2.1b', names) === 'Soyuz-2-1B' && RM.matchRocket('Ceres-1', names) === 'Gushenxing 1' && RM.matchRocket('Mir', names) === null);
const lf9 = R3.rocketLayout(f9.spec), lfh = R3.rocketLayout(fh.spec), lcz = R3.rocketLayout(cz6a.spec);
check('3B yerleşim: kademeler istiflenir, toplam boy aracın boyuna yakın; Falcon Heavy 2, Chang Zheng 6A 4 yan itici; kaporta en üstte', Math.abs(lf9.height - f9.spec.length) / f9.spec.length < 0.1
  && lfh.boosters.length === 2 && lcz.boosters.length === 4 && lf9.segs[lf9.segs.length - 1].kind === 'fairing' && lf9.segs.filter((x) => x.kind === 'stage').length === 2 && lf9.boosters.length === 0);
// 5f2) roket kademe ayrıntısı: GCAT motor/kademe kaydı, elle derlenmiş kaynaklı bilgi (data/rocket-detail.json), ayrık görünüm ve kesit yerleşimi
const RDet = JSON.parse(rd('../../site/data/rocket-detail.json')), RDl = await import('../../site/lib/rocket-detail.js');
const dig = (v) => v.spec.stages.filter((x) => /^[0-9]$/.test(x.no)), allSt = RV.flatMap(dig);
check('GCAT kademe kaydı: kademelerin ≥ %95’inde motor ve itki maddesi; Isp 150–480 s, kuru kütle < dolu kütle, itki > 0', allSt.filter((s) => s.eng && (s.eng.fuel || s.eng.ox)).length >= allSt.length * 0.95
  && allSt.every((s) => !s.eng || ((s.eng.isp == null || (s.eng.isp >= 150 && s.eng.isp <= 480)) && (s.eng.thrust == null || s.eng.thrust > 0) && s.eng.chambers >= 1))
  && allSt.every((s) => s.dry == null || s.mass == null || s.dry < s.mass * 1000) && allSt.every((s) => !s.q || s.q.every((k) => typeof k === 'string')));
const UNITS = { kN: [0.01, 100000], t: [0.01, 5000], kg: [1, 1e6], m: [0.1, 150], s: [1, 1000], tf: [1, 2000] };
const entries = RDet.entries, srcOk = (ids) => Array.isArray(ids) && ids.length > 0 && ids.every((k) => RDet.sources[k]);
check('elle derlenen ayrıntı: her kaynak https bağlantılı ve yayımcılı; alınma tarihi ISO; her kayıt var olan bir aracın var olan kademesine', /^\d{4}-\d\d-\d\d$/.test(RDet.retrieved)
  && Object.values(RDet.sources).every((s) => /^https:\/\//.test(s.u) && s.by && s.t)
  && entries.every((e) => e.slugs.length && e.slugs.every((sl) => { const v = RV.find((x) => x.slug === sl); return v && dig(v).some((s) => s.no === e.stage); })));
check('elle derlenen ayrıntı: her bilgi, değer, parça, tank düzeni ve motor dizilişi kaynaklı; metinler iki dilde; birimler ve büyüklükler makul', entries.every((e) =>
  (e.facts || []).every((f) => srcOk(f.src) && f.en && f.tr && f.part) && (e.values || []).every((v) => RDet.sources[v.src] && UNITS[v.u] && v.v >= UNITS[v.u][0] && v.v <= UNITS[v.u][1] && en.rk.x.rows[v.k === 'thrust' ? 'thrustAny' : v.k] && ['engine', 'stage', 'booster'].includes(v.per))
  && (e.parts || []).every((p) => srcOk(p.src) && en.rk.x.part[p.id]) && (!e.tanks || (srcOk(e.tanks.src) && ['common', 'separate'].includes(e.tanks.kind))) && (!e.feed || srcOk(e.feed.src)) && (!e.rings || srcOk(e.rings.src))));
let stOk = true, ringOk = true, inOk = true, cnt = { stages: 0, cur: 0 };
for (const v of RV) {
  const S = RDl.stageList(v, RDet), L = R3.rocketLayout(v.spec);
  if (S.length !== dig(v).length || S.some((s, k) => s.neng !== (dig(v).find((x) => x.no === s.no).neng || 1))) stOk = false;
  for (const s of S) {
    cnt.stages++; if (s.curated) cnt.cur++;
    if (s.ringsDocumented && s.rings.reduce((a, b) => a + b, 0) !== s.bells) ringOk = false;
    const seg = R3.stageSeg(L, s.key), Rr = seg.d / 2, P = R3.stageInternals(s, seg);
    const eng = P.find((p) => p.id === 'engines' || p.id === 'nozzle');
    if (!eng || eng.items.length !== (s.cls === 'solid' ? 1 : s.rings.reduce((a, b) => a + b, 0))) inOk = false;
    for (const p of P) {
      if (!['tank', 'grain', 'pipe', 'dome'].includes(p.kind)) continue;
      const y0 = p.kind === 'dome' ? p.y + Math.min(0, p.h) : p.kind === 'tank' ? p.y0 - Math.max(0, p.dBot) : p.y0;
      const y1 = p.kind === 'dome' ? p.y + Math.max(0, p.h) : p.kind === 'tank' ? p.y1 + Math.max(0, p.dTop) : p.y1;
      const r = p.kind === 'pipe' ? Math.hypot(p.x, p.z) + p.r : p.r;
      if (y0 < -1e-6 || y1 > seg.l + 1e-6 || y1 < y0 || r > Rr * 1.0011) inOk = false;
    }
    for (const p of s.parts) if (!en.rk.x.part[p.id] || !tr.rk.x.part[p.id]) inOk = false;
    for (const p of s.prop) if (!p.key || !en.rk.x.prop[p.key]) inOk = false;
  }
}
check('kademe listesi: her araçta GCAT’taki kademe sayısı ve motor sayısı; kaynaklı motor dizilişi motor × oda sayısına eşit', stOk && ringOk, `${cnt.stages} kademe, ${cnt.cur} tanesinde elle derlenmiş ayrıntı`);
check('kesit yerleşimi (119 araç): tanklar, yakıt bloğu, ortak perde ve besleme hattı kademe gövdesinin içinde; çan sayısı motor × oda; her parça ve itki maddesi iki dilde adlı', inOk);
const sf9 = RDl.stageList(f9, RDet), P1 = R3.stageInternals(sf9[0], R3.stageSeg(lf9, '1')), byId = (id) => P1.find((p) => p.id === id);
check('Falcon 9 1. kademe (SpaceX kullanıcı kılavuzu): ortak kubbe, LOX üstte, LOX hattı ortadan, 8 + 1 motor, 4 ızgara kanat, 4 bacak; 2. kademe tank düzeni kaynaksız (şematik)',
  sf9[0].tanks.kind === 'common' && sf9[0].tanks.documented && byId('tank-ox').y0 > byId('tank-fuel').y0 && byId('feed').x === 0 && byId('bulkhead') && JSON.stringify(sf9[0].rings) === '[1,8]'
  && byId('gridfins').n === 4 && byId('legs').n === 4 && sf9[1].tanks.kind === 'generic' && !sf9[1].tanks.documented && sf9[0].sources.some((s) => s.id === 'spx-fug'));
const eo = R3.explodeOffsets(lcz, 1), e0 = R3.explodeOffsets(lcz, 0);
check('ayrık görünüm: parçalar alttan üste artan aralıkla açılır, yan iticiler dışa kayar; kapalıyken kayma yok; parça sırası kademe sırası', eo.pieces.every((p, k, a) => !k || p.dy > a[k - 1].dy) && eo.booster > 0 && eo.height > lcz.height
  && e0.pieces.every((p) => p.dy === 0) && e0.booster === 0 && R3.rocketPieces(lf9).map((p) => p.key).join() === '1,2,F');
const st0 = RDl.readStageState('?stage=1&view=inside&part=engines', sf9);
check('adres durumu: ?stage=1&view=inside&part=engines gidip gelir; olmayan kademe ya da parça yok sayılır', st0.sel === '1' && st0.view === 'inside' && st0.part === 'engines' && RDl.writeStageState(st0) === '?stage=1&view=inside&part=engines'
  && RDl.readStageState('?stage=9', sf9).sel === null && RDl.readStageState('?stage=2&view=inside&part=legs', sf9).part === null && RDl.readStageState('?stage=2', sf9).view === 'apart' && RDl.writeStageState({ sel: null, view: 'whole' }) === '');
const rkScript = rd('../../site/scripts/roketler.mjs'), rkPage = rd('../../site/app/[lang]/rockets/[slug]/page.jsx');
check('roket verisi yenilemesi motor tablosunu da alır, elle derlenen dosyaya dokunmaz; sayfa kademe gezginini ve kaynaklarını kullanır', /tables\/engines\.tsv/.test(rkScript) && !/rocket-detail\.json'/.test(rkScript.replace(/^\/\/.*$/gm, ''))
  && /<RocketExplorer/.test(rkPage) && /rocket-detail\.json/.test(rkPage) && !/rocket-detail/.test(rd('../../.github/workflows/site-veri.yml')));
{
  const { motorKurum } = await import('../../site/lib/motor.js'), ms = RV.flatMap((v) => v.spec.stages.filter((s) => s.engine && s.eng).map((s) => [s.engine, s.eng.mk])), mk = ms.map(([a, b]) => motorKurum(a, b)), CO = rd('../../site/data/sirketler.json');
  const of = (a) => { const r = ms.find((x) => x[0] === a); return r && motorKurum(...r); };
  check(`motor kurumları: kademelerin ≥ %85'inde (${mk.filter(Boolean).length}/${ms.length}); şirket sayfası var, ayrı kaynak https; kuşkulu ve yalnız ülke yazan kod gösterilmez; betik kodu yazar`,
    mk.filter(Boolean).length >= ms.length * 0.85 && mk.filter(Boolean).every((k) => k.ad.en && k.ad.tr && (!k.co || CO.includes(`"slug": "${k.co}"`)) && (!k.src || /^https:/.test(k.src[1])))
    && of('Merlin 1D-5').ad.en === 'SpaceX' && /Liquid/.test(of('YF-100').ad.en) && of('YF-100').src && !/^Nissan/.test(of('H3 SRB-3').ad.en) && of('11D458').src && !ms.some((x) => /^Merlin 1C/.test(x[0])) && of('CZ-11-1') === null && motorKurum('X', 'KPA') === null && /o\.mk = mk/.test(rkScript));
}
// 5g) tarihçe: keşif, gözlem, yakın geçiş, Sentry, görev olayları; tarih sırası; gelecek işaretli
const Hs = await import('../../site/lib/history.js'), EVJ = JSON.parse(rd('../../site/data/events.json')), MJ = JSON.parse(rd('../../site/data/missions.json'));
const hb = Hs.asteroidEvents(bennu, 'en', data.retrieved, MJ), hs = Hs.satEvents(SO.find((o) => o.id === '20580'), 'tr', SD.retrieved, EVJ);
check('tarihçe (Bennu): LINEAR keşfi, OSIRIS-REx olayları (fırlatma ve dört olay), Sentry; sıralı; gelecekteki yakın geçişler işaretli', hb.some((e) => e.kind === 'disc' && /LINEAR/.test(e.text)) && hb.filter((e) => e.mission === 'OSIRIS-REx').length === 5 && hb.some((e) => e.kind === 'launch' && e.date === '2016-09-08')
  && hb.some((e) => e.kind === 'risk') && hb.every((e, k, a) => !k || a[k - 1].date <= e.date) && hb.filter((e) => e.future).every((e) => e.date > data.retrieved) && hb.some((e) => e.future));
check('tarihçe (Hubble): fırlatma (GCAT), açılış, beş bakım görevi, son element kümesi; iki dilde', hs.some((e) => e.kind === 'launch' && /Space Shuttle/.test(e.text)) && hs.filter((e) => e.kind === 'service').length === 5 && hs.some((e) => e.src === 'CelesTrak GP')
  && Hs.satEvents(SO.find((o) => o.id === '20580'), 'en', SD.retrieved, EVJ).some((e) => /servicing/.test(e.text)));
check('uydu görev olayları dosyası: her uydu kimliği veride var; tarih ISO; iki dilde metin; asteroit görevleri ayrı dosyada', !EVJ.asteroids && Object.keys(EVJ.satellites).every((k) => SO.some((o) => o.id === k))
  && Object.values(EVJ.satellites).flat().every((e) => /^\d{4}-\d\d-\d\d$/.test(e.date) && e.en && e.tr && e.mission));
// 5g2) asteroitlere giden uzay araçları (data/missions.json): hedef JPL gösterimiyle; şekil modelli ve katalog cisimleri aynı veriyi kullanır
const MS = await import('../../site/lib/missions.js'), TODAY = '2026-11-27';
check('görev verisi: kimlik tekil, künye tam, tarih ISO ve fırlatmadan sonra, iki dilde metin, rol bilinen, adres https', MS.checkMissions(MJ).length === 0 && MJ.missions.length >= 18);
check('görev verisi: önceki elle derlenmiş olayların hepsi taşındı (14 şekil modelli cisim)', ['gaspra', 'eros', 'itokawa', 'steins', 'lutetia', 'vesta', 'ceres', 'toutatis', 'ryugu', 'bennu', 'didymos', 'psyche', 'apophis', '1998ky26'].every((id) => MS.missionsFor(O.find((o) => o.id === id).des, MJ, TODAY).length));
const dy = MS.missionsFor('65803', MJ, TODAY), ap = MS.missionsFor('99942', MJ, TODAY), ida = MS.missionsFor('243', MJ, TODAY);
check('görev durumu: Didymos — DART tamamlandı, Hera sürüyor; Apophis planlanıyor; Ida (katalog cismi) Galileo, en yakın 2390 km', dy.map((v) => `${v.mission.id}:${v.status}`).join() === 'dart:done,hera:active'
  && ap.length === 1 && ap[0].status === 'planned' && ida.length === 1 && ida[0].mission.id === 'galileo' && ida[0].closest === 2390 && MS.missionsFor('433', MJ, TODAY)[0].first === '1998-12-23');
const vix = MS.visitIndex(MJ, TODAY);
check('ziyaret dizini: her cisim bir kez, adlı; en kapsamlı iş (Bennu örnek, Didymos çarpma); planlananlar sonda', vix.length === new Set(vix.map((v) => v.des)).size && vix.every((v) => v.name && v.role)
  && vix.find((v) => v.des === "101955").role === "sample" && vix.find((v) => v.des === "65803").role === "impact" && vix.findIndex((v) => v.status === "planned") > vix.map((v) => v.status).lastIndexOf("active"));
const hIda = Hs.asteroidEvents({ des: '243', approaches: [], solution: {} }, 'tr', TODAY, MJ);
check('katalog cismi tarihçesi: Ida için Galileo geçişi (Türkçe metin, görev adı)', hIda.length === 1 && hIda[0].mission === 'Galileo' && /Dactyl/.test(hIda[0].text) && hIda[0].kind === 'flyby');
check('keşif kaydı (SBDB): 33 cismin en az 30’unda tarih, yer ve keşfeden', O.filter((o) => o.discovery && /^\d{4}-\d\d-\d\d$/.test(o.discovery.date) && o.discovery.location && o.discovery.who).length >= 30);
check('roket ve tarihçe sayfaları bağlı; haftalık iş akışı roketleri de yeniler', fs.existsSync(new URL('../../site/app/[lang]/rockets/[slug]/page.jsx', import.meta.url)) && /<Timeline/.test(rd('../../site/components/AsteroidRecord.jsx'))
  && /<Timeline/.test(rd('../../site/app/[lang]/satellites/[id]/page.jsx')) && /roketler\.mjs/.test(rd('../../.github/workflows/site-veri.yml')) && /rocketForLL2/.test(rd('../../site/components/NextLaunch.jsx')) && !!en.rk && !!tr.hist);

// 5h) tüm asteroitler kataloğu (JPL canlı): sorgu yalnız beyaz listeden; adres dönüşümü; istekle üretilen sayfa
const SL = await import('../../site/lib/sbdb-live.js');
const lq = new URL(SL.listQuery({ group: 'pha', cls: 'ATE', h: '20', d: true, sort: 'H', dir: 'desc', page: 2 })), lp = lq.searchParams;
check('katalog sorgusu: grup, sınıf, parlaklık, çap, sıralama ve sayfa JPL parametrelerine doğru çevrilir; sıralanan alan boş olanlar dışarıda',
  lq.host === 'ssd-api.jpl.nasa.gov' && lp.get('sb-group') === 'pha' && lp.get('sb-class') === 'ATE' && lp.get('sort') === '-H' && lp.get('limit-from') === '100' && lp.get('limit') === '50'
  && JSON.parse(lp.get('sb-cdata')).AND.join() === 'H|LE|20,diameter|DF,H|DF');
const badQ = new URL(SL.listQuery({ group: 'x"]}', cls: 'XYZ', h: '1;drop', d: false, sort: 'evil', dir: 'up', page: -5 })).searchParams;
check('katalog sorgusu: tanınmayan grup, sınıf, sıralama ve sayı yok sayılır (kullanıcı metni sorguya girmez); sayfa sınırlı',
  !badQ.has("sb-group") && !badQ.has("sb-class") && !badQ.has("sb-cdata") && badQ.get("sort") === "spkid" && badQ.get("limit-from") === "0" && new URL(SL.listQuery({ page: 99999999 })).searchParams.get('limit-from') === String(40000 * 50));
check('katalog: kısmen bilinen ilk gözlem tarihi yalnız bilinen kısmıyla ("2019-??-??" → 2019)', SL.partialDate('2019-??-??') === '2019' && SL.partialDate('2019-5-??') === '2019-05' && SL.partialDate('1995-01-05') === '1995-01-05' && SL.partialDate('') === null && SL.partialDate(null) === null);
const sq = SL.statQueries();
check('katalog sayıları: sınıf başına ve gruplar için sayım sorguları (limit 1); son bilinen değerlerin sınıf toplamı toplama eşit', Object.values(sq).every((u) => new URL(u).searchParams.get('limit') === '1')
  && new URL(sq['cls.APO']).searchParams.get('sb-class') === 'APO' && JSON.parse(new URL(sq.neo140m).searchParams.get('sb-cdata')).AND[0] === 'H|LE|22'
  && Object.values(SL.KNOWN_STATS.cls).reduce((a, b) => a + b, 0) === SL.KNOWN_STATS.total && SL.STAT_CLASSES.every((c) => en.pr.defs[c] && tr.pr.defs[c] && tr.cls[c]));
check('katalog adresi: gösterim ↔ adres (boşluk ↔ alt çizgi); geçersiz gösterim reddedilir', SL.desToSlug('2004 MN4') === '2004_MN4' && SL.slugToDes('3524_P-L') === '3524 P-L' && SL.slugToDes('2024%20YR4') === '2024 YR4'
  && SL.validDes('2024 YR4') && SL.validDes('99942') && !SL.validDes('../etc') && !SL.validDes('a'.repeat(40)) && !SL.validDes('x" OR 1'));
check('katalog sayfaları: /asteroids (tek liste), /sb/[des] (istekle, bir gün önbellek; 33 cisim zengin sayfaya yönlenir), /api/sb; düzen alt sayfaları kilitlemez',
  /revalidate = 86400/.test(rd('../../site/app/[lang]/sb/[des]/page.jsx')) && /redirect\(/.test(rd('../../site/app/[lang]/sb/[des]/page.jsx')) && /dynamicParams = true/.test(rd('../../site/app/[lang]/sb/[des]/page.jsx'))
  && !/export const dynamicParams = false/.test(rd('../../site/app/[lang]/layout.jsx')) && /liveFind/.test(rd('../../site/app/api/sb/route.js')) && fs.existsSync(new URL('../../site/app/[lang]/error.jsx', import.meta.url))
  && /AsteroidRecord/.test(rd('../../site/app/[lang]/asteroids/[id]/page.jsx')) && !!en.cat && !!tr.cat && /api\/sb\?find=/.test(araKodu));

// 5i) tüm uydular kataloğu: GCAT özeti (haftalık), GP canlı; sorgu yalnız beyaz listeden; istekle üretilen sayfa
const SC = await import('../../site/lib/satcat.js'), CATJ = JSON.parse(rd('../../site/data/satcat.json'));
check('uydu kataloğu özeti: ≥ 10 000 uydu, doğrulamadan geçer (sütunlar, tekil NORAD, GCAT eşleşmesi ≥ %85, fırlatma tablosu); her modelli uydu özette; kaynak yazılı',
  CATJ.sats.length >= 10000 && SC.checkCat(CATJ, CATJ).length === 0 && SO.every((o) => CATJ.sats.some((r) => r[0] === o.norad)) && /GCAT/.test(CATJ.gcat.source) && /CC BY 4\.0/.test(CATJ.gcat.source) && /active/.test(CATJ.gp.source),
  SC.checkCat(CATJ, CATJ).join('; '));
const shrunk = { ...CATJ, sats: CATJ.sats.slice(0, Math.floor(CATJ.sats.length * 0.6)), gp: { ...CATJ.gp } };
check('uydu kataloğu özeti: toplu kayıp ve düşük eşleşme yazmayı durdurur; bozuk satır yakalanır', SC.checkCat(shrunk, CATJ).some((x) => /birden çıktı/.test(x)) && SC.checkCat(shrunk, null).some((x) => /eşleşmesi düşük/.test(x))
  && SC.checkCat({ ...CATJ, sats: [...CATJ.sats.slice(1), [-1, 'x']] }, CATJ).some((x) => /geçersiz satır/.test(x)));
const gpFake = (k, name, n, e, i, w = 0) => ({ OBJECT_NAME: name, OBJECT_ID: `20${String(k).slice(-2)}-001A`, NORAD_CAT_ID: k, EPOCH: '2026-11-26T00:00:00.000000', MEAN_MOTION: n, ECCENTRICITY: e, INCLINATION: i, RA_OF_ASC_NODE: 10, ARG_OF_PERICENTER: w, MEAN_ANOMALY: 0, BSTAR: 1e-4, MEAN_MOTION_DOT: 0, REV_AT_EPOCH: 1 });
const ixGp = [{ ...gpFake(25544, 'ISS (ZARYA)', 15.5, 0.0004, 51.63), OBJECT_ID: '1998-067A' }, ...CATJ.sats.slice(0, 40).map((r, j) => gpFake(r[0], `TEST-${j}`, 14 + j / 20, 0.001, 53)), gpFake(41866, 'GOES 16', 1.0027, 0.0002, 0.05), gpFake(999990, 'NO GCAT', 15, 0.001, 97.5), gpFake(999991, 'BAD', 0, 1.5, 10)];
const IX = SC.buildIndex(ixGp, CATJ, new Set(['25544']));
const qq = (o) => SC.queryCat(IX, SC.parseCatQuery((k) => o[k]));
check('uydu kataloğu dizini: GP + GCAT birleşir; geçersiz GP atlanır; GCAT kaydı olmayan uydu da listede; modelli uydu işaretli', IX.rows.length === ixGp.length - 1 && IX.rows.find((r) => r.k === 25544).M && !IX.rows.find((r) => r.k === 41866).M
  && IX.rows.find((r) => r.k === 999990).s === null && IX.rows.find((r) => r.k === 41866).r === 'GEO' && IX.rows.find((r) => r.k === 25544).s === 'US');
check('uydu kataloğu sorgusu: tam NORAD önce, ad/COSPAR harf duyarsız, bölge ve ülke süzgeci, sıralamada boş değer sonda, sayfa sınırlı', qq({ q: '25544' }).rows[0].k === 25544 && qq({ q: 'zarya' }).rows[0].k === 25544 && qq({ q: '1998-067a' }).rows[0].k === 25544
  && qq({ regime: 'GEO' }).rows.every((r) => r.r === 'GEO') && qq({ state: 'US' }).rows.every((r) => r.s === 'US') && qq({ state: 'US' }).count >= 1 && qq({ sort: 'mass', dir: 'desc' }).rows.at(-1).m === null && qq({ sort: 'mass', dir: 'asc' }).rows.at(-1).m === null
  && qq({ model: '1' }).count === 1 && qq({ page: '999' }).page === 0 && qq({}).total === IX.rows.length && !('key' in qq({}).rows[0]) && !('oc' in qq({}).rows[0]));
{ const mi = CATJ.cols.indexOf('Manufacturer'), kod = (r) => String(r[mi]).split('/').map((x) => x.trim()), r0 = IX.rows.find((r) => r.mc.length), r = qq({ maker: r0.mc[0] });
  check('uydu kataloğu üretici süzgeci: yalnız o üreticinin uyduları, adıyla; geçersiz kod yok sayılır', r.count > 0 && r.rows.every((x) => kod(IX.byNorad.get(x.k)).includes(r0.mc[0])) && r.mn && SC.parseCatQuery((k) => ({ maker: '<x>' })[k]).maker === ''); }
{ const IC = SC.buildIndex([gpFake(25544, 'ISS (ZARYA)', 15.5, 0.0004, 51.63), gpFake(90001, 'STARLINK-1', 15, 0.001, 53), gpFake(90002, 'X', 15, 0.001, 53)], CATJ, new Set(['25544']), new Map(), (x) => /^STARLINK|^ISS/.test(x.name)), q3 = (o) => SC.queryCat(IC, SC.parseCatQuery((k) => o[k]));
  check('uydu kataloğu: bizim çizdiğimiz 3B de listede işaretli ve süzülür; NASA modeli olan ayrı; ikisi birlikte seçilince birleşir; dizin gerçek seçimi (satType) kullanır', q3({ cizim: '1' }).count === 1 && q3({ cizim: '1' }).rows[0].T && q3({ model: '1' }).count === 1 && !q3({ model: '1' }).rows[0].T && q3({ cizim: '1', model: '1' }).count === 2
    && SC.catFacets(IC).cizim === 1 && /buildIndex\(gp, CAT, MODEL_IDS, ADLAR, satType\)/.test(rd('../../site/lib/satcat-live.js')) && /r\.M \|\| r\.T/.test(rd('../../site/components/SatCatalogBrowser.jsx')) && en.satcat.cizim && tr.satcat.cizim); }
const badS = SC.parseCatQuery((k) => ({ regime: 'LEO"]', sort: 'constructor', dir: 'up', page: '-3', state: '<script>', owner: 'a'.repeat(40), q: 'x'.repeat(90) })[k]);
check('uydu kataloğu sorgusu: tanınmayan bölge, sıralama, yön, kod ve sayfa yok sayılır; metin 40 karakterle sınırlı', badS.regime === '' && badS.sort === 'norad' && badS.dir === 'asc' && badS.page === 0 && badS.state === '' && badS.owner === '' && badS.q.length === 40);
const FC = SC.catFacets(IX), rec = SC.satRecordOf(IX, '25544');
check('uydu kataloğu: süzgeç seçenekleri sayılı; site araması en çok 8; tek uydu kaydı zengin sayfalarla aynı biçimde (GCAT, tarihçe); etkin kümede olmayan null',
  FC.regimes.some(([k, n]) => k === 'LEO' && n > 30) && FC.states.some(([c, l]) => c === 'US' && l === 'USA') && SC.findCat(IX, 'test').length === 8 && SC.findCat(IX, '').length === 0
  && rec.gcat.name === 'Zarya' && rec.gcat.launch.vehicle && Sa.checkSat({ ...rec, model: { key: 'x' } }, '2026-11-27').length === 0 && SC.satRecordOf(IX, '1') === null && SC.satRecordOf(IX, 'abc') === null
  && Hs.satEvents(rec, 'tr', '2026-11-27', EVJ).some((e) => e.kind === 'launch') && SC.progGroup('Starlink 2MO S1') === 'Starlink' && SC.progGroup('Flock-4') === 'Flock' && SC.progGroup(null) === null);
const satPg = rd('../../site/app/[lang]/sat/[norad]/page.jsx'), tipKutu = rd('../../site/components/ModelNotu.jsx'), scb = rd('../../site/components/SatCatalogBrowser.jsx');
check('uydu kataloğu sayfaları: /satellites (tek liste), /sat/[norad] (istekle, önbellekli; modelli uydu zengin sayfaya yönlenir; geçersiz numara 404), /api/sat; tarayıcıya özet gitmez',
  /revalidate = \d+/.test(satPg) && /dynamicParams = true/.test(satPg) && /redirect\(`\/\$\{lang\}\/satellites\//.test(satPg) && /notFound\(\)/.test(satPg) && /SatOrbitPlan/.test(satPg) && /<Timeline/.test(satPg)
  && /SatCatalogBrowser/.test(rd('../../site/app/[lang]/satellites/page.jsx')) && /parseCatQuery/.test(rd('../../site/lib/satcat-live.js')) && /liveCatalog/.test(rd('../../site/app/api/sat/route.js'))
  && /^'use client'/.test(scb) && /\/api\/sat\?/.test(scb) && !/satcat(-live|\.json)/.test(scb) && /api\/sat\?find=/.test(araKodu) && /'\/satellites'/.test(rd('../../site/app/sitemap.js'))
  && /m3dLead/.test(rd('../../site/app/[lang]/satellites/page.jsx')) && /satcat\.json/.test(rd('../../.github/workflows/site-veri.yml')) && /buildCat/.test(rd('../../site/scripts/uydular.mjs')) && !!en.satcat && !!tr.satcat);

// 6) yayın altyapısı: meta veri, güvenlik başlıkları, Vercel ayarı, 404, yazı tipi
const S = await import('../../site/lib/seo.js');
const alt = S.alternates('tr', '/asteroids/bennu'), pm = S.pageMeta('en', '/launches', { title: 'Upcoming launches', description: 'd' });
check('meta: kanonik adres, her dilde hreflang ve x-default (İngilizce); Open Graph dil ve adres', alt.canonical === '/tr/asteroids/bennu' && alt.languages.en === '/en/asteroids/bennu' && alt.languages['x-default'] === '/en/asteroids/bennu'
  && pm.openGraph.locale === 'en_GB' && pm.openGraph.alternateLocale.join() === 'tr_TR' && pm.openGraph.url === '/en/launches' && pm.title === 'Upcoming launches');
process.env.NODE_ENV = 'production';
const N = await import('../../site/next.config.mjs'), H = Object.fromEntries(N.SECURITY_HEADERS.map((h) => [h.key, h.value]));
const heads = await N.default.headers(), csp = H['Content-Security-Policy'];
check('güvenlik başlıkları her yanıtta: CSP, nosniff, çerçeveleme yok, izinler kapalı', heads[0].source === '/:path*' && heads[0].headers === N.SECURITY_HEADERS
  && H['X-Content-Type-Options'] === 'nosniff' && H['X-Frame-Options'] === 'DENY' && /camera=\(\)/.test(H['Permissions-Policy']) && !!H['Referrer-Policy']);
check('CSP: yalnız aynı kaynak; eval ve WebAssembly yok, nesne ve çerçeve yok', /default-src 'self'/.test(csp) && !/unsafe-eval/.test(csp)
  && /object-src 'none'/.test(csp) && /frame-ancestors 'none'/.test(csp) && /img-src[^;]*blob:/.test(csp) && /connect-src[^;]*blob:/.test(csp) && !/https?:\/\//.test(csp));
check('404: eşleşmeyen her adreste sitenin kendi sayfası (global-not-found açık)', N.default.experimental.globalNotFound === true && fs.existsSync(new URL('../../site/app/global-not-found.jsx', import.meta.url)) && fs.existsSync(new URL('../../site/app/[lang]/not-found.jsx', import.meta.url)));
const V = JSON.parse(rd('../../site/vercel.json'));
check('Vercel (kök dizin site): Next.js, kilit dosyasıyla kurulum; site ya da varlık listesi son yayından beri değişmediyse derleme atlanır (ilk yayın her zaman derlenir); data dalı yayınlanmaz',
  V.framework === 'nextjs' && V.installCommand === 'npm ci' && /^\[ -n "\$VERCEL_GIT_PREVIOUS_SHA" \] && git diff --quiet "\$VERCEL_GIT_PREVIOUS_SHA" HEAD -- \. \.\.\/varliklar\.json$/.test(V.ignoreCommand) && V.git.deploymentEnabled.data === false);
const css = rd('../../site/app/globals.css'), pj = JSON.parse(rd('../../site/package.json'));
check('yazı tipi: --f-sans/--f-mono yalnız next/font tanımlar (globals.css ezmez); Node 22 (CI ile aynı; Vercel yeni ana sürüme kendiliğinden geçmez)', !/--f-(sans|mono)\s*:/.test(css) && pj.engines.node === '22.x' && pj.scripts.prebuild === 'node scripts/modeller.mjs');
check('sitemap ve robots: her sayfa her dilde; önizleme adreslerinde tarama kapalı', /OBJECTS\.map/.test(rd('../../site/app/sitemap.js')) && /LANGS\.map/.test(rd('../../site/app/sitemap.js')) && /VERCEL_ENV/.test(rd('../../site/app/robots.js')));

// 7) renk teması (sistem / açık / koyu) ve işaret
{
  const C = rd('../../site/app/globals.css');
  const block = (re) => { const m = C.match(re); if (!m) return null; const o = {}; for (const [, k, v] of m[1].matchAll(/--([\w-]+):\s*([^;]+);/g)) o[k] = v.trim(); o['color-scheme'] = (m[1].match(/color-scheme:\s*(\w+)/) || [])[1]; return o; };
  const light = block(/:root, :root\[data-theme="light"\] \{([^}]*)\}/), darkMq = block(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/), dark = block(/:root\[data-theme="dark"\] \{([^}]*)\}/);
  const COLORS = ['paper', 'paper-2', 'sheet', 'ink', 'ink-2', 'ink-3', 'hair', 'cobalt', 'cobalt-field', 'cobalt-deep', 'on-cobalt', 'on-cobalt-2', 'chev'];
  check('tema: renk simgeleri açık (:root ve [data-theme=light]), sistem koyusu (prefers-color-scheme) ve seçilmiş koyu için tanımlı; iki koyu blok aynı; color-scheme her blokta',
    !!light && !!darkMq && !!dark && COLORS.every((k) => light[k] && darkMq[k] && dark[k]) && COLORS.every((k) => darkMq[k] === dark[k])
    && light['color-scheme'] === 'light' && darkMq['color-scheme'] === 'dark' && dark['color-scheme'] === 'dark' && COLORS.some((k) => k !== 'chev' && light[k] !== dark[k]));
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // metin çiftleri WCAG AA (4,5); odak halkası ve alan kenarı 3
  const pairs = [['ink', 'paper'], ['ink', 'paper-2'], ['ink', 'sheet'], ['ink-2', 'paper'], ['ink-2', 'paper-2'], ['ink-2', 'sheet'], ['ink-3', 'sheet'], ['cobalt', 'paper'], ['cobalt', 'paper-2'], ['cobalt', 'sheet'],
    ['on-cobalt', 'cobalt-field'], ['on-cobalt-2', 'cobalt-field'], ['on-cobalt', 'cobalt-deep'], ['paper', 'ink'], ['cobalt-field', 'on-cobalt']];
  const low = [];
  for (const [n, T] of [['açık', light], ['koyu', dark]]) for (const [a, b] of pairs) { const r = cr(T[a], T[b]); if (r < 4.5) low.push(`${n} ${a}/${b} ${r.toFixed(2)}`); }
  check('tema: iki temada metin karşıtlığı WCAG AA (gövde, ikincil, yer tutucu, bağlantı, kobalt alanda yazı, bayrak)', low.length === 0, low.join(', '));
  const noVars = C.replace(/--[\w-]+:\s*[^;]+;/g, '');
  check('tema: globals.css kurallarında yazılı renk yok (her renk simgeden)', !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(noVars));
  const comp = fs.readdirSync(new URL('../../site/components/', import.meta.url)).filter((f) => f.endsWith('.jsx'));
  const hard = comp.filter((f) => { const s = rd(`../../site/components/${f}`).replace(/rgb\(\$\{c\},\$\{c\},\$\{c\}\)/g, ''); return /#[0-9a-fA-F]{3,8}\b|rgba?\(|(fill|stroke|color)=["']#/.test(s); });
  check('tema: bileşenlerde yazılı renk yok (yalnız yansıtma örneğinin fiziksel gri tonu ve 3B ışık/malzeme sayıları)', hard.length === 0, hard.join(', '));
  const Th = await import('../../site/lib/theme.js');
  const lay = rd('../../site/app/[lang]/layout.jsx'), gnf = rd('../../site/app/global-not-found.jsx');
  check('tema: seçimi ilk boyamadan önce uygulayan satır içi betik iki kök düzende (<head>), hidrasyon uyarısı kapalı; betik yalnız light/dark yazar, depolama hatasını yutar',
    [lay, gnf].every((s) => /<head><script dangerouslySetInnerHTML=\{\{ __html: THEME_SCRIPT \}\} \/><\/head>/.test(s) && /suppressHydrationWarning/.test(s) && /viewport = themeViewport/.test(s) && /ICONS/.test(s))
    && /try\{/.test(Th.THEME_SCRIPT) && /catch/.test(Th.THEME_SCRIPT) && Th.THEME_SCRIPT.includes(Th.THEME_KEY) && /t==='light'\|\|t==='dark'/.test(Th.THEME_SCRIPT));
  check('tema: tarayıcı çubuğu rengi iki tema için (kobalt alanla aynı), color-scheme iki tema',
    Th.themeViewport.themeColor.length === 2 && Th.themeViewport.themeColor[0].color === light['cobalt-field'] && Th.themeViewport.themeColor[1].color === dark['cobalt-field'] && Th.themeViewport.colorScheme === 'light dark');
  const tg = rd('../../site/components/ThemeToggle.jsx'), mh = rd('../../site/components/Masthead.jsx');
  check('tema seçici: künye bandında üç düğme (sistem/açık/koyu), aria-pressed, iki dilde etiket; seçili hücre data-theme\'den çizilir',
    /<ThemeToggle lang=\{lang\} \/>/.test(mh) && Th.THEMES.join() === 'system,light,dark' && /aria-pressed/.test(tg) && /role="group"/.test(tg) && Th.THEMES.every((v) => en.theme[v] && tr.theme[v]) && !!en.theme.label && !!tr.theme.label
    && /:root:not\(\[data-theme\]\) \.thm__b\[data-v="system"\]/.test(C));
  const pub = (f) => fs.existsSync(new URL(`../../site/public/${f}`, import.meta.url));
  check('işaret: teleskop ve yıldız künyede, altlıkta ve 404\'te; favicon SVG (koyu sekmede derin alan), 32 px PNG ve 180 px apple-touch-icon',
    ['Masthead', 'Footer', 'NotFoundBody'].every((c) => /<Mark \/>lookstar19/.test(rd(`../../site/components/${c}.jsx`))) && /prefers-color-scheme:dark/.test(rd('../../site/public/icon.svg'))
    && ['icon.svg', 'icon-32.png', 'apple-touch-icon.png'].every(pub) && Th.ICONS.apple[0].url === '/apple-touch-icon.png');
}

// tarihte bugün: sayfa, ?d= doğrulaması, ana sayfa bloğu, sözlük, sabit günler
{
  const BG = await import('../../site/lib/bugun.js'), TP = rd('../../site/app/[lang]/missions/today/page.jsx'), HP = rd('../../site/app/[lang]/page.jsx'), TB = rd('../../site/components/TodayBlock.jsx');
  const OZd = JSON.parse(rd('../../site/data/gorevler-ozel.json')).missions, GVd = JSON.parse(rd('../../site/data/gorevler.json')).missions, BGD = rd('../../site/lib/bugun-dizin.js');
  const ev20 = (OZd['1969-059'].e || []).find(([d]) => d.slice(5) === '07-20'), v1 = GVd.find((m) => m.id === '1961-mu');
  check('tarihte bugün: /missions/today sayfası var, ?d= doğrulanır (13-40, 02-30 geçersiz; 02-29 geçerli), bugün istek anında UTC\'den; gün gezgini ve boş gün mesajı',
    /searchParams/.test(TP) && /parseMd\(raw\)/.test(TP) && /todayMd\(\)/.test(TP) && !/revalidate|generateStaticParams/.test(TP) && /G\.empty\(label\)/.test(TP) && /rel="prev"/.test(TP) && /rel="next"/.test(TP)
    && BG.parseMd('07-20') === '07-20' && BG.parseMd('02-29') === '02-29' && BG.parseMd('13-40') === null && BG.parseMd('02-30') === null && BG.parseMd('7-2') === null && BG.parseMd('') === null
    && BG.shiftMd('01-01', -1) === '12-31' && BG.shiftMd('12-31', 1) === '01-01' && BG.shiftMd('02-28', 1) === '02-29' && /^\d\d-\d\d$/.test(BG.todayMd()) && BG.todayMd(new Date('2026-11-30T23:59:59Z')) === '11-30');
  check('tarihte bugün: 07-20 Apollo 11 inişini (1969, Eagle; öne çıkan kayıtta) içerir, 04-12 Vostok 1 fırlatmasını (öne çıkan); dizin olayları kayıttan, doğumları astronot kaydından kurar; gün etiketi dile göre',
    !!ev20 && ev20[0] === '1969-07-20' && /Eagle/.test(ev20[1]) && v1.fe === 1 && v1.d === '1961-04-12' && /featured\(m\)/.test(BGD) && /\.e \|\| \[\]/.test(BGD) && /a\.born\.slice\(5, 10\)/.test(BGD)
    && BG.dayLabel('en', '07-20') === '20 July' && BG.dayLabel('tr', '07-20') === '20 Temmuz' && BG.dayLabel('en', '02-29') === '29 February' && BG.firstSentence('Tek. İki.') === 'Tek.' && BG.firstSentence('83.6 kg sphere. Two.') === '83.6 kg sphere.');
  check('tarihte bugün: ana sayfada blok (istemci bileşeni, düz dizin, UTC günü tarayıcıda seçilir), her gün en çok 3 öğe; sitemap, görev dizini ve site araması bağlı; sayfa kısa süreli CDN önbelleğiyle',
    /<TodayBlock lang=\{lang\} index=\{homeIndex\(lang\)\}/.test(HP) && /^'use client'/.test(TB) && /toISOString\(\)\.slice\(5, 10\)/.test(TB) && /missions\/today/.test(TB) && /it\.slice\(0, 3\)/.test(BGD)
    && /'\/missions\/today'/.test(rd('../../site/app/sitemap.js')) && /missions\/today/.test(rd('../../site/app/[lang]/missions/page.jsx')) && /'\/missions\/today', L\.gvt\.title/.test(araKodu)
    && /missions\/today.*s-maxage/.test(rd('../../site/next.config.mjs')));
  const gk = ['back', 'title', 'titleDay', 'description', 'lead', 'navT', 'prev', 'next', 'toToday', 'bad', 'landT', 'evT', 'launchT', 'bornT', 'crewed', 'flights', 'empty', 'note', 'homeT', 'homeAll', 'homeEmpty'];
  check('tarihte bugün: sözlük anahtarları iki dilde; Türkçe metinler Türkçe', gk.every((k) => en.gvt[k] != null && tr.gvt[k] != null) && tr.gvt.homeAll === 'Bugünün tamamı' && en.gvt.homeAll === 'All of today in history' && tr.gvt.launchT(3) === 'Bu günkü diğer fırlatmalar (3)' && /07-20/.test(en.gvt.bad('x')) && tr.gvt.titleDay('20 Temmuz') === 'Tarihte 20 Temmuz: uzay');
}

// görev sayfası: ulaşılan yörünge (3B, ölçekli)
{
  const MO = rd('../../site/components/MissionOrbit.jsx'), MP = rd('../../site/components/missionSections.jsx');
  check('görev sayfası: ulaşılan yörünge görünümü (istemci bileşeni, three tembel, dokulu Dünya, CSS renkleri, azaltılmış hareket); kaçış, derin uzay ve alt yörüngede çizilmez; iki dilde gvo',
    /^'use client'/.test(MO) && /import\('three'\)/.test(MO) && /earth_day_lo\.webp/.test(MO) && /prefers-reduced-motion/.test(MO) && /tok\('--on-cobalt'\)/.test(MO) && !/#[0-9a-fA-F]{6}\b/.test(MO.replace(/0xffffff/g, ''))
    && /<MissionOrbit /.test(MP) && /'EEO', 'DSO', 'SUB'/.test(MP) && /if \(closed \|\| !reachedOrbit\(m\)/.test(MP)
    && [en, tr].every((x) => x.gvo && x.gvo.hint && x.gvo.loading && x.gvo.error && x.gvo.noteMol && x.gvo.noteCirc && x.gvo.noteNom && x.gvo.note(false) !== x.gvo.note(true) && /500/.test(x.gvo.alt('500', '900', '51.6', 'X'))));
}

if (fail) { console.log(`\n${fail} hata`); process.exit(1); }
// 5i) fırlatma üsleri (data/sites.json, GCAT) ve konumun yakıt bedeli (lib/launchsite.js)
const LSD = JSON.parse(rd('../../site/data/sites.json')), LS = await import('../../site/lib/launchsite.js');
const lsBy = Object.fromEntries(LSD.sites.map((x) => [x.slug, x]));
check('üsler: tekil adres, koordinat, ülke kodu; toplam = üslerin toplamı ≥ 7000; Baykonur KZ, Plesetsk ve Canaveral en çok', new Set(LSD.sites.map((x) => x.slug)).size === LSD.sites.length
  && LSD.sites.every((x) => Math.abs(x.lat) <= 90 && Math.abs(x.lon) <= 180 && /^[A-Z]{2}$/.test(x.cc)) && LSD.total === LSD.sites.reduce((n, x) => n + x.stats.total, 0) && LSD.total >= 7000
  && lsBy.baykonur.cc === 'KZ' && LSD.sites.slice(0, 3).map((x) => x.slug).sort().join() === 'baykonur,canaveral,plesetsk');
check('üsler: her üste fırlatmalar tarih sırasında, sonuç S/F/E/U, yıllık sayılar toplamı tutar; ilk fırlatma Sputnik (Baykonur, 1957-10-04)', LSD.sites.every((x) => x.launches.length === x.stats.total
  && x.launches.every((l, k, a) => /^[SFEU]$/.test(l.o) && (!k || a[k - 1].d <= l.d)) && Object.values(x.byYear).reduce((n, v) => n + v, 0) === x.stats.total)
  && lsBy.baykonur.launches[0].d === '1957-10-04' && lsBy.baykonur.stats.first === '1957-10-04');
check('üsler: GCAT kodları birleşti (Baykonur NIIP-5 + GIK-5; Wallops tek üs); Palmachim ters yönlü (eğim > 90°)', ['GIK-5', 'NIIP-5'].every((c) => lsBy.baykonur.gcat.includes(c)) && !lsBy['wallops-i'] && lsBy.wallops
  && lsBy.palmachim.launches.some((l) => l.o === 'S' && l.inc > 90));
check('konum fiziği: ekvator dönüşü 465 m/s; Kourou 463, Plesetsk 212; en düşük eğim = enlem; azimut 90° → eğim = enlem', Math.round(LS.V_EQ) === 465 && Math.round(LS.rotSpeed(5.24)) === 463 && Math.round(LS.rotSpeed(62.92)) === 212
  && LS.minIncl(-39.26) === 39.26 && Math.abs(LS.azimuthFor(28.5, 28.5) - 90) < 1e-6 && LS.azimuthFor(45, 30) === null);
check('konum fiziği: GTO → GEO ekvatordan ≈ 1477 m/s, 28,5°\'den ≈ 1837 m/s; LEO\'da 10° düzlem değişimi ≈ 1337 m/s; menzil azimutundan eğim (Canaveral 28,5°–59,7°)', Math.abs(LS.gtoToGeo(0) - 1477) < 3
  && Math.abs(LS.gtoToGeo(28.5) - 1837) < 3 && Math.abs(LS.planeChange(10) - 1337) < 3 && LS.inclFromAz(28.5, [35, 120]).join() === '28.5,59.7');
const ih = LS.inclHistogram(lsBy.plesetsk.launches);
check('eğim dağılımı: Plesetsk\'ten başarılı fırlatmaların hiçbiri enleminin (62,9°) 10° altında değil; eğim fırlatmaların %90\'ından fazlasında var (satcat ile)', ih.slice(0, 5).every((v) => v === 0) && ih.reduce((a, b) => a + b, 0) > 1000 && LSD.sites.flatMap((x) => x.launches).filter((l) => l.inc != null).length > 0.9 * LSD.total);
check('üs sayfaları: dizin, kayıt, küre, hesaplayıcı; site haritası ve arama; iki dilde metin; haftalık iş akışı üsleri de yeniler', fs.existsSync(new URL('../../site/app/[lang]/launches/sites/[slug]/page.jsx', import.meta.url))
  && /SiteGlobe/.test(rd('../../site/app/[lang]/launches/sites/page.jsx')) && /LaunchCalc/.test(rd('../../site/app/[lang]/launches/sites/page.jsx')) && /launches\/sites/.test(rd('../../site/app/sitemap.js'))
  && /SITES/.test(rd('../../site/app/search.json/route.js')) && en.ls.why.length === tr.ls.why.length && /usler\.mjs/.test(rd('../../.github/workflows/site-veri.yml')) && fs.existsSync(new URL('../../site/public/geo/coast-110m.json', import.meta.url)));
{ // birleştirmelerde kapanmamış blok, sonraki kuralları sessizce bir medya sorgusunun içine alır
  let dep = 0, neg = false; for (const ch of rd('../../site/app/globals.css').replace(/\/\*[\s\S]*?\*\//g, '')) { if (ch === '{') dep++; else if (ch === '}') { dep--; if (dep < 0) neg = true; } }
  check('globals.css: süslü parantezler dengeli (kapanmamış blok yok)', dep === 0 && !neg);
}
// tek liste: asteroit ve uydu kütüphaneleri katalogla birleşti; 3B modelliler süzgeçle; eski /all adresleri yönlenir
check('tek liste: /asteroids ve /satellites katalog; 3B süzgeci (asteroitte yerel şekil modelleri); eski /all adresleri kalıcı yönlenir; iç bağlantılarda /all yok',
  /m3d/.test(rd('../../site/components/CatalogBrowser.jsx')) && /shapeList/.test(rd('../../site/app/api/sb/route.js')) && /OBJECTS/.test(rd('../../site/lib/shape-list.js'))
  && !fs.existsSync(new URL('../../site/app/[lang]/asteroids/all/page.jsx', import.meta.url)) && !fs.existsSync(new URL('../../site/app/[lang]/satellites/all/page.jsx', import.meta.url))
  && /asteroids\/all', destination: '\/:lang\/asteroids', permanent: true/.test(rd('../../site/next.config.mjs')) && /satellites\/all', destination: '\/:lang\/satellites', permanent: true/.test(rd('../../site/next.config.mjs'))
  && ['components/SiteSearch.jsx', 'components/useSiteAra.js', 'lib/siteAra.js', 'lib/canliAra.js', 'components/AsteroidPrimer.jsx', 'app/[lang]/sb/[des]/page.jsx', 'app/[lang]/sat/[norad]/page.jsx', 'app/[lang]/error.jsx', 'app/sitemap.js'].every((f) => !/(asteroids|satellites)\/all/.test(rd(`../../site/${f}`)))
  && !!en.cat.m3d && !!tr.cat.m3d && typeof tr.satcat.m3dLead === 'function');
// 5j) uydu istatistiği (data/satstats.json, GCAT yükleri): veri bütünlüğü, kayıtlı örnekte (fixtures/gcat_istatistik.json) üretim ve toplama,
// ISO haftası, adres durumu gidiş-dönüş, renk yuvalarının varlığı izlemesi; sayfa, bağlantılar, iş akışı
{
  const SB = await import('../../site/lib/satstats-build.js'), SS = await import('../../site/lib/satstats.js'), Sat = await import('../../site/lib/sat.js');
  const raw = rd('../../site/data/satstats.json'), SD = JSON.parse(raw), D = SS.decode(SD);
  const yr = SS.aggregate(D, { ...SS.DEFAULTS }), byCc = SS.aggregate(D, { ...SS.DEFAULTS, by: 'cc' });
  check('istatistik verisi: doğrulamadan geçer (toplam = satırların toplamı, sıra numaraları, sıralı günler, etiketler); ≥ 29.000 yük; ilk yük Sputnik (1957-10-04)',
    SB.checkStats(SD).length === 0 && SD.total >= 29000 && SS.isoOf(D, D.minDay) === '1957-10-04' && /^\d{4}-\d\d-\d\d$/.test(SD.asOf) && /GCAT/.test(SD.source) && SD.undated <= SD.total * 0.001, SB.checkStats(SD).join('; '));
  check('istatistik verisi: yıllık kovaların, sınıf ve ülke kırılımlarının toplamı tüm yüklere eşit; yıllar 1957\'den veri yılına kesintisiz; dosya < 600 KB',
    yr.buckets.reduce((s, b) => s + b.total, 0) === SD.total && yr.entities.reduce((s, e) => s + e.n, 0) === SD.total && byCc.entities.reduce((s, e) => s + e.n, 0) === SD.total
    && yr.buckets[0].key === 1957 && yr.buckets.every((b, k) => b.key === 1957 + k) && yr.buckets.at(-1).key === +SD.asOf.slice(0, 4) && yr.buckets.at(-1).partial && raw.length < 600_000);
  check('istatistik verisi: sınıf kodları GCAT\'in (A/B/C/D, ikili ortak kullanım, "-"); her görev ve sınıf kodunun iki dilde adı var; ülke adları iki dilde (SU Sovyetler Birliği, J Japonya)',
    SD.dims.cls.every((c) => /^([ABCD]{1,2}|-)$/.test(c.k)) && ['A', 'B', 'C', 'D'].every((k) => SD.dims.cls.some((c) => c.k === k))
    && SD.dims.mis.every((m) => en.sst.mis[m.k] && tr.sst.mis[m.k]) && SD.dims.cls.every((c) => c.k.split('').every((x) => en.sst.cls[x] && tr.sst.cls[x]))
    && SD.dims.cc.find((c) => c.k === 'SU').tr === 'Sovyetler Birliği' && SD.dims.cc.find((c) => c.k === 'J').en === 'Japan');
  // kayıtlı örnek: 23 gerçek GCAT yükü (Sputnik, Vanguard 1, iki kategorili ve ortak sınıflı yükler, kuşkulu ve iki sahipli kayıtlar, aynı fırlatmada 6 Starlink …)
  const FX = JSON.parse(rd('fixtures/gcat_istatistik.json'));
  const { data: FD, info: FI } = SB.buildStats({ sat: Sat.parseTsv(FX.satcat), psat: Sat.indexBy(Sat.parseTsv(FX.psatcat), 'JCAT'), launches: Sat.indexBy(Sat.parseTsv(FX.launch), 'Launch_Tag'), orgs: Sat.indexBy(Sat.parseTsv(FX.orgs), 'Code'), updated: FX.updated, retrieved: '2026-11-28' });
  const F = SS.decode(FD), agg = (st) => SS.aggregate(F, { ...SS.DEFAULTS, ...st }), ent = (a) => Object.fromEntries(a.entities.map((e) => [e.k, e.n]));
  check('örnek: 23 yük 17 satırda (aynı gün ve bileşimdeki 6 Starlink tek satır, n = 6); doğrulama yalnız asgari sayıyla geçer; her yükün yük kataloğu ve fırlatma kaydı var',
    FD.total === 23 && FI.groups === 17 && FD.rows.n.includes(6) && SB.checkStats(FD, null, { min: 20 }).length === 0 && FI.noPayloadRow === 0 && FI.noLaunch === 0 && FD.asOf === '2026-11-27');
  check('örnek: GCAT kodları okunur — iki kategoride ilki (SIG/AST → SIG), "*" ve "?" atılır (SIG* → SIG, AFSSD? → AFSSD), iki sahipte ilki (NRO/NRL → NRO), ortak sınıf CD olduğu gibi',
    SB.primaryCat('SIG/AST') === 'SIG' && SB.primaryCat('SIG?*') === 'SIG' && SB.primaryCat('-') === '-' && SB.firstOwner('AFSSD?') === 'AFSSD' && SB.firstOwner('NRO/CIA') === 'NRO' && SB.classOf('CD') === 'CD' && SB.classOf('') === '-'
    && ent(agg({ by: 'mis' })).SIG === 2 && ent(agg({ by: 'op' })).NRO === 2 && ent(agg({ by: 'op' })).AFSSD === 1 && ent(agg({ by: 'cls' })).CD === 2);
  const fy = agg({}), fm = agg({ res: 'month', from: '2019', to: '2019', by: 'op' }), fw = agg({ res: 'week', from: '2026', by: 'cc' });
  check('örnek toplamları elle sayılanla aynı: ülke US 13, CN 3, J 2, TR 2; sınıf B 12, C 5, D 4 ve "Diğer"de CD 2 (sınıf renkleri sabit: B 1, D 2, C 3); 2019 Mayıs\'ında SpaceX 6',
    JSON.stringify(ent(agg({ by: 'cc' }))) === JSON.stringify({ US: 13, CN: 3, J: 2, TR: 2, IN: 1, P: 1, SU: 1 })
    && fy.series.map((s) => `${s.k}${s.n}`).join() === `B12,C5,D4,${SS.OTHER}2` && JSON.stringify(SS.assignSlots('cls', fy.series.map((s) => s.k))) === JSON.stringify({ B: 1, C: 3, D: 2 })
    && fm.buckets.length === 12 && fm.buckets[4].vals[0] === 6 && fm.buckets.reduce((s, b) => s + b.total, 0) === 6 && fy.buckets[0].key === 1957);
  check('örnek: süzgeçler (TR 2 yük; Falcon 9 ve 2026: 2; sınıf C + ülke US: 2); bilinmeyen kod hiçbir şeyle eşleşmez; ISO haftası (2 Kas 2026 pazartesi, 45. hafta: 3 yük)',
    agg({ cc: 'TR' }).total === 2 && agg({ lv: 'Falcon 9', from: '2026' }).total === 2 && agg({ cls: 'C', cc: 'US' }).total === 2 && agg({ cc: 'ZZ' }).total === 0
    && fw.buckets.find((b) => SS.isoOf(F, b.key) === '2026-11-02').total === 3 && SS.isoWeek(F, SS.dayFrom(F, 2026, 11, 2)).w === 45
    && SS.isoWeek(F, SS.dayFrom(F, 2021, 1, 3)).y === 2020 && SS.isoWeek(F, SS.dayFrom(F, 2021, 1, 3)).w === 53 && SS.isoWeek(F, SS.dayFrom(F, 2026, 1, 1)).w === 1);
  const fh = SS.headline(F);
  check('örnek başlık sayıları: veri tarihi 2026-11-27; bu yıl 5, rekor yıl 2019 (6); son tam ay Ekim 2026; son tam ISO haftası 16–22 Kasım; sınıf payları toplamı 23',
    fh.asOf === '2026-11-27' && fh.ytd === 5 && fh.record.y === 2019 && fh.record.n === 6 && fh.month.y === 2026 && fh.month.m === 10 && fh.week.start === '2026-11-16' && fh.week.end === '2026-11-22'
    && Object.values(fh.share.all).reduce((a, b) => a + b, 0) === 23);
  const st1 = { ...SS.DEFAULTS, res: 'week', by: 'op', from: '2024', to: '2026', cc: 'US', op: 'SPXS', top: '5', view: 'table', sort: 'first', dir: 'asc' };
  check('adres durumu: yazılıp okununca aynı; varsayılan boş adres; geçersiz değerler varsayılana döner, ters yıl aralığı düzelir, veride olmayan kod atılır',
    JSON.stringify(SS.readState(SS.writeState(st1), D)) === JSON.stringify(st1) && SS.writeState(SS.DEFAULTS) === '' && SS.writeState({ ...SS.DEFAULTS, res: 'month', cc: 'TR' }) === '?res=month&cc=TR'
    && JSON.stringify(SS.readState('?res=day&by=x&top=9&view=pie&from=2030&to=2001&cc=ZZ&op=SPXS', D)) === JSON.stringify({ ...SS.DEFAULTS, from: '2001', to: '2030', op: 'SPXS' }));
  check('renkler varlığı izler: süzgeç değişince kalanlar yuvasını korur, yeniler boş yuvayı alır; 7\'den fazla seri yok ("Diğer" gri)',
    JSON.stringify(SS.assignSlots('op', ['B2', 'C3', SS.OTHER], { A1: 1, B2: 2 })) === JSON.stringify({ B2: 2, C3: 1 }) && Object.keys(SS.assignSlots('lv', Array.from({ length: 9 }, (_, k) => `v${k}`))).length === 7);
  const C2 = rd('../../site/app/globals.css'), tok = (blk) => [1, 2, 3, 4, 5, 6, 7, 'other'].every((k) => new RegExp(`--series-${k}: #[0-9a-f]{6};`).test(blk));
  const sstBlocks = C2.slice(C2.indexOf('/* uydu istatistiği'));
  const dm = /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/.exec(sstBlocks), dk = /:root\[data-theme="dark"\] \{([^}]*)\}/.exec(sstBlocks);
  check('istatistik renkleri: seri simgeleri açık, sistem koyusu ve seçilmiş koyu için tanımlı, iki koyu blok aynı; 1. yuva açıkta sitenin kobaltı',
    tok(sstBlocks.split('@media')[0]) && dm && dk && tok(dm[1]) && dm[1].replace(/\s+/g, ' ').trim() === dk[1].replace(/\s+/g, ' ').trim() && /--series-1: #1d3fd6;/.test(sstBlocks) && /--cobalt: #1d3fd6;/.test(C2));
  const pg = rd('../../site/app/[lang]/satellites/stats/page.jsx'), cmp = rd('../../site/components/SatStats.jsx');
  check('istatistik sayfası: başlık sayıları, sınıf payları (tablo eşiyle), gezgin (grafik, tablo görünümü, kırılım tablosu, ok tuşları, aria-live), yöntem; ana sayfa, arama, site haritası bağlı; iş akışı yeniler',
    /headline\(/.test(pg) && /sst-share__bar/.test(pg) && /<SatStats/.test(pg) && /T\.method/.test(pg) && /ArrowLeft/.test(cmp) && /aria-live="polite"/.test(cmp) && /ChartTable/.test(cmp) && /SortTh/.test(cmp)
    && /satellites\/stats/.test(rd('../../site/app/[lang]/page.jsx')) && /satellites\/stats/.test(araKodu) && /satellites\/stats/.test(rd('../../site/app/sitemap.js'))
    && /uydu_istatistik\.mjs/.test(rd('../../.github/workflows/site-veri.yml')) && /satstats\.json/.test(rd('../../.github/workflows/site-veri.yml')) && en.sst.method.length === tr.sst.method.length);
}
// 5k) fırlatmalar küresi (lib/orbit-shapes.js) ve üs özellikleri (siteFeatures); menüde üsler
{
  const OS = await import('../../site/lib/orbit-shapes.js'), LSx = await import('../../site/lib/launchsite.js');
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  check('yörünge grupları: LEO/VLEO aynı, PO ve SSO ayrı, GTO elips, GEO ekvatorda; bilinmeyen (N/A, Sub) null; sıkıştırılmış ölçek artan',
    OS.orbitGroup('LEO').id === 'leo' && OS.orbitGroup('vleo').id === 'leo' && OS.orbitGroup('PO').id === 'po' && OS.orbitGroup('SSO').id === 'sso' && OS.orbitGroup('GTO').id === 'gto'
    && OS.orbitGroup('N/A') === null && OS.orbitGroup('Sub') === null && OS.orbitGroup(null) === null && OS.rScale(400) < OS.rScale(20200) && OS.rScale(20200) < OS.rScale(35786));
  const ksc = [28.6, -80.6], pth = OS.orbitPath(OS.orbitGroup('LEO'), ...ksc), pad = OS.xyz(...ksc), r0 = OS.rScale(500);
  const nrm = [pth[1][1] * pth[0][2] - pth[1][2] * pth[0][1], pth[1][2] * pth[0][0] - pth[1][0] * pth[0][2], pth[1][0] * pth[0][1] - pth[1][1] * pth[0][0]], nl = Math.hypot(...nrm);
  check('yörünge halkası rampanın üstünden geçer; eğim = rampa enlemi (doğrudan çıkış); SSO 97,6°; GEO ekvatorda', near(Math.hypot(...pth[0]), r0, 1e-9) && near(dot(pth[0].map((x) => x / r0), pad), 1, 1e-9)
    && near(Math.acos(Math.abs(nrm[1]) / nl) * 180 / Math.PI, 28.6, 0.05) && near(OS.orbitInc(OS.orbitGroup('SSO'), 28.6), 97.6) && OS.orbitPath(OS.orbitGroup('GEO'), ...ksc).every((q) => near(q[1], 0, 1e-9)));
  const gs = OS.globeSummary([{ orbit: 'LEO', lat: 28.6, lon: -80.6 }, { orbit: 'LEO', lat: 28.6, lon: -80.6 }, { orbit: 'PO', lat: 34.6, lon: -120.6 }, { orbit: 'N/A', lat: 40.9, lon: 100.3 }]);
  check('küre özeti: gruplar sayıya göre, "belirtilmemiş" sonda; aynı rampa birleşik', gs.groups.map((g) => `${g.id}:${g.n}`).join() === 'leo:2,po:1,other:1' && gs.pads.length === 3 && gs.pads[0].n === 2);
  const fb = LSx.siteFeatures(lsBy.baykonur, '2026-11-27'), fh = LSx.siteFeatures(lsBy.hammaguir, '2026-11-27'), fp = LSx.siteFeatures(lsBy.palmachim, '2026-11-27');
  check('üs özellikleri: Baykonur etkin, Soyuz son üç yılda uçmuş; Hammaguir kullanılmıyor; Palmachim ters yönlü; payların toplamı 1; işletmeci ve kullanım yılı',
    fb.active && fb.rocketsNow.some((r) => /Soyuz/.test(r.name)) && fb.pads.active > 0 && !fh.active && fh.rocketsNow.length === 0 && fp.orbits[0].k === 'retro' && fb.orbits[0].deg === 52
    && near(fb.orbits.reduce((a, o) => a + o.share, 0), 1, 1e-9) && lsBy.baykonur.operator && lsBy.baykonur.established <= 1957 && !lsBy.jiuquan.operator && lsBy.mahia.operator.cls === 'B');
  check('fırlatma üsleri: altlıkta ve fırlatmalar sayfasının başında bağlantı, üs sayfasında künyede "Fırlatmalar" bölümü işaretli; fırlatma listesi küre ve yörünge süzgeci; rampa koordinatı fırlatma kaydında',
    /launches\/sites`\}>\{L\.nav\.sites\}/.test(rd('../../site/components/Footer.jsx')) && /page__more"><Link className="lnk" href=\{`\/\$\{lang\}\/launches\/sites`\}/.test(rd('../../site/app/[lang]/launches/page.jsx'))
    && /SECTION = \{ sites: 'launches', companies: 'rockets' \}/.test(rd('../../site/components/Masthead.jsx')) && /current="sites"/.test(rd('../../site/app/[lang]/launches/sites/[slug]/page.jsx'))
    && /LaunchGlobe/.test(rd('../../site/components/LaunchBrowser.jsx')) && /orbit: ''/.test(rd('../../site/components/LaunchBrowser.jsx')) && /globeRows=/.test(rd('../../site/app/[lang]/launches/page.jsx'))
    && /lat: Number\.isFinite\(\+pad\.latitude\)/.test(rd('../../site/lib/launches.js')) && !!en.nav.sites && !!tr.launch.globe.g.po);
}
// 5l) gezegenler (data/planets.json: JPL + GCAT) ve sayfaları
{
  const PJ = JSON.parse(rd('../../site/data/planets.json')), PB = Object.fromEntries(PJ.bodies.map((b) => [b.slug, b])), near = (a, b, e) => Math.abs(a - b) <= e;
  check('gezegenler: 10 cisim; JPL değerleri (Dünya 6371 km, Jüpiter 69911 km, Mars a 1,524 au, Venüs ters dönüş, Uranüs eğikliği 97,8°, Plüton 5 uydu)', PJ.bodies.length === 10
    && near(PB.earth.phys.r, 6371, 1) && near(PB.jupiter.phys.r, 69911, 10) && near(PB.mars.orbit.a, 1.5237, 0.001) && PB.venus.phys.rot < 0 && near(PB.uranus.obliquity, 97.77, 0.1) && PB.pluto.moons === 5
    && near(PB.moon.orbit.aKm, 384400, 1) && near(PB.mercury.obliquity, 0.035, 0.01) && PB.mars.moons === 2);
  const has = (slug, name, kind) => PB[slug].missions.some((m) => m.name.includes(name) && m.kinds.includes(kind));
  check('görevler (GCAT): Perseverance gezici, Mariner 9 yörünge, Venera iniş, Galileo Jüpiter sondası, Apollo 11 iniş, Voyager 2 Neptün geçişi, New Horizons Plüton; ilk Ay denemeleri "ulaşamadı"',
    has('mars', 'Perseverance', 'rover') && has('mars', 'Mariner 9', 'orbit') && PB.venus.missions.some((m) => /Venera/.test(m.name) && m.kinds.includes('landed'))
    && PB.jupiter.missions.some((m) => m.kinds.includes('probe')) && PB.moon.missions.some((m) => /Apollo 11|Eagle/.test(m.name + m.parts.join()) && m.kinds.includes('landed'))
    && has('neptune', 'Voyager 2', 'flyby') && has('pluto', 'New Horizons', 'flyby') && PB.moon.missions[0].kinds.includes('failed'));
  check('başarısızlıklar türüne göre: Mars Polar Lander ve Schiaparelli inişte düştü, Mars Climate Orbiter yörüngeye giremeden kayboldu, MESSENGER ve Cassini görev sonunda çarptı, Ranger 4 adıyla',
    has('mars', 'Mars Polar Lander', 'landFail') && PB.mars.missions.some((m) => /Schiaparelli/.test(m.parts.join() + m.name) && m.kinds.includes('landFail')) && has('mars', 'Mars Climate Orbiter', 'lost')
    && !has('mars', 'Mars Climate Orbiter', 'impact') && has('mercury', 'Messenger', 'impact') && has('mercury', 'Messenger', 'orbit') && has('saturn', 'Cassini', 'impact') && has('moon', 'Ranger 4', 'landFail')
    && !PJ.bodies.some((b) => b.missions.some((m) => /^AMS |Capsule/.test(m.name))));
  check('yüzey: çalışan geziciler (Curiosity, Perseverance) kayıtta "LC" ve süreyle; parça kayıtları (ısı kalkanı, kademe) yok', ['Curiosity', 'Perseverance'].every((n) => PB.mars.missions.find((m) => m.name === n)?.landings.some((x) => x.status === 'LC' && x.dur > 1000))
    && PJ.bodies.every((b) => b.missions.every((m) => m.landings.every((x) => !/^(C|R)$/.test(x.type || '')))) && /surfActive/.test(rd('../../site/components/MissionTable.jsx')));
  check('görevler: tarih sıralı, fırlatma ≤ varış, yükselme araçları ayrı görev değil, Dünya’ya görev yok', PJ.bodies.every((b) => b.missions.every((m, k, a) => (!k || a[k - 1].launch <= m.launch) && (!m.arrive || m.launch <= m.arrive)))
    && !PJ.bodies.some((b) => b.missions.some((m) => /Shangsheng/.test(m.name))) && PB.earth.missions.length === 0 && PJ.missionCount === PJ.bodies.reduce((n, b) => n + b.missions.length, 0));
  // doğal uydular (JPL) ve araç kaydı (GCAT + NSSDCA)
  const allMoons = PJ.bodies.flatMap((b) => (b.moonList || []).map((m) => ({ ...m, p: b.slug }))), mo = (n) => allMoons.find((m) => m.name === n);
  check('uydular: ≥ 400 (JPL); Io a 421 800 km, Titan r 2574,8 km, Phobos 1877 A. Hall, Triton ters yönde, Plüton 5, geçici adlar biçimli; 22 büyük uydu', allMoons.length >= 400
    && Math.abs(mo('Io').a - 421800) < 1000 && Math.abs(mo('Titan').r - 2574.76) < 0.5 && mo('Phobos').year === 1877 && /Hall/.test(mo('Phobos').by) && mo('Triton').i > 90
    && PB.pluto.moonList.length === 5 && allMoons.every((m) => !/_/.test(m.name) && m.year) && allMoons.filter((m) => m.slug).length === 22);
  const MM = rd('../../site/lib/planets.js'), VJ = JSON.parse(rd('../../varliklar.json')), gok = Object.keys(VJ.paketler.gok.dosyalar), arac = Object.keys(VJ.paketler.arac.dosyalar);
  const metaOf = (slug) => { const m = new RegExp(`\\b${slug}: \\{ (tex|shape): '([^']+)'`).exec(MM); return m && gok.includes(`web/gok/${m[1] === 'tex' ? 'tex' : 'sekil'}/${m[2]}`); };
  check('büyük uyduların her birinin dokusu ya da şekil modeli var ve gok paketinde; uydu sayfası, gezegende uydu bölümü', allMoons.filter((m) => m.slug).every((m) => metaOf(m.slug))
    && fs.existsSync(new URL('../../site/app/[lang]/planets/[slug]/[moon]/page.jsx', import.meta.url)) && /MoonSection/.test(rd('../../site/app/[lang]/planets/[slug]/page.jsx')));
  const CJ = JSON.parse(rd('../../site/data/craft.json')).craft, cr = (n) => CJ.find((c) => c.name === n);
  check('araç kaydı: ≥ 180 araç; Cassini > 100 olay, Titan ve Satürn; Mars Express adıyla (Beagle 2 düştü); Curiosity aletleri (ChemCam, NSSDCA); Voyager 2 dört gezegen',
    CJ.length >= 180 && cr('Cassini').events.length > 100 && cr('Cassini').at.some((a) => a.moon === 'titan') && cr('Mars Express') && !cr('Beagle 2')
    && cr('Curiosity').instr.some((x) => /ChemCam/.test(x.n)) && new Set(cr('Voyager 2').at.map((a) => a.slug)).size === 4);
  const CL = rd('../../site/lib/craft.js'), ids = new Set(CJ.map((c) => c.tags[0]));
  const modelKeys = [...CL.matchAll(/'([^']+)': \[([^\]]+)\]/g)];
  check('3B modeller: her eşleme bir araca gider; dosyalar arac paketinde, uydu kataloğunda ya da Apollo Ay modülü', modelKeys.length >= 40 && modelKeys.every(([, tag]) => ids.has(tag))
    && [...CL.matchAll(/C\('([a-z0-9_]+)'/g)].every(([, k]) => k === 'apollo_lm' || arac.includes(`web/models/craft/${k}.glb`)) && /web\/models\/lander\.glb/.test(rd('../../site/scripts/modeller.mjs')));
  check('araç sayfası, arama (uydular ve araçlar), site haritası, haftalık iş akışı (craft, payloads)', fs.existsSync(new URL('../../site/app/[lang]/planets/craft/[id]/page.jsx', import.meta.url))
    && /mo: BODIES/.test(rd('../../site/app/search.json/route.js')) && /cr: CRAFT/.test(rd('../../site/app/search.json/route.js')) && /MOON_PAGES/.test(rd('../../site/app/sitemap.js')) && /CRAFT/.test(rd('../../site/app/sitemap.js'))
    && /craft\.json site\/data\/payloads\.json/.test(rd('../../.github/workflows/site-veri.yml')));
  // görev yolları (JPL Horizons + GCAT şematik)
  const YJ = JSON.parse(rd('../../site/data/yollar.json')), all = Object.values(YJ.scenes).flat(), real = all.filter((t) => t.file);
  const yol = (f) => JSON.parse(rd(`../../site/public/yol/${f}`)), rmin = (s) => { let m = Infinity; for (let i = 0; i < s.p.length; i += 3) m = Math.min(m, Math.hypot(s.p[i], s.p[i + 1], s.p[i + 2])); return m; };
  check('yollar: ≥ 15 sahne, ≥ 60 gerçek yol; her gerçek yolun dosyası var, kesitler zaman sıralı; şematiklerin öğeleri geçerli', Object.keys(YJ.scenes).length >= 15 && real.length >= 60
    && real.every((t) => fs.existsSync(new URL(`../../site/public/yol/${t.file}`, import.meta.url)) && yol(t.file).seg.every((s) => s.t.length * 3 === s.p.length && s.t.every((x, i, a) => !i || a[i - 1] <= x)))
    && all.filter((t) => t.el).every((t) => t.el.rp >= 0.99 && t.el.e >= 0 && (t.el.type === 'hyp' ? t.el.e > 1 : t.el.e < 1)));
  const trk = (place, id) => (YJ.scenes[place] || []).find((t) => t.id === id);
  check('yollar: Voyager 2 Neptün’ü bulut tepesinin ~4 500 km üstünden geçer; Cassini Satürn’de varış + son yörünge; Huygens Titan’a iner; Curiosity Mars’a; MRO bilim yörüngesi',
    rmin(yol(trk('neptune', '1977-076').file).seg[0]) < 1.25 && yol(trk('saturn', '1997-061').file).seg.length === 2 && rmin(yol(trk('saturn/titan', '1997-061').file).seg[0]) < 1.01
    && !!(trk('mars', '2011-070') && trk('mars', '2011-070').file && rmin(yol(trk('mars', '2011-070').file).seg[0]) < 1.01) && yol(trk('mars', '2005-029').file).seg.some((s) => s.kind === 'science')
    && (YJ.moons.saturn || []).some((m) => m.slug === 'titan' && Math.abs(m.a - 20.98) < 0.2));
  check('yollar sahnesi: gezegen, uydu ve araç sayfalarında; renkler belirteçten; haftalık iş akışında', /TrajectoryScene/.test(rd('../../site/app/[lang]/planets/[slug]/page.jsx')) && /TrajectoryScene/.test(rd('../../site/app/[lang]/planets/[slug]/[moon]/page.jsx'))
    && /CraftTrajectories/.test(rd('../../site/app/[lang]/planets/craft/[id]/page.jsx')) && /--on-cobalt/.test(rd('../../site/components/trajectoryScene3d.js')) && /yollar\.mjs/.test(rd('../../.github/workflows/site-veri.yml')));
  // küçük cisim görevleri (data/planets.json small: JPL SBDB + GCAT; yollar cismin şekil modeli çevresinde)
  const SB = PJ.small || [], sbOf = (slug) => SB.find((x) => x.slug === slug) || {}, sbR = (slug) => (sbOf(slug).D || 1) / 2;
  check('küçük cisimler: ≥ 15 cisim; Bennu’da OSIRIS-REx yörünge + iniş, 67P’de Rosetta, Didymos’ta DART çarpması; tahmini çaplar işaretli; şekil modeli adresi',
    SB.length >= 15 && SB.every((x) => x.slug && x.des && ['asteroid', 'comet', 'tno'].includes(x.kind) && x.missions.length)
    && sbOf('bennu').missions.some((m) => m.name === 'OSIRIS-REx' && m.kinds.includes('orbit') && m.kinds.includes('landed'))
    && sbOf('67p').missions.some((m) => m.name === 'Rosetta') && sbOf('didymos').missions.some((m) => m.name === 'DART' && m.kinds.includes('impact'))
    && SB.filter((x) => x.Dest).every((x) => x.H != null) && sbOf('bennu').ast === 'bennu' && sbOf('67p').shape === '67p.glb'
    && CJ.find((c) => c.id === '2004-006').at.some((a) => a.sb === '67p'));
  // Güneş yönü çizilen her gerçek kesit boyunca en çok 4 günde bir (uzun kesitte 200 örnek; yolyonelim.mjs): yalnız yıllık örnekle Merkür'ün ışığı yanlış yönden gelir
  const gunesSik = (place) => { const S = YJ.bodies[place].sun.map((q) => q[0]), DK = 60000, G = 864e5;
    return YJ.scenes[place].filter((t) => t.file).flatMap((t) => yol(t.file).seg).every((s) => { const [a, b] = [s.t[0], s.t[s.t.length - 1]].map((m) => Date.parse(s.t0) + m * DK), en = Math.max(4 * G, (b - a) / 200) + DK;
      return S[0] <= a + DK && S[S.length - 1] >= b - DK && S.every((t, i) => !i || t <= a + DK || S[i - 1] >= b - DK || t - S[i - 1] <= en); }); };
  check('küçük cisim yolları: Rosetta Steins’i ~600 km’den (Horizons; GCAT 803), Lutetia’yı ~3 200 km’den geçer; OSIRIS-REx Bennu’ya iner gibi yaklaşır; Güneş yönü yol aralığında sık',
    Math.abs(rmin(yol(trk('sb/steins', '2004-006').file).seg[0]) * sbR('steins') - sbR('steins') - 600) < 200
    && Math.abs(rmin(yol(trk('sb/lutetia', '2004-006').file).seg[0]) * sbR('lutetia') - sbR('lutetia') - 3164) < 300
    && rmin(yol(trk('sb/bennu', '2016-055').file).seg[0]) < 3 && YJ.bodies['sb/bennu'].wd > 0 && ['mercury', 'sb/bennu'].every(gunesSik));
  const sbPage = rd('../../site/app/[lang]/planets/small-bodies/[slug]/page.jsx'), tjs = rd('../../site/components/trajectoryScene3d.js');
  check('küçük cisim sayfaları: dizin ve kayıt (şekil modeli, yollar, görevler); sahnede şekil modeli; araç sayfası, asteroit kaydı, arama, site haritası bağlı; iki dilde',
    fs.existsSync(new URL('../../site/app/[lang]/planets/small-bodies/page.jsx', import.meta.url)) && /TrajectoryScene/.test(sbPage) && /ModelViewer/.test(sbPage) && /MissionTable/.test(sbPage)
    && /body\.model/.test(tjs) && /ucAgaci\(THREE, await modelYukle\(url/.test(tjs) && /small-bodies/.test(rd('../../site/components/Place.jsx')) && /small-bodies/.test(rd('../../site/components/AsteroidRecord.jsx'))
    && /small-bodies/.test(araKodu) && /SMALL/.test(rd('../../site/app/search.json/route.js')) && /small-bodies/.test(rd('../../site/app/sitemap.js'))
    && ['title', 'lead', 'kinds', 'rows', 'estNote', 'tjNote', 'msLead', 'src'].every((k) => en.sb[k] && tr.sb[k]) && !!en.ms.sbLink && !!tr.ms.sbLink);
  // görevler (data/gorevler.json: GCAT, her yörünge ve derin uzay fırlatması; /missions)
  const GV = JSON.parse(rd('../../site/data/gorevler.json')).missions, gv = (tag) => GV.find((m) => m.tag === tag) || {}, MI = await import('../../site/lib/missionId.js');
  check('görevler: ≥ 7 000 fırlatma, tarih sıralı, kimlikler tekil ve etiketten; Sputnik 1957-10-04 SSCB; Vostok ve Apollo 11 insanlı; Rosetta gezegen görevi ve araç sayfasına bağlı',
    GV.length >= 7000 && GV.every((m, i) => !i || GV[i - 1].d <= m.d) && new Set(GV.map((m) => m.id)).size === GV.length && GV.every((m) => !m.tag || m.id === MI.missionId(m.tag))
    && gv('1957 ALP').d === '1957-10-04' && gv('1957 ALP').cc.includes('SU') && gv('1961 MU').kind === 'crew' && gv('1969-059').kind === 'crew' && gv('1969-059').n === 'Apollo 11'
    && gv('2004-006').kind === 'planet' && gv('2004-006').cr === '2004-006' && GV.filter((m) => m.kind === 'crew').length >= 300 && GV.every((m) => ['S', 'F', 'P'].includes(m.ok) && Array.isArray(m.p) && m.cc.length));
  const gvPage = rd('../../site/app/[lang]/missions/[id]/page.jsx') + rd('../../site/components/missionSections.jsx'), gvLib = rd('../../site/lib/gorevler.js');
  check('görev sayfaları: dizin (API ile sayfalı süzme: tür, ülke, on yıl, sonuç, roket) ve kayıt; menü, arama, site haritası, haftalık iş akışı; uydu, üs, roket ve araç sayfalarından bağlı; iki dilde',
    fs.existsSync(new URL('../../site/app/[lang]/missions/page.jsx', import.meta.url)) && /MissionBrowser/.test(rd('../../site/app/[lang]/missions/page.jsx')) && /ElementBlock/.test(gvPage)
    && /parseMsQuery/.test(rd('../../site/app/api/missions/route.js')) && ['kind', 'country', 'decade', 'ok', 'lv'].every((k) => gvLib.includes(`${k}:`)) && /\['missions', `\/\$\{lang\}\/missions`\]/.test(rd('../../site/components/Masthead.jsx'))
    && /api\/missions\?find/.test(araKodu) && /MISSIONS/.test(rd('../../site/app/sitemap.js')) && /gorevler\.mjs/.test(rd('../../.github/workflows/site-veri.yml'))
    && /missionHref/.test(rd('../../site/components/satRows.jsx')) && /missionHref/.test(rd('../../site/app/[lang]/launches/sites/[slug]/page.jsx')) && /missionHref/.test(rd('../../site/app/[lang]/rockets/[slug]/page.jsx')) && /missionHref/.test(rd('../../site/app/[lang]/planets/craft/[id]/page.jsx'))
    && ['title', 'lead', 'kinds', 'ok', 'orb', 'f', 'cols', 'rows', 'payT', 'src'].every((k) => en.gv[k] && tr.gv[k]) && !!en.nav.missions && !!tr.nav.missions && !!en.cc.linkT.ms && !!tr.cc.linkT.ms
    && !/\[''\s*,\s*[A-Za-z]/.test(gvPage));
  // öne çıkan görevler (data/gorevler-ozel.json: elle derlenmiş, iki dilde açıklama ve olaylar, kaynaklı)
  const OZ = JSON.parse(rd('../../site/data/gorevler-ozel.json')).missions;
  check('öne çıkan görevler: ≥ 40 görev, her biri kayıtlı ve işaretli; iki dilde açıklama, ilk olay fırlatma günü, kaynak bağlantısı; Sputnik 1 adıyla; sayfada açıklama, olaylar, kaynaklar ve 3B model; dizinde kartlar ve süzgeç',
    Object.keys(OZ).length >= 40 && Object.entries(OZ).every(([k, o]) => { const m = GV.find((x) => x.id === k); return m && m.fe === 1 && o.s.en && o.s.tr && o.s.en !== o.s.tr && o.e.length && o.e[0][0] === m.d && o.e.every((e) => e.length === 3 && /^\d{4}-\d{2}-\d{2}$/.test(e[0]) && e[1] && e[2]) && o.src.length && o.src.every((u) => /^https:\/\//.test(u)); })
    && gv('1957 ALP').n === 'Sputnik 1' && /featured\(m\)/.test(gvPage) && /CraftModels/.test(gvPage) && /FEATURED/.test(rd('../../site/app/[lang]/missions/page.jsx')) && /r\.m\.fe/.test(gvLib)
    && ['fe', 'feT', 'feLead', 'sumT', 'evT', 'srcT'].every((k) => en.gv[k] && tr.gv[k]));
  // Türkçe makine çevirileri (data/ceviri-tr.json; scripts/ceviri.mjs, NVIDIA API): özgün metnin özetiyle; sayfada notla, özgünü açılır kutuda
  const CEV = JSON.parse(rd('../../site/data/ceviri-tr.json')), cevPage = rd('../../site/app/[lang]/astronauts/[slug]/page.jsx');
  check('Türkçe çeviriler: her kayıt özetli ve İngilizce ay adı içermez; astronot ve görev sayfasında Türkçe metin, makine çevirisi notu ve özgün metin; betik denetimli ve kaldığı yerden sürer',
    Object.values(CEV.items).every((x) => /^[0-9a-f]{12}$/.test(x.h) && x.tr && !/\b(January|February|March|April|June|July|August|September|October|November|December)\b/.test(x.tr.replace(/Long March/g, '')))
    && /trOf\(`as:/.test(cevPage) && /trOf\(`ms:/.test(rd('../../site/components/missionSections.jsx')) && /as__orig/.test(cevPage) && !!tr.as.mtNote && !!en.as.orig
    && /function check\(src, tr\)/.test(rd('../../site/scripts/ceviri.mjs')) && /thinking: false/.test(rd('../../site/scripts/ceviri.mjs')));
  // insanlı uçuşlar ve astronotlar (data/insanli.json: Launch Library 2; ekip görev kayıtlarına bağlı)
  const INS = JSON.parse(rd('../../site/data/insanli.json')), asr = (s) => INS.astronauts.find((a) => a.slug === s) || {};
  const AS_EK = rd('../../site/lib/astronotKural.js');
  check('insanlı uçuşlar: ≥ 400 uçuş, ≥ 700 astronot; Gagarin Sovyet, Vostok 1’in tek kişisi; Apollo 11 üç kişi ve görev kaydına bağlı; Challenger ve Artemis II ekipli; alt yörünge insanlı uçuşlar görev listesinde',
    INS.flights.length >= 400 && INS.astronauts.length >= 700 && asr('yuri-gagarin').cc.includes('SU') && asr('neil-armstrong').nf === 2
    && (gv('1961 MU').crew || []).map((c) => c[0]).join() === 'yuri-gagarin' && (gv('1969-059').crew || []).length === 3 && (gv('2026-069').crew || []).length === 4
    && GV.some((m) => m.kind === 'crew' && m.ok === 'F' && (m.crew || []).length === 7) && GV.filter((m) => m.sub && m.kind === 'crew' && m.crew).length >= 80
    && GV.filter((m) => m.crew).every((m) => m.crew.every(([s]) => INS.astronauts.some((a) => a.slug === s) || AS_EK.includes(`slug: '${s}'`))));   // LL2'de olmayan kişi: lib/astronotKural.js
  check('astronot sayfaları: dizin (ülke, durum, tür süzgeci; uçmuş anahtarı) ve kayıt (simgeli blok, uçuşlar görev kaydına bağlı, özgeçmiş İngilizce işaretli); görev sayfasında ekip; arama, site haritası, haftalık iş akışı',
    /AstronautBrowser/.test(rd('../../site/app/[lang]/astronauts/page.jsx')) && /flightsOf/.test(rd('../../site/app/[lang]/astronauts/[slug]/page.jsx')) && /lang="en"/.test(rd('../../site/app/[lang]/astronauts/[slug]/page.jsx'))
    && /crewOf\(m\)/.test(rd('../../site/app/[lang]/missions/[id]/page.jsx')) && /ASTRONAUTS/.test(rd('../../site/app/sitemap.js')) && /ASTRONAUTS/.test(rd('../../site/app/search.json/route.js'))
    && /insanli\.mjs/.test(rd('../../.github/workflows/site-veri.yml')) && ['title', 'lead', 'st', 'ty', 'rows', 'crewT', 'roles', 'src'].every((k) => en.as[k] && tr.as[k]) && !!en.cc.linkT.as
    && !/\[''\s*,\s*[A-Za-z]/.test(rd('../../site/app/[lang]/astronauts/[slug]/page.jsx')));
  const mod = rd('../../site/scripts/modeller.mjs');
  check('modeller: Release’te henüz olmayan paket (404) için derleme düşmez, sınırlı süre bekler (iş akışı yüklerken Vercel derlemesi)', /r\.status === 404 && w < WAIT_404/.test(mod) && /WAIT_404 = \d+, WAIT_404_MS = \d/.test(mod));
  check('gezegen sayfaları: dizin, kayıt, dokulu küre; dokular derlemede (modeller.mjs) ve git dışı; menü, arama, site haritası, haftalık iş akışı', fs.existsSync(new URL('../../site/app/[lang]/planets/[slug]/page.jsx', import.meta.url))
    && /PlanetGlobe/.test(rd('../../site/app/[lang]/planets/[slug]/page.jsx')) && ['planets/venus.jpg', 'moon_color_lo.webp', 'earth_day_lo.webp', 'web/gok/gezegen/'].every((f) => mod.includes(f)) && !/mars\.jpg|saturn_ring\.png/.test(mod)
    && /\/site\/public\/tex\//.test(rd('../../.gitignore')) && /\['planets', `\/\$\{lang\}\/planets`\]/.test(rd('../../site/components/Masthead.jsx')) && /'\/planets'/.test(araKodu)
    && /planets/.test(rd('../../site/app/sitemap.js')) && /gezegenler\.mjs/.test(rd('../../.github/workflows/site-veri.yml')) && !!en.pl.kinds.rover && !!tr.pl.kinds.landFail);
}
// 5m) fiziksel değişken şemaları (vizBody.jsx, vizRows.jsx): gezegen, uydu, uzay aracı, roket, üs ve fırlatma satırlarında açıklama
{
  const VB = rd('../../site/components/vizBody.jsx'), VR = rd('../../site/components/vizRows.jsx');
  const k2 = ['r', 'rSmall', 'massE', 'massM', 'rho', 'g', 'vesc', 'rot', 'ob', 'temp', 'temp1bar', 'p', 'moons', 'aMoon', 'qQ', 'perMoon', 'ma', 'me', 'mi', 'mP', 'frame', 'dry', 'len', 'dia', 'span', 'shape', 'bus', 'mfr', 'motor', 'close', 'rh', 'rd', 'rm', 'thrust', 'leo', 'sso', 'gto', 'rate', 'grot', 'minInc', 'geo', 'extra', 'range'];
  check('fiziksel şemalar: her açıklama iki dilde, birbirinden farklı; ters dönüş, dev gezegen ve başvuru düzlemine göre değişen cümleler; biçim kodu sözlüğü aynı anahtarlarla',
    k2.every((k) => en.vz2[k] && tr.vz2[k]) && en.vz2.rot(true) !== en.vz2.rot(false) && /backwards/.test(en.vz2.rot(true)) && /Ters yönde döner/.test(tr.vz2.rot(true)) && /1 bar/.test(en.vz2.g(true, true)) && !/100 kg/.test(en.vz2.g(false, false))
    && /Laplace/.test(en.vz2.mi('Laplace')) && /ekvatoruna/.test(tr.vz2.mi('equatorial')) && /ekliptiğe/.test(tr.vz2.mi('ecliptic')) && en.vz2.frame('Laplace') !== en.vz2.frame('equatorial')
    && Object.keys(en.vz2.shapeTok).join() === Object.keys(tr.vz2.shapeTok).join() && en.vz2.shapeTok.pan === 'solar panel' && /AOCS/.test(en.vz2.motor(true)) && !/AOCS/.test(tr.vz2.motor(false)));
  const planetKeys = ['R.r', 'R.mass', 'R.rho', 'R.g', 'R.vesc', 'R.rot', 'R.ob', 'R.p', 'R.alb', 'R.moons', 'R.e', 'R.i', 'R.per', 'R.a', 'R.qQ', 'R.aMoon', 'R.temp1bar'];
  check('fiziksel şemalar: gezegen (yarıçap, kütle, yoğunluk, çekim, kaçış hızı, dönme, eğiklik, sıcaklık, basınç, yansıtma, uydu sayısı, yörünge), uydu (… başvuru düzlemi) ve araç satırları eşlemde',
    planetKeys.every((k) => VR.includes(`[${k}]`) || VR.includes(`vz[${k}]`) || VR.includes(`? ${k} :`)) && ['R.frame', 'R.P', 'R.shape', 'R.bus', 'R.motor', 'R.dry', 'R.span'].every((k) => VR.includes(`[${k}]`))
    && /<Globes/.test(VR) && /<Tilt deg=\{b\.obliquity\}/.test(VR) && /<Rotation h=\{D\.rotH\} retro=\{D\.retro\}/.test(VR) && /<PlaneTilt i=\{m\.i\}/.test(VR) && /<FuelSplit/.test(VR) && /<Flyby/.test(VR));
  const pg = (f) => rd(`../../site/app/[lang]/${f}`);
  check('fiziksel şemalar: gezegen, uydu, araç (ve en yakın geçiş), roket, üs, fırlatma ayrıntısı ve uydu sayfalarına bağlı',
    /withViz\(phys, vz\)/.test(pg('planets/[slug]/page.jsx')) && /withViz\(orbit, vz\)/.test(pg('planets/[slug]/page.jsx')) && /planetViz\(lang, b, slug\)/.test(pg('planets/[slug]/page.jsx'))
    && /moonViz\(lang, body, slug, m\)/.test(pg('planets/[slug]/[moon]/page.jsx')) && /withViz\(phys, vz\)/.test(pg('planets/[slug]/[moon]/page.jsx'))
    && /withViz\(spec, craftViz\(lang, main\)\)/.test(pg('planets/craft/[id]/page.jsx')) && /flybyViz\(lang, a\)/.test(pg('planets/craft/[id]/page.jsx'))
    && /rocketViz\(/.test(pg('rockets/[slug]/page.jsx')) && /withViz\(dims, vz\)/.test(pg('rockets/[slug]/page.jsx')) && /siteViz\(lang, s, E, ir\)/.test(pg('launches/sites/[slug]/page.jsx'))
    && /rocketViz\(/.test(rd('../../site/components/launchSections.jsx')) && /FuelSplit/.test(rd('../../site/components/satRows.jsx')) && /\.crw__i \{ position: relative;/.test(rd('../../site/app/globals.css')));
  check('fiziksel şemalar: SVG yalnız viz.jsx kutusuyla (aria-hidden, taşmasız), renk yalnız vz-* sınıflarından; sunucu bileşenleri (use client yok)',
    !/<svg/.test(VB) && /<Svg/.test(VB) && !/<svg/.test(VR) && !/use client/.test(VB + VR) && !/(fill|stroke)=["{]/.test(VB.replace(/className="[^"]*"/g, '')) && !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(VB + VR));
}
// 5n) element bloğunun simge sütunu: roket sayfasında boş "ikon yeri" kalmaz (ölçü ve kayıt satırlarının hepsinde simge var);
//     hiç simgesi olmayan blokta sütun çizilmez (el--nosym); simge rengi iki temada da --cobalt belirteci
{
  const RK = rd('../../site/app/[lang]/rockets/[slug]/page.jsx'), EB = rd('../../site/components/ElementBlock.jsx'), css = rd('../../site/app/globals.css');
  const symKeys = ['length', 'diameter', 'mass', 'thrust', 'leo', 'gto', 'total', 'success', 'failure', 'rate', 'first', 'last'];
  const dimsSrc = (RK.match(/const dims = \[([\s\S]*?)\n {2}\];/) || [])[1] || '', recSrc = (RK.match(/const record = \[([\s\S]*?)\n {2}\];/) || [])[1] || '';
  check('simge sütunu: roket ölçü ve kayıt satırlarının her birinde simge (boş \'\' yok), simgeler iki dilde aynı anahtarlarla ve dolu',
    !!dimsSrc && !!recSrc && !/\[''\s*,/.test(dimsSrc + recSrc) && (dimsSrc.match(/\[(Y\.\w+|'i:\w+'),/g) || []).length === 11 && (recSrc.match(/\[Y\.\w+,/g) || []).length === 7
    && symKeys.every((k) => typeof en.rk.sym[k] === 'string' && en.rk.sym[k].trim() && typeof tr.rk.sym[k] === 'string' && tr.rk.sym[k].trim())
    && Object.keys(en.rk.sym).join() === Object.keys(tr.rk.sym).join());
  // her element satırının simgesi var: ölçüde harf gösterimi, metinde ikon ("i:<ad>", Icon.jsx'te tanımlı olmalı)
  const IC = rd('../../site/components/Icon.jsx'), icNames = new Set([...IC.matchAll(/^  (\w+): \[\[/gm)].map((m) => m[1]));
  const rowFiles = ['app/[lang]/planets/[slug]/page.jsx', 'app/[lang]/planets/[slug]/[moon]/page.jsx', 'app/[lang]/planets/craft/[id]/page.jsx', 'app/[lang]/planets/small-bodies/[slug]/page.jsx',
    'app/[lang]/launches/sites/[slug]/page.jsx', 'app/[lang]/satellites/[id]/page.jsx', 'app/[lang]/rockets/[slug]/page.jsx', 'components/satRows.jsx', 'components/asteroidRows.jsx', 'components/launchRows.jsx'].map((f) => rd(`../../site/${f}`)).join('\n');
  const usedIc = [...rowFiles.matchAll(/\['i:(\w+)'/g)].map((m) => m[1]);
  check('simge sütunu: hiçbir sayfada simgesi boş element satırı yok; kullanılan her ikon tanımlı', !/\[''\s*,\s*[A-Za-z]/.test(rowFiles) && usedIc.length > 60 && usedIc.every((n) => icNames.has(n)));
  check('simge sütunu: simgesiz blokta sütun yok (el--nosym), simgeli blokta boş hücre hizayı korur; fırlatma ayrıntısında LEO/SSO/GTO simgeli; renk --cobalt (açık ve koyu temada tanımlı)',
    /const hasSym = shown\.some\(\(r\) => r\[0\]\)/.test(EB) && /el--nosym/.test(EB) && /hasSym && sym \? <span className="el__sym">/.test(EB) && /ElIcon/.test(EB)
    && /\['LEO', F\.leo/.test(rd('../../site/components/launchRows.jsx')) && /\['GTO', F\.gto/.test(rd('../../site/components/launchRows.jsx'))
    && /\.el__sym \{[^}]*color: var\(--cobalt\)/.test(css) && (css.match(/--cobalt: #/g) || []).length >= 3);
}
// 5o) Plüton'un dokusu bütün küre (kullanıcı: "Plüton'un bir yarısı yok gibi"): eski doku (doku paketi, planets/pluto.jpg) yalnız New Horizons'ın
//     yakın yarıküresiydi, gerisi siyah. Yenisi NASA Eyes küp haritasından (kup_esdik.py; gok paketi, web/gok/gezegen/pluto.webp): uzak yüz düşük
//     çözünürlükle, görüntülenmemiş güney (Eyes'ın uydurma dolgusu) gri; sayfada iki dilde not; dizinde disk kalbe ortalı
{
  const MM = rd('../../site/lib/planets.js'), KE = rd('../../tools/model/kup_esdik.py'), mod = rd('../../site/scripts/modeller.mjs'), IX = rd('../../site/app/[lang]/planets/page.jsx');
  const pl = (MM.match(/^\s*pluto: \{[^}]*\}/m) || [''])[0], gok = JSON.parse(rd('../../varliklar.json')).paketler.gok;
  check('Plüton: doku bütün küre (NASA Eyes 134340_pluto küpü → 4096×2048, görüntülenmemiş güney gri), gok paketinde; eski yarım doku kullanılmıyor',
    /tex: 'pluto\.webp'/.test(pl) && /partial: true/.test(pl) && /face: 180/.test(pl) && /^[0-9a-f]{64}$/.test(gok.dosyalar['web/gok/gezegen/pluto.webp'] || '')
    && /'pluto': '134340_pluto'/.test(KE) && /GEZEGEN = \{'pluto': 4096\}/.test(KE) && /GRI_DOLGU = \{'pluto'\}/.test(KE) && /def gri_dolgu/.test(KE) && /np\.frexp/.test(KE)
    && /'gok-gezegen'/.test(mod) && !/planets\/pluto\.jpg/.test(mod) && /wantIn\.get\(OUT\)/.test(mod));
  check('Plüton: sayfada gri alanların notu iki dilde; dizinde disk ve şerit META.face boylamına ortalı (derlemede sararak kesilir)',
    /New Horizons/.test(en.pl.partial) && /polar night/.test(en.pl.partial) && /kutup gecesi/.test(tr.pl.partial) && en.pl.partial !== tr.pl.partial
    && /META\[slug\]\.partial \? <p className="note">\{P\.partial\}/.test(rd('../../site/app/[lang]/planets/[slug]/page.jsx'))
    && /diskTex\(META\[b\.slug\]\.tex\)/.test(IX) && /face: Number/.test(rd('../../site/scripts/diskler.mjs')) && /% w\)/.test(rd('../../site/scripts/diskler.mjs')) && /Eyes on the Solar System/.test(en.pl.src('x', 'y')) && /Eyes on the Solar System/.test(tr.pl.src('x', 'y')));
}
// 5o2) gezegen küreleri (kullanıcı: "3d sini iyileştirsin tabi ki varsa data yoksa sallamasyon olmasın"): her doku belgeli kaynaktan, pakette, iki dilde anlatılır
{
  const GD = rd('../../tools/model/gezegen_doku.py'), gok = JSON.parse(rd('../../varliklar.json')).paketler.gok.dosyalar, wf = rd('../../.github/workflows/gezegen-varliklari.yml'), slugs = ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
  check('gezegen küreleri: dokular betikten ve gok paketinde; iş akışı üretir; her kürenin kaynağı ve eksiği iki dilde; kaynaklar sayfasında',
    ['mercury', 'mercury_normal', 'venus_radar', 'earth_viirs', 'earth_bluemarble', 'mars', 'mars_normal', 'jupiter', 'saturn'].every((n) => gok[`web/gok/gezegen/${n}.webp`] && gok[`web/gok/gezegen/${n}_2k.webp`])
    && ['moon_normal', 'saturn_ring', 'uranus', 'neptune'].every((n) => gok[`web/gok/gezegen/${n}.webp`]) && (wf.match(/tools\/model\/gezegen_doku\.py/g) || []).length >= 3
    && slugs.every((s) => en.pl.globe[s] && tr.pl.globe[s] && en.pl.globe[s] !== tr.pl.globe[s]) && Object.keys(en.pl.layers).join() === Object.keys(tr.pl.layers).join()
    && ['PIA07782', 'PIA11141', 'PIA11142', 'PIA00032', 'PIA00046'].every((k) => GD.includes(k) && en.pl.src('x', 'y').includes(k) && tr.pl.src('x', 'y').includes(k)));
}
// 5p) ülke bilgisi ve ülke süzgeci (kullanıcı: "tüm roket, misyonlara ve uydulara ülke bilgisi de eklesin, ülkelerin uydularını, roketlerini
//     ya da misyonlarını görebilelim"): GCAT devlet kodları → lib/country.js anahtarı (ISO; SU ve I-ESA gibi kuruluşlar kendi kodlarıyla),
//     uydu (satcat State), roket (üreticinin orgs StateCode'u; Ariane ve Vega ayrıca ESA), gezegen görevi (parçaların lprcat/landercat State'i)
{
  const Co = await import('../../site/lib/country.js'), SBc = await import('../../site/lib/satstats-build.js');
  const SiteL = rd('../../site/lib/sites.js'), CRJ = JSON.parse(rd('../../site/data/craft.json')).craft, PLJ = JSON.parse(rd('../../site/data/planets.json'));
  const RKJ = JSON.parse(rd('../../site/data/rockets.json')).vehicles, ccOf = (c) => Co.ccKeys(c.state);
  check('ülke: GCAT kodu → ortak anahtar (J → JP, UK → GB, F → FR, "US?" → US, SU ve I-ESA olduğu gibi); adlar iki dilde, çok uluslu kuruluşlar grup adıyla',
    Co.ccKey('J') === 'JP' && Co.ccKey('UK') === 'GB' && Co.ccKey('F') === 'FR' && Co.ccKey('US?') === 'US' && Co.ccKey('SU') === 'SU' && Co.ccKey('I-ESA') === 'I-ESA' && Co.ccKey('-') === null && Co.ccKey('') === null
    && Co.countryLabel('en', 'JP') === 'Japan' && Co.countryLabel('tr', 'JP') === 'Japonya' && Co.countryLabel('tr', 'SU') === 'Sovyetler Birliği' && Co.countryLabel('en', 'I-ESA') === 'Europe (ESA)'
    && Co.countryLabel('tr', 'I-ESA') === 'Avrupa (ESA)' && Co.countryLabel('tr', 'I-EUM') === 'Avrupa (EUMETSAT)' && Co.countryLabel('tr', 'TR') === 'Türkiye'
    && Co.validCc('JP') && Co.validCc('I-ESA') && !Co.validCc('<x>') && !Co.validCc('jp') && !Co.validCc('A'.repeat(12))
    && /import \{ countryName \} from '\.\/country\.js'/.test(SiteL) && !/Intl\.DisplayNames/.test(SiteL) && SBc.countryLabels('J').en === 'Japan' && SBc.countryLabels('SU').tr === 'Sovyetler Birliği' && SBc.countryLabels('I-ESA').en === 'Europe (ESA)');
  const rk = (n) => Co.rocketCountries(RKJ.find((v) => v.name === n));
  check('roket ülkesi: her roketin GCAT üretici devleti var; Falcon 9 ABD, Chang Zheng Çin, H3 Japonya, PSLV Hindistan, Soyuz-2 Rusya; Ariane Avrupa (ESA) + Fransa, Vega Avrupa (ESA) + İtalya',
    RKJ.length > 60 && RKJ.every((v) => Array.isArray(v.state) && v.state.length && Co.rocketCountries(v).length) && rk('Falcon 9').join() === 'US'
    && RKJ.filter((v) => /^Chang Zheng/.test(v.name)).every((v) => Co.rocketCountries(v).join() === 'CN') && rk('H3-22S').join() === 'JP' && rk('PSLV').join() === 'IN' && rk('Soyuz-2-1A').join() === 'RU'
    && rk('Ariane 62').join() === 'I-ESA,FR' && rk('Vega C').join() === 'I-ESA,IT' && /cc: rocketCountries\(v\)/.test(rd('../../site/lib/rockets.js'))
    && /makerState\(row\.LV_Manufacturer\)/.test(rd('../../site/scripts/roketler.mjs')) && /üretici ülkesi yok/.test(rd('../../site/scripts/roketler.mjs')));
  const cr = (n) => ccOf(CRJ.find((c) => c.name === n));
  check('görev ülkesi: her aracın parçalarından ülkesi var (ana aracınki önce); Rosetta Avrupa (ESA), Hayabusa 2 Japonya (+ Almanya, MASCOT), Chandrayaan Hindistan, Cassini ABD + ESA, Luna-1 Sovyetler Birliği',
    CRJ.length > 200 && CRJ.every((c) => ccOf(c).length) && cr('Rosetta').join() === 'I-ESA' && cr('Hayabusa 2')[0] === 'JP' && cr('Hayabusa 2').includes('DE')
    && CRJ.filter((c) => /^Chandrayaan/.test(c.name)).length >= 2 && CRJ.filter((c) => /^Chandrayaan/.test(c.name)).every((c) => ccOf(c)[0] === 'IN') && cr('Cassini').join() === 'US,I-ESA' && cr('Luna-1').join() === 'SU'
    && /missionState\(m\.tags, main \? main\.name : m\.name\)/.test(rd('../../site/scripts/gezegenler.mjs')));
  const allM = [...PLJ.bodies.flatMap((b) => [...b.missions, ...(b.moonList || []).flatMap((m) => m.missions || [])]), ...PLJ.small.flatMap((s) => s.missions)];
  const byId = new Map(CRJ.map((c) => [c.id, c])), cid = (m) => String(m.tags[0]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  check('görev ülkesi: gezegen, uydu ve küçük cisim sayfalarındaki her görev satırında aracınkiyle aynı ülkeler; görev tablosunda ülke sütunu, süzülmüş görev listesine bağlı',
    allM.length > 200 && allM.every((m) => byId.has(cid(m)) && JSON.stringify(m.state) === JSON.stringify(byId.get(cid(m)).state))
    && /<td className="txt"><CountryLinks lang=\{lang\} keys=\{ccKeys\(m\.state\)\} what="cr"/.test(rd('../../site/components/MissionTable.jsx')));
  // uydu kataloğu: ülke anahtarı, adres süzgeci, sayılı seçenekler (yukarıdaki sınama dizini IX)
  const STc = CATJ.cols.indexOf('State'), qc = (o) => SC.queryCat(IX, SC.parseCatQuery((k) => o[k])), FCc = SC.catFacets(IX);
  check('uydu ülkesi: kataloğun her uydusunda GCAT devleti; dizinde ülke anahtarı; ?country=US yalnız ABD; geçersiz anahtar yok sayılır; seçenekler sayılı; ülke sütununa göre sıralama sayfanın dilinde',
    CATJ.sats.every((r) => Co.ccKey(r[STc])) && SO.every((o) => o.gcat && Co.ccKey(o.gcat.state)) && IX.rows.find((r) => r.k === 25544).cc === 'US' && qc({ country: 'US' }).count >= 1 && qc({ country: 'US' }).rows.every((r) => r.cc === 'US')
    && qc({ country: 'ZZ' }).count === 0 && SC.parseCatQuery((k) => ({ country: '"><x' })[k]).country === '' && SC.parseCatQuery((k) => ({ country: 'I-ESA' })[k]).country === 'I-ESA'
    && FCc.countries.some(([c, n]) => c === 'US' && n >= 1) && FCc.countries.every(([c, n]) => Co.validCc(c) && n > 0) && SC.parseCatQuery((k) => ({ lang: 'tr' })[k]).lang === 'tr' && SC.CAT_SORTS.state({ ce: 'Japan', ct: 'Japonya' }, 'tr') === 'Japonya');
  const SCB = rd('../../site/components/SatCatalogBrowser.jsx'), RB = rd('../../site/components/RocketBrowser.jsx'), CB = rd('../../site/components/CraftBrowser.jsx'), Fl = rd('../../site/components/Filters.jsx');
  const Srch = await import('../../site/lib/search.js');
  check('ülke süzgeci adresten okunur ve adrese yazılır (?country=JP): uydu, roket ve görev listelerinde ortak durum (useListState); eski ?state=J bağlantısı ülkeye çevrilir',
    /readParams\(window\.location\.search, defaults\)/.test(Fl) && /replaceState/.test(Fl) && Srch.readParams('?country=JP&world=mars', { q: '', country: '', world: '' }).country === 'JP' && Srch.writeParams({ q: '', country: 'I-ESA' }, { q: '', country: '' }) === '?country=I-ESA'
    && [SCB, RB, CB].every((x) => /const DEF = \{[^}]*country: ''/.test(x) && /useListState\(DEF\)/.test(x) && /<FSelect label=\{[^}]+\} value=\{st\.country\}/.test(x))
    && /'country', 'state'/.test(SCB) && /set\('country', ccKey\(st\.state\)\)/.test(SCB) && /v\.cc\.includes\(st\.country\)/.test(RB) && /c\.cc\.includes\(st\.country\)/.test(CB) && /c\.w\.includes\(st\.world\)/.test(CB)
    && [SCB, RB, CB].every((x) => /countryLabel\(lang, /.test(x)) && /countryCounts\(lang, rows\.map/.test(RB) && /countryCounts\(lang, rows\.map/.test(CB));
  const cc3 = Co.countryCounts('tr', [['US'], ['US', 'I-ESA'], ['JP']]);
  check('ülke seçenekleri: [anahtar, ad, sayı], çoktan aza; ortak görev her ülkesinde sayılır', cc3[0][0] === 'US' && cc3[0][2] === 2 && cc3.some(([k, l, n]) => k === 'I-ESA' && l === 'Avrupa (ESA)' && n === 1) && cc3.length === 3);
  const CL = rd('../../site/components/CountryLinks.jsx'), CPg = rd('../../site/app/[lang]/planets/craft/page.jsx'), RKp = rd('../../site/app/[lang]/rockets/[slug]/page.jsx'), CRp = rd('../../site/app/[lang]/planets/craft/[id]/page.jsx'), SRw = rd('../../site/components/satRows.jsx');
  check('ayrıntı sayfaları: ülke satırı simgeli (i:globe) ve başlıkta; ad, o ülkeye süzülmüş listeye bağlı (uydu, roket, görev); bileşen kancasız (sunucu ve istemci)',
    /\?country=\$\{encodeURIComponent\(k\)\}/.test(CL) && !/use client|useState|useEffect/.test(CL) && /sat: '\/satellites', rk: '\/rockets', cr: '\/planets\/craft'/.test(CL)
    && [RKp, CRp, SRw].every((x) => /\['i:globe', /.test(x)) && /what="sat"/.test(SRw) && /what="rk"/.test(RKp) && /what="cr"/.test(CRp)
    && ['satellites/[id]', 'sat/[norad]'].every((p) => /<CountryLinks lang=\{lang\} keys=\{ccKeys\(G\.state\)\} what="sat"/.test(rd(`../../site/app/[lang]/${p}/page.jsx`)))
    && en.cc.linkT.sat('Japan') === 'Satellites: Japan' && tr.cc.linkT.rk('Japonya') === 'Roketler: Japonya' && tr.cc.linkT.cr('Avrupa (ESA)') === 'Gezegen görevleri: Avrupa (ESA)' && tr.cc.linkT.ms('Japonya') === 'Fırlatmalar ve görevler: Japonya');
  check('görev dizini /planets/craft: bütün araçlar, ülke ve hedef süzgeci, sitemap\'te, gezegenler dizininden ve araç sayfasından bağlı; site araması ülke adını süzülmüş listelere bağlar',
    /CraftBrowser lang=\{lang\} rows=\{rows\} worlds=\{worlds\}/.test(CPg) && /cc: craftCountries\(c\)/.test(CPg) && /^'use client'/.test(CB) && /'\/planets\/craft', 'monthly'/.test(rd('../../site/app/sitemap.js'))
    && /planets\/craft`\}>\{L\.cc\.homeLink\}/.test(rd('../../site/app/[lang]/planets/page.jsx')) && /<Crumb [^\n]*\['\/planets\/craft', L\.cc\.title\]/.test(CRp)
    && /cc: countries\(\)/.test(rd('../../site/app/search.json/route.js')) && /CC\.searchWhat\[w\]/.test(araKodu)
    && /Huygens/.test(en.cc.note) && /Huygens/.test(tr.cc.note) && /Sovyetler Birliği/.test(tr.cc.note) && /Ariane/.test(tr.cc.rkNote));
}

check('görev sayfası: gezegen aracı görevinde gidilen yerler bağlantılı, 3B yörünge bölümü; yer adı yardımcısı iki sayfada ortak',
  (() => { const ms = rd('../../site/components/missionSections.jsx'), cr = rd('../../site/app/[lang]/planets/craft/[id]/page.jsx'), pl = rd('../../site/components/Place.jsx'), pn = rd('../../site/lib/placeName.js');
    return /CraftTrajectories/.test(ms) && /craftScenes\(m\.cr\)/.test(ms) && /<Place /.test(ms) && /m\.to/.test(ms) && /\.\/Place'/.test(ms) && /components\/Place'/.test(cr)
      && !/function placeName/.test(cr) && !/function placeName/.test(ms) && /export function placeName/.test(pn) && /lib\/placeName'/.test(pl) && /planets\/small-bodies\//.test(pl) && /earth/.test(pl) && /L\.tj\.craftTitle/.test(ms); })());
// 5x) görev ve astronot istatistiği (/missions/stats)
{
  const GP = rd('../../site/app/[lang]/missions/stats/page.jsx'), GC = rd('../../site/components/GvStats.jsx'), GL = rd('../../site/lib/gvstats.js');
  const keys = ['title', 'description', 'lead', 'link', 'ccT', 'okT', 'kindT', 'crewT', 'timeT', 'evaT', 'ccPT', 'src', 'note', 'table', 'grp', 'ok', 'crew'];
  check('görev istatistiği: sayfa var, veri kitaplıklarını (gorevler, insanli, duration) kullanır, grafikler sunucuda; yazılı renk yok, seri simgeleri',
    /lib\/gvstats/.test(GP) && /from '\.\/gorevler\.js'/.test(GL) && /from '\.\/insanli\.js'/.test(GL) && /fmtDur/.test(GP) && /countryLabel/.test(GP) && /current="missions"/.test(GP)
    && /StackChart/.test(GP) && /RankList/.test(GP) && !/use client/.test(GC) && !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(GC + GP) && /ser--1/.test(GP) && /\/astronauts\/\$\{a\.s\}/.test(GP)
    && /role=\{link \? 'group' : 'img'\}/.test(GC) && /<figcaption>/.test(GC) && /<table>/.test(GC) && /overflow-x: auto/.test(rd('../../site/app/globals.css')));
  check('görev istatistiği: gvs sözlüğü iki dilde aynı anahtarlarla; başlık ve açıklama dolu',
    keys.every((k) => en.gvs[k] != null && tr.gvs[k] != null) && Object.keys(en.gvs).join() === Object.keys(tr.gvs).join() && Object.keys(en.gvs.grp).join() === Object.keys(tr.gvs.grp).join()
    && en.gvs.title !== tr.gvs.title && /GCAT/.test(en.gvs.src('a', 'b', 'c')) && /Launch Library 2/.test(tr.gvs.src('a', 'b', 'c')));
  check('görev istatistiği: görevler dizininden ve astronotlar dizininden bağlı, sitemap\'te, site aramasında',
    /missions\/stats`\}>\{L\.gvs\.link/.test(rd('../../site/app/[lang]/missions/page.jsx')) && /missions\/stats`\}>\{L\.gvs\.link/.test(rd('../../site/app/[lang]/astronauts/page.jsx'))
    && /'\/missions\/stats'/.test(rd('../../site/app/sitemap.js')) && /'\/missions\/stats', L\.gvs\.title/.test(araKodu));
}

// görev programları (lib/programs.js): adı, uzay aracı kodu, yük adı, roket, tür ve tarihe bakan açık kurallar; her görev en çok bir programda
{
  const PG = await import('../../site/lib/programs.js'), CoP = await import('../../site/lib/country.js');
  const MS = JSON.parse(rd('../../site/data/gorevler.json')).missions, P = PG.PROGRAMS, slugOf = (id) => { const m = MS.find((x) => x.id === id); return m ? (PG.programOf(m) || {}).slug : undefined; };
  const sentences = (s) => s.split(/[.!?](?:\s|$)/).filter((x) => x.trim()).length;
  check('programlar: ≥ 30, kısa adları tekil, dört gruptan her biri dolu; her programın iki dilde adı ve 2-3 cümlelik açıklaması, 1-2 https kaynağı, geçerli ülke anahtarı, kuruluşu ve kuralı',
    P.length >= 30 && new Set(P.map((p) => p.slug)).size === P.length && PG.GROUPS.every((g) => P.some((p) => p.group === g)) && P.every((p) => PG.GROUPS.includes(p.group) && /^[a-z-]+$/.test(p.slug)
      && ['en', 'tr'].every((l) => p.name[l] && p.desc[l] && sentences(p.desc[l]) >= 2 && sentences(p.desc[l]) <= 3) && p.desc.en !== p.desc.tr && p.src.length >= 1 && p.src.length <= 2 && p.src.every((u) => /^https?:\/\//.test(u))
      && p.cc.length && p.cc.every((k) => CoP.validCc(k)) && p.ag.length && p.rule.length && p.rule.every((r) => Object.keys(r).length && Object.entries(r).every(([k, v]) => (['n', 'hw', 'lv', 'p'].includes(k) ? v instanceof RegExp : ['kind', 'cc', 'from', 'to'].includes(k))))));
  check('programlar: bilinen görevler doğru programda (Apollo 11, Apollo-Soyuz, Vostok 1, STS-1, Chang\'e-4, Starlink, Mercury, Gemini, Skylab, Soyuz 19, Crew-1, Tianzhou-1, Venera 7, Zond-2, Luna 25, Pioneer 10...)',
    slugOf('1969-059') === 'apollo' && slugOf('1975-066') === 'apollo' && slugOf('1975-065') === 'soyuz' && slugOf('1961-mu') === 'vostok' && slugOf('1981-034') === 'shuttle' && slugOf('2018-103') === 'change' && slugOf('2019-029') === 'starlink'
    && slugOf('1962-gam') === 'mercury' && slugOf('1965-024') === 'gemini' && slugOf('1973-032') === 'skylab' && slugOf('1973-027') === 'skylab' && slugOf('2020-084') === 'crew-dragon' && slugOf('2019-011') === 'crew-dragon' && slugOf('2017-021') === 'tianzhou'
    && slugOf('1970-060') === 'venera' && slugOf('1964-078') === 'mars-soviet' && slugOf('2023-118') === 'luna' && slugOf('1972-012') === 'pioneer' && slugOf('1964-065') === 'voskhod' && slugOf('2003-045') === 'shenzhou' && slugOf('2022-156') === 'artemis'
    && slugOf('2001-029') === undefined && slugOf('1957 ALP') === undefined);
  check('programlar: kural koşulları (ad, donanım, roket, yük, tür, ülke, tarih aralığı) hepsi birlikte; yön sıralaması: Mekik\'le uçan Galileo sondası seyrüsefer Galileo\'suna girmez; Soyuz roketi Soyuz programı değil',
    PG.ruleMatches({ n: /^A/, kind: 'crew', from: '2000-01-01', to: '2000-12-31', cc: 'US' }, { n: 'Axx', kind: 'crew', d: '2000-06-01', cc: ['US'] }) && !PG.ruleMatches({ n: /^A/, kind: 'crew', from: '2001-01-01' }, { n: 'Axx', kind: 'crew', d: '2000-06-01', cc: [] })
    && !PG.ruleMatches({ p: /^Z/ }, { n: 'x', p: [{ n: 'Yy' }], d: '2000-01-01' }) && slugOf('1989-084') === 'shuttle' && slugOf('2011-060') === 'galileo' && slugOf('2023-091') === undefined && PG.programBySlug('apollo').slug === 'apollo' && PG.programBySlug('x') === null);
  const multi = MS.filter((m) => P.filter((p) => p.rule.some((r) => PG.ruleMatches(r, m))).length > 1).map((m) => m.id), left = MS.filter((m) => m.kind === 'crew' && !m.sub && !PG.programOf(m)).map((m) => m.id);
  const cnt = (s) => MS.filter((m) => (PG.programOf(m) || {}).slug === s).length;
  check('programlar: örtüşme yalnız belgelenmiş tek durumda (STS-34); 1961 sonrası hiçbir insanlı yörünge uçuşu programsız ya da insanlı olmayan programda değil; her programın görevi var; Mekik 135, Apollo 15, Crew Dragon ≥ 20',
    multi.join() === '1989-084' && left.length === 0 && MS.filter((m) => m.kind === 'crew' && !m.sub).every((m) => PG.programOf(m).group === 'crew') && P.every((p) => cnt(p.slug) > 0) && cnt('shuttle') === 135 && cnt('apollo') === 15 && cnt('crew-dragon') >= 20 && cnt('starlink') > 300, `programsız insanlı: ${left.join(', ') || '—'}`);
  const gp = rd('../../site/app/[lang]/missions/programs/page.jsx'), gs = rd('../../site/app/[lang]/missions/programs/[slug]/page.jsx');
  check('program sayfaları: dizin (gruplu kartlar) ve kayıt (simgeli element bloğu: Σ ✓ ✗ t₀ tₙ, i:globe, i:rocket; yıl sütunları, bütün fırlatmalar görev kaydına bağlı, kaynaklar); her program ilk ziyarette üretilir, bilinmeyen 404; renk yok',
    /programGroups/.test(gp) && /ElementBlock/.test(gs) && ['Σ', '✓', '✗', 't₀', 'tₙ', 'i:globe', 'i:rocket', 'i:flag'].every((s) => gs.includes(`['${s}'`)) && !/\[''\s*,/.test(gs) && /gvp__bars/.test(gs) && /\/missions\/\$\{m\.id\}/.test(gs) && /generateStaticParams/.test(gs) && /dynamicParams = true/.test(gs)
    && /generateStaticParams\(\) \{ return \[\]; \}/.test(gs) && /notFound\(\)/.test(gs) && !/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(gs + gp) && !/use client/.test(gs + gp));
  check('programlar bağlı: görev sayfasında "Program: X" bağlantısı; görev dizininden dizine; site haritası (dizin + her program); site araması (sayfa + program grubu); iki dilde gvp',
    /programOfMission\(m\)/.test(rd('../../site/components/missionSections.jsx')) && /missions\/programs`\}>\{L\.gvp\.link\}/.test(rd('../../site/app/[lang]/missions/page.jsx')) && /'\/missions\/programs'/.test(rd('../../site/app/sitemap.js')) && /PROGRAMS\.map\(\(p\) => \[`\/missions\/programs\/\$\{p\.slug\}`/.test(rd('../../site/app/sitemap.js'))
    && /\['\/missions\/programs', L\.gvp\.title\]/.test(araKodu) && /\n  pr: \{[^\n]*\/missions\/programs\/\$\{x\.id\}/.test(araKodu) && /pr: PROGRAMS\.map/.test(rd('../../site/app/search.json/route.js'))
    && ['title', 'description', 'lead', 'groups', 'groupLead', 'card', 'on', 'rows', 'cols', 'note', 'link'].every((k) => en.gvp[k] && tr.gvp[k]) && !!en.search.groups.pr && !!tr.search.groups.pr && en.gvp.on('Apollo') === 'Programme: Apollo' && tr.gvp.on('Apollo') === 'Program: Apollo' && Object.keys(en.gvp.rows).join() === Object.keys(tr.gvp.rows).join());
}

// istatistik grafikleri etkileşimli: her renkli parça görev listesine bağlanır (yıl/on yıl + fırlatan ülke, sonuç ya da tür; alt yörünge hariç)
{
  const gvL = rd('../../site/lib/gorevler.js'), gvB = rd('../../site/components/MissionBrowser.jsx'), gsC = rd('../../site/components/GvStats.jsx'), gsP = rd('../../site/app/[lang]/missions/stats/page.jsx');
  check('istatistik grafiği parçaları bağlantı: ?year&lg / ?decade&ok / ?decade&kind, orb=1 ve #list; liste bu süzgeçleri okur ve gösterir; ülke gruplaması tek yerde (gorevler.js)',
    /year: YEAR\.test/.test(gvL) && /lg: LGS\.includes/.test(gvL) && /orb: g\('orb'\) === '1'/.test(gvL) && /\(!Q\.lg \|\| groupOf\(r\.m\) === Q\.lg\)/.test(gvL) && /\(!Q\.orb \|\| !r\.m\.sub\)/.test(gvL)
    && /export const groupOf/.test(gvL) && !/export const groupOf/.test(rd('../../site/lib/gvstats.js'))
    && /year: '', lg: ''/.test(gvB) && /G\.f\.year/.test(gvB) && /G\.f\.lg/.test(gvB) && /'orb', G\.f\.orb/.test(gvB)
    && /className="gvs-seg"/.test(gsC) && /#list`/.test(gsC) && /<title>/.test(gsC)
    && /lnk\('year', 'lg'\)/.test(gsP) && /lnk\('decade', 'ok'\)/.test(gsP) && /lnk\('decade', 'kind'\)/.test(gsP) && /missions\?orb=1/.test(gsP)
    && /id="list"/.test(rd('../../site/app/[lang]/missions/page.jsx'))
    && ['year', 'lg', 'orb'].every((k) => en.gv.f[k] && tr.gv.f[k]) && en.gvs.segHint && tr.gvs.segHint && /55/.test(tr.gvs.seg('1965', 'X', '55')));
}

// dağıtım boyutu: büyük sayfa grupları derlemede üretilmez (ilk ziyarette üretilip önbellekte kalır, ISR); bilinmeyen kimlik 404
{
  const PG = ['asteroids/[id]', 'astronauts/[slug]', 'missions/[id]', 'planets/[slug]', 'planets/[slug]/[moon]', 'planets/craft/[id]', 'planets/small-bodies/[slug]',
    'rockets/[slug]', 'satellites/[id]', 'launches/sites/[slug]', 'missions/programs/[slug]'].map((x) => [x, rd(`../../site/app/[lang]/${x}/page.jsx`)]);
  const bad = PG.filter(([, s]) => !(/export const dynamicParams = true;/.test(s) && /export function generateStaticParams\(\) \{ return \[\]; \}/.test(s) && /if \(![a-z]+\) notFound\(\);/.test(s))).map(([x]) => x);
  check(`ayrıntı sayfaları derlemede üretilmez, ilk ziyarette üretilir (${PG.length} grup; dağıtım başına ~1 GB → ~0,1 GB); bilinmeyen kimlik notFound()`, bad.length === 0, bad.join(', '));
}

// yansıma spektrumları (Mahlke, Carry & Mattei 2022): veri biçimi, normalleştirme, kaynaklar, sayfa bağlantısı; Gaia ve ham MITHNEOS dosyası yok
{
  const SP = JSON.parse(rd('../../site/data/spectra.json')), objs = Object.entries(SP.objects), G = SP.grid;
  const okObj = ([, o]) => Number.isInteger(o.i0) && o.i0 >= 0 && o.i0 + o.r.length <= G.length && o.r[0] != null && o.r[o.r.length - 1] != null
    && o.r.every((v) => v === null || (v > 0.2 && v < 5)) && G.includes(o.norm) && Math.abs(o.r[G.indexOf(o.norm) - o.i0] - 1) < 0.0015;
  const ours = O.filter((o) => o.number != null && SP.objects[String(o.number)]);
  const v = SP.objects['4'], at = (w) => v.r[G.indexOf(w) - v.i0];
  check('spektrumlar: 53 noktalık 0,45–2,45 µm ızgarası, ~2.100 cisim, her biri normalleştirme noktasında 1; künye ve lisans yazılı',
    G.length === 53 && G[0] === 0.45 && G[52] === 2.45 && objs.length > 1500 && objs.every(okObj)
    && /Mahlke/.test(SP.source.citation) && SP.source.licence === 'CC BY 4.0' && /^10\.1051\//.test(SP.source.doi) && /^[0-9a-f]{64}$/.test(SP.source.sha256), objs.filter((x) => !okObj(x)).map(([k]) => k).slice(0, 5).join(', '));
  check('spektrumlar: 33 cismin en az 25’inde var; Vesta’da 0,9 µm piroksen bandı (≈0,75), Eros S tipi', ours.length >= 25 && at(0.925) < 0.8 && at(0.75) > 1.05 && SP.objects['433'].cls === 'S', `${ours.length}`);
  const T = await import('../../site/scripts/tayflar.mjs');
  const hdr = ['index', 'number', 'name', ...G.map(String), 'path_file', 'class_'].join(','), row = (n, name, vals, p, c) => [0, n, name, ...vals.map((x) => (x == null ? '' : x)), p, c].join(',');
  const lin = G.map((w) => Math.log(1 + (w - 0.55) * 0.1)), nir = G.map((w, k) => (w < 0.8 ? null : lin[k]));
  const B = T.build([hdr, row(7, 'Iris', lin, 'smass/Vis+NIR/a000007.sp1.csv', 'S'), row(7, 'Iris', nir, 'neeley/a0007.csv', 'S'), row('', '2016 RB1', nir, 'random/x.csv', 'C'), ''].join('\n'));
  const iris = B.objects['7'], rb = B.objects['2016 RB1'];
  check('spektrum betiği: exp(), 0,55 µm’de 1; en çok noktalı spektrum seçilir; yalnız yakın kızılötesi olanda 1,25 µm; künye yoldan, bilinmeyende boş',
    iris && iris.norm === 0.55 && iris.i0 === 0 && Math.abs(iris.r[G.indexOf(2.45)] - 1.19) < 0.002 && iris.survey === 'SMASS/MITHNEOS'
    && rb && rb.norm === 1.25 && rb.i0 === G.indexOf(0.8) && rb.survey === null && T.surveyOf('x/merged_smass_y_EAR_A_I0046_3_REDDYMBSPEC') === 'SMASS/MITHNEOS; Reddy et al., NASA PDS');
  const rec = rd('../../site/components/AsteroidRecord.jsx'), sec = rd('../../site/components/SpectrumSection.jsx'), tay = rd('../../site/scripts/tayflar.mjs');
  check('spektrumlar: asteroit kaydında grafik, sınıf notu ve kaynak satırı (DOI); iki dilde metinler; Kaynaklar sayfasında satır; Gaia ve ham MITHNEOS indirilmez',
    /<Spectrum /.test(sec) && /<SpectrumSection /.test(rec) && /<SpectrumSource /.test(rec) && /spectrumOf\(o\)/.test(rec) && /doi\.org\/10\.1051\/0004-6361\/202243587/.test(sec)
    && ['title', 'lead', 'x', 'y', 'aria', 'cls', 'nirOnly', 'gaps', 'src', 'orig', 'origNone'].every((k) => en.ast.spec[k] && tr.ast.spec[k])
    && [en, tr].every((L) => L.src.rows.some((r) => /^Mahlke/.test(r[0]) && r[2] === 'CC BY 4.0'))
    && !/gea\.esac|cdn\.gea|smass\.mit\.edu/.test(tay) && /sha256/.test(tay));
  // uydular (Filacchione ve ark. 2022; Madden & Kaltenegger 2018; LIME ASD) ve küçük cisim sayfaları
  const MS = JSON.parse(rd('../../site/data/moon-spectra.json')), ay = MS.objects, orta = (o, a, b) => { const v = o.r.filter((x, k) => x != null && o.w[k] >= a && o.w[k] <= b); return v.reduce((x, y) => x + y, 0) / v.length; };
  const bozuk = Object.entries(ay).filter(([, o]) => !(MS.sources[o.src] && o.r.length === o.w.length && (!o.s || (o.s.length === o.w.length && o.s.every((v, k) => (o.r[k] == null ? v == null : v > 0 && v < 0.3))))
    && o.w.every((w, k) => w >= 0.4 && w <= 2.5 && (!k || w > o.w[k - 1])) && o.r.every((v) => v == null || (v > 0.05 && v < 3)) && o.r.filter((v) => v != null).length >= 25 && Math.abs(orta(o, 0.5, 0.6) - 1) < 0.05)).map(([k]) => k);
  check('uydu spektrumları: 10 uydu, 0,4–2,5 µm, 0,55 µm yakınında 1, belirsizlikler artı; üç kaynağın da lisansı CC BY 4.0', Object.keys(ay).sort().join() === 'callisto,dione,enceladus,europa,ganymede,io,mimas,moon,rhea,tethys' && !bozuk.length
    && Object.values(MS.sources).every((q) => q.licence === 'CC BY 4.0' && /^[0-9a-f]{64}$/.test(q.sha256) && q.links.length), bozuk.join());
  check('uydu spektrumları: buzlu yedi uyduda 2 µm su buzu bandı derin, Callisto’da sığ, Io’da yok; Io 0,45 µm altında koyu; Ay 2,2 µm’de ~2,5 kat; Enceladus Satürn beşlisinin en parlağı',
    ['mimas', 'enceladus', 'tethys', 'dione', 'rhea', 'europa', 'ganymede'].every((k) => orta(ay[k], 1.98, 2.07) < 0.65 * orta(ay[k], 1.72, 1.83)) && [orta(ay.callisto, 1.94, 2.07) / orta(ay.callisto, 1.72, 1.83)].every((q) => q > 0.7 && q < 0.95)
    && orta(ay.io, 1.95, 2.07) > orta(ay.io, 1.72, 1.83) && orta(ay.io, 0.4, 0.45) < 0.75 && Math.abs(orta(ay.moon, 2.15, 2.25) - 2.45) < 0.15 && Object.entries(ay).every(([k, o]) => o.src !== 'vims' || k === 'enceladus' || o.albedo < ay.enceladus.albedo));
  check('uydu spektrumları: Europa ile Ganymede’nin ortak noktaları (1,44–1,57 µm) ve Ay’ın atmosfer aralıkları boş', ['europa', 'ganymede'].every((k) => ay[k].r.every((v, n) => (v == null) === (ay[k].w[n] > 1.438 && ay[k].w[n] < 1.571)))
    && [0.9, 0.95, 1.15, 1.4, 1.5, 1.8, 1.95].every((w) => ay.moon.r[ay.moon.w.indexOf(w)] === null) && ay.moon.r[ay.moon.w.indexOf(1.6)] > 2);
  const U = await import('../../site/scripts/uydu_tayflari.mjs'), hata = (f) => { try { f(); return false; } catch { return true; } };
  const tablo = (n) => `\\caption{${n} photometric parameters.}\n${Array.from({ length: 65 }, (_, k) => `${k === 4 ? 549 : 350 + k * 50 + (k > 4 ? 1 : 0)} & ${k === 4 ? 0.8 : 0.4} $\\pm$ 0.04 & -1e-3 $\\pm$ 1e-4 & 1 \\\\`).join('\n')}\n\\end{table}`;
  const hep = ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea'].map(tablo), rhea = U.vims(hep.join('\n')).rhea;
  check('uydu spektrum betiği, Satürn: tablodaki değer ve hata 0,549 µm albedosuna bölünür; eksik tablo ya da satır hata', rhea.albedo === 0.8 && rhea.r[0] === 0.5 && rhea.s[0] === 0.05
    && hata(() => U.vims(hep.slice(1).join('\n'))) && hata(() => U.vims(hep.join('\n').replace(/^400 .*$/m, ''))));
  const dosya = (a) => Array.from({ length: 30 }, (_, k) => [(0.35 + k * 0.08).toFixed(2), (k === 13 ? 0.2 : a).toFixed(2)].join('\t')).reverse().join('\n'), D = { io: dosya(0.5), europa: dosya(0.6), ganymede: dosya(0.4), callisto: dosya(0.25) }, kt = U.katalog(D);
  check('uydu spektrum betiği, Jüpiter: sıra dışı satırlar dizilir; Europa–Ganymede ortak noktası ikisinde de boş, Io’da dolu; kısa dosya hata', kt.europa.w.every((w, k, W) => !k || w > W[k - 1]) && kt.europa.r[kt.europa.w.indexOf(1.39)] === null
    && kt.ganymede.r[kt.ganymede.w.indexOf(1.39)] === null && kt.io.r[kt.io.w.indexOf(1.39)] === 0.4 && kt.europa.r[0] === 1 && hata(() => U.katalog({ ...D, io: '0.5\t0.5' })));
  const nb = Buffer.alloc(8 * 2151 * 2 * 2 + 8), O2 = { r: 0, u: 8 * 2151 * 2, g: 8 * 2151 * 4, n: 2 }; nb.writeInt32LE(-10, O2.g); nb.writeInt32LE(10, O2.g + 4);
  for (let k = 0; k < 2151; k++) { nb.writeDoubleLE(9, 16 * k); nb.writeDoubleLE(k + 350 === 550 ? 0.1 : 0.2, 16 * k + 8); nb.writeDoubleLE(5, O2.u + 16 * k + 8); }
  const lm = U.lime(nb, O2).moon;
  check('uydu spektrum betiği, Ay: 10° evre açısının sütunu, yüzde belirsizlik, maskeli aralık boş', lm.r[0] === 2 && lm.s[0] === 0.1 && lm.r[lm.w.indexOf(0.55)] === 1 && lm.r[lm.w.indexOf(1.4)] === null && lm.s[lm.w.indexOf(1.4)] === null && hata(() => U.lime(nb, { ...O2, evre: 30 })));
  const kc = JSON.parse(rd('../../site/data/planets.json')).small.filter((s) => SP.objects[s.des]).length, sayfa = (p) => rd(`../../site/app/[lang]/planets/${p}/page.jsx`);
  check('spektrumlar küçük cisim ve uydu sayfalarında da kaynağıyla gösterilir; uydu metinleri ve Kaynaklar satırı iki dilde', kc >= 14 && /spectrumOf\(s\)/.test(sayfa('small-bodies/[slug]')) && /moonSpectrumOf\(moon\)/.test(sayfa('[slug]/[moon]')) && /moonSpectrumOf\(slug\)/.test(sayfa('[slug]'))
    && ['small-bodies/[slug]', '[slug]/[moon]', '[slug]'].every((p) => /<SpectrumSection [^>]*source \/>/.test(sayfa(p))) && [en, tr].every((L) => Object.values(ay).every((o) => typeof L.ast.spec.moon.note[o.src] === 'function' && L.ast.spec.moon.src[o.src]) && ['ice', 'callisto', 'io', 'moon'].every((k) => L.ast.spec.moon.lead[k]) && [/^Filacchione/, /^Madden/, /^LIME/].every((re) => L.src.rows.some((r) => re.test(r[0]) && r[2] === 'CC BY 4.0'))), `${kc}`);
}

// geri bildirim: öne çıkan görevler kart ızgarası yerine on yıllara göre zaman çizelgesi; Dünya'da ince "Uydular" ve "Uzay araçları" bölümleri
// yerine tek kart dizisi (Ay, uydular, fırlatmalar, üsler)
{
  const MP = rd('../../site/app/[lang]/missions/page.jsx'), PP = rd('../../site/app/[lang]/planets/[slug]/page.jsx'), css = rd('../../site/app/globals.css');
  check('görevler: öne çıkanlar on yıllara göre zaman çizelgesinde (sıralı, tür işareti ve lejant, ekran okuyucuya tür); TR on yıl ekleri doğru',
    /className="gtl"/.test(MP) && /G\.decade\(dec\)/.test(MP) && /gtl__legend/.test(MP) && /sr-only/.test(MP) && !/gv__cards/.test(MP) && /\.gtl__dec \{/.test(css) && /\.sr-only \{/.test(css)
    && en.gv.decade(1960) === '1960s' && tr.gv.decade(1960) === '1960’lar' && tr.gv.decade(1970) === '1970’ler' && tr.gv.decade(2010) === '2010’lar' && tr.gv.decade(2020) === '2020’ler' && tr.gvs.decade(1990) === '1990’lar');
  check('Dünya sayfası: tek "Ay, uydular ve fırlatmalar" bölümü (dört kart, iki dilde), boş "Uzay araçları" bölümü yok',
    /plc--earth/.test(PP) && /slug !== 'earth' \? <section/.test(PP) && ['planets/moon', 'satellites', 'launches', 'launches/sites'].every((h) => PP.includes(`'${h}'`))
    && [en, tr].every((L) => ['title', 'lead', 'moonCls', 'sat', 'launch', 'sites'].every((k) => L.pl.earth[k])) && /\.plc--earth \{[^}]*auto-fit/.test(css));
}

// eski uyduların kullanım amacı (lib/amac.js) ve GCAT kullanım alanı satırı
{
  const Am = await import('../../site/lib/amac.js'), ids = Am.AMAC.flatMap((a) => a.ids || []);
  check('eski uyduların amacı: her metin iki dilde ve kaynaklı (https); numaralar tekil; iki uydu sayfasında da görünür',
    new Set(ids).size === ids.length && ids.length >= 35 && Am.AMAC.every((a) => a.en && a.tr && a.src[0] && /^https:/.test(a.src[1])) && Am.amacOf({ norad: 8820 }) && Am.amacOf({ id: 1, name: 'POPACS 2' }) && Am.amacOf({ id: 44713, name: 'STARLINK-1007' }) === null && /lib\/amac/.test(rd('../../site/components/satRows.jsx'))
    && ['sat/[norad]', 'satellites/[id]'].every((q) => /<SatPurpose/.test(rd(`../../site/app/[lang]/${q}/page.jsx`))));
  // yeni uydular ve filolar (data/uydu-amac.json): katalogdaki gerçek kayıtlarla eşlenir
  const SC = JSON.parse(rd('../../site/data/satcat.json')), cx = Object.fromEntries(SC.cols.map((k, i) => [k, i])), YN = [...Am.TEK, ...Am.FILO];
  const am = SC.sats.map((r) => [r[cx.Name], Am.amacOf({ norad: r[0], gcat: { name: r[cx.Name], program: r[cx.Program] || null, category: r[cx.Category] || null } })]);
  const of = (re) => [...new Set(am.filter((x) => re.test(x[0])).map((x) => (x[1] ? x[1].key || 'eski' : null)))].join();
  check('uydu bilgileri: her metin iki dilde ve kaynaklı (https), anahtar ve numara tekil; katalogdaki uyduların %80\'inden fazlasında',
    YN.length >= 220 && YN.every((a) => a.en && a.tr && a.src.length && a.src.every(([ad, u]) => ad && /^https:/.test(u))) && new Set(YN.map((a) => a.key)).size === YN.length
    && new Set(Am.TEK.flatMap((a) => a.ids)).size === Am.TEK.flatMap((a) => a.ids).length && am.filter((x) => x[1]).length > am.length * 0.8);
  check('uydu bilgileri: metin doğru uyduya düşer (Starlink, GPS III, Hubble, Meteosat 12/13 ayrı); uymayanlar boş (Siwei Gaojing 2 radar, Kestrel üçlü değil)',
    of(/^Starlink \d/) === 'starlink' && of(/^GPS III /) === 'gps-iii' && of(/^Hubble/) === 'hubble' && of(/^Meteosat 12$/) === 'meteosat-mtg-i' && of(/^Meteosat 13$/) === 'meteosat-mtg-s' && of(/^Siwei Gaojing 2/) === '' && of(/^Kestrel/) === '');
  check('GCAT kullanım alanı: bileşik ve belirsiz kodlar okunur, bilinmeyen kod yazılmaz',
    Am.purposeOf('COM/MET-RO', en.sst.mis).text === 'Communications, Weather (radio occultation)' && Am.purposeOf('SIG?', tr.sst.mis).unsure && Am.purposeOf('EW*', en.sst.mis).unsure === false && Am.purposeOf('ZZZ', en.sst.mis) === null && Am.purposeOf(null, en.sst.mis) === null);
}
// şirket sayfaları (/companies): lib/sirketler.js, data/sirketler.json
{
  const CO = JSON.parse(rd('../../site/data/sirketler.json')).companies, RV2 = JSON.parse(rd('../../site/data/rockets.json')).vehicles, SC2 = JSON.parse(rd('../../site/data/satcat.json'));
  const mk = new Set(RV2.flatMap((v) => v.manufacturer)), makers = CO.flatMap((c) => c.makers || []), own = CO.flatMap((c) => c.own || []), built = CO.flatMap((c) => c.built || []);
  check('şirketler: adres tekil, yapımcı adları ve kurum kodları veride var, hiçbir yapımcı ya da kod iki şirkete yazılmıyor',
    CO.length >= 60 && new Set(CO.map((c) => c.slug)).size === CO.length && CO.every((c) => /^[a-z0-9-]+$/.test(c.slug)) && makers.every((m) => mk.has(m)) && [...own, ...built].every((k) => SC2.orgs[k.replace(/\?$/, '')])
    && [makers, own, built].every((l) => new Set(l).size === l.length));
  check('şirketler: künye değeri varsa kaynağı (Wikidata) var; merkez ve not iki dilde; adres https ya da http',
    CO.every((c) => (!(c.founded || c.hq || c.closed) || /^Q\d+$/.test(c.wd)) && (!c.hq || (c.hq.en && c.hq.tr)) && (!c.note || (c.note.en && c.note.tr)) && (!c.web || /^https?:\/\//.test(c.web))));
  check('şirketler: site haritası, arama, altlık, roket dizini ve roket sayfası bağlı; takvim okunamazsa sayfa yine çıkar',
    /COMPANIES\.map/.test(rd('../../site/app/sitemap.js')) && /co: COMPANIES/.test(rd('../../site/app/search.json/route.js')) && /'\/companies'/.test(araKodu) && /\/companies/.test(rd('../../site/components/Footer.jsx'))
    && /\/companies/.test(rd('../../site/app/[lang]/rockets/page.jsx')) && /companyOfMaker/.test(rd('../../site/app/[lang]/rockets/[slug]/page.jsx')) && /catch \{ return \{ ok: false \}/.test(rd('../../site/components/Upcoming.jsx')));
}
// teleskop 3B modelleri: lib/teleskopmodel.js
{
  const TM = rd('../../site/lib/teleskopmodel.js'), VP = JSON.parse(rd('../../varliklar.json')).paketler, MS2 = new Map(JSON.parse(rd('../../site/data/gorevler.json')).missions.map((m) => [m.id, m]));
  const es = [...TM.matchAll(/'(\d{4}-\d{3})': ([CS])\('([a-z0-9_]+)'/g)], ls = rd('../../tools/model/arac_modelleri.txt'), MJ = rd('../../site/scripts/modeller.mjs');
  check('teleskop 3B: her eşleme gezegen aracı olmayan bir göreve gider; model dosyası pakette, kaynağı listede ya da kurulan uydu modeli',
    es.length >= 8 && es.every(([, id, t, k]) => MS2.has(id) && !MS2.get(id).cr && (t === 'C' ? VP.arac.dosyalar[`web/models/craft/${k}.glb`] && ls.includes(`\n${k}|`) : VP.uydu.dosyalar[`web/models/sats/${k}.glb.gz`] && MJ.includes(`'${k}'`)))
    && /telModel\(m\.id\)/.test(rd('../../site/lib/gorevModel.js')) && /gorevModel\(m\)/.test(rd('../../site/components/missionSections.jsx')));
}
// uyduların aletleri: data/uydu-alet.json, lib/aletler.js, components/Instruments.jsx
{
  const Al = await import('../../site/lib/aletler.js'), X = Al.ALETLER, ids = X.flatMap((x) => x.ids || []), SCa = JSON.parse(rd('../../site/data/satcat.json')), ci = Object.fromEntries(SCa.cols.map((k, i) => [k, i]));
  const sat = (r) => ({ norad: r[0], name: r[ci.Name], gcat: { name: r[ci.Name], plName: r[ci.PLName], program: r[ci.Program] || null, category: r[ci.Category] || null } }), hit = SCa.sats.map((r) => [r[ci.Name], Al.aletOf(sat(r))]), of = (re) => [...new Set(hit.filter((h) => re.test(h[0])).map((h) => (h[1] ? h[1].key : null)))].join();
  check('uydu aletleri: her alet iki dilde adlı ve açıklamalı, her kayıt https kaynaklı; anahtar ve numara tekil; durum ve not iki dilde',
    X.length >= 200 && new Set(X.map((x) => x.key)).size === X.length && new Set(ids).size === ids.length && X.every((x) => (x.ids || x.fleet) && x.a.length && x.src.length && x.src.every(([ad, u]) => ad && /^https:/.test(u)) && (!x.note || (x.note.en && x.note.tr)) && x.a.every((a) => ['en', 'tr'].every((l) => a[l][0] && a[l][1]) && (!a.d || (a.d.en && a.d.tr)))));
  check('uydu aletleri: doğru uyduya düşer (Landsat 8, GOES 17 ayrı, GPS III, Starlink); her filonun katalogda uydusu var; kaynağı uymayan HY-2 ve FY-3E boş',
    of(/^Landsat 8$/) === 'landsat-8' && of(/^GOES 17$/) === 'goes-17' && of(/^GOES 1[68]$/) === 'goes-r' && of(/^GPS III /) === 'gps-iii' && of(/^Starlink \d/) === 'starlink' && X.filter((x) => x.fleet).every((x) => hit.some((h) => h[1] === x)) && of(/^Hai Yang 2-/) === '' && of(/^Feng Yun 3E$/) === '');
  const yp = X.flatMap((x) => x.a.map((a) => [`${x.key}/${a.k || ''}`, a.m])).filter((q) => q[1]), SR = rd('../../site/data/sirketler.json'), ym = (q) => yp.find((r) => r[0] === q)?.[1], sl = new Set(yp.flatMap((q) => q[1].w.map(Al.yapanSirket)).filter(Boolean));
  check(`alet üreticileri (${yp.length}): yaptı/geliştirdi/sağladı ayrımı iki dilde, ad boş değil, açıklaması iki dilde; bağlanan şirketin sayfası var; kaynağı çelişen NorSat-2 VDES'te yazmaz`,
    yp.length >= 275 && yp.every(([, m]) => en.alt.by[m.t] && tr.alt.by[m.t] && m.w.length && m.w.every((w) => w && !/ş |ğ|eski|bugün/.test(w)) && (!m.n || (m.n.en && m.n.tr))) && sl.size >= 7 && [...sl].every((s) => new RegExp(`"slug": ?"${s}"`).test(SR))
    && ym('landsat-9/TIRS-2').w[0] === 'NASA Goddard Space Flight Center' && ym('landsat-9/TIRS-2').t === 'b' && !ym('norsat-2/VDES') && Al.yapanSirket('Taiwan Space Agency') === null && Al.yapanSirket('EADS Astrium GmbH') === 'airbus');
  const parcali = X.flatMap((x) => x.a.filter((a) => a.p).map((a) => [x, a])), modelli = X.flatMap((x) => x.a.filter((a) => a.g).map((a) => [x, a])), alet3b = fs.readdirSync(new URL('../../site/public/alet/', import.meta.url)).map((f) => f.replace('.glb', '')).sort();
  const teleskop = JSON.parse(rd('../../site/data/teleskop.json')), kaynakli = (x, u) => !!Al.kaynakAdi(x.src, u);
  check(`alet yapanları parça parça (${parcali.length}): iş iki dilde, kurum dolu, kaynağı kaydın listesinde`,
    parcali.length >= 35 && parcali.every(([x, a]) => a.p.length && a.p.every((p) => p.n.en && p.n.tr && p.w.length && p.w.every(Boolean) && kaynakli(x, p.s))));
  check(`alet 3B modelleri (${modelli.length}): her dosya bir alete, her alet var olan dosyaya; ne göründüğü iki dilde; NASA modeli ile çizim ayrı yazılı ve kaynaklı; çizim betiği depoda`,
    modelli.length >= 16 && modelli.map(([, a]) => a.g.f).sort().join() === alet3b.join() && modelli.every(([x, a]) => ['n', 'c'].includes(a.g.t) && en.alt.origin[a.g.t] && tr.alt.origin[a.g.t] && a.g.en && a.g.tr && a.g.s.length && a.g.s.every((u) => kaynakli(x, u))
      && new RegExp(a.g.t === 'c' ? `def ${a.g.f}\\(` : `'${a.g.f}': \\(`).test(a.g.t === 'c' ? rd('../../tools/alet/cizim.py') + rd('../../tools/alet/arac.py') : rd('../../tools/alet/kesim.py'))));
  check('küçük cisimlere giden araçların aletleri: iki dilde kaydı var; çizilenlerin notunda neyin yayımlandığı, neyin çizimden ya da resimden alındığı yazar; araç sayfası kaydı gösterir',
    ['new-horizons', 'osiris-rex', 'rosetta', 'stardust', 'hayabusa2', 'hayabusa', 'near-shoemaker', 'deep-space-1', 'deep-impact', 'dawn', 'change-2', 'dart', 'hera'].every((k) => X.some((x) => x.key === k && x.offcat && Al.offCatalog(x.ids[0])))
      && [...rd('../../tools/alet/arac.py').matchAll(/^def (\w+)\(c\):/gm)].map((m) => modelli.find(([, a]) => a.g.f === m[1])?.[1].g).every((g) => g && /published/.test(g.en) && /yayımlanmış/i.test(g.tr) && /drawing|photo|estimated|picture|section/.test(g.en)) && /aletli\.map/.test(rd('../../site/app/[lang]/planets/craft/[id]/page.jsx')));
  const yontem = [...rd('../../site/components/ilkeSahneleri.jsx').match(/SAHNE = \{(.*?)\}/)[1].matchAll(/(\w+):/g)].map((m) => m[1]).sort().join(), oynayan = X.flatMap((x) => x.a.filter((a) => a.o).map((a) => [x.key, a]));
  check(`ölçme yöntemi şemaları (${oynayan.length} alet): Hubble ve Webb'in her aletinde; her yöntemin şeması ve iki dilde metni var, boşta şema yok; hareket yalnız oynarken`,
    ['hubble', 'webb'].every((k) => X.find((x) => x.key === k).a.every((a) => a.o)) && [en, tr].every((L) => Object.keys(L.alt.how.kind).sort().join() === yontem && L.alt.how.note) && [...new Set(oynayan.map(([, a]) => a.o))].sort().join() === yontem
      && rd('../../site/app/globals.css').split('\n').filter((l) => /animation(-name)?: *ilk-/.test(l)).every((l) => l.startsWith('.ilk[data-oynar]')) && !/animation: *[\d.]+s [^;}]*;? *\}/.test(rd('../../site/app/globals.css').replace(/ilk-ak/g, '').split('\n').filter((l) => l.startsWith('.ilk[data-oynar] :is')).join('')));
  check('öne çıkan her teleskobun alet kaydı var', !!teleskop && ['hubble', 'webb', 'chandra', 'fermi', 'sdo', 'spherex', 'gaia', 'euclid', 'solar-orbiter', 'planck', 'wise', 'roman'].every((k) => X.some((x) => x.key === k)));
  check('uydu aletleri: ölçüler dile göre yazılır, açısal değer görüş alanıdır; dört sayfada da görünür, katalog dışı araç görev ve gezegen aracı sayfasında',
    Al.olcu('tr', '0.5–2 km') === '0,5–2 km' && Al.olcu('en', '30 m') === '30 m' && Al.acisal('30′') && !Al.acisal('30 m') && Al.offCatalog(50463) && !Al.offCatalog(39084) && ['sat/[norad]', 'satellites/[id]', 'missions/[id]', 'planets/craft/[id]'].every((q) => /<Instruments/.test(rd(`../../site/app/[lang]/${q}/page.jsx`))));
}
// ölçüm grafikleri: data/olcum.json, components/Measurements.jsx, MeasureChart.jsx, public/olcum/*.csv
{
  const O = JSON.parse(rd('../../site/data/olcum.json')), SCo = new Set(JSON.parse(rd('../../site/data/satcat.json')).sats.map((r) => r[0])), LMi = rd('../../site/data/gorevler.json');
  check('ölçüm grafikleri: iki dilde başlık, açıklama, eksen ve işlem yazılı, kaynağı https; anahtar tekil, uydu katalogda, görev kayıtlı',
    O.length >= 7 && new Set(O.map((c) => c.key)).size === O.length && O.every((c) => c.norad.length + c.missions.length && c.norad.every((n) => SCo.has(n)) && c.missions.every((m) => LMi.includes(`"id":"${m}"`)) && ['en', 'tr'].every((l) => ['t', 'x', 'xl', 'yl', 'note'].every((k) => c[l][k]) && [c[l].src, c[l].src2].filter(Boolean).every((s) => s[0] && /^https:/.test(s[1])))));
  check('ölçüm grafikleri: noktalar sıralı ve sayı, iki serinin zamanları aynı; indirilen CSV grafikteki noktaların aynısı',
    O.every((c) => c.s.every((s) => s.p.length > 100 && s.p.every((q, i) => q.every(Number.isFinite) && (!i || q[0] > s.p[i - 1][0]) && q[0] === c.s[0].p[i][0])) && (() => { const L = rd(`../../site/public/olcum/${c.key}.csv`).trim().split('\n').filter((x) => x[0] !== '#').slice(1); return L.length === c.s.reduce((a, s) => a + s.p.length, 0) && L[0].split(',').slice(-c.s[0].p[0].length).every((v, i) => +v === c.s[0].p[0][i]); })()));
  check('ölçüm grafikleri: uydu ve görev sayfalarında; görev sayfasındaki araç uydu sayfasında yinelenmez',
    ['sat/[norad]', 'satellites/[id]', 'missions/[id]'].every((q) => /<Measurements/.test(rd(`../../site/app/[lang]/${q}/page.jsx`))) && /aria-live/.test(rd('../../site/components/MeasureChart.jsx')));
  const MC = rd('../../site/components/MeasureChart.jsx');
  check('ölçüm grafikleri: ok tuşu tek ölçüm ilerler (betimlenen uç değerler okunabilir), değer grafiğin altında; dakika aşağı yuvarlanır, belirsizlik sıfır yazılmaz',
    /ArrowRight: i \+ 1, ArrowLeft: i - 1/.test(MC) && /olc__say/.test(MC) && /Math\.floor\(v \* 60 \+ 1e-6\)/.test(MC)
    && O.every((c) => c.yn || c.s.every((s) => s.p.every((q) => !q[2] || q[2] >= 0.5 * 10 ** -(c.vd ?? (c.s.length > 1 ? 0 : 2))))));
}
// teleskop çıktıları: data/teleskop.json, components/TelescopeOutput.jsx
{
  const TL = JSON.parse(rd('../../site/data/teleskop.json')).telescopes, imgs = TL.flatMap((x) => x.images), var_ = (f) => fs.existsSync(new URL('../../site/public/gozlem/' + f, import.meta.url));
  check('teleskop çıktıları: her görüntünün iki boyu depoda, künyesi, kaynak kaydı (Commons ya da ESA) ve iki dilde metni var; ışık ve renk iki dilde birlikte var ya da yok',
    imgs.length >= 8 && imgs.every((m) => var_(m.f + '.webp') && var_(m.f + '-k.webp') && m.credit && /^https:\/\/(commons\.wikimedia\.org\/wiki\/File:|www\.esa\.int\/media\/|images\.nasa\.gov\/details\/)/.test(m.src) && /images\.nasa/.test(m.src) === !!m.nasa && m.w > 0 && m.h > 0 && ['t', 'x'].every((a) => m.en[a] && m.tr[a]) && ['l', 'c'].every((a) => !m.en[a] === !m.tr[a])));
  check('teleskop çıktıları: kamu malı olmayan görüntünün lisansı bağlantısıyla yazar, küçültüldüğü söylenir; künyesi ESA olan her görüntüde lisans var',
    imgs.every((m) => (!m.lic || rd('../../site/components/TelescopeOutput.jsx').includes(`'${m.lic}': 'https://creativecommons.org/`)) && (!/^ESA/.test(m.credit) || m.lic)) && en.tel.resized && tr.tel.resized);
  check('teleskop çıktıları: her bulgunun kaynağı var; bileşen uydu ve görev sayfasında',
    TL.every((x) => x.found.length && x.found.every((f) => f.en && f.tr && /^https:/.test(f.src[1])) && (x.archive ? /^https:/.test(x.archive.url) : x.soon)) && /TelescopeOutput lang/.test(rd('../../site/app/[lang]/satellites/[id]/page.jsx')) && /TelescopeOutput lang/.test(rd('../../site/app/[lang]/missions/[id]/page.jsx')));
}
// ışık eğrisi şekil modelleri (DAMIT): lib/damit.js, lib/asteroit3b, scripts/sekiller.mjs, data/damit.json
{
  const Dm = { ...await import('../../site/lib/damit.js'), ...await import('../../site/lib/asteroit3b/index.js') }, DJ = JSON.parse(rd('../../site/data/damit.json')), ix = JSON.parse(rd('../models/ast/damit/damit.json')).m, c = Object.fromEntries(DJ.cols.map((k, i) => [k, i]));
  const elenen = Object.values(DJ.rejected).reduce((a, b) => a + b, 0);
  check('ışık eğrisi modelleri: ≥ 1500 doğrulanmış; geçen + elenen = paketteki; her biri LS19 dizininde, tekil; radar/uzay aracı modelli cisimle çakışmaz; dönem dizindekiyle aynı',
    DJ.rows.length >= 1500 && DJ.rows.length + elenen === DJ.total && DJ.total === Object.keys(ix).length && new Set(DJ.rows.map((r) => r[0])).size === DJ.rows.length
    && DJ.rows.every((r) => ix[r[0]] && ix[r[0]][6] === r[c.P] && !O.some((o) => o.des === r[0])));
  check('ışık eğrisi modelleri: satırlar tam (ad, sınıf, a, e, i; boyut oranları 0,5–8; kutup aralığı)', DJ.rows.every((r) => r.length === DJ.cols.length && r[c.full] && r[c.cls] && r[c.a] > 0 && r[c.e] >= 0 && r[c.i] >= 0
    && r[c.ext].every((x) => x > 0.5 && x < 8) && Math.abs(r[c.bet]) <= 90 && r[c.lam] >= -1 && r[c.lam] <= 361));
  const KN = JSON.parse(rd('../../site/data/damit-kaynak.json'));
  check('ışık eğrisi modellerinin kaynağı: her asteroidin kendi DAMIT model sayfası ve (varsa) yayını; adresler https, yayın sırası geçerli',
    DJ.rows.every((r) => KN.m[r[0]] && KN.m[r[0]][0] > 0) && Object.values(KN.m).every((v) => (v[1] || []).every((i) => KN.refs[i])) && KN.refs.every(([ad, u]) => ad && /^https:\/\/ui\.adsabs\.harvard\.edu\/abs\/\d{4}/.test(u))
    && Dm.adsUrl('http://adsabs.harvard.edu/abs/2021A%26A...654A..56V') === 'https://ui.adsabs.harvard.edu/abs/2021A%26A...654A..56V' && Dm.adsUrl('http://example.org/x') === null && /M\.links\.map/.test(rd('../../site/components/AsteroidRecord.jsx')));
  check('özgün bilgisi yetersiz asteroit çizilmez: DAMIT\'in "kaba" dediği (not < 1,5), notu bilinmeyen ve tek kaynağı Lowell seyrek verisi olan model elenir; not model sayfasından okunur',
    DJ.rows.every((r) => { const v = KN.m[r[0]]; return !Dm.coarse(v[2], v[1].map((i) => KN.refs[i][1])); }) && !['674', '148', '6879', '16792', '3567', '11928'].some((d) => DJ.rows.some((r) => r[0] === d)) && ['3', '9', '433'].filter((d) => DJ.rows.some((r) => r[0] === d)).length >= 1
    && Dm.coarse(1, []) && Dm.coarse(undefined, []) && Dm.coarse(null, [Dm.SPARSE_ONLY]) && !Dm.coarse(null, []) && !Dm.coarse(1.5, []) && !Dm.coarse(null, [Dm.SPARSE_ONLY, 'x'])
    && Dm.qualityOf('Quality Flag\t</span>\n</th>\n<td class="x">1.5</td>') === 1.5 && Dm.qualityOf('Quality Flag</span></th><td></td>') === null && Dm.qualityOf('<p>hata</p>') === undefined);
  { const cdJ = rd('../../site/components/Countdown.jsx'), cdC = rd('../../site/app/globals.css');
    check('geri sayım çerçevesine sığar: yazı boyunun üst sınırı kutunun genişliği (cqi), gün varken daha küçük',
      /\.cdb \{[^}]*container-type: inline-size/.test(cdC) && /\.cd \{[^}]*font-size: min\(var\(--cd\), var\(--cd-cq\)\)/.test(cdC) && +/\.cdb--d \{ --cd-cq: ([\d.]+)cqi/.exec(cdC)[1] <= 11 && +/\.cdb--dh \{ --cd-cq: ([\d.]+)cqi/.exec(cdC)[1] <= 15 && /cdb--dh/.test(cdJ) && /cdb--d'/.test(cdJ)); }
  { const { mjd } = await import('../../site/lib/mjd.js'), ms = rd('../../site/components/MastStick.jsx'), mh2 = rd('../../site/components/Masthead.jsx'), cs = rd('../../site/app/globals.css');
    check('künye tarihi: MJD (1858-11-17 = 0, 2000-01-01 = 51544), iki dilde ipucu', mjd('1858-11-17') === 0 && mjd('2000-01-01') === 51544 && mjd('2026-12-25') === 61399 && [en, tr].every((l) => /MJD/.test(l.mjd.to) && l.mjd.back));
    check('künye: kayınca menü satırı üstte kalır, küçük işaret ve tarih satırda; sayfa hedefleri çubuğun altında', /<MastStick \/>/.test(mh2) && /mast__mini/.test(mh2) && /mast__when/.test(mh2) && /data-stuck/.test(ms)
      && /\.mast\[data-stick\] \{ position: sticky/.test(cs) && /:where\(main, main \*\) \{ scroll-margin-top: var\(--mast-h/.test(cs) && !/scroll-padding-top/.test(cs.replace(/\/\*[\s\S]*?\*\//g, ''))); }
  { const mm = rd('../../site/components/MastMenu.jsx'), mk = rd('../../site/components/Mark.jsx'), mh3 = rd('../../site/components/Masthead.jsx'), cs = rd('../../site/app/globals.css');
    check('telefon çubuğu: işaret menüyü açar (tüp döner), kayınca / Esc / dışarı basınca kapanır; bölüm adı; betiksiz eski düzen', /<MastMenu /.test(mh3) && /mast__here/.test(mh3) && /className="mark__eye"/.test(mk)
      && /aria-expanded=\{open\}/.test(mm) && ["'scroll'", "'pointerdown'", "'Escape'"].every((k) => mm.includes(k)) && /\(max-width: 600px\) and \(scripting: enabled\)/.test(cs)
      && /aria-expanded="true"\] \.mark__eye \{ transform: rotate/.test(cs) && [en, tr].every((l) => l.nav.close && l.nav.home)); }
  // birim küp (kenar 2·0,806 → eşdeğer yarıçap 1) ve z boyunca uzatılmış kutu: doğrulama işlevi
  const kutu = (x, y, z) => { const v = []; for (const a of [-x, x]) for (const b of [-y, y]) for (const d of [-z, z]) v.push(a, b, d); return v; }, F = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
  const s = Math.cbrt(4 * Math.PI / 3 / 8), yassi = Dm.measure(kutu(s * 1.5, s, s / 1.5), F), uzun = Dm.measure(kutu(s / 1.5, s, s * 1.5), F);
  check('ışık eğrisi doğrulaması: en kısa ekseni çevresinde dönen geçer; uzun ekseni çevresinde dönen, dönemi tutmayan (iki katı dahil) ve bozuk şekil elenir',
    Math.abs(yassi.req - 1) < 1e-6 && Math.abs(yassi.spin - 1) < 1e-6 && Dm.reject(yassi, 5, 5.1) === null && Dm.reject(yassi, 5, null) === null && Dm.reject(yassi, 5, 10) === 'period' && Dm.reject(yassi, 5, 5.4) === 'period'
    && Dm.reject(uzun, 5, 5) === 'spin' && Dm.reject(null, 5, 5) === 'geometry' && Dm.reject(Dm.measure(kutu(s * 2, s * 2, s * 2), F), 5, 5) === 'geometry');
  const bayt = (v, f) => { const b = new Uint8Array(v.length * 2 + f.length * 2); b.set(new Uint8Array(Int16Array.from(v).buffer), 0); b.set(new Uint8Array(Uint16Array.from(f).buffer), v.length * 2); return b; };
  const kb = Dm.encodeBucket([['7', bayt([1, 2, 3, 4, 5, 6, 7, 8, 9], [0, 1, 2]), 3, 1], ['2004 MN4', bayt([8000, 0, 0, 0, 8000, 0, 0, 0, 8000], [2, 1, 0]), 3, 1]]).buffer, dk = Dm.decodeShape(kb, '2004 MN4');
  check('ışık eğrisi dosyası: kova yazılıp okunur; dönme ekseni +Z → +Y; adres gösterimden', dk.index.join() === '2,1,0' && dk.pos[7] === 1 && dk.pos[0] === 1 && dk.pos[5] === -1 && /^\/models\/damit\/\d{4}\.bin$/.test(Dm.shapeUrl('2')));
  check('bizim çizdiğimiz 3B modelin hemen altında bu yazar (uydu ve ışık eğrisi asteroitleri; iki dilde)',
    /<ModelViewer src=\{`\/models\/tip[\s\S]{0,420}?\/>\s*<p className="mv__made"><strong>\{M\.made\}/.test(tipKutu) && /<TypeModel /.test(satPg) && /<TypeModel /.test(rd('../../site/components/missionSections.jsx')) && /<ModelViewer src=\{lc[\s\S]{0,420}?\/>\s*\{lc \? <p className="mv__made"><strong>\{A\.lc\.made\}/.test(rd('../../site/components/AsteroidRecord.jsx'))
    && /çizimimiz/.test(tr.satcat.tip.made) && /çizimimiz/.test(tr.ast.lc.made) && /not a real picture/.test(en.satcat.tip.made) && /not a real picture/.test(en.ast.lc.made));
  check('ışık eğrisi modelleri sayfada: kayıt sayfası modeli gösterir, resimden olmadığını ve dönemin doğrulanıp doğrulanmadığını iki dilde yazar; katalog verisi tarayıcıya gitmez; aylık iş akışı yeniler',
    /damitModel/.test(rd('../../site/app/[lang]/sb/[des]/page.jsx')) && /not from pictures/.test(en.ast.lc.note(true)) && /resimden değil/.test(tr.ast.lc.note(true)) && !/kraterler/.test(tr.ast.lc.note(false)) && ['checked', 'unchecked', 'ratio', 'pole', 'noSize'].every((k) => en.ast.lc[k] && tr.ast.lc[k])
    && !/from .@\/lib\/(damit-katalog|shape-list)/.test(rd('../../site/components/CatalogBrowser.jsx') + rd('../../site/components/AsteroidRecord.jsx') + rd('../../site/components/ModelViewer.jsx')) && /sekiller\.mjs/.test(rd('../../.github/workflows/modeller.yml')) && /site\/data\/damit\.json/.test(rd('../../tools/model/pr.mjs')));
}
// NASA modeli olmayan uydular: temsili model (lib/sattype.js, web/models/tip → 'tip' paketi; tools/uydu_tipleri.py)
{
  const ST = await import('../../site/lib/sattype.js'), dir = new URL('../models/tip/', import.meta.url), T = SC.catTables(CATJ);
  // modeller git'te değil ('tip' paketi): adlar bildirimden, içerik indirilmişse yerel dosyadan
  const PK = JSON.parse(rd('../../varliklar.json')).paketler.tip, glb = Object.keys(PK.dosyalar).map((p) => p.split('/').pop()), yerel = glb.filter((f) => fs.existsSync(new URL(f, dir))), size = PK.bayt, sizes = yerel.map((f) => fs.statSync(new URL(f, dir)).size);
  check(`uydu tipleri: gösterilen her anahtarın GLB'si pakette, adlar iki dilde, toplam ${(size / 1e6).toFixed(1)} MB < 40 MB, sayfada inen tek dosya < 150 kB`,
    ST.TYPE_KEYS.every((k) => glb.includes(`${k}.glb`) && ST.TYPES[k].en && ST.TYPES[k].tr) && size < 40e6 && Math.max(0, ...sizes) < 150e3
    && Object.entries(ST.REFS).every(([k, r]) => ST.TYPES[k] && r[0] && /^https:/.test(r[1]))
    && yerel.every((f) => { const b = fs.readFileSync(new URL(f, dir)); return b.toString('latin1', 0, 4) === 'glTF' && b.readUInt32LE(8) === b.length; }));
  const k = (name, bus, shape, x = {}, regime = 'LEO') => { const r = ST.satType({ name, derived: { regime }, gcat: { bus, shape, type: 'P', mass: 100, length: 1, ...x } }); return r && `${r.key}:${r.kind}`; };
  const { DESIGNS } = await import('../../site/lib/uydu/index.js');
  check('uydu tipi seçimi: yalnız uyduya özgü çizim; katalogdaki genel biçime (küre, kutu, küpsat, roket), resmi bulunmayan tasarıma, enkaza ve istasyon modülüne 3B verilmez',
    k('STARLINK-1008', 'Starlink', 'Box + pan') === 'starlink_v1:type' && k('STARLINK-11072', 'Starlink V2MD', 'Box + pan') === 'starlink_dtc:type' && k('ONEWEB-0012', 'ARROW', 'Trapezoid+2 pan') === 'oneweb:type'
    && k('LAGEOS', 'Lageos', 'Sphere') === 'lageos:type' && [['Bilinmeyen', 'Box+2 pan'], ['Cubesat 6U?', 'Box+2 pan'], ['Cubesat 2U', 'Box'], ['Bilinmeyen', 'Sphere'], ['Y', 'Box + Dish + 2 Pan'], ['', '']].every(([b, q]) => k('X', b, q) === null)
    && ['Kuiper', 'Xingwang', 'Strela-3', 'ICEYE', 'Whitney', 'BD-3M', 'Starlink V3'].every((b) => k('X', b, 'Box+2 pan') === null) && k('QIANFAN JIGUI 04-01', 'Qianfan', 'Box+pan') === 'qianfan:type' && k('QIANFAN DTC 01', 'Qianfan', 'Box+pan') === null && k('X', 'QSAT', 'Box') === 'sar_dish:type' && k('GPS SVN 74', 'A2100', 'Box') === 'gps:type' && k('GPS SVN 43', 'GPS IIR', 'Box') === null
    && Object.keys(ST.SEE).every((q) => ST.TYPES[q] && /^https:/.test(ST.SEE[q][1])) && ST.TYPE_KEYS.every((q) => ST.SEE[q] || ST.IMG[q] || DESIGNS.some((d) => d.key === q && d.img))
    && k('X', 'Centaur', 'Cyl', { type: 'R' }) === null && k('X', '', 'Box', { type: 'D  X' }) === null && k('UNITY', 'ISS Node', 'Cyl', { type: 'PP H-MU' }) === null && ST.satType({ name: 'YENI-1', gcat: null }) === null);
  const ornek = JSON.parse(rd('../test/fixtures/tip_ornek.json')) /* site/lib/uydu modelleri: tools/uydu_tip_ornek.mjs */;
  const n = CATJ.sats.filter((r) => { const g = SC.catGcat(CATJ, T, r); return ST.satType({ id: r[0], name: (g.plName || g.name || '').toUpperCase(), derived: { regime: 'LEO' }, gcat: g }); }).length;
  // katalogda yalnız etkin uydular var: uydusu düşen model sahipsiz kalır, bu hata değildir; eşleşme kayıtlı örnek uyduyla denenir
  const sahipsiz = DESIGNS.filter((d) => { const o = ornek[d.key], t = o && ST.satType({ id: o[0], name: o[1], derived: { regime: 'LEO' }, gcat: { bus: o[2], type: o[3] } }); return d.img ? !(t && t.drawn && t.key === d.key) : !o || t !== null || !!ST.TYPES[d.key]; }).map((d) => d.key);
  check(`tek tek çizilen uydular (${DESIGNS.length}): kaynak bağlantıları https, resimli her model kayıtlı örnek uydusuna gider, resimsizi gösterilmez${sahipsiz.length ? ` [gitmeyen: ${sahipsiz.slice(0, 5).join(', ')}; yeni modelse node tools/uydu_tip_ornek.mjs]` : ''}; neye bakıldığı sayfada iki dilde yazar`,
    DESIGNS.length > 850 && new Set(DESIGNS.map((d) => d.key)).size === DESIGNS.length && !sahipsiz.length && DESIGNS.every((d) => (d.bus || d.name || d.ids) && [d.ref, d.img].every((x) => !x || (x[0] && /^https:/.test(x[1]))))
    && DESIGNS.filter((d) => d.img).length > 300 && /T\.drawn \? \(T\.approx \? M\.photoPart : M\.photo\)/.test(tipKutu) && [en, tr].every((L) => ['photo', 'photoPart'].every((q) => typeof L.satcat.tip[q] === 'function') && L.satcat.tip.img));
  check(`uyduya özgü çizimler katalogun en az %70'ini kapsar (${n} / ${CATJ.sats.length})`, n > CATJ.sats.length * 0.7);
  check('uydu tipi sayfada "temsilî" diye yazılır, iki dilde; model derlemede kopyalanır',
    /satType\(s\)/.test(satPg) && /M\[T\.kind\]/.test(tipKutu) && [en, tr].every((L) => ['viewer', 'type', 'class'].every((q) => typeof L.satcat.tip[q] === 'function') && ['ref', 'extent'].every((q) => L.satcat.tip[q]))
    && /^Representative model/.test(en.satcat.tip.type('x')) && /^Temsilî model/.test(tr.satcat.tip.class('x')) && /pk: 'tip', dir: 'public\/models\/tip'/.test(rd('../../site/scripts/modeller.mjs')));
}

if (fail) { console.log(`\n${fail} hata`); process.exit(1); }
console.log('\nTüm lookstar19 denetimleri geçti');
