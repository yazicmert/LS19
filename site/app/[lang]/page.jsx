// ana sayfa (sirküler No. 0001): başlık bandı; tek cümlelik tanım ve çalışan "cisim bul"; sıradaki fırlatmanın efemeris bloğu; 33 şekil modeli tablosu
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import JsonLd from '@/components/JsonLd';
import Lookup from '@/components/Lookup';
import NextLaunch from '@/components/NextLaunch';
import TodayBlock from '@/components/TodayBlock';
import AsteroidTable from '@/components/AsteroidTable';
import SatTable from '@/components/SatTable';
import { SATS, SAT_RETRIEVED, GCAT_DAY, FEATURED_SATS, satById } from '@/lib/satellites';
import { liveModelSat } from '@/lib/satcat-live';
import { t, date, dateTime } from '@/lib/i18n';
import { OBJECTS, RETRIEVED, lookupRecord, lookupRows } from '@/lib/asteroids';
import { getUpcoming, nextLaunch } from '@/lib/launches';
import { ArrowRight, ArrowOut } from '@/components/Icon';
import { ls19 } from '@/lib/config';
import { pageMeta, siteLd } from '@/lib/seo';
import { roundCounts } from '@/lib/ozet';
import { homeIndex } from '@/lib/bugun-dizin';

export const revalidate = 1800;
export async function generateMetadata({ params }) {
  const { lang } = await params, L = t(lang);
  return pageMeta(lang, '', { title: L.home.title, description: L.home.description(roundCounts(lang)), absolute: true });
}

export default async function Home({ params }) {
  const { lang } = await params, L = t(lang);
  const up = await getUpcoming(), nl = up.ok ? nextLaunch(up.launches) : null;
  // öne çıkan uydular kayıt sayfasındaki yörüngeyle (GP kopyası); etkin kümeden çıkan uydu gösterilmez, kopya okunamazsa haftalık dosyanın günü yazılır
  const live = (await Promise.all(FEATURED_SATS.map(satById).filter(Boolean).map(liveModelSat))).filter((x) => x.status !== 'gone');
  const fresh = live.every((x) => x.status === 'live'), copied = live.find((x) => x.copied)?.copied || new Date().toISOString(), gcat = date(lang, GCAT_DAY);
  return (
    <>
      <JsonLd data={siteLd()} />
      <Masthead lang={lang} size="full" />
      <main id="main">
        <section className="lead wrap">
          <div className="lead__main">
            <h1 className="lead__hook">{L.home.hook}</h1>
            <p className="lead__sub">{L.home.sub(roundCounts(lang))}</p>
            <Lookup lang={lang} records={OBJECTS.map((o) => lookupRecord(o, lang))}
              T={{ label: L.home.findLabel, ph: L.home.findHint, open: L.home.openPage, neo: L.ast.flags.neo, pha: L.ast.flags.pha, rows: lookupRows(L.ast) }} />
          </div>
          <aside className="lead__side" aria-labelledby="nl-h">
            <NextLaunch lang={lang} launch={nl} ok={up.ok} headingId="nl-h" fetched={up.fetched} />
          </aside>
        </section>
        <TodayBlock lang={lang} index={homeIndex(lang)} title={L.gvt.homeT} all={L.gvt.homeAll} empty={L.gvt.homeEmpty} headingId="today-h" />
        <section className="sec wrap" aria-labelledby="models-h">
          <div className="sec__head">
            <h2 id="models-h" className="sec__title">{L.home.modelsTitle(OBJECTS.length)}</h2>
            <Link className="lnk" href={`/${lang}/asteroids`}>{L.home.allObjects}<ArrowRight /></Link>
          </div>
          <AsteroidTable lang={lang} objects={OBJECTS} />
          <p className="note">{L.home.modelsNote(date(lang, RETRIEVED))}</p>
        </section>
        <section className="sec wrap" aria-labelledby="sats-h">
          <div className="sec__head">
            <h2 id="sats-h" className="sec__title">{L.sat.homeTitle(SATS.length)}</h2>
            <span className="sec__links">
              <Link className="lnk" href={`/${lang}/satellites/stats`}>{L.sst.homeLink}<ArrowRight /></Link>
              <Link className="lnk" href={`/${lang}/satellites`}>{L.sat.homeAll}<ArrowRight /></Link>
            </span>
          </div>
          <SatTable lang={lang} sats={live.map((x) => x.s)} label={L.sat.homeTitle(SATS.length)} />
          <p className="note">{fresh ? L.sat.homeNote(dateTime(lang, copied), gcat) : L.sat.homeOld(date(lang, SAT_RETRIEVED), gcat)}</p>
        </section>
        <section className="sec wrap how" aria-labelledby="how-h">
          <h2 id="how-h" className="sec__title">{L.home.howTitle}</h2>
          <dl className="how__list">
            {L.home.how.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
          </dl>
          <div className="how__next">
            <h3 className="how__h">{L.home.nextTitle}</h3>
            <ul>{L.home.next.map(([k, v]) => (<li key={k}><b>{k}</b> {v}</li>))}</ul>
            <p className="how__links">
              <Link className="lnk" href={`/${lang}/sources`}>{L.src.title}<ArrowRight /></Link>
              <a className="lnk" href={ls19(lang)} rel="noopener">{L.nav.ls19}<ArrowOut size={12} /></a>
            </p>
          </div>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  );
}
