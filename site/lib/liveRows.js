// canlı arama: { q, rows, failed }. Hata yanıtı (JPL 502) boş sonuç sayılmaz; vazgeçilen istek (yeni harf yazıldı) null
export async function liveRows(url, q, signal, get = fetch) {
  try {
    const r = await get(url, { signal }), j = await r.json();
    return r.ok && !j.error && Array.isArray(j.rows) ? { q, rows: j.rows, failed: false } : { q, rows: [], failed: true };
  } catch (e) { return signal && signal.aborted ? null : { q, rows: [], failed: true }; }
}
