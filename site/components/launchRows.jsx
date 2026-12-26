// fırlatma ayrıntısının görünüm verisi: kaynağın alanlarından ekranda yazılacak metinler (launchView) ve element bloklarının satırları.
// Satır biçimi ElementBlock'unkidir: [simge, etiket, değer, birim, tür, not]; null satır gösterilmez
import { t, num, pct, date, dateTime, netLabel, ll2tr, LL2_TR, padPlace } from '@/lib/i18n';
import { SITES, siteName } from '@/lib/sites';
import { countable, isDone, isHeld } from '@/lib/launches';
import { minInclination } from '@/lib/launch-detail';
import { countryName } from '@/lib/country';
import { isAbbr } from '@/lib/orbit-shapes';

const pad2 = (n) => String(n).padStart(2, '0');
// süre: "47 gün 5 sa", "38 dk"
export function dur(lang, sec) {
  if (sec == null || !Number.isFinite(sec)) return null;
  const U = lang === 'tr' ? { d: 'gün', h: 'sa', m: 'dk', s: 'sn' } : { d: 'd', h: 'h', m: 'min', s: 's' };
  const s = Math.round(Math.abs(sec)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d} ${U.d}${h ? ` ${h} ${U.h}` : ''}`;
  if (h) return `${h} ${U.h}${m ? ` ${m} ${U.m}` : ''}`;
  return m ? `${m} ${U.m}` : `${s % 60} ${U.s}`;
}
// geri sayım çizelgesi: T−00:38:00, T+00:02:30 (gün varsa önde)
export function tOffset(sec, lang = 'en') {
  const s = Math.round(Math.abs(sec)), d = Math.floor(s / 86400), r = s % 86400;
  return `T${sec < 0 ? '−' : '+'}${d ? `${d} ${lang === 'tr' ? 'gün' : 'd'} ` : ''}${pad2(Math.floor(r / 3600))}:${pad2(Math.floor((r % 3600) / 60))}:${pad2(r % 60)}`;
}
function localTime(lang, iso, tz) {
  if (!tz || !iso) return null;
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz, timeZoneName: 'short' }).format(new Date(iso));
  } catch { return null; }
}
// yön harfleri dile göre (üs sayfalarıyla aynı): 34,6320° K, 120,6110° B
const coord = (lang, lat, lon) => { const [n, s, e, w] = lang === 'tr' ? 'KGDB' : 'NSEW'; return Number.isFinite(lat) && Number.isFinite(lon) ? `${num(lang, Math.abs(lat), 4)}° ${lat >= 0 ? n : s}, ${num(lang, Math.abs(lon), 4)}° ${lon >= 0 ? e : w}` : null; };
export const countryOf = (lang, c) => (c.code ? countryName(lang, c.code) : c.name);
// GCAT'in kısa üs adı ("Baykonur") → sitenin üs adı; üs listesinde yoksa olduğu gibi
export const gcatSite = (lang, n) => { const s = SITES.find((x) => x.name === n); return s ? siteName(lang, s) : n; };
export const int = (lang, x) => (x == null ? null : num(lang, x, 0));

function orbitLabel(lang, orbit) {
  if (!orbit) return null;
  const name = ll2tr(lang, 'orbit', orbit.abbrev, orbit.name) || orbit.abbrev;
  const abbr = isAbbr(orbit.abbrev) && name !== orbit.abbrev ? ` (${orbit.abbrev})` : '';
  return `${name}${abbr}${orbit.body ? ` · ${ll2tr(lang, 'dest', orbit.body)}` : ''}`;
}
// sayfanın her bölümünün ortak kullandığı değerler; bölümler bunu tek nesne olarak alır
export function launchView({ lang, d, rocket, gcat, objects, gcatUpdated, flown, fetched }) {
  const T = t(lang), L = T.launch, tr = lang === 'tr', m = d.mission, v = d.vehicle, p = d.pad;
  const loc = padPlace(lang, p.location), vehShort = v.short || v.name;
  return {
    lang, T, L, F: L.f, tr, d, m, v, p, rocket, gcat, objects, gcatUpdated, flown, fetched, loc, vehShort,
    en: tr ? 'en' : undefined,                                              // kaynağın İngilizce metni: ekran okuyucu İngilizce okusun
    raw: (x) => (tr ? <span lang="en">{x}</span> : x),
    unknown: d.payload === 'unknown',
    title: m.name || L.unknownTitle(vehShort),
    typeName: m.type ? ll2tr(lang, 'type', m.type) : null,
    orbitText: orbitLabel(lang, m.orbit),
    statusText: ll2tr(lang, 'status', d.status.abbrev, d.status.name) || d.status.abbrev,
    exact: countable(d.precision),
    live: Date.parse(d.net) > Date.now() - 60_000 && !isDone(d.status) && !isHeld(d.status),
    minInc: minInclination(p.lat),
  };
}

export function missionRows({ L, F, d, m, typeName, orbitText, unknown }) {
  const customers = m.agencies.map((a) => a.abbrev && a.name.length > 28 ? `${a.name} (${a.abbrev})` : a.name);
  return [
    ['i:tag', F.name, m.name || L.unknownPayload, null, 'text'],
    ['i:box', F.type, typeName, null, 'text'],
    ['i:orbit', F.orbit, orbitText || (unknown ? L.notAnnounced : null), null, 'text'],
    ['i:users', F.customers, customers.length ? customers.join('; ') : null, null, 'text'],
    d.programs.length ? ['i:doc', F.programs, d.programs.map((x) => x.name).join('; '), null, 'text'] : null,
    d.designator ? ['COSPAR', F.designator, d.designator, null] : null,
  ];
}

export function windowRows({ lang, L, F, d, p, exact, raw }) {
  const winLen = d.windowStart && d.windowEnd ? (Date.parse(d.windowEnd) - Date.parse(d.windowStart)) / 1000 : null;
  return [
    ['NET', F.net, netLabel(lang, d.net, d.precision), null],
    ['i:clock', F.precision, L.prec[d.precision.kind] || L.prec.day, null, 'text'],
    exact && d.windowStart ? ['t₀', F.open, dateTime(lang, d.windowStart), null] : null,
    exact && d.windowEnd ? ['t₁', F.close, dateTime(lang, d.windowEnd), null] : null,
    exact && winLen != null && winLen >= 0 ? ['Δt', F.winLength, winLen === 0 ? F.instant : dur(lang, winLen), null] : null,
    exact ? ['i:clock', F.local, localTime(lang, d.net, p.tz), null, null, p.tz] : null,
    d.probability != null ? ['P', F.prob, pct(lang, d.probability / 100, 0), null] : null,
    d.weather ? ['i:cloud', F.weather, raw(d.weather), null, 'text'] : null,
  ];
}

export const statusRows = ({ lang, F, d, tr, raw, statusText }) => [
  ['i:status', F.status, statusText, null, 'text'],
  d.status.description ? ['i:doc', F.statusDesc, tr && LL2_TR.statusDesc[d.status.abbrev] ? LL2_TR.statusDesc[d.status.abbrev] : raw(d.status.description), null, 'text'] : null,
  d.status.failreason ? ['i:warn', F.fail, raw(d.status.failreason), null, 'text'] : null,
  d.updated ? ['i:cal', F.updated, dateTime(lang, d.updated), null] : null,
];

export const orbitRows = ({ lang, L, F, m, orbitText, minInc }) => [
  ['i:orbit', F.orbitName, orbitText || L.notAnnounced, null, 'text'],
  m.orbit && m.orbit.abbrev && L.orbitTypical[m.orbit.abbrev] ? ['i:orbit', F.typical, L.orbitTypical[m.orbit.abbrev], null, 'text'] : null,
  minInc != null ? ['i', F.minInc, num(lang, minInc, 1), '°', null, L.infer.flag] : null,
];

export const vehicleRows = ({ lang, F, v }) => [
  ['i:rocket', F.vName, v.name, null, 'text'],
  v.families.length ? ['i:rocket', F.family, v.families.join(', '), null, 'text'] : null,
  v.variant ? ['i:rocket', F.variant, v.variant, null, 'text'] : null,
  v.manufacturer ? ['i:factory', F.maker, v.manufacturer.name, null, 'text'] : null,
  v.reusable != null ? ['i:reuse', F.reusable, v.reusable ? F.yes : F.no, null, 'text'] : null,
  v.maiden ? ['t₀', F.maiden, date(lang, v.maiden), null] : null,
  v.length ? ['L', F.length, num(lang, v.length, 1), 'm'] : null,
  v.diameter ? ['D', F.diameter, num(lang, v.diameter, 2), 'm'] : null,
  v.launchMass ? ['m', F.mass, num(lang, v.launchMass, 0), 't'] : null,
  v.leo ? ['LEO', F.leo, num(lang, v.leo, 0), 'kg'] : null,
  v.sso ? ['SSO', F.sso, num(lang, v.sso, 0), 'kg'] : null,
  v.gto ? ['GTO', F.gto, num(lang, v.gto, 0), 'kg'] : null,
  v.thrust ? ['F', F.thrust, num(lang, v.thrust, 0), 'kN'] : null,
];

export const recordRows = ({ lang, F, v }) => [
  v.total != null ? ['Σ', F.total, int(lang, v.total), null] : null,
  v.success != null ? ['✓', F.success, int(lang, v.success), null] : null,
  v.failed != null ? ['✗', F.failed, int(lang, v.failed), null] : null,
  v.streak != null ? ['✓ⁿ', F.streak, int(lang, v.streak), null] : null,
  v.pending != null ? ['…', F.pending, int(lang, v.pending), null] : null,
  v.landingsTried ? ['i:landing', F.landings, `${int(lang, v.landings)} / ${int(lang, v.landingsTried)}`, null] : null,
];

export function padRows({ lang, F, d, p, loc }) {
  const c = d.counts;
  return [
    ['i:pin', F.padName, p.name, null, 'text'],
    ['i:pin', F.site, loc, null, 'text'],
    p.country ? ['i:globe', F.country, countryOf(lang, p.country), null, 'text'] : null,
    coord(lang, p.lat, p.lon) ? ['φ λ', F.coords, coord(lang, p.lat, p.lon), null] : null,
    p.tz ? ['i:clock', F.tz, p.tz, null] : null,
    p.total != null ? ['Σ', F.padTotal, int(lang, p.total), null] : null,
    p.locTotal != null ? ['Σ', F.siteTotal, int(lang, p.locTotal), null] : null,
    c.padTurnaround ? ['Δt', F.padTurn, dur(lang, c.padTurnaround), null] : null,
  ];
}

export function countRows({ lang, L, F, d }) {
  const c = d.counts;
  return [
    c.orbital ? ['#', F.nOrbital, L.nth(int(lang, c.orbital), c.orbitalYear && int(lang, c.orbitalYear)), null] : null,
    c.agency ? ['#', F.nAgency, L.nth(int(lang, c.agency), c.agencyYear && int(lang, c.agencyYear)), null] : null,
    c.location ? ['#', F.nSite, L.nth(int(lang, c.location), c.locationYear && int(lang, c.locationYear)), null] : null,
    c.pad ? ['#', F.nPad, L.nth(int(lang, c.pad), c.padYear && int(lang, c.padYear)), null] : null,
  ];
}

export const craftRows = ({ lang, F, L, tr }, s) => [
  ['i:tag', F.scName, s.name, null, 'text'],
  s.serial ? ['i:tag', F.serial, s.serial, null] : null,
  s.config ? ['i:box', F.scConfig, s.config, null, 'text'] : null,
  s.type ? ['i:box', F.scKind, ll2tr(lang, 'craftKind', s.type), null, 'text'] : null,
  s.agency ? ['i:flag', F.scAgency, s.agency, null, 'text'] : null,
  s.destination ? ['i:orbit', F.dest, ll2tr(lang, 'dest', s.destination), null, 'text'] : null,
  s.humanRated != null ? ['i:person', F.humanRated, s.humanRated ? F.yes : F.no, null, 'text'] : null,
  s.crewCapacity ? ['i:users', F.crewCap, int(lang, s.crewCapacity), null] : null,
  s.landing ? ['i:landing', F.landing, landingText({ lang, L, tr }, s.landing), null, 'text'] : null,
];

export function landingText({ lang, L, tr }, l) {
  if (!l) return '—';
  if (l.attempt === false) return L.landingNone;
  const kind = l.abbrev ? ll2tr(lang, 'landing', l.abbrev, l.type) : l.type;
  const place = l.locAbbrev && l.location && !tr ? `${l.location} (${l.locAbbrev})` : ll2tr(lang, 'place', l.location);
  const downrange = l.downrange ? L.downrange(num(lang, l.downrange, l.downrange < 10 ? 1 : 0)) : null;
  return [kind, place, downrange].filter(Boolean).join(' · ');
}

// aynı kurum birden çok rolde olabilir (SpaceX hem müşteri hem fırlatıcı): tek kart, rolleri yan yana.
// Araç üreticisi yalnız fırlatıcıdan farklıysa eklenir
export function agencyCards({ L, d, m, v }) {
  const cards = [];
  const add = (role, a) => {
    const card = cards.find((x) => x.a.name === a.name);
    if (card) card.roles.push(role); else cards.push({ roles: [role], a });
  };
  for (const a of m.agencies) add(L.role.customer, a);
  if (d.provider) add(L.role.provider, d.provider);
  if (v.manufacturer && (!d.provider || v.manufacturer.name !== d.provider.name)) add(L.role.maker, v.manufacturer);
  return cards;
}

// yükü açıklanmamış fırlatmada kaynaklardan söylenebilenler. inferred: bizim çıkarımımız; quoted: kaynağın İngilizce sözü
export function inferences({ lang, L, d, v, p, rocket, gcat, loc, vehShort, unknown, orbitText, minInc }) {
  if (!unknown) return [];
  const LL2 = 'Launch Library 2', I = L.infer, padName = p.name || loc, first = d.updates[d.updates.length - 1];
  const leo = v.leo || (rocket && rocket.spec.leo);
  return [
    d.provider && vehShort && padName ? { text: I.provider(d.provider.name, vehShort, padName), src: LL2 } : null,
    { text: orbitText ? I.orbit(orbitText) : I.noOrbit, src: LL2 },
    d.programs.length ? { text: I.program(d.programs.map((x) => x.name).join(', ')), src: LL2 } : null,
    leo ? { text: I.mass(vehShort, num(lang, leo, 0), v.sso ? num(lang, v.sso, 0) : null), src: v.leo ? LL2 : rocket.spec.leoBy || 'GCAT', inferred: true } : null,
    minInc != null && padName ? { text: I.inc(padName, num(lang, minInc, 1)), src: LL2, inferred: true } : null,
    first ? { text: I.first(date(lang, first.on), first.comment), src: LL2, quoted: true } : null,
    gcat.recent.length ? { text: I.recent(gcat.vehicle), src: 'GCAT', inferred: true } : null,
  ].filter(Boolean);
}
