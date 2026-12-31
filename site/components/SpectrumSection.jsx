// yansıma spektrumu bölümü: asteroit kaydı, küçük cisim ve uydu sayfaları ortak kullanır. Uydularda (spec.moon) anlatım uyduya,
// not ve kaynak satırı ölçüme göre (i18n ast.spec.moon). source: kaynak satırı bölümün altında (asteroit kaydında sayfa sonundaki listede durur).
import { Fragment } from 'react';
import Spectrum from '@/components/Spectrum';
import { ArrowOut } from '@/components/Icon';
import { t, num } from '@/lib/i18n';

const Ext = ({ href, children }) => <a className="lnk" href={href} rel="noopener">{children}<ArrowOut size={11} /></a>;
export function SpectrumSource({ lang, spec }) {
  const Sp = t(lang).ast.spec;
  if (spec.moon) return <>{Sp.moon.src[spec.src]}{spec.links.map(([ad, u]) => <Fragment key={u}> <Ext href={u}>{ad}</Ext></Fragment>)}</>;
  return <>{Sp.src}{(spec.survey ? Sp.orig(spec.survey) : Sp.origNone).replace(/\.?$/, '.')} <Ext href="https://doi.org/10.1051/0004-6361/202243587">A&amp;A 665, A26</Ext></>;
}
export default function SpectrumSection({ lang, name, spec, source = false }) {
  const Sp = t(lang).ast.spec, norm = num(lang, spec.norm, 2);
  const notes = spec.moon ? [Sp.moon.side[spec.moon], Sp.moon.note[spec.src](norm, num(lang, spec.albedo, 2))].filter(Boolean) : [spec.cls ? Sp.cls(spec.cls) : null, spec.nirOnly ? Sp.nirOnly : null, spec.r.includes(null) ? Sp.gaps : null].filter(Boolean);
  return (
    <section className="rec__sec" aria-labelledby="spec-h">
      <div className="sec__head"><h2 id="spec-h" className="sec__title">{Sp.title}</h2></div>
      <p className="ca__lead">{spec.moon ? `${Sp.moon.what(norm)} ${Sp.moon.lead[spec.moon] || Sp.moon.lead.ice}` : Sp.lead(norm)}</p>
      <Spectrum lang={lang} s={spec} label={Sp.aria(name, norm, ...spec.range.map((w) => num(lang, w, 2)))} xLabel={Sp.x} yLabel={Sp.y} />
      {notes.length ? <p className="note">{notes.join(' ')}</p> : null}
      {source ? <p className="note"><SpectrumSource lang={lang} spec={spec} /></p> : null}
    </section>
  );
}
