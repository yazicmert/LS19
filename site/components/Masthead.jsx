// sirküler başlığı: kobalt bant; işaret ve ad, sayı ve tarih, gezinme satırı, renk teması, dil. size: 'full' (ana sayfa) | 'compact' (iç sayfalar)
import Link from 'next/link';
import { t, otherLang, date } from '@/lib/i18n';
import { ISSUE, ls19 } from '@/lib/config';
import { RETRIEVED } from '@/lib/asteroids';
import { ArrowOut } from './Icon';
import LangLink from './LangLink';
import SiteSearch from './SiteSearch';
import Mark from './Mark';
import MastDate from './MastDate';
import MastMenu from './MastMenu';
import MastStick from './MastStick';
import { mjd } from '@/lib/mjd';
import ThemeToggle from './ThemeToggle';

// Menü altı bölüm: üsler fırlatmaların, şirketler roketlerin, kaynaklar altlığın altında (künyede tek satır kalsın diye). Üs sayfasında "Fırlatmalar" bölüm olarak işaretli.
// Araçlar (LS19, arama, tema, dil) gezinme dışında, ayrı grup (telefonda LS19 kayan menünün sonunda); iç sayfalarda işaret, menü ve araçlar geniş ekranda tek satır.
// Kaydırınca yalnız menü satırı üstte kalır (MastStick): ad gider, küçük işaret ve tarih menü satırına gelir. Tarihe basınca MJD.
// Telefonda çubuk yalnız işaret, bölüm adı ve tarihtir (iç sayfada hep, ana sayfada kayınca); işaret menüyü açar (MastMenu).
const SECTION = { sites: 'launches', companies: 'rockets' };

export default function Masthead({ lang, size = 'compact', current = null, altPath = '' }) {
  const L = t(lang), o = otherLang(lang), issue = String(ISSUE).padStart(4, '0'), sec = SECTION[current] || current;
  const nav = [['asteroids', `/${lang}/asteroids`], ['planets', `/${lang}/planets`], ['missions', `/${lang}/missions`], ['satellites', `/${lang}/satellites`], ['rockets', `/${lang}/rockets`], ['launches', `/${lang}/launches`]];
  const cur = (k) => (current === k ? 'page' : sec === k ? 'true' : undefined), here = current && L.nav[current] ? [L.nav[current], current === 'sites' ? `/${lang}/launches/sites` : `/${lang}/${current}`] : null;
  const when = <MastDate day={date(lang, RETRIEVED)} mjd={mjd(RETRIEVED)} toMjd={L.mjd.to} toDay={L.mjd.back} />;
  return (
    <header className={`mast mast--${size}`}>
      <a className="skip" href="#main">{L.skip}</a>
      <div className="wrap mast__in">
        <div className="mast__top">
          <Link href={`/${lang}`} className="mast__mark" aria-label="lookstar19"><Mark />lookstar19</Link>
          <p className="mast__issue">
            <span>{L.circular} {issue}</span>
            {when}
          </p>
        </div>
        <div className="mast__bar">
        <Link href={`/${lang}`} className="mast__mini" aria-label="lookstar19"><Mark /></Link>
        <MastMenu lang={lang} label={L.nav.main} close={L.nav.close} items={[['home', L.nav.home, `/${lang}`], ...nav.map(([k, href]) => [k, L.nav[k], href, cur(k)])]}
          ls19={[L.nav.ls19, ls19(lang)]} altHref={`/${o}${altPath}`} altLang={o} altName={L.other} />
        {here ? <Link className="mast__here" href={here[1]}>{here[0]}</Link> : null}
        <nav className="mast__nav" aria-label={L.nav.main}>
          <ul>
            {nav.map(([k, href]) => (
              <li key={k}><Link href={href} aria-current={cur(k)}>{L.nav[k]}</Link></li>
            ))}
            <li className="mast__ls19-li"><a href={ls19(lang)} rel="noopener">{L.nav.ls19}<ArrowOut size={12} /></a></li>
          </ul>
        </nav>
        <span className="mast__when">{when}</span>
        </div>
        <div className="mast__tools">
          <a className="mast__ls19" href={ls19(lang)} rel="noopener">{L.nav.ls19}<ArrowOut size={12} /></a>
          <SiteSearch lang={lang} />
          <ThemeToggle lang={lang} />
          <LangLink href={`/${o}${altPath}`} lang={o}>{L.other}</LangLink>
        </div>
      </div>
      <MastStick />
    </header>
  );
}
