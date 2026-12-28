// doğrulanmış ışık eğrisi modelleri (data/damit.json; scripts/sekiller.mjs). Yalnız sunucuda: tarayıcıya giden kısım lib/asteroit3b
import data from '../data/damit.json';
import kaynak from '../data/damit-kaynak.json';
import { modelUrl } from './damit.js';

export const DAMIT_INFO = { retrieved: data.retrieved, total: data.total, rejected: data.rejected, count: data.rows.length };
const at = Object.fromEntries(data.cols.map((k, i) => [k, i])), byDes = new Map(data.rows.map((r) => [r[0], r]));
export const hasDamit = (des) => byDes.has(String(des));
// katalog satırı (JPL listesiyle aynı alanlar)
const listRow = (r) => ({
  spk: /^\d+$/.test(r[0]) ? +r[0] : 1e9, des: r[0], name: r[at.name], full: r[at.full], number: /^\d+$/.test(r[0]) ? +r[0] : null, neo: !!(r[at.flags] & 1), pha: !!(r[at.flags] & 2),
  cls: r[at.cls], H: r[at.H], D: r[at.D], a: r[at.a], e: r[at.e], i: r[at.i], moid: r[at.moid], first: r[at.first], m3d: true,
});
export const damitRows = () => data.rows.map(listRow);
// kayıt sayfasının modeli. D: JPL'nin çapı (km); yoksa DAMIT'in ölçeklenmiş çapı; ikisi de yoksa boyutlar yalnız oran olarak verilir
export function damitModel(des, D) {
  const r = byDes.get(String(des)); if (!r) return null;
  const k = kaynak.m[r[0]], d = D ?? r[at.Dm], ext = r[at.ext], min = Math.min(...ext);
  return {
    method: 'lightcurve', des: r[0], tris: r[at.tris], convex: !r[at.nc], pole: [r[at.lam], r[at.bet]], period: r[at.P], checked: !!r[at.p],
    dims: d ? ext.map((x) => x * d / 2) : null, ratio: ext.map((x) => x / min),
    links: [[k ? `DAMIT, model ${k[0]}` : 'DAMIT', k ? modelUrl(k[0]) : 'https://damit.cuni.cz/'], ...((k && k[1]) || []).map((i) => kaynak.refs[i])],
    source: { tr: 'DAMIT, Ďurech ve ark. 2010, CC BY 4.0; sadeleştirildi', en: 'DAMIT, Ďurech et al. 2010, CC BY 4.0; simplified' },
  };
}
