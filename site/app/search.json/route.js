// /search.json: site aramasının dizini (derlemede bir kez üretilir, statik). Asteroitler, uydular, roketler, fırlatma üsleri, doğal uydular ve gezegen
// görevlerinin araçları, görevlerin gittiği küçük cisimler; sayfa adları istemcide i18n'den.
import { OBJECTS } from '@/lib/asteroids';
import { SATS } from '@/lib/satellites';
import { ROCKETS } from '@/lib/rockets';
import { shortName } from '@/lib/asteroids-match';
import { SITES } from '@/lib/sites';
import { BODIES, majorMoons } from '@/lib/planets';
import { CRAFT } from '@/lib/craft';
import { SMALL, smallName } from '@/lib/smallbodies';

export const dynamic = 'force-static';
export function GET() {
  const body = {
    ast: OBJECTS.map((o) => ({ id: o.id, n: shortName(o), d: o.des, f: o.fullname, k: o.number, c: o.orbitClass.code, cn: o.orbitClass.name, pha: o.pha })),
    ls: SITES.map((x) => ({ id: x.slug, n: x.name, f: x.full, k: x.stats.total })),
    rk: ROCKETS.map((v) => ({ id: v.slug, n: v.name, f: v.family, m: v.manufacturer, k: v.stats.total })),
    mo: BODIES.flatMap((b) => majorMoons(b).map((m) => ({ p: b.slug, id: m.slug, n: m.name }))),
    sb: SMALL.map((s) => ({ id: s.slug, n: smallName(s), f: s.full, k: s.kind, m: s.missions.map((m) => m.name) })),
    cr: CRAFT.map((c) => ({ id: c.id, n: c.name, o: c.owner, y: (c.launch || '').slice(0, 4), x: c.parts.map((x) => x.name).filter((x) => x !== c.name).slice(0, 6) })),
    sat: SATS.map((s) => ({ id: s.id, en: s.title.en, tr: s.title.tr, g: s.name, k: s.norad, c: s.cospar, o: s.gcat ? s.gcat.ownerShort : [], r: s.derived.regime })),
  };
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } });
}
