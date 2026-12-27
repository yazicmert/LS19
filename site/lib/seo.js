// sayfa meta verisi: kanonik adres, dil alternatifleri (hreflang; x-default İngilizce), Open Graph ve paylaşım görseli (public/og-<dil>.png, 1200 × 630). path dil önekisiz: '' | '/asteroids' | ...
import { LANGS, DEFAULT_LANG, SITE_URL } from './config.js';

const OG_LOCALE = { en: 'en_GB', tr: 'tr_TR' };
export const alternates = (lang, path = '') => ({
  canonical: `/${lang}${path}`,
  languages: { ...Object.fromEntries(LANGS.map((l) => [l, `/${l}${path}`])), 'x-default': `/${DEFAULT_LANG}${path}` },
});
export function pageMeta(lang, path, { title, description, absolute = false }) {
  const image = { url: `/og-${lang}.png`, width: 1200, height: 630, alt: 'lookstar19' };
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: alternates(lang, path),
    openGraph: {
      type: 'website', siteName: 'lookstar19', url: `/${lang}${path}`, title: absolute ? title : `${title} · lookstar19`, description,
      locale: OG_LOCALE[lang], alternateLocale: LANGS.filter((l) => l !== lang).map((l) => OG_LOCALE[l]), images: [image],
    },
    twitter: { card: 'summary_large_image', images: [image] },
  };
}
// yapılandırılmış veri (schema.org, JSON-LD): yalnız sayfada görünen bilgi. "<" kaçırılır: veri betik etiketini kapatamaz
export const ldJson = (data) => JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
export const siteLd = () => ({ '@type': 'WebSite', name: 'lookstar19', alternateName: 'lookstar19.org', url: `${SITE_URL}/`, inLanguage: LANGS });
// sayfa yolu: path [[adres, bağlantı metni]…], here bulunulan sayfa. Bölüm adresinde menüdeki ad yazılır ("Tüm görevler" değil "Görevler");
// süzülmüş liste (?kind=crew) ayrı sayfa olmadığından düşer
export function crumbLd(lang, nav, path, here) {
  const links = new Map();
  for (const [href, label] of path) { const p = href.split(/[?#]/)[0]; if (!links.has(p)) links.set(p, nav[p.split('/').pop()] || label); }
  const items = [...[...links].map(([p, name]) => ({ name, item: `${SITE_URL}/${lang}${p}` })), { name: here }];
  return { '@type': 'BreadcrumbList', itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })) };
}
