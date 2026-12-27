// /sitemap.xml: her sayfa her dilde, hreflang alternatifleriyle (x-default İngilizce). lastModified bölümün veri dosyasının günü; canlı
// kaynaktan kurulan ya da her gün değişen sayfalarda (ana sayfa, fırlatmalar, tarihte bugün) yazılmaz: eski bir gün taramayı geciktirir
import { LANGS, SITE_URL } from '@/lib/config';
import { OBJECTS, RETRIEVED } from '@/lib/asteroids';
import { alternates } from '@/lib/seo';
import { SATS, SAT_RETRIEVED } from '@/lib/satellites';
import { ROCKETS, RK_RETRIEVED } from '@/lib/rockets';
import { SITES, SITES_RETRIEVED } from '@/lib/sites';
import { BODIES, MOON_PAGES, PL_RETRIEVED } from '@/lib/planets';
import { CRAFT } from '@/lib/craft';
import { SMALL } from '@/lib/smallbodies';
import { MISSIONS, MS_RETRIEVED } from '@/lib/gorevler';
import { ASTRONAUTS, AS_RETRIEVED } from '@/lib/insanli';
import { PROGRAMS } from '@/lib/programs';
import { COMPANIES } from '@/lib/sirketler';

const GUN = [[/^(|\/launches|\/missions\/today|\/sources)$/, null], [/^\/asteroids/, RETRIEVED], [/^\/satellites/, SAT_RETRIEVED], [/^\/rockets/, RK_RETRIEVED], [/^\/launches\/sites/, SITES_RETRIEVED], [/^\/planets/, PL_RETRIEVED], [/^\/missions/, MS_RETRIEVED], [/^\/astronauts/, AS_RETRIEVED], [/^\/companies/, RK_RETRIEVED]];
const gun = (p) => GUN.find(([re]) => re.test(p))[1];
export default function sitemap() {
  const paths = [['', 'daily', 1], ['/asteroids', 'monthly', 0.8], ['/launches', 'hourly', 0.7], ['/sources', 'monthly', 0.4], ...OBJECTS.map((o) => [`/asteroids/${o.id}`, 'monthly', 0.6]), ['/satellites', 'weekly', 0.8], ...SATS.map((s) => [`/satellites/${s.id}`, 'weekly', 0.6]), ['/rockets', 'weekly', 0.7], ...ROCKETS.map((v) => [`/rockets/${v.slug}`, 'weekly', 0.5]), ['/launches/sites', 'weekly', 0.7], ...SITES.map((x) => [`/launches/sites/${x.slug}`, 'weekly', 0.5])];
  paths.push(['/satellites/stats', 'weekly', 0.6]);
  paths.push(['/missions/stats', 'monthly', 0.6]);   // görev ve astronot istatistiği
  paths.push(['/planets', 'monthly', 0.7], ['/planets/craft', 'monthly', 0.6], ...BODIES.map((b) => [`/planets/${b.slug}`, 'monthly', 0.6]));
  paths.push(...MOON_PAGES.map((m) => [`/planets/${m.slug}/${m.moon}`, 'monthly', 0.5]), ...CRAFT.map((c) => [`/planets/craft/${c.id}`, 'monthly', 0.5]));   // büyük uydular, gezegen görevlerinin araçları
  paths.push(['/planets/small-bodies', 'monthly', 0.6], ...SMALL.map((s) => [`/planets/small-bodies/${s.slug}`, 'monthly', 0.5]));   // görevlerin gittiği küçük cisimler
  paths.push(['/missions/today', 'daily', 0.6]);   // tarihte bugün
  paths.push(['/missions', 'monthly', 0.7], ...MISSIONS.map((m) => [`/missions/${m.id}`, 'yearly', m.kind === 'sat' ? 0.3 : 0.5]));   // görevler: her fırlatma
  paths.push(['/missions/programs', 'monthly', 0.6], ...PROGRAMS.map((p) => [`/missions/programs/${p.slug}`, 'monthly', 0.5]));   // görev programları
  paths.push(['/astronauts', 'monthly', 0.6], ...ASTRONAUTS.map((a) => [`/astronauts/${a.slug}`, 'monthly', 0.4]));   // astronotlar
  paths.push(['/companies', 'weekly', 0.6], ...COMPANIES.map((c) => [`/companies/${c.slug}`, 'weekly', 0.5]));   // uzay şirketleri
  const abs = (p) => `${SITE_URL}${p}`;
  return paths.flatMap(([p, changeFrequency, priority]) => LANGS.map((lang) => ({
    url: abs(`/${lang}${p}`), ...(gun(p) ? { lastModified: gun(p) } : {}), changeFrequency, priority,
    alternates: { languages: Object.fromEntries(Object.entries(alternates(lang, p).languages).map(([k, v]) => [k, abs(v)])) },
  })));
}
