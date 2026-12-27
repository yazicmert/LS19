// asteroit verisi (scripts/asteroitler.mjs üretir): JPL SBDB + LS19 şekil modeli kataloğu
import data from '../data/asteroids.json';
import { clsName, num, sig } from './i18n.js';

export const RETRIEVED = data.retrieved;
export const OBJECTS = data.objects;
export const CAD = data.cad;                                                // yakın geçiş sorgusu: { maxAu, range, body }
export const byId = (id) => OBJECTS.find((o) => o.id === id) || null;
const AU_KM = 149597870.7;
export const auKm = (au) => (au == null ? null : au * AU_KM);
// LS19'da asteroit saptırma deneyi bu cisim hedefken (labtext.js LINK_KEYS: hedef = SBDB des)
export const ls19Link = (base, o) => `${base}/?mode=lab&exp=saptirma&hedef=${encodeURIComponent(o.des)}`;
// ana sayfadaki arama kutusunun altında duran kayıt (istemciye yalnız bu gider; değerler dile göre biçimli: sözlük pakete girmesin).
// vals sırası lookupRows ile aynı
export const lookupRecord = (o, lang) => ({
  id: o.id, name: o.name, cls: clsName(lang, o.orbitClass), neo: o.neo, pha: o.pha,
  vals: [num(lang, o.elements.a, 4), num(lang, o.elements.e, 4), num(lang, o.elements.i, 2), num(lang, o.elements.per / 365.25, 2), sig(lang, o.moid, 3), sig(lang, o.phys.diameter, 3)],
});
export const lookupRows = (A) => [['a', A.el.a, 'au'], ['e', A.el.e, null], ['i', A.el.i, '°'], ['P', A.el.per, A.years], ['MOID', A.el.moid, 'au'], ['D', A.el.D, A.km]];
export { matchObjects } from './asteroids-match.js';
// dizin tablosu ve süzgeçleri için ince kayıt (istemciye yalnız bu gider; yakın geçişler ve belirsizlikler gitmez)
export const tableRecord = (o) => ({
  id: o.id, number: o.number, name: o.name, des: o.des, fullname: o.fullname, neo: o.neo, pha: o.pha, orbitClass: o.orbitClass,
  elements: { a: o.elements.a, e: o.elements.e, i: o.elements.i }, phys: { diameter: o.phys.diameter }, moid: o.moid,
  model: { method: o.model.method }, sentry: o.sentry ? o.sentry.status : null,
});
