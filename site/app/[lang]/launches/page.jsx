// yaklaşan fırlatmalar (LL2): her satır bir efemeris kaydı; en erken zaman (UTC), araç, görev, rampa, durum; resmî yayına yönlendirme
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import { pageMeta } from '@/lib/seo';
import Footer from '@/components/Footer';
import NextLaunch from '@/components/NextLaunch';
import LaunchBrowser from '@/components/LaunchBrowser';
import { rocketForLL2 } from '@/lib/rockets';
import { companyOfLL2, siteOfLL2 } from '@/lib/iliski';
import { t, num } from '@/lib/i18n';
import { getUpcoming, nextLaunch, listRow } from '@/lib/launches';
import { ls19 } from '@/lib/config';
import { ArrowOut, ArrowRight } from '@/components/Icon';
import { SITES, SITES_TOTAL, siteName } from '@/lib/sites';

export const revalidate = 1800;
export async function generateMetadata({ params }) {
  const { lang } = await params, L = t(lang).launch;
  return pageMeta(lang, '/launches', { title: L.title, description: L.description });
}
export default async function Launches({ params }) {
  const { lang } = await params, L = t(lang).launch;
  const up = await getUpcoming(), nl = up.ok ? nextLaunch(up.launches) : null;
  return (
    <>
      <Masthead lang={lang} current="launches" altPath="/launches" />
      <main id="main" className="wrap page">
        <h1 className="page__title">{L.title}</h1>
        <p className="page__lead">{L.lead}</p>
        {/* fırlatma üsleri künye menüsünde değil: buradan ve altlıktan */}
        <p className="page__more"><Link className="lnk" href={`/${lang}/launches/sites`}>{t(lang).ls.teaserLink}<ArrowRight /></Link></p>
        <div className="lch">
          <section className="lch__next" aria-labelledby="lch-next"><NextLaunch lang={lang} launch={nl} ok={up.ok} headingId="lch-next" fetched={up.fetched} /></section>
          {/* sıradaki fırlatma listede de durur: arama, süzgeç ve küredeki sayılar aynı kayıtları sayar */}
          {up.ok ? <LaunchBrowser lang={lang} rows={up.launches.map((l) => listRow(l, { rocket: rocketForLL2(l.vehicle)?.slug || null, company: companyOfLL2(l.provider), site: siteOfLL2(l.pad.location, l.pad.name) }))} globeRows={up.launches.map((l) => ({ id: l.id, orbit: l.mission.orbitAbbrev, lat: l.pad.lat, lon: l.pad.lon, pad: l.pad.location || l.pad.name }))} /> : null}
        </div>
        <section className="rec__sec lsx" aria-labelledby="lsx-h">
          <div className="sec__head"><h2 id="lsx-h" className="sec__title">{t(lang).ls.teaserT}</h2></div>
          <p className="ca__lead">{t(lang).ls.teaser(SITES.length, num(lang, SITES_TOTAL, 0))}</p>
          <ul className="lsx__list">
            {SITES.slice(0, 8).map((x) => <li key={x.slug}><Link href={`/${lang}/launches/sites/${x.slug}`}>{siteName(lang, x)}</Link><span className="mono">{num(lang, x.stats.total, 0)}</span></li>)}
          </ul>
          <p><Link className="btn btn--ink" href={`/${lang}/launches/sites`}>{t(lang).ls.teaserLink}<ArrowRight /></Link></p>
        </section>
        <p className="note">
          {L.dataNote}{' '}
          <a className="lnk" href={ls19(lang, 'mode=lab&exp=ay')} rel="noopener">{L.inLS19}<ArrowOut size={11} /></a>
        </p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
