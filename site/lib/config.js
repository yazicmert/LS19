// lookstar19 sabitleri
export const LANGS = ['en', 'tr'];
export const DEFAULT_LANG = 'en';
export const ISSUE = 1;                                                             // sirküler sayısı: sitenin yayın sürümü
export const SITE_URL = 'https://lookstar19.org';
// LS19 simülasyonunun yayın adresi (Vercel'deki LS19 projesi). Ortam değişkeniyle değiştirilebilir.
export const LS19_URL = (process.env.NEXT_PUBLIC_LS19_URL || 'https://ls19.lookstar19.org').replace(/\/$/, '');
// sitedeki dille açılan LS19 adresi (LS19 ?lang= okur): ls19('tr') → …/?lang=tr; ls19('tr', 'mode=lab&exp=ay') → …/?mode=lab&exp=ay&lang=tr
export const ls19 = (lang, q = '') => `${LS19_URL}/?${q ? `${q}&` : ''}lang=${lang}`;
export const REPO_URL = 'https://github.com/yazicmert/LS19';
// yayın sürümü (derlemede işlenir; yerelde boş) ve onu taşıyan veri adresi: surumlu('/yol/a.json') → "/yol/a.json?v=0e8360c371"
export const SURUM = process.env.LS19_SURUM || '';
export const surumlu = (u) => (SURUM ? `${u}${u.includes('?') ? '&' : '?'}v=${SURUM}` : u);
