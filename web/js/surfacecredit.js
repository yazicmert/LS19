// Yüzey künyesinin metinleri (surfaceview.js'ten ayrıldı): çizilen katman ve çözünürlüğü, bulut ve mevsim günleri, kamera yüksekliği.
import { t } from './i18n.js';
import { fmt, dateFormat } from './format.js';

const gunYaz = (g) => dateFormat({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(g + 'T00:00:00Z'));
const araYaz = (a, b) => (a === b ? gunYaz(a) : `${gunYaz(a)} – ${gunYaz(b)}`);
const ikiHane = (x) => { const k = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1); return Math.round(x / k) * k; };       // iki anlamlı hane
const KATMAN = {
  weld: (res) => t('Dünya yüzeyi: Landsat ≈{0} (bulutsuz, 2000 yılı dolayı)', res),
  hls: (res) => t('Dünya yüzeyi: Sentinel-2 (HLS S30) ≈{0}', res),
  bm: (res) => t('Dünya yüzeyi: Blue Marble ≈{0}', res),
  temel: (res) => t('Dünya yüzeyi: temel harita ≈{0}', res),
};
// seçilen ayrıntının çizilmeme nedeni; daha iniyorsa boş
function eksikNedeni(secili, want, pending) {
  const ad = secili === 'hls' ? 'Sentinel-2' : 'Landsat';
  if (!want) return [t('yaklaşınca {0}', ad)];
  return pending ? [] : [t('burada {0} yok', ad)];
}

// kaynak düğmesinin metni: yalnız gerçekten çizilen katman, çözünürlüğü (çizilen en ince seviye) ve varsa tarihi; seçilen ayrıntı daha çizilmiyorsa nedeni.
// kat: 'weld' | 'hls' | 'bm' | 'temel', m: çözünürlük (m), gunler: HLS parçalarının günleri, secili: seçilen kaplama, want / pending: seçilen katmanın durumu
export function yuzeyMetni({ kat, m, gunler = [], secili = 'bm', want = 0, pending = 0 }) {
  const res = m >= 1000 ? `${fmt(m / 1000)} km` : `${fmt(ikiHane(m))} m`, g = [...gunler].sort();
  const p = [KATMAN[kat](res)];
  if (kat === 'hls' && g.length) {
    const yillar = [...new Set(g.map((x) => x.slice(0, 4)))].join(', ');
    p.push(t('görüntü günü {0}', araYaz(g[0], g[g.length - 1])), t('değiştirilmiş Copernicus Sentinel verisi {0} içerir', yillar));
  }
  if (kat !== 'temel') p.push('NASA GIBS');
  if (secili !== kat && secili !== 'bm') p.push(...eksikNedeni(secili, want, pending));
  return p.join(' · ');
}
// bulut ve mevsim: çizilen günler; gerçek mozaik yoksa bulutlar temsilîdir. bulut: gün ya da null, mevsim: [ilk dönem, son dönem] ya da null (dönemler 8 günlük)
export function havaMetni(bulut, mevsim) {
  const p = [bulut ? t('Bulutlar {0}', gunYaz(bulut)) : t('Bulutlar temsilî')];
  if (mevsim) {
    const son = new Date(Date.parse(mevsim[1]) + 7 * 864e5).toISOString().slice(0, 10);
    p.push(t('kar ve bitki örtüsü {0}', araYaz(mevsim[0], son)));
  }
  if (bulut || mevsim) p.push('VIIRS, NASA GIBS');
  return p.join(' · ');
}
export const kameraMetni = (h) => t('Kamera yüksekliği {0} km', h < 10 ? fmt(h, 1) : fmt(ikiHane(h)));
