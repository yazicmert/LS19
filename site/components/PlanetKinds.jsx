// bir dünyada "ne oldu" etiketleri (gezegen tablosu ve araç sayfası): sonuç ana aracın değil de aynı fırlatmadaki başka bir aracınsa adıyla
// (LRO'yla giden LCROSS'un çarpması LRO'nun sanılmasın); yanında yörünge ya da en yakın geçiş (GCAT; km, yüzeyden) ve tarihi
import { num, dateText } from '@/lib/i18n';

export default function PlanetKinds({ P, kinds, who = null, className = 'flag flag--sm' }) {
  return kinds.map((k) => <span key={k} className={`${className} plm__k--${k}`}>{P.kinds[k]}{who && who[k] ? `: ${who[k]}` : ''}</span>);
}
// yörünge satırları: GCAT'in kayıtlı son yörüngesi ve (varsa) Horizons yolundan sonraki yörünge
export function orbitLines(lang, C, a) {
  const o = a.orb, l = a.later, n = (v) => num(lang, v, 0);
  return [o ? `${C.orbit(n(o.peri), n(o.apo), o.inc != null ? num(lang, o.inc, 1) : null)}${o.d ? ` (${dateText(lang, o.d)})` : ''}` : null, o && l ? C.later(n(l.peri), n(l.apo), dateText(lang, l.d)) : null].filter(Boolean);
}
