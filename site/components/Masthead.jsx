// sirküler başlığı: kobalt bant; işaret ve ad, sayı ve tarih, gezinme satırı, renk teması, dil. size: 'full' (ana sayfa) | 'compact' (iç sayfalar)
import Link from 'next/link';
import { t, otherLang, date } from '@/lib/i18n';
import { ISSUE, LS19_URL } from '@/lib/config';
import { RETRIEVED } from '@/lib/asteroids';
import { ArrowOut } from './Icon';
import SiteSearch from './SiteSearch';
import Mark from './Mark';
import MastNav from './MastNav';
import ThemeToggle from './ThemeToggle';

// Alt bölümler açılır listede (MastNav): gezegenler → küçük cisimler, gezegen görevleri; görevler → astronotlar, istatistik, tarihte bugün,
// programlar; uydular → tüm uydular, 3B modelliler, istatistik; fırlatmalar → üsler.
// Menü altı bölüm: üsler fırlatmaların, kaynaklar altlığın altında (künyede tek satır kalsın diye). Üs sayfasında "Fırlatmalar" bölüm olarak işaretli.
// Araçlar (LS19, arama, tema, dil) gezinme dışında, ayrı grup (telefonda LS19 kayan menünün sonunda); iç sayfalarda işaret, menü ve araçlar geniş ekranda tek satır.
const SECTION = { sites: 'launches' };

export default function Masthead({ lang, size = 'compact', current = null, altPath = '' }) {
  const L = t(lang), o = otherLang(lang), issue = String(ISSUE).padStart(4, '0'), sec = SECTION[current] || current;
  const S = L.navSub, b = `/${lang}`, sub = {
    planets: [[S.smallBodies, '/planets/small-bodies'], [S.craft, '/planets/craft']],
    missions: [[S.astronauts, '/astronauts'], [S.stats, '/missions/stats'], [S.today, '/missions/today'], [S.programs, '/missions/programs']],
    satellites: [[S.allSats, '/satellites'], [S.models, '/satellites?model=1'], [S.satStats, '/satellites/stats']],
    launches: [[S.sites, '/launches/sites']],
  };
  const nav = ['asteroids', 'planets', 'missions', 'satellites', 'rockets', 'launches'].map((k) => ({
    k, href: `${b}/${k}`, label: L.nav[k], menu: sub[k] ? S.menu(L.nav[k]) : null, sub: sub[k] ? sub[k].map(([label, h]) => ({ label, href: b + h })) : null,
  }));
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
        <MastNav items={nav} current={current} sec={sec} ls19={{ href: LS19_URL, label: L.nav.ls19 }} />
        <div className="mast__tools">
          <a className="mast__ls19" href={LS19_URL} rel="noopener">{L.nav.ls19}<ArrowOut size={12} /></a>
          <SiteSearch lang={lang} />
          <ThemeToggle lang={lang} />
          <Link className="mast__lang" href={`/${o}${altPath}`} hrefLang={o} lang={o}>{L.other}</Link>
        </div>
      </div>
    </header>
  );
}
