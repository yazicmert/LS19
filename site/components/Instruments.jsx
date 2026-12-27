// uydunun taşıdığı aletler (lib/aletler.js): adı, ne yaptığı, varsa çözünürlüğü ve gördüğü genişlik, bozulduysa durumu; altında kaynağı. Kaydı olmayan uyduda hiçbir şey.
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { aletOf, offCatalog, olcu, acisal, yapanSirket } from '@/lib/aletler';
import { ArrowOut } from '@/components/Icon';

export default function Instruments({ lang, s = null, offcat = null }) {
  const X = s ? aletOf(s) : offCatalog(offcat); if (!X) return null;
  const S = t(lang).alt, k = lang === 'tr' ? 'tr' : 'en';
  return (
    <section className="rec__sec" aria-labelledby="alt-h">
      <div className="sec__head"><h2 id="alt-h" className="sec__title">{S.title}</h2></div>
      {X.note ? <p className="ca__lead">{X.note[k]}</p> : null}
      <ul className="alt">
        {X.a.map((a) => (
          <li key={a.en[0] + (a.k || '')}>
            <h3 className="alt__t">{a[k][0]}{a.k ? <>{' '}<span className="mono alt__k">{a.k}</span></> : null}</h3>
            <p>{a[k][1]}</p>
            {a.r || a.w ? <p className="alt__m">{[a.r && `${S.res}: ${olcu(lang, a.r)}`, a.w && `${acisal(a.w) ? S.fov : S.width}: ${olcu(lang, a.w)}`].filter(Boolean).join(' · ')}</p> : null}
            {a.m ? <p className="alt__m">{S.by[a.m.t]}: {a.m.w.map((w, i) => { const c = yapanSirket(w); return <span key={w}>{i ? ', ' : ''}{c ? <Link href={`/${lang}/companies/${c}`}>{w}</Link> : w}</span>; })}{a.m.n ? ` (${a.m.n[k]})` : ''}</p> : null}
            {a.d ? <p className="alt__d">{a.d[k]}</p> : null}
          </li>
        ))}
      </ul>
      <p className="alt__m">{S.source}: {X.src.map(([ad, u], i) => <span key={u}>{i ? ' · ' : ''}<a href={u} rel="noopener">{ad}<ArrowOut size={11} /></a></span>)}</p>
    </section>
  );
}
