// şirket: künye, roketleri, sıradaki fırlatmaları (LL2), son fırlatmaları ve uyduları. Her bölüm yalnız kaydı varsa çıkar (lib/sirketler.js)
import Link from 'next/link';
import Crumb from '@/components/Crumb';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import CountryLinks from '@/components/CountryLinks';
import { ArrowOut } from '@/components/Icon';
import { pageMeta } from '@/lib/seo';
import { t, num, pct, date, tblName } from '@/lib/i18n';
import { orgText } from '@/lib/kurum';
import { nameOf } from '@/lib/gorevler';
import { rocketForLL2, RK_UPDATED_ISO } from '@/lib/rockets';
import { companyOfLL2 } from '@/lib/iliski';
import Upcoming, { upcomingOf } from '@/components/Upcoming';
import { CO_SAT_DAY, CO_RETRIEVED, companyBySlug, companyLaunches } from '@/lib/sirketler';

// ilk ziyarette üretilir, yaklaşan fırlatmalar için 30 dakikada bir yenilenir; bilinmeyen kimlik 404
export const revalidate = 1800;
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, slug } = await params, c = companyBySlug(slug); if (!c) return {};
  const C = t(lang).co;
  return pageMeta(lang, `/companies/${slug}`, { title: c.name, description: C.pageDesc(c.name, [c.total ? C.card.launch(num(lang, c.total, 0), c.total) : null, c.own ? C.card.own(num(lang, c.own, 0), c.own) : null, c.built ? C.card.built(num(lang, c.built, 0), c.built) : null].filter(Boolean).join(', ')) });
}
// şirketin roketiyle ya da kendisinin yaptığı yaklaşan fırlatmalar (roket sayfası olmayan yeni araçlar sağlayıcı adıyla bulunur)
const upcoming = (c) => (c.rockets.length ? upcomingOf((l) => c.rockets.some((v) => v.slug === rocketForLL2(l.vehicle)?.slug) || companyOfLL2(l.provider) === c.slug) : null);
// işletici ya da yapımcı kodlarının katalog bağlantıları
const Codes = ({ lang, label, list, param }) => (list.length ? <p className="co__all">{label} {list.map(([k, ad, m], i) => <span key={k}>{i ? ', ' : ''}<Link className="lnk" href={`/${lang}/satellites?${param}=${encodeURIComponent(k)}`}>{orgText(lang, ad)}</Link> ({num(lang, m, 0)})</span>)}</p> : null);
export default async function Company({ params }) {
  const { lang, slug } = await params, c = companyBySlug(slug); if (!c) notFound();
  const L = t(lang), C = L.co, lk = lang === 'tr' ? 'tr' : 'en', up = await upcoming(c), last = companyLaunches(c), n = (x) => num(lang, x, 0);
  const rows = [
    ['i:globe', L.cc.label, <CountryLinks key="cc" lang={lang} keys={[c.cc]} what={c.rockets.length ? 'rk' : 'sat'} />, null, 'text'],
    c.founded ? ['t₀', C.rows.founded, String(c.founded), null] : null,
    c.closed ? ['tₙ', C.rows.closed, String(c.closed), null] : null,
    c.hq ? ['i:flag', C.rows.hq, c.hq[lk], null, 'text'] : null,
    c.total ? ['Σ', C.rows.total, n(c.total), null] : null,
    c.total ? ['✓', C.rows.success, n(c.success), null, null, pct(lang, c.success / c.total)] : null,
    c.own ? ['i:tag', C.rows.own, n(c.own), null] : null,
    c.built ? ['i:box', C.rows.built, n(c.built), null] : null,
    c.progs.length ? ['i:doc', C.rows.progs, c.progs.map(([p, k]) => `${p} (${n(k)})`).join(', '), null, 'text'] : null,
  ].filter(Boolean);
  return (
    <>
      <Masthead lang={lang} current="companies" altPath={`/companies/${slug}`} />
      <main id="main" className="wrap rec">
        <Crumb lang={lang} path={[['/companies', C.title]]} here={c.name} />
        <header className="rec__head">
          <p className="rec__kicker">{C.kind[c.group]}</p>
          <h1 className="rec__title">{c.name}</h1>
          {c.web ? <p className="rec__des"><a href={c.web} rel="noopener">{new URL(c.web).hostname.replace(/^www\./, '')}<ArrowOut size={11} /></a></p> : null}
        </header>
        <div className="co__facts"><ElementBlock caption={C.facts} rows={rows} />{c.note ? <p className="el__note">{c.note[lk]}</p> : null}</div>
        {c.rockets.length ? (
          <section className="rec__sec" aria-labelledby="rk-h">
            <div className="sec__head"><h2 id="rk-h" className="sec__title">{C.rockets}</h2></div>
            <div className="tbl" role="region" aria-label={tblName(lang, C.rockets)} tabIndex={0}>
              <table className="tbl--text co__rk">
                <thead><tr><th scope="col">{C.cols.rocket}</th><th scope="col" className="r">{C.cols.total}</th><th scope="col" className="r">{C.cols.success}</th><th scope="col">{C.cols.first}</th><th scope="col">{C.cols.last}</th></tr></thead>
                <tbody>{c.rockets.map((v) => <tr key={v.slug}><th scope="row"><Link href={`/${lang}/rockets/${v.slug}`} prefetch={false}>{v.name}</Link>{v.aka ? ` (${v.aka})` : ''}</th><td className="r mono">{n(v.stats.total)}</td><td className="r mono">{n(v.stats.success)}</td><td className="mono">{v.stats.first}</td><td className="mono">{v.stats.last}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        ) : null}
        {up ? <Upcoming lang={lang} up={up} /> : null}
        {last.length ? (
          <section className="rec__sec" aria-labelledby="ls-h">
            <div className="sec__head"><h2 id="ls-h" className="sec__title">{C.last}</h2></div>
            <div className="tbl" role="region" aria-label={tblName(lang, C.last)} tabIndex={0}>
              <table className="tbl--text">
                <thead><tr><th scope="col">{L.gvp.cols.date}</th><th scope="col">{L.gvp.cols.name}</th><th scope="col">{L.gvp.cols.lv}</th><th scope="col">{L.gvp.cols.ok}</th></tr></thead>
                <tbody>{last.map((m) => <tr key={m.id}><td className="mono">{m.d}</td><th scope="row"><Link href={`/${lang}/missions/${m.id}`} prefetch={false}>{nameOf(m, lang)}</Link></th><td>{m.lvs ? <Link href={`/${lang}/rockets/${m.lvs}`} prefetch={false}>{m.lv}</Link> : m.lv}</td><td>{L.gv.ok[m.ok]}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        ) : null}
        {c.recentSats.length ? (
          <section className="rec__sec" aria-labelledby="st-h">
            <div className="sec__head"><h2 id="st-h" className="sec__title">{c.own ? C.sats : C.satsBuilt}</h2></div>
            <p className="ca__lead">{C.satsLead(date(lang, CO_SAT_DAY))}</p>
            <ul className="co__list">{c.recentSats.map((s) => <li key={s.k}><Link href={`/${lang}/sat/${s.k}`} prefetch={false}>{s.n}</Link><span className="mono">{s.tag}</span></li>)}</ul>
            <Codes lang={lang} label={C.satsAll} list={c.ownCodes} param="owner" />
            <Codes lang={lang} label={C.satsBuiltAll} list={c.builtCodes} param="maker" />
          </section>
        ) : null}
        <section className="rec__src" aria-labelledby="src-h">
          <h2 id="src-h" className="rec__srch">{L.ast.sources}</h2>
          <ul>
            <li>{C.srcGcat(c.rockets.length ? date(lang, RK_UPDATED_ISO) : null, c.own || c.built ? date(lang, CO_SAT_DAY) : null)} <a href="https://planet4589.org/space/gcat/" rel="noopener">GCAT<ArrowOut size={11} /></a></li>
            {up ? <li>{C.srcNext} <a href="https://thespacedevs.com/llapi" rel="noopener">Launch Library 2<ArrowOut size={11} /></a></li> : null}
            {c.wd && (c.founded || c.hq || c.closed) ? <li>{C.srcWd(date(lang, CO_RETRIEVED))} <a href={`https://www.wikidata.org/wiki/${c.wd}`} rel="noopener">Wikidata<ArrowOut size={11} /></a></li> : null}
          </ul>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  );
}
