// Ayrıntıyı ilk istekte üret. Derleme sırasında değişen liste veya kaynak
// kotası, iki dildeki sayfaların üretimini yarıda bırakmamalı.
import { cache } from 'react';
import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import LaunchDetail from '@/components/LaunchDetail';
import { pageMeta } from '@/lib/seo';
import { t, netLabel } from '@/lib/i18n';
import { getLaunch, isLaunchId, REVALIDATE } from '@/lib/launches';
import { mapLaunchDetail, gcatByTag, recentFlights } from '@/lib/launch-detail';
import { objectsForLaunch } from '@/lib/launch-objects';
import { ROCKETS, RK_UPDATED, rocketForLL2 } from '@/lib/rockets';

export const revalidate = 1800;
export const dynamicParams = true;
export function generateStaticParams() { return []; }

// Son başarılı kaydı iki dil arasında paylaş. Yenilemede geçici bir hata
// çıkarsa Next önceki kaydı korur. İlk istekte ise kaynak notu gösterilir.
const getRecord = unstable_cache(async (id) => {
  const r = await getLaunch(id);
  if (r.error) throw new Error(r.error);
  return r;
}, ['ll2-detail'], { revalidate: REVALIDATE });

// Aynı istek içinde üstveri ve sayfa aynı kaydı kullanır.
const load = cache(async (id) => {
  if (!isLaunchId(id)) return { notFound: true };
  const r = await getRecord(id).catch((error) => {
    console.warn('lookstar19: fırlatma kaydı alınamadı', error.message);
    return null;
  });
  if (!r) return { unavailable: true };
  if (r.notFound) return r;
  const d = mapLaunchDetail(r.raw);
  return d ? { d, flown: r.from === 'single' && Date.parse(d.net) < Date.now() } : { notFound: true };
});
const titleOf = (L, d) => d.mission.name || L.unknownTitle(d.vehicle.short || d.vehicle.name);

export async function generateMetadata({ params }) {
  const { lang, id } = await params, L = t(lang).launch, r = await load(id);
  if (!r.d) return { title: L.title };
  const d = r.d, orbit = d.mission.orbit ? d.mission.orbit.abbrev || d.mission.orbit.name : null;
  return pageMeta(lang, `/launches/${d.id}`, {
    title: titleOf(L, d),
    description: [d.payload === 'unknown' ? L.unknownPayload : d.mission.type, d.vehicle.name, d.provider && d.provider.name, orbit, d.pad.location, netLabel(lang, d.net, d.precision)].filter(Boolean).join(' · '),
  });
}

export default async function Launch({ params }) {
  const { lang, id } = await params, r = await load(id);
  if (r.notFound) notFound();
  if (r.unavailable) {
    const L = t(lang).launch;
    return (
      <>
        <Masthead lang={lang} current="launches" altPath={`/launches/${id}`} />
        <main id="main" className="wrap page">
          <h1 className="page__title">{L.title}</h1>
          <p className="page__lead">{L.lookup}</p>
          <Link className="lnk" href={`/${lang}/launches`}>{L.all}</Link>
        </main>
        <Footer lang={lang} />
      </>
    );
  }
  const d = r.d, rocket = rocketForLL2(d.vehicle.name) || rocketForLL2(d.vehicle.short);
  const record = gcatByTag(ROCKETS, d.designator);
  const gcat = { vehicle: rocket ? rocket.name : d.vehicle.name, record, recent: record ? [] : recentFlights(rocket, 6) };
  const objects = d.designator ? await objectsForLaunch(d.designator) : null;
  return (
    <>
      <Masthead lang={lang} current="launches" altPath={`/launches/${d.id}`} />
      <LaunchDetail lang={lang} d={d} rocket={rocket} gcat={gcat} objects={objects} gcatUpdated={RK_UPDATED} flown={r.flown} />
      <Footer lang={lang} />
    </>
  );
}
