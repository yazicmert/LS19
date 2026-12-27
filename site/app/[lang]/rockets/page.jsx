// roket dizini: 2020'den bu yana yörüngeye ulaşmış fırlatma araçları (GCAT)
import Link from 'next/link';
import { ArrowRight } from '@/components/Icon';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import RocketBrowser from '@/components/RocketBrowser';
import { pageMeta } from '@/lib/seo';
import { t, date } from '@/lib/i18n';
import { ROCKETS, RK_UPDATED_ISO, rocketRecord } from '@/lib/rockets';
import { MISSIONS } from '@/lib/gorevler';

export async function generateMetadata({ params }) {
  const { lang } = await params, R = t(lang).rk;
  return pageMeta(lang, '/rockets', { title: R.title, description: R.description(ROCKETS.length) });
}
export default async function Rockets({ params }) {
  const { lang } = await params, R = t(lang).rk;
  return (
    <>
      <Masthead lang={lang} current="rockets" altPath="/rockets" />
      <main id="main" className="wrap page">
        <h1 className="page__title">{R.title}</h1>
        <p className="page__lead">{R.lead}</p>
        <p className="page__more"><Link className="lnk" href={`/${lang}/companies`}>{t(lang).co.link}<ArrowRight /></Link></p>
        <RocketBrowser lang={lang} rows={ROCKETS.map((v) => rocketRecord(v, MISSIONS))} />
        <p className="note">{t(lang).cc.rkNote}</p>
        <p className="note">{R.src(date(lang, RK_UPDATED_ISO))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
