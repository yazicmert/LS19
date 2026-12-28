// uydu modülü denetimi (saf, ağ istemez): node site/test/test_uydu.mjs — hata olursa çıkış kodu 1
import fs from 'node:fs';
import { mapGcat, massNum, orgName, orgShort, siteName, regimeOf } from '../lib/sat.js';
import { buildCat, buildIndex, catFacets, queryCat, parseCatQuery, satRecordOf, catTables, catGcat } from '../lib/satcat.js';

const rd = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8')), CAT = rd('../data/satcat.json'), SATS = rd('../data/satellites.json').objects;
let hata = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ok || !ek ? '' : ` — ${ek}`}`); if (!ok) hata++; };

// kurum adları
const orgs = new Map([['CAST', { Name: 'Zhongguo kongjian jishu yanjiu yuan', ShortName: 'CAST', EName: 'Chinese Academy of Space Technology', ShortEName: '-' }], ['X', { Name: 'Xx', ShortName: 'X kısa', ShortEName: 'X (uzun)' }]]);
check('kurum adı: İngilizcesi önce; "?" kodu aynı kuruma "(?)" ile; tabloda olmayan kod olduğu gibi; parantezli kısaltma kısa ad olmaz',
  orgName(orgs, 'CAST') === 'Chinese Academy of Space Technology' && orgName(orgs, 'CAST?') === 'Chinese Academy of Space Technology (?)' && orgName(orgs, 'YOK?') === 'YOK?' && orgName(orgs, 'X', orgShort) === 'X kısa');
check('fırlatma yeri: resmî adda geçmeyen bilinen ad eklenir, geçiyorsa yinelenmez', siteName({ Name: '1-y Kosmodrom', ShortEName: 'Plesetsk' }) === 'Plesetsk (1-y Kosmodrom)' && siteName({ Name: 'GIK-5, Baykonur', ShortEName: 'Baykonur' }) === 'GIK-5, Baykonur' && siteName({ Name: 'Taiyuan weixing', EName: 'Taiyuan Space Center' }) === 'Taiyuan Space Center');

// ölçüler
const T = { launches: new Map(), orgs, sites: new Map() }, g = (o) => mapGcat({ LDate: '2020 Jan  1', Owner: 'CAST', ...o }, T);
const a = g({ Mass: '6000?', DryMass: '2000', Length: '3', Diameter: '1?', Span: '9' }), z = g({ Mass: '0', DryMass: '0', Length: '0', Diameter: '0', Span: '0' }), k = g({ Mass: '5000', DryMass: '6000' });
check('ölçüler: tahmin işareti ayrılır; 0 "bilinmiyor"; fırlatma kütlesini aşan kuru kütle alınmaz', a.mass === 6000 && a.est.mass && !a.est.dry && a.est.dims && z.mass === null && z.length === null && !z.est.mass && k.dryMass === null && k.mass === 5000);
check('kütle yazımı: 0,25 / 1,3 / 16,1 / 575', massNum('tr', 0.25) === '0,25' && massNum('tr', 1.33) === '1,3' && massNum('en', 16.1) === '16.1' && massNum('en', 575) === '575' && massNum('tr', 10) === '10' && massNum('tr', null) === null);
const one = buildCat([{ NORAD_CAT_ID: 1 }], { satcat: new Map([[1, { Satcat: '1', JCAT: 'S1', Launch_Tag: 'L', Owner: 'CAST?', Manufacturer: '-', State: 'CN', Mass: '10', MassFlag: '?', DryMass: '-', DryFlag: '?', Length: '1', LFlag: '' }]]), psat: new Map(), launches: new Map(), orgs, sites: new Map() }, { gp: {} });
const ix = Object.fromEntries(one.cols.map((c, i) => [c, i]));
check('özet üretimi: MassFlag "?" değerin sonuna yazılır, boş değere yazılmaz; "CAST?" kurumu tabloya CAST olarak girer', one.sats[0][ix.Mass] === '10?' && one.sats[0][ix.DryMass] === '' && one.sats[0][ix.Length] === '1' && !!one.orgs.CAST && !one.orgs['CAST?']);

// kayıtlı özetin tamamı
const tables = catTables(CAT), bad = [], raw = new Set();
for (const r of CAT.sats) {
  const G = catGcat(CAT, tables, r);
  if (G.mass === 0 || (G.dryMass != null && G.mass != null && G.dryMass > G.mass)) bad.push(r[0]);
  const c = (i) => r[ix[i]].split('/').map((x) => x.trim()).filter(Boolean);
  for (const [codes, names] of [[c('Owner'), G.owner], [c('Manufacturer'), G.manufacturer]]) codes.forEach((x, j) => { if (/\?$/.test(names[j]) || (names[j] === x && !tables.orgs.has(x))) raw.add(x); });
}
check('özetin tamamı: hiçbir uyduda sıfır kütle ya da kütleyi aşan kuru kütle yok', bad.length === 0, bad.slice(0, 5).join());
check('özetin tamamı: çevrilmemiş işletmeci ya da üretici kodu kalmaz', raw.size === 0, [...raw].slice(0, 10).join());
check('modelli uydular: yerberi ≤ yeröte, a = R + ortalama yükseklik, dönem Kepler yasasıyla', SATS.every(({ derived: D }) => D.perigee <= D.apogee && Math.abs(6378.137 + (D.perigee + D.apogee) / 2 - D.a) < 0.2 && Math.abs((2 * Math.PI * Math.sqrt(D.a ** 3 / 398600.4418)) / 60 - D.period) < 0.01));

// dizin ve süzgeçler
const gp = CAT.sats.map((r) => ({ OBJECT_NAME: r[ix.Name], OBJECT_ID: '2020-001A', NORAD_CAT_ID: r[0], EPOCH: '2026-12-24T00:00:00', MEAN_MOTION: 15.2, ECCENTRICITY: 0.001, INCLINATION: 53, RA_OF_ASC_NODE: 0, ARG_OF_PERICENTER: 0, MEAN_ANOMALY: 0, BSTAR: 0 }));
const I = buildIndex(gp, CAT, new Set()), F = catFacets(I), ad = F.owners.map((x) => x[1]), top = F.regimes.reduce((s, x) => s + x[1], 0);
check('süzgeçler: işletmeci adları tekil; bölge sayıları toplamı katalogla aynı', new Set(ad).size === ad.length && top === I.rows.length, `${ad.length - new Set(ad).size} yineleme`);
const own = F.owners.find((x) => x[0].endsWith('?')), Q = (o) => queryCat(I, parseCatQuery((n) => o[n]));
check('süzgeçler: "?" ile biten işletmeci seçilebilir, sayısı listeyle aynı; yerel kısa adla da bulunur', !own || (Q({ owner: own[0] }).count === own[2] && /\(\?\)$/.test(own[1])));
check('arama: yerel kısa adla ("Yuanxin") ve İngilizce adla ("SSST") aynı işletmeci', Q({ q: 'Yuanxin WK' }).count > 0 && Q({ q: 'Yuanxin WK' }).count === Q({ q: 'SSST' }).count);
check('kayıt: etkin kümede olmayan numara null', satRecordOf(I, '999999') === null);
check('yörünge bölgesi sınırları', regimeOf(400, 1999, 0.1, 100) === 'LEO' && regimeOf(35700, 35900, 0.003, 1436) === 'GEO' && regimeOf(36000, 36500, 0.006, 1470) === 'HIGH' && regimeOf(500, 39900, 0.74, 718) === 'HEO');
// alet bölümü görselli aletleri öne alır (components/Instruments.jsx); Rosetta'nın notu "ilk on biri yörünge aracında" diyor: öne geçen hepsi o on birden olmalı
const ros = JSON.parse(fs.readFileSync(new URL('../data/uydu-alet.json', import.meta.url))).find((x) => x.key === 'rosetta').a;
check('aletler: görselliler öne alınınca Rosetta notundaki "ilk on bir" bozulmaz', ros.every((a, i) => i < 11 || !(a.g || a.o)));
console.log(hata ? `\n${hata} hata` : '\nUydu denetimleri geçti'); process.exit(hata ? 1 : 0);
