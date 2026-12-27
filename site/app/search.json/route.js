// /search.json: site aramasının dizini (derlemede bir kez üretilir, statik). Teleskoplar, asteroitler, uydular, roketler, fırlatma üsleri, doğal uydular ve gezegen
// görevlerinin araçları, görevlerin gittiği küçük cisimler; ülkeler (uydu, roket ve görev sayılarıyla; adları ve süzülmüş liste bağlantıları
// istemcide, lib/country.js); sayfa adları istemcide i18n'den.
import { OBJECTS } from '@/lib/asteroids';
import { SATS } from '@/lib/satellites';
import { ROCKETS, rocketCountries } from '@/lib/rockets';
import { shortName } from '@/lib/asteroids-match';
import { SITES, siteName } from '@/lib/sites';
import { BODIES, majorMoons } from '@/lib/planets';
import { CRAFT, craftCountries } from '@/lib/craft';
import { ccKey } from '@/lib/country';
import CAT from '@/data/satcat.json';
import { SMALL, smallName } from '@/lib/smallbodies';
import { ASTRONAUTS } from '@/lib/insanli';
import { PROGRAMS } from '@/lib/programs';
import { COMPANIES } from '@/lib/sirketler';
import { TELESKOPLAR } from '@/lib/teleskoplar';

export const dynamic = 'force-static';
// ülke → [etkin uydu (haftalık GCAT özeti), roket, gezegen görevi] sayıları
function countries() {
  const m = new Map(), add = (k, i) => { if (!k) return; const v = m.get(k) || [0, 0, 0]; v[i]++; m.set(k, v); }, st = CAT.cols.indexOf('State');
  for (const r of CAT.sats) add(ccKey(r[st]), 0);
  for (const v of ROCKETS) for (const k of rocketCountries(v)) add(k, 1);
  for (const c of CRAFT) for (const k of craftCountries(c)) add(k, 2);
  return [...m.entries()].sort((a, b) => b[1][0] + b[1][1] + b[1][2] - (a[1][0] + a[1][1] + a[1][2])).map(([k, n]) => ({ k, n }));
}
export function GET() {
  const body = {
    te: TELESKOPLAR,
    ast: OBJECTS.map((o) => ({ id: o.id, n: shortName(o), d: o.des, f: o.fullname, k: o.number, c: o.orbitClass.code, cn: o.orbitClass.name, pha: o.pha })),
    ls: SITES.map((x) => ({ id: x.slug, n: x.name, en: siteName('en', x), tr: siteName('tr', x), f: x.full, k: x.stats.total })),
    rk: ROCKETS.map((v) => ({ id: v.slug, n: v.name, f: [v.aka, v.family].filter(Boolean).join(' '), m: v.manufacturer, k: v.stats.total })),
    pl: BODIES.map((b) => b.slug),                                         // adları istemcide (L.pl.names)
    mo: BODIES.flatMap((b) => majorMoons(b).map((m) => ({ p: b.slug, id: m.slug, n: m.name }))),
    sb: SMALL.map((s) => ({ id: s.slug, n: smallName(s), f: s.full, k: s.kind, m: s.missions.map((m) => m.name) })),
    as: ASTRONAUTS.filter((a) => a.flights.length).map((a) => ({ id: a.slug, n: a.name, ag: a.ag, y: (a.first || '').slice(0, 4), cc: a.cc })),
    cr: CRAFT.map((c) => ({ id: c.id, n: c.name, o: c.owner, y: (c.launch || '').slice(0, 4), x: c.parts.map((x) => x.name).filter((x) => x !== c.name).slice(0, 6) })),
    pr: PROGRAMS.map((p) => ({ id: p.slug, en: p.name.en, tr: p.name.tr })),
    co: COMPANIES.map((c) => ({ id: c.slug, n: c.name, c: c.cc, f: c.makers || [] })),
    cc: countries(),
    sat: SATS.map((s) => ({ id: s.id, en: s.title.en, tr: s.title.tr, g: s.name, k: s.norad, c: s.cospar, o: s.gcat ? s.gcat.ownerShort : [], r: s.derived.regime })),
  };
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } });
}
