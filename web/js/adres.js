// Adres çubuğu ve kalınan yer. Açık bölüm (alan, deney ve ayarları) görünen adrese yazılmaz, sekmenin geçmiş kaydında (history.state.yer) durur: yenileme ve geri
// düğmesi yerini korur; simülatör yeniden açılınca (yalın adres, tarayıcının önerdiği adres) ana sayfadan başlar. Bölümü taşıyan adres (paylaşılan bağlantı, site) o bölümü
// açar, sonra çubukta kısalır; paylaşmak için deneylerdeki "Bağlantıyı kopyala" düğmesi vardır. Öteki anahtarlar (lang, cam, seek…) ve # kısmı adreste kalır.
import { LINK_KEYS } from './labtext.js';
import { AY_LINK_KEYS } from './aytext.js';
import { LG_LINK_KEYS } from './lagrange.js';

export const YER_KEYS = ['mode', 'exp', 'tab', ...LINK_KEYS, ...AY_LINK_KEYS, ...LG_LINK_KEYS];

// görünen adres + geçmiş kaydındaki yer: bölümü okuyan her kod buna bakar (location.search'e değil)
export function tamAdres() {
  const u = new URL(location.href), st = typeof history !== 'undefined' && history.state;
  if (st && typeof st.yer === 'string') {
    for (const k of YER_KEYS) u.searchParams.delete(k);
    for (const [k, v] of new URLSearchParams(st.yer)) if (YER_KEYS.includes(k)) u.searchParams.set(k, v);
  }
  return u;
}
// tam adresi yazar: bölüm geçmiş kaydına, kalanı adres çubuğuna. ekle: yeni geçmiş kaydı
export function adresYaz(u, durum = history.state, ekle = false) {
  const gorunen = new URL(u.href), yer = new URLSearchParams();
  for (const k of YER_KEYS) { if (u.searchParams.has(k)) yer.set(k, u.searchParams.get(k)); gorunen.searchParams.delete(k); }
  const st = { ...(durum || {}), yer: String(yer) };
  if (ekle) history.pushState(st, '', gorunen.href); else history.replaceState(st, '', gorunen.href);
}
