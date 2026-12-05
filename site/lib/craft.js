// gezegen görevlerinin araç kaydı (data/craft.json; scripts/gezegenler.mjs): parçalar, olaylar, inişler, NSSDCA aletleri, 3B modeller.
// Yalnız sunucu bileşenlerinde kullanılır (dosya ~360 kB).
import DATA from '../data/craft.json';
import { ccKeys } from './country.js';

export const CRAFT = DATA.craft, CR_RETRIEVED = DATA.retrieved, CR_GCAT = DATA.gcatUpdated;
export const craftById = (id) => CRAFT.find((c) => c.id === id) || null;
// görevin ülkeleri (lib/country.js anahtarları): bütün parçalarının GCAT State'i, ana aracınki önce (Cassini: ABD, Avrupa (ESA))
export const craftCountries = (c) => ccKeys(c.state);
// 3B modeller (ilk tanıtıcı → modeller). craft: public/models/craft/ (tools/model/arac.mjs: NASA Eyes, NASA 3D Resources, science.nasa.gov);
// sat: uydu kataloğundaki aynı aracın modeli; apollo_lm: LS19'un Apollo Ay modülü (NASA 3D Resources). part: modelin gösterdiği parça
const C = (key, part = null) => ({ src: `/models/craft/${key}.glb`, key, part }), S = (key) => ({ src: `/models/sat/${key}.glb`, key, part: null });
const LM = C('apollo_lm', 'lm');
export const MODELS = {
  '2004-030': [C('messenger')], '1962 A RHO': [C('mariner2')], '1989-033': [C('magellan')], '1989-084': [C('galileo'), C('galileo_probe', 'probe')],
  '1997-061': [C('cassini'), C('huygens', 'probe')], '2023-053': [C('juice')], '2018-065': [C('parker')], '1994-004': [C('clementine')],
  '1998-001': [C('lunar_prospector')], '2009-031': [S('lro')], '2011-046': [C('grail')], '2013-047': [C('ladee')], '2022-070': [C('capstone')],
  '2022-094': [C('danuri')], '2006-047': [C('stereo')], '1994-071': [C('wind')], '1992-044': [C('geotail')], '2001-027': [C('wmap')], '2018-038': [S('tess')],
  // Artemis I (2022-156): aynı Orion tasarımı (model Artemis II'ninki)
  '2007-004': [S('themis')], '2026-069': [C('artemis2')], '2022-156': [C('artemis2', 'orion')],
  '1996-062': [C('mgs')], '2001-013': [C('odyssey')], '2005-029': [C('mro')], '2013-063': [C('maven')],
  '2016-017': [C('tgo')], '2003-022': [C('mars_express')], '2018-042': [C('insight'), C('marco', 'marco')], '2004-006': [C('rosetta')], '2007-043': [C('dawn')],
  '2011-070': [C('curiosity')], '2020-052': [C('perseverance'), C('ingenuity', 'heli')], '1975-075': [C('viking_lander', 'lander')], '1975-083': [C('viking_lander', 'lander')],
  '1972-012': [C('pioneer')], '1973-019': [C('pioneer')], '1977-076': [C('voyager')], '1977-084': [C('voyager')], '1990-090': [C('ulysses')],
  '2006-001': [C('new_horizons')], '2011-040': [C('juno')],
  '1969-043': [LM], '1969-059': [LM], '1969-099': [LM], '1970-029': [LM], '1971-008': [LM], '1971-063': [LM], '1972-031': [LM], '1972-096': [LM],
};
export const modelsOf = (c) => MODELS[c.tags[0]] || [];
// cismin adresi: "mars" ya da "saturn/titan" (scripts/gezegenler.mjs WORLD); bilinmeyenler (asteroit, Lagrange noktası…) olduğu gibi
export const PLACE_RE = /^(mercury|venus|earth|moon|mars|jupiter|saturn|uranus|neptune|pluto)(?:\/([a-z0-9-]+))?$/;
// en büyük boyut (m): modelin ölçek etiketi
// ulaşılan yerin anahtarı (görev kaydındaki m.to ile aynı biçim): gezegen, gezegen/uydu, sb/küçük cisim
export const atKey = (a) => (a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug);
// bir araçın o yerdeki rolü (yörünge, iniş, gezici, yakın geçiş…; GCAT olaylarından)
export const kindsAt = (c, at) => (c ? [...new Set(c.at.filter((a) => atKey(a) === at).flatMap((a) => a.kinds))] : []);
export const sizeOf = (p) => (p ? Math.max(p.len || 0, p.dia || 0, p.span || 0) || null : null);
