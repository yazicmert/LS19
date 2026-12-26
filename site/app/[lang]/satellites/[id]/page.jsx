// 3B modeli olan uydunun kaydı. Yörünge GP kopyasındaki son elementlerden (liveModelSat; ISR 6 saat); kopya okunamazsa ya da uydu etkin kümeden
// çıkmışsa haftalık dosyadaki elementler, yaşı ve nedeni yazılarak. Bölümler: başlık (ad, NORAD, COSPAR, yörünge bölgesi); ortalama yörünge ve türetilmiş değerler; uydu (GCAT); fırlatma; 3B model; kaynaklar
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import TelescopeOutput from '@/components/TelescopeOutput';
import Instruments from '@/components/Instruments';
import Measurements from '@/components/Measurements';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import ModelViewer from '@/components/ModelViewer';
import { zoomHint } from '@/lib/modelzoom';
import Timeline from '@/components/Timeline';
import { satEvents, hasCurated } from '@/lib/history';
import EVENTS from '@/data/events.json';
import { pageMeta } from '@/lib/seo';
import { ls19 } from '@/lib/config';
import { satSite } from '@/lib/sites';
import { t, num, sig, date, dateTime } from '@/lib/i18n';
import { SAT_RETRIEVED, GP_INFO, GCAT_DAY, satById, satName } from '@/lib/satellites';
import { liveModelSat } from '@/lib/satcat-live';
import { ArrowOut, ArrowRight } from '@/components/Icon';
import { withViz } from '@/components/viz';
import { satRows, SatNotes, SatPurpose } from '@/components/satRows';
import CountryLinks from '@/components/CountryLinks';
import { ccKeys } from '@/lib/country';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const revalidate = 21600;
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, id } = await params, kayit = satById(id); if (!kayit) return {};
  const { s } = await liveModelSat(kayit), S = t(lang).sat, D = s.derived;
  return pageMeta(lang, `/satellites/${id}`, {
    title: satName(s, lang),
    description: `${satName(s, lang)} (NORAD ${s.norad}, COSPAR ${s.cospar}): ${S.regime[D.regime]}, ${num(lang, D.perigee, 0)} × ${num(lang, D.apogee, 0)} km, i = ${num(lang, s.elements.i, 2)}°.`,
  });
}

export default async function Satellite({ params }) {
  const { lang, id } = await params, kayit = satById(id);
  if (!kayit && /^[1-9]\d{0,5}$/.test(id)) redirect(`/${lang}/sat/${id}`);        // haftalık listeden çıkmış uydu: katalog kaydına, o da yoksa fırlatmasına
  if (!kayit) notFound();
  const { s, copied, status } = await liveModelSat(kayit), today = status === 'copy' ? SAT_RETRIEVED : new Date().toISOString().slice(0, 10);
  const L = t(lang), S = L.sat, A = L.ast, D = s.derived, G = s.gcat, name = satName(s, lang);
  const { orbit, derived, body, launch, vz, epoch } = satRows(lang, s, name), Ld = G && G.launch;
  const model = [
    ['i:box', s.model.own ? S.m.title : S.m.same, s.model.title[lang], null, 'text'],
    ['i:doc', S.m.source, s.model.source, null, 'text'],
    ['L', S.m.size, num(lang, s.model.size, 1), S.meter],
  ];
  return (
    <>
      <Masthead lang={lang} current="satellites" altPath={`/satellites/${s.id}`} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={`/${lang}/satellites?model=1`}>{S.back}</Link></nav>
        <header className="rec__head">
          <h1 className="rec__title">{name}</h1>
          <p className="rec__des">
            <span className="mono">NORAD {s.norad}</span>
            <span className="mono">{s.cospar}</span>
            <span>{S.regime[D.regime]}</span>
            {G && ccKeys(G.state).length ? <span><CountryLinks lang={lang} keys={ccKeys(G.state)} what="sat" /></span> : null}
            {D.sso ? <span className="flag">{S.sso}</span> : null}
          </p>
        </header>
        <SatNotes lang={lang} s={s} gone={status === 'gone'} copied={copied} />
        <SatPurpose lang={lang} s={s} />
        <div className="rec__grid">
          <div className="rec__data">
            <ElementBlock caption={`${S.orbit} · ${S.epoch} ${epoch}`} rows={withViz(orbit, vz)} />
            <ElementBlock caption={S.derived} rows={withViz(derived, vz)} />
            <p className="el__note">{S.derivedNote}</p>
            {s.note ? <p className="el__note rec__warn">{s.note[lang]}</p> : null}
            {G ? <ElementBlock caption={S.body} rows={withViz(body, vz)} /> : null}
            {Ld ? <ElementBlock caption={S.launch} rows={launch} /> : null}
            <ElementBlock caption={S.model} rows={model} />
            <div className="rec__act">
              <a className="btn btn--cobalt" href={ls19(lang)} rel="noopener">{S.live}<ArrowOut /></a>
              <p className="rec__actnote">{S.liveNote}</p>
            </div>
          </div>
          <div className="rec__model">
            <ModelViewer src={`/models/sat/${s.model.key}.glb`} label={S.viewer(name)} loading={A.viewerLoading} error={A.viewerError} hint={zoomHint(s.model.key, A.viewerHint, lang)}
              scaleLabel={s.model.key === 'mms' ? S.bodyWidth : A.scale} scaleValue={`${sig(lang, s.model.size, 3)} ${S.meter}`} keepMaterials yaw={0.9} />
          </div>
        </div>
        <Instruments lang={lang} s={s} />
        <TelescopeOutput lang={lang} norad={s.norad} />
        <Measurements lang={lang} norad={s.norad} />
        <section className="rec__sec" aria-labelledby="hist-h">
          <div className="sec__head"><h2 id="hist-h" className="sec__title">{L.hist.title}</h2></div>
          <p className="ca__lead">{L.hist.lead}</p>
          <Timeline lang={lang} events={satEvents(s, lang, today, EVENTS, Ld ? satSite(lang, Ld) : null)} today={today} headingId="hist-h" />
          {hasCurated(EVENTS, 'satellites', s.id) ? <p className="note">{L.hist.srcNote}</p> : null}
        </section>
        <section className="rec__src" aria-labelledby="src-h">
          <h2 id="src-h" className="rec__srch">{A.sources}</h2>
          <ul>
            <li>{S.srcGp(epoch, dateTime(lang, status === 'live' && copied ? copied : GP_INFO.copied || SAT_RETRIEVED))} <a href={`https://celestrak.org/NORAD/elements/gp.php?CATNR=${s.norad}&FORMAT=json`} rel="noopener">CelesTrak GP<ArrowOut size={11} /></a></li>
            {G ? <li>{S.srcGcat(date(lang, GCAT_DAY))} <a href="https://planet4589.org/space/gcat/" rel="noopener">GCAT<ArrowOut size={11} /></a></li> : null}
            <li>{S.srcModel}: {s.model.source}. <Link href={`/${lang}/sources`}>{L.nav.sources}<ArrowRight size={11} /></Link></li>
          </ul>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  );
}
