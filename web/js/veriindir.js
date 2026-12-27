// İndirmenin ortak adımları (uydu, asteroit ve fırlatma verisi, gzip'li modeller); iş parçacıklarında ve Node'da da çalışır.
// Yanıtı açık bırakıp susan sunucu yüklemeyi sonsuza dek bekletmesin: istek bu sürede biter, sonraki denetim yeniden ister (~7 MB yavaş bağlantıda da sığar)
const SURE_MS = 180e3;
export const sureli = (ms = SURE_MS) => (AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {});
// başarılı yanıt; değilse vekilin JSON hata metniyle ({ hata, ayrinti }), o da yoksa HTTP koduyla hata
export async function indir(url, ms, secenek) {
  const r = await fetch(url, { ...sureli(ms), ...secenek });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error([j.hata, j.ayrinti].filter(Boolean).join(': ') || 'HTTP ' + r.status); }
  return r;
}
// gzip'li dosya → ArrayBuffer. Sunucu dosyayı kendisi açıp gönderirse (Content-Encoding) gövde zaten açıktır: ilk iki bayta (1f 8b) bakılır
export async function gzIndir(url, secenek = sureli(), fetchFn = fetch) {
  const r = await fetchFn(url, secenek); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const buf = await r.arrayBuffer(), u = new Uint8Array(buf);
  return u[0] === 0x1f && u[1] === 0x8b ? new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf;
}
