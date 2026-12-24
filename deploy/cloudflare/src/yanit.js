// Yanıt kurucuları. Sıkıştırma: işlev JSON'u sıkıştırmadan döndürür, Cloudflare kenarı tarayıcıya brotli/gzip olarak sıkıştırır (işlev
// CPU'sundan yemez). Önceden gzip'lenmiş hazır veri (veri/yayimla.mjs) baytları olduğu gibi gider: Content-Encoding: gzip, encodeBody: manual.
// Önbellek: hata yanıtları hiçbir zaman önbelleğe alınmaz (no-store). Başarılı veri yanıtı tarayıcıda en çok `maxAge` saniye tutulur; tarayıcı
// veri isteklerine ?v=<kova> ekler (kova değişince adres de değişir), bu yüzden yenilemede eski veri görünmez, tekrar istek de Workers kotasından yemez.
const GUVENLIK = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };

export function json(body, { status = 200, maxAge = 0, swr = 0, headers = {} } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(text, { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cc(status, maxAge, swr), ...GUVENLIK, ...headers } });
}
export const hata = (msg, status = 503, headers = {}) => json({ hata: msg }, { status, headers });

// önbellek kaydını (onbellek.js) yanıta çevir: baytlar ayrıştırılmaz
export function kayittan({ entry, katman, yas }, { maxAge = 0, swr = 0, headers = {} } = {}) {
  const m = entry.meta, status = m.status || 200;
  const h = { 'Content-Type': m.ct || 'application/json; charset=utf-8', 'Cache-Control': cc(status, maxAge, swr), ...GUVENLIK,
    'X-LS19-Onbellek': katman, ...(m.veriT === null ? {} : { 'X-LS19-T': String(m.veriT || m.t) }), ...(m.h || {}), ...headers };      // verinin alındığı an: bayat kayıtta da gerçek; bilinmiyorsa (null) yazılmaz
  if (katman === 'bayat') h['X-LS19-Bayat'] = '1';
  if (m.enc === 'gzip') { h['Content-Encoding'] = 'gzip'; return new Response(entry.buf, { status, headers: h, encodeBody: 'manual' }); }
  void yas;
  return new Response(entry.buf, { status, headers: h });
}

// akışlı önbellek sonucunu (onbellek.js akisli) yanıta çevir: gövde akış olarak geçer, JS'te okunmaz
export function akistan({ body, meta, katman }, { maxAge = 0, swr = 0, headers = {} } = {}) {
  const h = { 'Content-Type': meta.ct || 'application/json; charset=utf-8', 'Cache-Control': cc(200, maxAge, swr), ...GUVENLIK,
    'X-LS19-Onbellek': katman, ...(meta.h || {}), ...headers };
  if (katman === 'bayat') h['X-LS19-Bayat'] = '1';
  if (meta.enc === 'gzip') { h['Content-Encoding'] = 'gzip'; return new Response(body, { status: 200, headers: h, encodeBody: 'manual' }); }
  if (meta.ce) h['Content-Encoding'] = 'gzip';                       // kaynaktan gzip'li gelen gövde açılmadan geçer (encodeBody: automatic)
  return new Response(body, { status: 200, headers: h });
}

function cc(status, maxAge, swr) {
  if (status !== 200 || !(maxAge > 0)) return 'no-store';
  return `public, max-age=${Math.round(maxAge)}${swr > 0 ? `, stale-while-revalidate=${Math.round(swr)}` : ''}`;
}

// yalnız GET/HEAD (arşiv dışında): başka yöntem 405
export const yontemYok = (izin = 'GET, HEAD') => new Response(JSON.stringify({ hata: 'yöntem desteklenmiyor' }), { status: 405, headers: { Allow: izin, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...GUVENLIK } });
