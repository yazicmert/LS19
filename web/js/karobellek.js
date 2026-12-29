// Harita karosu indirici: karo önce tarayıcının önbelleğinden, yoksa ağdan gelir. Yüzey parçaları (yuzey3b/karo.js) ve rampa zemini (kalkis3b/zemin.js) ayrı önbellek adlarıyla kullanır.
// Önbellek sınırlıdır: açılışta ve her `her` yeni karoda, sayı `enCok`u aşınca en eski kayıtlar (keys: ekleme sırası) `kalan` kalana dek silinir.
export async function kirp(c, enCok, kalan) {
  try { const ks = await c.keys(); if (ks.length > enCok) for (const k of ks.slice(0, ks.length - kalan)) await c.delete(k); } catch (e) { /* önbellek isteğe bağlı */ }
}
// döner: (url, signal) → Blob; sunucu hatasında Error.status yanıt kodudur
export function karoBellek({ ad, enCok, kalan, her }) {
  let acik = null, yeni = 0;
  const ac = () => (acik = acik || (typeof caches !== 'undefined' ? caches.open(ad).then((c) => { kirp(c, enCok, kalan); return c; }, () => null) : Promise.resolve(null)));
  return async (url, signal) => {
    const c = await ac();
    if (c) try { const v = await c.match(url); if (v) return await v.blob(); } catch (e) { /* önbellek isteğe bağlı */ }
    const r = await fetch(url, { mode: 'cors', credentials: 'omit', signal });
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
    if (c) { c.put(url, r.clone()).catch(() => {}); if (++yeni % her === 0) kirp(c, enCok, kalan); }
    return r.blob();
  };
}
