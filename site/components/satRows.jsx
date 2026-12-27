// uydu kaydının satırları ve değişken şemaları: modelli uydu sayfası (/satellites/[id]) ve katalog sayfası (/sat/[norad]) aynısını kullanır.
// Satır biçimi ElementBlock'taki gibi; vz etikete göre şema ve açıklama (withViz ile satırlara eklenir). extra: GCAT programı satırı
import { orgText } from '@/lib/kurum';
import { satSite, siteOfLaunch, rocketHref } from '@/lib/sites';
import { rocketSlug } from '@/lib/rockets-match';
import { Bag, Kurumlar, Us } from '@/components/Iliski';
import { t, num, sci, dateTime, dateText } from '@/lib/i18n';
import { massNum } from '@/lib/sat';
import { SatOrbit, Incl, Node, ArgPeri, MeanAnom, Ticks, Scale, Drift, Mass, Dims } from '@/components/viz';
import { FuelSplit } from '@/components/vizBody';
import CountryLinks from '@/components/CountryLinks';
import { ccKeys } from '@/lib/country';

import Link from 'next/link';
import { missionHref } from '@/lib/missionId';
import { amacOf, purposeOf } from '@/lib/amac';
import { ArrowOut } from '@/components/Icon';
// uydunun ne işe yaradığı, kaynağıyla (lib/amac.js); metni yoksa hiçbir şey
export function SatPurpose({ lang, s }) {
  const a = amacOf(s); if (!a) return null;
  return <p className="rec__why"><strong>{t(lang).satcat.whyTitle}</strong> {a[lang]}{(Array.isArray(a.src[0]) ? a.src : [a.src]).map(([ad, u]) => <span key={u}> <a href={u} rel="noopener">{ad}<ArrowOut size={11} /></a></span>)}</p>;
}
// kaydın üstündeki uyarılar: etkin kümeden çıkmış uydu, bir haftadan eski öğeler, GCAT'ta adı ya da sahibi değişmiş uydu (Status "N")
export function SatNotes({ lang, s, gone = false, copied = null, now = Date.now() }) {
  const S = t(lang).sat, days = Math.floor((now - Date.parse(s.epoch)) / 864e5), G = s.gcat;
  const out = [gone ? S.gone(copied ? dateTime(lang, copied) : null, dateTime(lang, s.epoch)) : days >= 7 ? S.stale(days) : null, G && G.status === 'N' ? S.renamed : null].filter(Boolean);
  return out.map((x) => <p key={x} className="el__note rec__warn" style={{ margin: '16px 0 0' }}>{x}</p>);
}
export function satRows(lang, s, name, { extra = false } = {}) {
  const L = t(lang), S = L.sat, A = L.ast, E = s.elements, D = s.derived, G = s.gcat, el = S.el;
  const orbit = [
    ['i', el.i, num(lang, E.i, 4), '°'],
    ['e', el.e, num(lang, E.e, 7), null],
    ['Ω', el.om, num(lang, E.om, 4), '°'],
    ['ω', el.w, num(lang, E.w, 4), '°'],
    ['M', el.ma, num(lang, E.ma, 4), '°'],
    ['n', el.n, num(lang, E.n, 8), S.revDay],
    ['B*', el.bstar, sci(lang, E.bstar, 3), S.perEr],
  ];
  const derived = [
    ['a', el.a, num(lang, D.a, 1), A.km],
    ['hₚ', el.perigee, num(lang, D.perigee, 1), A.km],
    ['hₐ', el.apogee, num(lang, D.apogee, 1), A.km],
    ['P', el.period, num(lang, D.period, 2), S.min],
    ['dΩ/dt', el.nodal, num(lang, D.nodal, 4), S.degDay, null, D.sso ? S.sso : null],
  ];
  const dims = G ? [G.length, G.diameter, G.span] : [], cc = G ? ccKeys(G.state) : [], q = (G && G.est) || {};           // q: GCAT'ın tahmin işaretleri
  const use = G && purposeOf(G.category, L.sst.mis);
  const body = G ? [
    use ? ['i:tag', L.satcat.use, `${use.text}${use.unsure ? ' ?' : ''}`, null, 'text'] : null,
    G.name && G.name !== name ? ['i:tag', S.b.catalog, G.name, null, 'text'] : null,
    ['i:flag', S.b.owner, G.owner.length ? <Kurumlar key="o" lang={lang} names={G.owner} /> : null, null, 'text'],
    ['i:factory', S.b.manufacturer, G.manufacturer.length ? <Kurumlar key="m" lang={lang} names={G.manufacturer} /> : null, null, 'text'],
    ['i:box', S.b.bus, orgText(lang, G.bus), null],
    ['m', S.b.mass, massNum(lang, G.mass), S.kg, null, q.mass ? S.est : null],
    G.dryMass != null ? ['mₑ', S.b.dry, massNum(lang, G.dryMass), S.kg, null, q.dry ? S.est : null] : null,
    dims.some((x) => x != null) ? ['L', S.b.dims, dims.map((x) => (x == null ? '–' : num(lang, x, 1))).join(' × '), S.meter, null, q.dims ? S.est : null] : null,
    ['i:globe', S.b.state, cc.length ? <CountryLinks lang={lang} keys={cc} what="sat" /> : null, null, 'text'],   // ülke: GCAT devleti, adıyla; o ülkenin uydularına bağlı
    extra && G.program ? ['i:doc', L.satcat.program, G.program, null, 'text'] : null,
  ] : [];
  const Ld = G && G.launch;
  const launch = Ld ? [
    ['i:cal', S.l.date, Ld.date ? `${dateText(lang, `${Ld.date.iso}${Ld.date.time ? ` ${Ld.date.time}` : ''}`, { utc: false })}${Ld.date.uncertain ? ' ?' : ''}` : null, null],
    ['i:rocket', S.l.vehicle, Ld.vehicle ? <Bag key="rk" href={rocketHref(lang, rocketSlug(Ld.vehicle))}>{Ld.vehicle}</Bag> : null, null, 'text'],
    Ld.flight ? ['i:tag', S.l.flight, Ld.flight, null, 'text'] : null,
    ['i:pin', S.l.site, satSite(lang, Ld) ? <Us key="us" lang={lang} slug={siteOfLaunch(Ld)?.slug}>{satSite(lang, Ld)}</Us> : null, null, 'text', Ld.pad],
    ['i:tag', S.l.cospar, s.cospar, null],
    Ld.tag ? ['i:doc', L.gv.rec, <Link key="ms" href={missionHref(lang, Ld.tag)}>{L.gv.recOpen}</Link>, null, 'text'] : null,   // görev kaydı: bu fırlatmanın bütün yükleri
  ] : [];
  const epoch = dateTime(lang, s.epoch);
  // değişken şemaları (etikete göre)
  const V = L.viz, tr = lang === 'tr';
  const day = <Ticks value={D.period} unit={1440} lang={lang} unitLabel={tr ? '1 gün = 1440 dk' : '1 day = 1440 min'} valueLabel={`P = ${num(lang, D.period, 1)} ${S.min}`} />;
  const vz = {
    [el.i]: { node: <Incl i={E.i} plane="equator" lang={lang} />, text: V.i('equator') },
    [el.e]: { node: <SatOrbit a={D.a} e={E.e} mark="e" lang={lang} />, text: V.e('earth') },
    [el.om]: { node: <Node om={E.om} plane="equator" lang={lang} />, text: V.om('equator') },
    [el.w]: { node: <ArgPeri w={E.w} e={E.e} earth lang={lang} />, text: V.w('earth') },
    [el.ma]: { node: <MeanAnom M={E.ma} lang={lang} />, text: V.ma('earth') },
    [el.n]: { node: day, text: V.n },
    [el.bstar]: E.bstar > 0 ? { node: <Scale v={E.bstar} min={1e-6} max={1e-2} log lang={lang} label={`B* = ${sci(lang, E.bstar, 2)}`} ticks={[[1e-6, '10⁻⁶'], [1e-5, '10⁻⁵'], [1e-4, '10⁻⁴'], [1e-3, '10⁻³'], [1e-2, '10⁻²']]} left={tr ? 'az sürükleme' : 'little drag'} right={tr ? 'çok' : 'strong'} />, text: V.bstar } : null,
    [el.a]: { node: <SatOrbit a={D.a} e={E.e} mark="a" lang={lang} />, text: V.sa },
    [el.perigee]: { node: <SatOrbit a={D.a} e={E.e} mark="q" lang={lang} />, text: V.hp },
    [el.apogee]: { node: <SatOrbit a={D.a} e={E.e} mark="Q" lang={lang} />, text: V.ha },
    [el.period]: { node: day, text: V.sper },
    [el.nodal]: { node: <Drift rate={D.nodal} lang={lang} />, text: V.nodal },
    ...(G ? {
      [S.b.mass]: G.mass != null ? { node: <Mass kg={G.mass} lang={lang} />, text: V.mass } : null,
      [S.b.dims]: dims.some((x) => x != null) ? { node: <Dims L={G.length} D={G.diameter} S={G.span} lang={lang} />, text: V.dims } : null,
      [S.b.dry]: G.mass != null && G.dryMass != null && G.dryMass < G.mass ? { node: <FuelSplit wet={G.mass} dry={G.dryMass} lang={lang} />, text: L.vz2.dry } : null,
      [S.b.bus]: G.bus ? { node: null, text: L.vz2.bus } : null,
    } : {}),
  };
  return { orbit, derived, body, launch, vz, epoch };
}
