// tarihte bugün: yılın bir gününde (UTC) fırlatılan görevler, öne çıkan görevlerin olayları, doğan astronotlar. ?d=AA-GG ile her gün gezilir.
// "Bugün" istek anında hesaplanır: sayfa searchParams okuduğu için dinamiktir (derleme tarihine takılmaz); önbellek next.config.mjs'teki
// Cache-Control ile (kısa s-maxage), yani CDN gece yarısından en geç birkaç dakika sonra yeni günü verir.
import Link from 'next/link';
import Crumb from '@/components/Crumb';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import { pageMeta } from '@/lib/seo';
import { t } from '@/lib/i18n';
import { nameOf, featured } from '@/lib/gorevler';
import { parseMd, todayMd, shiftMd, dayLabel, firstSentence } from '@/lib/bugun';
import { dayData } from '@/lib/bugun-dizin';

// seçili günün başlığı da o gün (paylaşılan bağlantı); kanonik adres günsüz sayfa
export async function generateMetadata({ params, searchParams }) {
  const { lang } = await params, sp = await searchParams, G = t(lang).gvt, md = parseMd(String((Array.isArray(sp.d) ? sp.d[0] : sp.d) || ''));
  return pageMeta(lang, '/missions/today', { title: md && md !== todayMd() ? G.titleDay(dayLabel(lang, md)) : G.title, description: G.description });
}
// aynı yılın fırlatmaları tek satırda gruplanır (yeniden eskiye)
function byYear(ms) {
  const g = new Map();
  for (const m of ms) { const y = m.d.slice(0, 4); if (!g.has(y)) g.set(y, []); g.get(y).push(m); }
  return [...g];
}
export default async function Today({ params, searchParams }) {
  const { lang } = await params, sp = await searchParams, L = t(lang), G = L.gvt, K = L.gv.kinds;
  const raw = Array.isArray(sp.d) ? sp.d[0] : sp.d, valid = raw == null || raw === '' ? null : parseMd(raw);
  const today = todayMd(), md = valid || today, isToday = md === today, D = dayData(md), label = dayLabel(lang, md);
  const empty = !D.landmark.length && !D.launches.length && !D.events.length && !D.born.length;
  const href = (x) => `/${lang}/missions/today?d=${x}`;
  const tr = lang === 'tr';
  return (
    <>
      <Masthead lang={lang} current="missions" altPath="/missions/today" />
      <main id="main" className="wrap page">
        <Crumb lang={lang} path={[['/missions', G.back]]} here={isToday ? G.title : G.titleDay(label)} />
        <h1 className="page__title">{isToday ? G.title : G.titleDay(label)}</h1>
        <p className="page__lead">{G.lead(label, isToday)}</p>
        {raw != null && raw !== '' && !valid && <p className="note gv__bad" role="status">{G.bad(String(raw).slice(0, 12))}</p>}
        <nav className="gv__day" aria-label={G.navT}>
          <Link className="lnk" href={href(shiftMd(md, -1))} rel="prev">{G.prev(dayLabel(lang, shiftMd(md, -1)))}</Link>
          <b className="mono gv__day-now">{label}</b>
          <Link className="lnk" href={href(shiftMd(md, 1))} rel="next">{G.next(dayLabel(lang, shiftMd(md, 1)))}</Link>
          {!isToday && <Link className="lnk" href={`/${lang}/missions/today`}>{G.toToday}</Link>}
        </nav>
        {empty && <p className="note">{G.empty(label)}</p>}
        {D.landmark.length > 0 && (
          <section className="rec__sec" aria-labelledby="gt-lm">
            <div className="sec__head"><h2 id="gt-lm" className="sec__title">{G.landT}</h2></div>
            <ul className="gv__ev">
              {D.landmark.map((m) => (
                <li key={m.id}>
                  <span className="mono">{m.d.slice(0, 4)}</span>
                  <span><Link className="lnk" href={`/${lang}/missions/${m.id}`}>{nameOf(m, lang)}</Link> <span className={`flag flag--sm gv__k--${m.kind}`}>{K[m.kind]}</span><br />{firstSentence((featured(m).s || {})[tr ? 'tr' : 'en'])}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {D.events.length > 0 && (
          <section className="rec__sec" aria-labelledby="gt-ev">
            <div className="sec__head"><h2 id="gt-ev" className="sec__title">{G.evT}</h2></div>
            <ul className="gv__ev">
              {D.events.map((e) => (
                <li key={`${e.m.id}${e.d}`}>
                  <span className="mono">{e.d.slice(0, 4)}</span>
                  <span>{e[tr ? 'tr' : 'en']} <span className="gv__of">· <Link className="lnk" href={`/${lang}/missions/${e.m.id}`}>{nameOf(e.m, lang)}</Link></span></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {D.launches.length > 0 && (
          <section className="rec__sec" aria-labelledby="gt-ln">
            <div className="sec__head"><h2 id="gt-ln" className="sec__title">{G.launchT(D.launches.length)}</h2></div>
            <ul className="gv__ev">
              {byYear(D.launches).map(([y, ms]) => (
                <li key={y}>
                  <span className="mono">{y}</span>
                  <span className="gv__yl">
                    {ms.map((m) => (
                      <span key={m.id}><Link className="lnk" href={`/${lang}/missions/${m.id}`}>{m.n}</Link>{m.kind === 'crew' && <span className="flag flag--sm gv__k--crew">{G.crewed}</span>}</span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {D.born.length > 0 && (
          <section className="rec__sec" aria-labelledby="gt-bn">
            <div className="sec__head"><h2 id="gt-bn" className="sec__title">{G.bornT(D.born.length)}</h2></div>
            <ul className="gv__ev">
              {D.born.map((a) => (
                <li key={a.slug}>
                  <span className="mono">{a.born.slice(0, 4)}</span>
                  <span><Link className="lnk" href={`/${lang}/astronauts/${a.slug}`}>{a.name}</Link>{a.nf > 0 && <span className="gv__of"> · {G.flights(a.nf)}</span>}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="note">{G.note}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
