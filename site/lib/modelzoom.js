// uzun tel anteni ya da direği olan araçların modeli bütünüyle çerçevelenince gövde birkaç piksel kalır: kamera gövdeye yaklaşır,
// teller çerçevenin dışına taşar ve bu, modelin altında söylenir (WIRE). Anahtar: GLB dosyasının adı
export const ZOOM = { image: 60, polar: 9, wind: 9, geotail: 9, ulysses: 4 };
export const zoomOf = (src) => ZOOM[String(src).split('/').pop().replace(/\.glb$/, '')] || 1;
export const WIRE = { en: 'The long antennas and booms run outside the picture', tr: 'Uzun antenler ve direkler çerçevenin dışına taşıyor' };
export const zoomHint = (src, hint, lang) => (zoomOf(src) > 1 ? `${hint} · ${WIRE[lang === 'tr' ? 'tr' : 'en']}` : hint);
