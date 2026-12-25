// gezegen görevleri dizini: başka bir dünyaya gönderilen her uzay aracı (data/craft.json; GCAT), ülkesi ve hedefiyle. Ülke ve hedef süzgeci
// adreste (?country=JP, ?world=mars), bağlantıyla paylaşılır. Ülke: görevin parçalarının GCAT devletleri (lib/craft.js craftCountries)
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import CraftBrowser from '@/components/CraftBrowser';
import { pageMeta } from '@/lib/seo';
import { t, date } from '@/lib/i18n';
import { BODIES } from '@/lib/planets';
import { CRAFT, CR_GCAT, craftCountries } from '@/lib/craft';
import { smallBySlug, smallName } from '@/lib/smallbodies';

export async function generateMetadata({ params }) {
  const { lang } = await params, CC = t(lang).cc;
  return pageMeta(lang, '/planets/craft', { title: CC.title, description: CC.description(CRAFT.length) });
}
export default async function Missions({ params }) {
  const { lang } = await params, L = t(lang), CC = L.cc, P = L.pl;
  // hedef anahtarı: gezegen (büyük uydu görevleri gezegeninde) ya da "sb" (küçük cisimler); ad listesi gezegen ve küçük cisim düzeyinde
  const wKey = (a) => (a.sb ? 'sb' : a.slug), wName = (a) => { if (!a.sb) return P.names[a.slug] || a.slug; const s = smallBySlug(a.sb); return s ? smallName(s) : a.sb; };
  const rows = CRAFT.map((c) => ({
    id: c.id, name: c.name, launch: c.launch, owner: c.owner, cc: craftCountries(c), parts: c.parts.map((p) => p.name).filter((n) => n !== c.name).slice(0, 6),
    w: [...new Set(c.at.map(wKey))], places: [...new Set(c.at.map(wName))],
  }));
  const used = new Set(rows.flatMap((r) => r.w));
  const worlds = [...BODIES.filter((b) => used.has(b.slug)).map((b) => [b.slug, P.names[b.slug]]), ...(used.has('sb') ? [['sb', CC.sb]] : [])];
  return (
    <>
      <Masthead lang={lang} current="planets" altPath="/planets/craft" />
      <main id="main" className="wrap page">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={`/${lang}/planets`}>{P.back}</Link></nav>
        <h1 className="page__title">{CC.title}</h1>
        <p className="page__lead">{CC.lead}</p>
        <CraftBrowser lang={lang} rows={rows} worlds={worlds} />
        <p className="note">{CC.note}</p>
        <p className="note">{CC.src(date(lang, CR_GCAT))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
