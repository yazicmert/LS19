// teleskobun yayımlanmış çıktıları: seçme görüntüler, bulduklarından birkaçı ve veri arşivi (data/teleskop.json). Kaydı olmayan araçta hiçbir şey.
// Hangi ışık ve renklerin nasıl verildiği görüntünün altında yazar; kaynağı söylemiyorsa satır çıkmaz.
import DATA from '@/data/teleskop.json';
import { t, dateText } from '@/lib/i18n';
import { ArrowOut } from '@/components/Icon';

const NASA = 'https://www.nasa.gov/nasa-brand-center/images-and-media/';
const LIC = { 'CC BY-SA 3.0 IGO': 'https://creativecommons.org/licenses/by-sa/3.0/igo/' };

export default function TelescopeOutput({ lang, norad = null, mission = null }) {
  const T = DATA.telescopes.find((x) => (norad != null && x.norad === +norad) || (mission && x.missions.includes(mission))); if (!T) return null;
  const S = t(lang).tel, k = lang === 'tr' ? 'tr' : 'en';
  return (
    <>
      <section className="rec__sec" aria-labelledby="tel-h">
        <div className="sec__head"><h2 id="tel-h" className="sec__title">{S.title(T)}</h2></div>
        <p className="ca__lead">{S.lead}</p>
        <ul className="tel">
          {T.images.map((m) => { const x = m[k]; return (
            <li key={m.f}><figure className="tel__f">
              <a className={`tel__a${m.whole ? ' tel__a--all' : ''}`} href={`/gozlem/${m.f}.webp`}><img src={`/gozlem/${m.f}-k.webp`} width={m.w} height={m.h} alt={x.t} loading="lazy" decoding="async" /></a>
              <figcaption>
                <strong className="tel__t">{x.t}</strong>{m.d ? <span className="mono tel__d">{m.pub ? S.pub(dateText(lang, m.d)) : /^\d{4}-\d\d-\d\d$/.test(m.d) ? dateText(lang, m.d) : /^\d{4}-\d\d$/.test(m.d) ? dateText(lang, m.d) : m.d}</span> : null}
                <p>{x.x}</p>
                {x.l ? <p className="tel__m">{S.light}: {x.l}</p> : null}
                {x.c ? <p className="tel__m">{S.colour}: {x.c}</p> : null}
                <p className="tel__m">{S.credit}: <span lang="en">{m.credit}</span>{/\.$/.test(m.credit) ? '' : '.'} <a href={m.src} rel="noopener">{S.original}<ArrowOut size={11} /></a> ({m.lic ? <><a href={LIC[m.lic]} rel="license noopener">{m.lic}</a>, {S.resized}</> : m.nasa ? <><a href={NASA} rel="license noopener">{S.nasa}</a>, {S.resized}</> : S.pd})</p>
              </figcaption>
            </figure></li>
          ); })}
        </ul>
      </section>
      <section className="rec__sec" aria-labelledby="tf-h">
        <div className="sec__head"><h2 id="tf-h" className="sec__title">{T.soon ? S.soon : S.found}</h2></div>
        <ul className="tel__found">{T.found.map((f) => <li key={f.en}>{f[k]} <a href={f.src[1]} rel="noopener">{S.source}: {f.src[0]}<ArrowOut size={11} /></a></li>)}</ul>
        {T.archive ? <>
          <h3 className="el__cap">{S.archive}</h3>
          <p className="ca__lead">{T.archive.open ? S.archiveOpen : S.archiveText}</p>
          <p><a className="lnk" href={T.archive.url} rel="noopener">{S.open(T.archive.name)}<ArrowOut size={11} /></a></p>
        </> : null}
      </section>
    </>
  );
}
