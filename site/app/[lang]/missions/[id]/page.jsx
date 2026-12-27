// görev kaydı: bir yörünge ya da derin uzay fırlatması (data/gorevler.json; GCAT). Fırlatma bloğu (tarih, roket, üs, rampa, fırlatan
// kuruluş, sonuç, hedeflenen yörünge, ulaşılan yükseklikler), taşınan yükler (uydu kataloğuna ya da uzay aracı sayfasına bağlı), ilgili sayfalar, önceki/sonraki
// fırlatma. İnsanlı, Ay, gezegen ve derin uzay görevleri derlemede üretilir; Dünya yörüngesindekiler ilk istekte (veri derlemede gelir). Parçalar components/missionSections.jsx'te.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import TelescopeOutput from '@/components/TelescopeOutput';
import Instruments from '@/components/Instruments';
import Measurements from '@/components/Measurements';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import { missionView, launchRows, MissionModel, ReachedOrbit, RelatedPages, Summary, Crew, Payloads, Destinations, Trajectories } from '@/components/missionSections';
import { pageMeta } from '@/lib/seo';
import { t, date, dateText } from '@/lib/i18n';
import { MS_RETRIEVED, MS_GCAT, missionById, featured, nameOf, siteLabel } from '@/lib/gorevler';
import { crewOf, AS_RETRIEVED } from '@/lib/insanli';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
// arama sonucunda görünen açıklama: öne çıkan görevde özeti, ötekilerde fırlatmanın künyesi
function describe(lang, m) {
  const G = t(lang).gv, fe = featured(m); if (fe) return fe.s[lang];
  const facts = [nameOf(m, lang), dateText(lang, m.d), m.lv, siteLabel(m, lang)].filter(Boolean).join(', '), payloads = m.p.slice(0, 4).map((x) => x.n).join(', ');
  return `${G.kinds[m.kind]}: ${facts} — ${G.ok[m.ok]}. ${m.p.length ? `${payloads}. ` : ''}GCAT.`;
}
export async function generateMetadata({ params }) {
  const { lang, id } = await params, m = missionById(id); if (!m) return {};
  return pageMeta(lang, `/missions/${id}`, { title: `${nameOf(m, lang)} (${m.d.slice(0, 4)})`, description: describe(lang, m) });
}
function Head({ x, fe }) {
  const { lang, L, G, m } = x;
  return (
    <header className="rec__head">
      <p className="rec__kicker">{G.kicker} · {m.d.slice(0, 4)}{m.sub && !m.atm ? ` · ${L.as.sub}` : ''}</p>
      <h1 className="rec__title">{nameOf(m, lang)}</h1>
      <p className="rec__des">
        <span className={`flag gv__k--${m.kind}`}>{G.kinds[m.kind]}</span>
        <span className={`flag${m.ok === 'F' ? ' flag--ink' : ''}`}>{G.ok[m.ok]}</span>
        <span className="mono">{dateText(lang, m.d)}</span>
        {fe ? <span className="flag gv__fe">{G.fe}</span> : null}
      </p>
    </header>
  );
}
export default async function Mission({ params }) {
  const { lang, id } = await params, m = missionById(id); if (!m) notFound();
  const x = missionView(lang, m), { L, G } = x, crew = crewOf(m), fe = featured(m);
  return (
    <>
      <Masthead lang={lang} current="missions" altPath={`/missions/${id}`} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label={L.nav.crumb}><Link href={`/${lang}/missions`}>{G.allMs}</Link><span aria-hidden="true"> / </span><Link href={`/${lang}/missions?kind=${m.kind}`}>{G.kinds[m.kind]}</Link></nav>
        <Head x={x} fe={fe} />
        <div className="rec__grid">
          <div className="rec__data"><ElementBlock caption={G.launchT} rows={launchRows(x)} /></div>
          <div className="rec__model">
            <MissionModel x={x} />
            <ReachedOrbit x={x} />
            <RelatedPages x={x} />
          </div>
        </div>
        {fe ? <Summary x={x} fe={fe} /> : null}
        {m.p.map((p) => <Instruments key={p.p} lang={lang} offcat={p.k} who={m.p.length > 1 ? p.n : null} />)}
        <TelescopeOutput lang={lang} mission={m.id} />
        <Measurements lang={lang} mission={m.id} />
        {crew.length ? <Crew x={x} crew={crew} /> : null}
        {/* kalkmayan fırlatmada ve atmosfer içi denemede yük yok: "GCAT yük kaydetmemiş" notu yanıltırdı */}
        {m.nl || m.atm ? null : <Payloads x={x} />}
        <Destinations x={x} />
        <Trajectories x={x} />
        <p className="note">{G.src(date(lang, MS_RETRIEVED), date(lang, MS_GCAT))}</p>
        {crew.length ? <p className="note">{L.as.src(date(lang, AS_RETRIEVED))}</p> : null}
      </main>
      <Footer lang={lang} />
    </>
  );
}
