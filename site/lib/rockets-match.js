// roket adları: GCAT LV_Type → sayfa adresi; Launch Library 2 araç adı (ör. "Long March 6A", "Falcon 9 Block 5") → GCAT adı.
// LL2 ile GCAT farklı adlandırır (Çin roketleri pinyin, kademe/blok ekleri); eşleme: takma ad tablosu, sonra bloğu atılmış ad, sonra önek.
import { norm } from './search.js';

export const rocketSlug = (name) => norm(name.replace(/\//g, ' ').replace(/\+/g, 'plus')).replace(/[^a-z0-9]/g, '') || 'x';
const ALIAS = [
  [/^long march 3([bc])\/e$/i, 'Chang Zheng 3$1'], [/^long march 2f\/[gt]$/i, 'Chang Zheng 2F'], [/^long march 11h$/i, 'Chang Zheng 11'], [/^ceres[- ]?1s$/i, 'Gushenxing 1'],
  [/^soyuz[- ]2[.-]1([ab])[ /-]fregat.*$/i, 'Soyuz-2-1$1'], [/^soyuz[- ]st-?([ab])([ /-]fregat.*)?$/i, 'Soyuz-ST-$1'], [/^proton-m[ /-]*blok[ -]*dm-0?3$/i, 'Proton-M/DM-3'],
  [/^vulcan (vc\d[sl])$/i, 'Vulcan Centaur $1'], [/^delta iv heavy$/i, 'Delta 4H'], [/^pslv-ca$/i, 'PSLV'], [/^space launch system(?: \(sls\))? block 1$/i, 'SLS Block 1'], [/^kslv-(?:ii|2)(?: nuri)?$/i, 'Nuri'], [/^vikram-i$/i, 'Vikram-1'],
  [/^long march /i, 'Chang Zheng '], [/^kinetica[- ]?1$/i, 'Lijian-1'], [/^kinetica[- ]?2$/i, 'Lijian-2'], [/^ceres[- ]?1$/i, 'Gushenxing 1'], [/^ceres[- ]?2$/i, 'Gushenxing 2'],
  [/^kuaizhou /i, 'Kuaizhou-'], [/^vega-c$/i, 'Vega C'], [/^soyuz 2\.1a$/i, 'Soyuz-2-1A'], [/^soyuz 2\.1b$/i, 'Soyuz-2-1B'], [/^soyuz 2\.1v(\/volga)?$/i, 'Soyuz-2-1V'],
  [/^angara a5$/i, 'Angara-A5'], [/^angara 1\.2$/i, 'Angara-1.2'], [/^gravity-1$/i, 'Yinli-1'], [/^jielong-3 \(smart dragon 3\)$/i, 'Jielong-3'], [/^smart dragon 3$/i, 'Jielong-3'],
  [/^new glenn$/i, 'New Glenn 7x2'], [/^starship$/i, 'Starship V3'], [/^falcon 9( block 5| full thrust| v1\.[12])?$/i, 'Falcon 9'], [/^falcon heavy$/i, 'Falcon Heavy'],
  [/^kii-based advanced & instant rocket system$/i, 'Kairos'], [/^gslv mk[ -]?iii$/i, 'LVM3'],
  [/^hyperbola-1$/i, 'Shuang Quxian 1'], [/^zhuque-2e?$/i, (m) => (/e$/i.test(m) ? 'Zhuque-2E' : 'Zhuque-2')], [/^h3-(\d\d[a-z])$/i, (m) => m.toUpperCase()],
];
// GCAT adının Batı'da yaygın karşılığı (aramada ve sayfada gösterilir; yoksa null): Chang Zheng 5 → Long March 5
const WEST = [[/^Chang Zheng /, 'Long March '], [/^Lijian-/, 'Kinetica-'], [/^Gushenxing[ -]/, 'Ceres-'], [/^Yinli-/, 'Gravity-'], [/^Shuang Quxian /, 'Hyperbola-'], [/^Jielong-/, 'Smart Dragon-'], [/^Delta 4H$/, 'Delta IV Heavy']];
export function westName(name) { for (const [re, to] of WEST) if (re.test(name)) return name.replace(re, to); return null; }
// names: GCAT adları (rockets.json); dönüş: eşleşen GCAT adı ya da null
export function matchRocket(ll2Name, names) {
  if (!ll2Name) return null;
  let cand = String(ll2Name).trim();
  if (!cand.endsWith('+')) names = names.filter((n) => !n.endsWith('+'));   // "Ariane 5 ECA", "Antares 230": artılı sürüm başka rokettir
  const set = new Map(names.map((n) => [norm(n), n]));
  for (const [re, to] of ALIAS) if (re.test(cand)) { cand = typeof to === 'function' ? to(cand) : cand.replace(re, to); break; }
  const tries = [cand, cand.replace(/ block \d+$/i, ''), cand.replace(/-/g, ' '), cand.replace(/ /g, '-')];
  for (const t of tries) if (set.has(norm(t))) return set.get(norm(t));
  if (/^chang zheng/i.test(cand)) return null;                         // "Long March 10" 10B değildir: önekle eşlenmez
  const k = norm(cand), pre = names.filter((n) => norm(n).startsWith(k));
  return pre.length === 1 ? pre[0] : null;
}
