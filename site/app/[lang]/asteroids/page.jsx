// asteroitler: JPL SBDB kataloğunun tamamı tek listede (ad/numara araması, süzgeçler, sıralama); "3B şekil modeli olan" süzgeci radar,
// uzay aracı ve doğrulanmış ışık eğrisi modeli olan cisimleri gösterir (yerel veri; /api/sb?m3d=1). Altta "Asteroitler hakkında" (sayılar günde bir JPL'den; alınamazsa son bilinen değerler).
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import CatalogBrowser from '@/components/CatalogBrowser';
import AsteroidPrimer, { PrimerStats } from '@/components/AsteroidPrimer';
import MISSIONS from '@/data/missions.json';
import { pageMeta } from '@/lib/seo';
import { t, num, date } from '@/lib/i18n';
import { OBJECTS, RETRIEVED } from '@/lib/asteroids';
import { DAMIT_INFO } from '@/lib/damit-katalog';
import { catalogStats } from '@/lib/sbdb-live';
import { visitedDes } from '@/lib/missions';

export const revalidate = 86400;
export async function generateMetadata({ params }) {
  const { lang } = await params, C = t(lang).cat;
  return pageMeta(lang, '/asteroids', { title: t(lang).nav.asteroids, description: C.description });
}
export default async function Asteroids({ params }) {
  const { lang } = await params, L = t(lang), C = L.cat, stats = await catalogStats(), total = stats.total;
  const shapeIds = Object.fromEntries(OBJECTS.map((o) => [o.des, o.id]));
  return (
    <>
      <Masthead lang={lang} current="asteroids" altPath="/asteroids" />
      <main id="main" className="wrap page">
        <h1 className="page__title">{L.nav.asteroids}</h1>
        <p className="page__lead">{C.lead} {C.m3dLead(num(lang, OBJECTS.length + DAMIT_INFO.count, 0))}</p>
        <p className="cat__total mono">{C.total(num(lang, total, 0))} · <a href="#pr-h">{L.pr.title}</a></p>
        <PrimerStats lang={lang} stats={stats} />
        <CatalogBrowser lang={lang} total={total} shapeIds={shapeIds} visited={Object.fromEntries(visitedDes(MISSIONS).map((d) => [d, 1]))} />
        <p className="note">{L.home.modelsNote(date(lang, RETRIEVED))} {C.lcNote(num(lang, DAMIT_INFO.count, 0), num(lang, DAMIT_INFO.total - DAMIT_INFO.count - DAMIT_INFO.rejected.coarse, 0), num(lang, DAMIT_INFO.rejected.coarse, 0))}</p>
        <AsteroidPrimer lang={lang} stats={stats} missions={MISSIONS} shapeIds={shapeIds} />
      </main>
      <Footer lang={lang} />
    </>
  );
}
