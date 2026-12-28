// uydunun taşıdığı aletler (lib/aletler.js): adı, ne yaptığı, varsa 3B modeli, çözünürlüğü ve gördüğü genişlik, bozulduysa durumu, kimin yaptığı; altında kaynağı. Kaydı olmayan uyduda hiçbir şey.
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { aletOf, offCatalog, olcu, acisal, yapanSirket, kaynakAdi } from '@/lib/aletler';
import { ArrowOut } from '@/components/Icon';
import ModelViewer from '@/components/ModelViewer';
import Ilke from '@/components/Ilke';

const Kaynak = ({ ad, href }) => <a href={href} rel="noopener">{ad}<ArrowOut size={11} /></a>;

function Kurumlar({ lang, w }) {
  return w.map((ad, i) => {
    const c = yapanSirket(ad);
    return <span key={ad}>{i ? ', ' : ''}{c ? <Link href={`/${lang}/companies/${c}`}>{ad}</Link> : ad}</span>;
  });
}

// g: { f dosya, t 'n' NASA'nın modeli | 'c' bizim çizim, en/tr ne göründüğü, s kaynaklar }
function Model({ lang, ad, g, src }) {
  const { alt: S, cr: C } = t(lang), bizim = g.t === 'c';
  return (
    <>
      <div className="alt__3b">
        <ModelViewer src={`/alet/${g.f}.glb`} keepMaterials fill yaw={0.5} label={S.viewer(ad)} loading={C.loading} error={C.error} hint={C.hint}
          scaleLabel={bizim ? S.extent : ''} olcu={bizim ? { lang: lang === 'tr' ? 'tr-TR' : 'en-GB', unit: 'm' } : null} />
      </div>
      <p className="alt__m">{g[lang]} {S.origin[g.t]} {g.s.map((u, i) => <span key={u}>{i ? ' · ' : ''}<Kaynak ad={kaynakAdi(src, u)} href={u} /></span>)}</p>
    </>
  );
}

// yapanlar: parça parça biliniyorsa (p) her parça bir satır, kaynağıyla; yoksa tek satır (m)
function Yapanlar({ lang, a, src }) {
  const S = t(lang).alt;
  if (a.p) {
    return (
      <dl className="alt__p">
        {a.p.map((p) => <div key={p.n.en}><dt>{p.n[lang]}</dt><dd><Kurumlar lang={lang} w={p.w} />{'\u00a0'}<a className="alt__s" href={p.s} rel="noopener" aria-label={`${S.source}: ${kaynakAdi(src, p.s)}`}><ArrowOut size={11} /></a></dd></div>)}
      </dl>
    );
  }
  return a.m ? <p className="alt__m">{S.by[a.m.t]}: <Kurumlar lang={lang} w={a.m.w} />{a.m.n ? ` (${a.m.n[lang]})` : ''}</p> : null;
}

function Alet({ lang, a, src }) {
  const S = t(lang).alt, [ad, ne] = a[lang];
  const olculer = [a.r && `${S.res}: ${olcu(lang, a.r)}`, a.w && `${acisal(a.w) ? S.fov : S.width}: ${olcu(lang, a.w)}`].filter(Boolean);
  return (
    <li>
      <h3 className="alt__t">{ad}{a.k ? <>{' '}<span className="mono alt__k">{a.k}</span></> : null}</h3>
      <p>{ne}</p>
      {olculer.length ? <p className="alt__m">{olculer.join(' · ')}</p> : null}
      {a.d ? <p className="alt__d">{a.d[lang]}</p> : null}
      {a.o ? <Ilke tur={a.o} metin={S.how.kind[a.o]} S={S.how} /> : null}
      {a.g ? <Model lang={lang} ad={ad} g={a.g} src={src} /> : null}
      <Yapanlar lang={lang} a={a} src={src} />
    </li>
  );
}

// who: aynı sayfada birden çok araç varsa (Herschel ile Planck) başlığa yazılan ad
export default function Instruments({ lang, s = null, offcat = null, who = null }) {
  const X = s ? aletOf(s) : offCatalog(offcat); if (!X) return null;
  const S = t(lang).alt, id = `alt-${X.key}`;
  return (
    <section className="rec__sec" aria-labelledby={id}>
      <div className="sec__head"><h2 id={id} className="sec__title">{who ? S.titleOf(who) : S.title}</h2></div>
      {X.note ? <p className="ca__lead">{X.note[lang]}</p> : null}
      <ul className="alt">{X.a.map((a) => <Alet key={a.en[0] + (a.k || '')} lang={lang} a={a} src={X.src} />)}</ul>
      <p className="alt__m">{S.source}: {X.src.map(([ad, u], i) => <span key={u}>{i ? ' · ' : ''}<Kaynak ad={ad} href={u} /></span>)}</p>
    </section>
  );
}
