// sirküler başlığı: kobalt bant; işaret ve ad, sayı ve tarih, gezinme satırı, renk teması, dil. size: 'full' (ana sayfa) | 'compact' (iç sayfalar)
import Link from 'next/link';
import { t, otherLang, date } from '@/lib/i18n';
import { ISSUE, ls19 } from '@/lib/config';
import { RETRIEVED } from '@/lib/asteroids';
import { ArrowOut } from './Icon';
import LangLink from './LangLink';
import SiteSearch from './SiteSearch';
import Mark from './Mark';
import ThemeToggle from './ThemeToggle';

// Menü altı bölüm: üsler fırlatmaların, kaynaklar altlığın altında (künyede tek satır kalsın diye). Üs sayfasında "Fırlatmalar" bölüm olarak işaretli.
// Araçlar (LS19, arama, tema, dil) gezinme dışında, ayrı grup (telefonda LS19 kayan menünün sonunda); iç sayfalarda işaret, menü ve araçlar geniş ekranda tek satır.
const SECTION = { sites: 'launches' };

export default function Masthead({ lang, size = 'compact', current = null, altPath = '' }) {
  const L = t(lang), o = otherLang(lang), issue = String(ISSUE).padStart(4, '0'), sec = SECTION[current] || current;
  const nav = [['asteroids', `/${lang}/asteroids`], ['planets', `/${lang}/planets`], ['missions', `/${lang}/missions`], ['satellites', `/${lang}/satellites`], ['rockets', `/${lang}/rockets`], ['launches', `/${lang}/launches`]];
  return (
    <header className={`mast mast--${size}`}>
      <a className="skip" href="#main">{L.skip}</a>
      <div className="wrap mast__in">
        <div className="mast__top">
          <Link href={`/${lang}`} className="mast__mark" aria-label="lookstar19"><Mark />lookstar19</Link>
          <p className="mast__issue">
            <span>{L.circular} {issue}</span>
            <span className="mast__date">{date(lang, RETRIEVED)}</span>
          </p>
        </div>
        <nav className="mast__nav" aria-label={L.nav.main}>
          <ul>
            {nav.map(([k, href]) => (
              <li key={k}><Link href={href} aria-current={current === k ? 'page' : sec === k ? 'true' : undefined}>{L.nav[k]}</Link></li>
            ))}
            <li className="mast__ls19-li"><a href={ls19(lang)} rel="noopener">{L.nav.ls19}<ArrowOut size={12} /></a></li>
          </ul>
        </nav>
        <div className="mast__tools">
          <a className="mast__ls19" href={ls19(lang)} rel="noopener">{L.nav.ls19}<ArrowOut size={12} /></a>
          <SiteSearch lang={lang} />
          <ThemeToggle lang={lang} />
          <LangLink href={`/${o}${altPath}`} lang={o}>{L.other}</LangLink>
        </div>
      </div>
    </header>
  );
}
