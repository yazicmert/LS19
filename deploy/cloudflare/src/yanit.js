// Yanıt kurucuları. Sıkıştırma: işlev JSON'u sıkıştırmadan döndürür, Cloudflare kenarı tarayıcıya brotli/gzip olarak sıkıştırır (işlev
// CPU'sundan yemez). Önceden gzip'lenmiş hazır veri (veri/yayimla.mjs) baytları olduğu gibi gider: Content-Encoding: gzip, encodeBody: manual.
// Önbellek: hata yanıtları hiçbir zaman önbelleğe alınmaz (no-store). Başarılı veri yanıtı tarayıcıda en çok `maxAge` saniye tutulur; tarayıcı
// veri isteklerine ?v=<kova> ekler (kova değişince adres de değişir), bu yüzden yenilemede eski veri görünmez, tekrar istek de Workers kotasından yemez.
const GUVENLIK = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };

export function json(body, { status = 200, maxAge = 0 } = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cc(status, maxAge), ...GUVENLIK } });
}
export const hata = (msg, status = 503) => json({ hata: msg }, { status });

// veri yanıtının ortak başlıkları; m: önbellek kaydının meta'sı (onbellek.js)
function basliklar(m, katman, { maxAge, swr, headers = {} }) {
  const h = { 'Content-Type': m.ct || 'application/json; charset=utf-8', 'Cache-Control': cc(m.status || 200, maxAge, swr), ...GUVENLIK, 'X-LS19-Onbellek': katman, ...(m.h || {}), ...headers };
  if (katman === 'bayat') h['X-LS19-Bayat'] = '1';
  return h;
}
// bellekteki kayıt (onbellekli) → yanıt: baytlar ayrıştırılmaz. X-LS19-T: verinin alındığı an (bayat kayıtta da gerçek)
export const kayittan = ({ entry: { buf, meta: m }, katman }, secim) =>
  new Response(buf, { status: m.status || 200, headers: basliklar(m, katman, { ...secim, headers: { 'X-LS19-T': String(m.veriT || m.t) } }) });

// akışlı kayıt (akisli) → yanıt: gövde akış olarak geçer, JS'te okunmaz
export function akistan({ body, meta, katman }, secim) {
  const h = basliklar(meta, katman, secim);
  if (meta.enc === 'gzip') { h['Content-Encoding'] = 'gzip'; return new Response(body, { status: 200, headers: h, encodeBody: 'manual' }); }
  if (meta.ce) h['Content-Encoding'] = 'gzip';                       // kaynaktan gzip'li gelen gövde açılmadan geçer (encodeBody: automatic)
  return new Response(body, { status: 200, headers: h });
}

function cc(status, maxAge, swr = 0) {
  if (status !== 200 || !(maxAge > 0)) return 'no-store';
  return `public, max-age=${Math.round(maxAge)}${swr > 0 ? `, stale-while-revalidate=${Math.round(swr)}` : ''}`;
}

// yalnız GET/HEAD (arşiv dışında): başka yöntem 405
export const yontemYok = (izin = 'GET, HEAD') => new Response(JSON.stringify({ hata: 'yöntem desteklenmiyor' }), { status: 405, headers: { Allow: izin, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...GUVENLIK } });
