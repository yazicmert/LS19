// görev ve astronot istatistiği: yıllara ve ülkelere göre fırlatmalar, on yıllara göre başarı oranı ve görev türü, yıllık insanlı uçuşlar,
// astronot sıralamaları. Sayılar sunucuda data/gorevler.json (GCAT) ve data/insanli.json'dan (Launch Library 2) çıkarılır (lib/gvstats.js);
// grafikler sunucuda çizilir (components/GvStats.jsx), uydu istatistiğinin seri renk simgeleriyle.
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import { StackChart, RankList } from '@/components/GvStats';
import { pageMeta } from '@/lib/seo';
import { t, num, date } from '@/lib/i18n';
import { MS_RETRIEVED, MS_GCAT } from '@/lib/gorevler';
import { AS_RETRIEVED } from '@/lib/insanli';
import { fmtDur, fmtEva } from '@/lib/duration';
import { countryLabel } from '@/lib/country';
import { headline, launchesPerYear, outcomePerDecade, kindPerDecade, crewedPerYear, topTime, topEva, peopleByCountry } from '@/lib/gvstats';

export async function generateMetadata({ params }) {
  const { lang } = await params, T = t(lang).gvs;
  return pageMeta(lang, '/missions/stats', { title: T.title, description: T.description });
}
const H = headline(), LPY = launchesPerYear(), OPD = outcomePerDecade(), KPD = kindPerDecade(), CPY = crewedPerYear();
const TIME = topTime(15), EVA = topEva(15), PCC = peopleByCountry(12);
// seri renk yuvaları (globals.css --series-*): ülke grubu ve tür sabit yuva alır; Diğer gri
const GRP_CLS = { US: 'ser--1', SU: 'ser--2', RU: 'ser--3', CN: 'ser--4', EU: 'ser--5', JP: 'ser--6', IN: 'ser--7', o: 'ser--o' };
const KIND_CLS = { crew: 'ser--1', moon: 'ser--2', planet: 'ser--3', deep: 'ser--4', sat: 'ser--5' };
const OK_CLS = { S: 'ser--1', P: 'ser--4', F: 'ser--2' };
const CREW_CLS = { orb: 'ser--1', sub: 'ser--2' };

export default async function GvStatsPage({ params }) {
  const { lang } = await params, L = t(lang), T = L.gvs, n0 = (x) => num(lang, x, 0), pc = (x) => (lang === 'tr' ? `%${n0(Math.round(x))}` : `${n0(Math.round(x))}%`);
  const tot = (c) => c.buckets.reduce((s, b) => s + b.total, 0), sum = (c, j) => c.buckets.reduce((s, b) => s + b.vals[j], 0);
  const yearBuckets = (c) => c.buckets.map((b) => ({ key: b.key, label: String(b.key), vals: b.vals, total: b.total, tick: b.key % 5 === 0 }));
  const decBuckets = (c) => c.buckets.map((b) => ({ key: b.key, label: T.decade(b.key), vals: b.vals, total: b.total, tick: true }));
  const tiles = [
    [T.tiles.launches, n0(H.launches), T.tilesSub.launches],
    [T.tiles.crewed, n0(H.crewed), T.tilesSub.crewed(n0(H.crewedSub))],
    [T.tiles.people, n0(H.people), T.tilesSub.people],
    [T.tiles.span, n0(H.yTo - H.yFrom + 1), T.tilesSub.span(H.yFrom, H.yTo)],
  ];
  const ccTop = LPY.series.map((k, j) => [k, sum(LPY, j)]).filter(([, v]) => v).map(([k, v]) => `${T.grp[k]} ${n0(v)}`).join(', ');
  const okRows = OPD.buckets.filter((b) => b.total).map((b) => `${T.decade(b.key)}: ${T.ok.S} ${pc((b.vals[0] / b.total) * 100)}`).join('; ');
  const kindRows = KPD.buckets.filter((b) => b.total).map((b) => `${T.decade(b.key)}: ${KPD.series.map((k, j) => (b.vals[j] ? `${L.gv.kinds[k]} ${n0(b.vals[j])}` : null)).filter(Boolean).join(', ')}`).join('; ');
  // grafik parçası → görev listesi (alt yörünge hariç: sayılar grafikteki parçayla aynı)
  const lnk = (b, sk) => ({ base: `/${lang}/missions?orb=1`, b, s: sk, label: T.seg });
  const th = { show: T.table.show, legend: T.table.legend, bucket: T.table.bucket, total: T.table.total };
  const rankRows = (list, text, sub) => list.map((a) => ({ k: a.s, name: a.n, href: `/${lang}/astronauts/${a.s}`, v: a.v, text: text(a.v), sub: sub(a) }));
  return (
    <>
      <Masthead lang={lang} current="missions" altPath="/missions/stats" />
      <main id="main" className="wrap page">
        <nav className="crumb" aria-label="breadcrumb"><Link href={`/${lang}/missions`}>{T.back}</Link></nav>
        <h1 className="page__title">{T.title}</h1>
        <p className="page__lead">{T.lead(n0(H.launches), n0(H.people), H.yFrom, H.yTo)}</p>

        <section className="rec__sec" aria-labelledby="gvs-fig-h">
          <div className="sec__head"><h2 id="gvs-fig-h" className="sec__title">{T.figT}</h2></div>
          <ul className="sst-tiles">
            {tiles.map(([label, v, sub]) => (
              <li key={label} className="sst-tile"><span className="sst-tile__l">{label}</span><span className="sst-tile__v">{v}</span><span className="sst-tile__s">{sub}</span></li>
            ))}
          </ul>
        </section>

        <section className="rec__sec" aria-labelledby="gvs-l-h">
          <div className="sec__head"><h2 id="gvs-l-h" className="sec__title">{T.launchT}</h2></div>
          <StackChart lang={lang} id="gvs-cc" title={T.ccT} lead={T.ccLead} minW={900} tableHead={th}
            series={LPY.series.map((k) => ({ key: k, label: T.grp[k], cls: GRP_CLS[k] }))} buckets={yearBuckets(LPY)} link={lnk('year', 'lg')} hint={T.segHint}
            aria={T.ccAria(H.yFrom, H.yTo, n0(tot(LPY)), ccTop)} />
          <StackChart lang={lang} id="gvs-ok" title={T.okT} lead={T.okLead} minW={600} tableHead={th} norm
            series={OPD.series.map((k) => ({ key: k, label: T.ok[k], cls: OK_CLS[k] }))} buckets={decBuckets(OPD)} link={lnk('decade', 'ok')} hint={T.segHint} aria={T.okAria(okRows)} />
          <StackChart lang={lang} id="gvs-kind" title={T.kindT} lead={T.kindLead} minW={600} tableHead={th}
            series={KPD.series.map((k) => ({ key: k, label: L.gv.kinds[k], cls: KIND_CLS[k] }))} buckets={decBuckets(KPD)} link={lnk('decade', 'kind')} hint={T.segHint} aria={T.kindAria(kindRows)} />
          <StackChart lang={lang} id="gvs-crew" title={T.crewT} lead={T.crewLead} minW={900} tableHead={th}
            series={CPY.series.map((k) => ({ label: T.crew[k], cls: CREW_CLS[k] }))} buckets={yearBuckets(CPY)}
            aria={T.crewAria(CPY.buckets[0].key, H.yTo, n0(tot(CPY)))} />
        </section>

        <section className="rec__sec" aria-labelledby="gvs-p-h">
          <div className="sec__head"><h2 id="gvs-p-h" className="sec__title">{T.peopleT}</h2></div>
          <RankList id="gvs-time" title={T.timeT} lead={T.timeLead} aria={T.timeAria}
            rows={rankRows(TIME, (v) => fmtDur(lang, v, 2), (a) => `${countryLabel(lang, a.cc)} · ${T.flights(n0(a.x))}`)} />
          <RankList id="gvs-eva" title={T.evaT} lead={T.evaLead} aria={T.evaAria}
            rows={rankRows(EVA, (v) => fmtEva(lang, v), (a) => `${countryLabel(lang, a.cc)} · ${T.eva(n0(a.x))}`)} />
          <RankList id="gvs-pcc" title={T.ccPT} lead={T.ccPLead} aria={T.ccPAria}
            rows={PCC.map((r) => ({ k: r.k, name: countryLabel(lang, r.k), v: r.v, text: T.persons(n0(r.v)) }))} />
        </section>

        <section className="rec__sec" aria-labelledby="gvs-s-h">
          <div className="sec__head"><h2 id="gvs-s-h" className="sec__title">{T.srcT}</h2></div>
          <p className="note">{T.src(date(lang, MS_RETRIEVED), MS_GCAT, date(lang, AS_RETRIEVED))}</p>
          <p className="note">{T.note}</p>
          <p><Link className="lnk" href={`/${lang}/satellites/stats`}>{L.sst.homeLink}</Link></p>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  );
}
