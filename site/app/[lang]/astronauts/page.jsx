// astronotlar dizini: uzaya çıkan herkes (data/insanli.json; The Space Devs, Launch Library 2), ülke, durum ve tür süzgeçleriyle. Uzaya
// çıkmamış olanlar (seçilip uçmayanlar, uçuşu 80 km'ye varmayanlar) "uzaya çıkmış" süzgeci kapatılınca görünür, sayılmaz
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import AstronautBrowser from '@/components/AstronautBrowser';
import { pageMeta } from '@/lib/seo';
import { t, num, date } from '@/lib/i18n';
import { ASTRONAUTS, AS_RETRIEVED, PEOPLE, astroRow } from '@/lib/insanli';
import { MISSIONS } from '@/lib/gorevler';

export async function generateMetadata({ params }) {
  const { lang } = await params, A = t(lang).as;
  return pageMeta(lang, '/astronauts', { title: A.title, description: A.description });
}
export default async function Astronauts({ params }) {
  const { lang } = await params, L = t(lang), A = L.as, nFlights = MISSIONS.filter((m) => m.crew).length;
  return (
    <>
      <Masthead lang={lang} current="missions" altPath="/astronauts" />
      <main id="main" className="wrap page">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={`/${lang}/missions`}>{A.back}</Link></nav>
        <h1 className="page__title">{A.title}</h1>
        <p className="page__lead">{A.lead(num(lang, PEOPLE.flown, 0), num(lang, nFlights, 0))}</p>
        <p className="note">{A.def(num(lang, PEOPLE.below100, 0))}</p>
        <p><Link className="lnk" href={`/${lang}/missions/stats`}>{L.gvs.link}</Link></p>
        <AstronautBrowser lang={lang} rows={ASTRONAUTS.map(astroRow)} asked={date(lang, AS_RETRIEVED)} />
        <p className="note">{A.stNote}</p>
        <p className="note">{A.src(date(lang, AS_RETRIEVED))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
