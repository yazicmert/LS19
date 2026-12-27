// roket çizimlerinin ortak dili: kesitler [yarıçap, yükseklik] (metre) ve boya katmanları (biçimi: lib/roketBoya.js). Saf veri üretir.
import { ogive } from '../lathe.js';

const yuvarla = (p) => p.map(([r, y]) => [+r.toFixed(3), +y.toFixed(3)]);
export const silindir = (r, l) => [[r, 0], [r, l]];
// kaporta: isteğe bağlı kıç konisi (alt yarıçap r0, boy h0), silindir, küt ogiv burun (burun: boyu, uc: uç küresinin yarıçapı)
export const kaporta = ({ r, l, burun, uc, r0, h0 = 0 }) => yuvarla([...(h0 ? [[r0, 0]] : []), [r, h0], ...ogive(r, burun, uc).map(([x, y]) => [x, l - burun + y])]);
// koni burun: silindir, r1 yarıçapına inen koni ve yuvarlak uç
export const koniBurun = ({ r, l, koni, r1, r0, h0 = 0 }) => yuvarla([...(h0 ? [[r0, 0]] : []), [r, h0], [r, l - koni], ...ogive(r1, r1 * 0.9, r1 * 0.75, 6).map(([x, y]) => [x, l - r1 * 0.9 + y])]);

// boya katmanları
export const bant = (c, y0, y1, a, ek) => ({ t: 'bant', c, y: [y0, y1], ...(a && { a }), ...ek });
export const halka = (c, w, ...y) => ({ t: 'halka', c, w, y });
export const kiris = (c, y0, y1, n, w = 0.35) => ({ t: 'kiris', c, y: [y0, y1], n, w });
export const dama = (c, y0, y1, n, sira = 1, k = 0) => ({ t: 'dama', c, y: [y0, y1], n, sira, k });
// boydan boya ince damalı şerit: a orta açısı, g genişliği (derece), iki sütun
export const damaSerit = (c, y0, y1, a, g, sira) => ({ t: 'dama', c, y: [y0, y1], n: 2, sira, a: [-g / 2, g / 2], tekrar: a });
export const kafes = (c, y0, y1, n, cubuk, w) => ({ t: 'kafes', c, y: [y0, y1], n, cubuk, w });
export const serit = (c, y0, y1, n, g, k = 0) => ({ t: 'serit', c, y: [y0, y1], n, g, k });
export const benek = (c, y0, y1, n, r, o) => ({ t: 'benek', c, y: [y0, y1], n, r, o });
export const yazi = (s, c, y, a, h, ek) => ({ t: 'yazi', s, c, y, a: 0, h, tekrar: a, ...ek });
export const dik = (s, c, y, a, h) => yazi(s, c, y, a, h, { dik: 1 });
export const bayrak = (u, y, a, w) => ({ t: 'bayrak', u, y, a: 0, w, tekrar: a });

// yüzeyler: [pürüz, metallik]
export const YZ = { boya: [0.45, 0.02], mat: [0.8, 0], metal: [0.35, 0.85], celik: [0.28, 0.95], kopuk: [0.95, 0], karbon: [0.5, 0.15] };
export const BEYAZ = '#eeeeea', SIYAH = '#1b1c1f', GRI = '#8d9196';

// kaynak künyeleri: [ad, adres]
export const wiki = (ad, u) => [`Wikipedia, ${ad}`, `https://en.wikipedia.org/wiki/${u}`];
export const nasaFoto = (ne, no) => [`NASA photograph, ${ne} (${no})`, `https://images-assets.nasa.gov/image/${no}/${no}~large.jpg`];
