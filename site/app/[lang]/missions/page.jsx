// görevler dizini: 1957'den bu yana her yörünge ve derin uzay fırlatması (data/gorevler.json; GCAT). Bir bakışta sayılar ve türlere göre
// dağılım; liste /api/missions ucundan sayfalı, süzgeçler adreste (?kind=crew&country=JP&decade=1960).
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import MissionBrowser from '@/components/MissionBrowser';
import { pageMeta } from '@/lib/seo';
import { t, num, date } from '@/lib/i18n';
import { missionStats, KINDS, MS_RETRIEVED, MS_GCAT } from '@/lib/gorevler';

export async function generateMetadata({ params }) {
  const { lang } = await params, G = t(lang).gv;
  return pageMeta(lang, '/missions', { title: G.title, description: G.description });
}
export default async function Missions({ params }) {
  const { lang } = await params, L = t(lang), G = L.gv, S = missionStats();
  return (
    <>
      <Masthead lang={lang} current="missions" altPath="/missions" />
      <main id="main" className="wrap page">
        <h1 className="page__title">{G.title}</h1>
        <p className="page__lead">{G.lead(num(lang, S.total, 0), num(lang, S.payloads, 0))}</p>
        <section aria-label={G.statsT} className="gv__stats">
          <p><b className="mono">{num(lang, S.total, 0)}</b> {G.stat.total}</p>
          <p><b className="mono">{num(lang, S.payloads, 0)}</b> {G.stat.payloads}</p>
          <p><b className="mono">{num(lang, S.kinds.get('crew') || 0, 0)}</b> {G.stat.crew}</p>
          <p><b className="mono">{num(lang, S.fail, 0)}</b> {G.stat.fail}</p>
        </section>
        <p className="plm__kinds">{KINDS.map((k) => <a key={k} className={`flag plm__k gv__k--${k}`} href={`/${lang}/missions?kind=${k}`}>{G.kinds[k]} <span className="mono">{num(lang, S.kinds.get(k) || 0, 0)}</span></a>)}</p>
        <p><Link className="lnk" href={`/${lang}/astronauts`}>{L.as.link}</Link></p>
        <MissionBrowser lang={lang} total={S.total} />
        <p className="note">{G.note}</p>
        <p className="note">{G.src(date(lang, MS_RETRIEVED), MS_GCAT)}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
