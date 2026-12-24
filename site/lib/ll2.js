// Launch Library 2'ye tek kapı. Yalnız doğrulanmış yanıt saklanır (30 dk): fetch'in kendi önbelleği 200 ile gelen yarım ya da JSON olmayan yanıtı da yarım saat
// tutar, o süre bütün fırlatma sayfaları hata verirdi. Başarısız yanıttan sonra kısa bir ara verilir (429'da 5 dk, ötekilerde 1 dk): her ziyaret
// dolmuş sınırı yeniden zorlamasın. Aynı adres için tek uçuş. Durum globalThis'te: Next bu dosyayı sayfa paketlerine ayrı ayrı kopyalar.
const REVALIDATE = 1800, TIMEOUT_MS = 10_000, UA = { 'User-Agent': 'lookstar19/0.1 (non-commercial space library)', Accept: 'application/json' };
const D = (globalThis[Symbol.for('ls19.ll2')] ||= { until: 0, err: '', inflight: new Map() });
export async function ll2Ask(url, { fetchImpl = fetch, now = Date.now } = {}) {
  if (now() < D.until) throw new Error(D.err);
  if (D.inflight.has(url)) return D.inflight.get(url);
  const p = (async () => {
    let ara = 60_000;
    try {
      const r = await fetchImpl(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (r.status === 404 && !/\/upcoming\//.test(url)) return { status: 404, body: null, date: null };    // böyle bir fırlatma yok: geçerli yanıt
      if (r.status === 429) ara = 300_000;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.json().catch(() => null);
      if (!body || !((Array.isArray(body.results) && body.results.length) || typeof body.id === 'string')) throw new Error('unexpected response shape');
      return { status: 200, body, date: r.headers.get('date') };
    } catch (e) { D.err = String((e && e.message) || e).slice(0, 80); D.until = now() + ara; throw e; } finally { D.inflight.delete(url); }
  })();
  D.inflight.set(url, p); return p;
}
// fetch gibi kullanılan sonuç (getUpcoming, getLaunch): { ok, status, headers, json }. Next dışında (Node sınaması) saklama yoktur
export async function ll2Fetch(url) {
  let x;
  if (!process.env.NEXT_RUNTIME) x = await ll2Ask(url);
  else { const { unstable_cache: sakla } = await import('next/cache'); x = await sakla(() => ll2Ask(url), ['ll2', url], { revalidate: REVALIDATE })(); }
  return { ok: x.status === 200, status: x.status, headers: { get: () => x.date }, json: async () => x.body };
}
