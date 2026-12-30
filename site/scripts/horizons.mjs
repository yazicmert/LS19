// JPL Horizons istemcisi ve ayrıştırıcısı (yollar.mjs kullanır; ağ dışarıdan verilir, Node'da sınanır).
// Horizons bozuk yanıtı iki biçimde verir: HTTP hatası (429, 500, 503; gövde JSON olabilir) ya da 200 ile $$SOE/$$EOE'siz metin (bakım, geçici hata).
// İkisi de hatadır ve yeniden denenir; ayrıştırılan her sayı sonlu olmalıdır. Eskiden işaretsiz metin sayı diye okunup null olarak yazılıyordu.
export const HZ = 'https://ssd.jpl.nasa.gov/api/horizons.api';
// istenen tabloyu değil, çağıranın yanıtlayabildiği bir durumu bildiren metinler (kapsama sınırı, tanımsız merkez): hata değil
const INFO = /No ephemeris for target|Cannot find central body/;
// sorgunun ayarı reddedildi: yeniden denemek değiştirmez, yalnız işin süresini doldurur
const REFUSED = /execution-control/;
export const hasTable = (text) => { const i = text.indexOf('$$SOE'); return i >= 0 && text.indexOf('$$EOE') > i; };

// table: false → tablo beklenmez (gövde listesi)
export function horizons({ fetch, headers = {}, wait = (ms) => new Promise((res) => setTimeout(res, ms)), tries = 3, timeout = 120_000 }) {
  return async function hz(params, { table = true } = {}) {
    const q = Object.entries({ format: 'json', ...params }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    for (let k = 1; ; k++) {
      try {
        const r = await fetch(`${HZ}?${q}`, { headers, signal: AbortSignal.timeout(timeout) });
        if (!r.ok) throw new Error(`Horizons HTTP ${r.status}`);
        const j = await r.json(), text = String(j.result || j.error || '');
        if (!text || (table && !hasTable(text) && !INFO.test(text))) throw new Error(`Horizons tablosuz yanıt: ${text.replace(/\*{3,}|\s+/g, ' ').trim().replace(/ {2,}/g, ' ').slice(-160) || 'boş'}`);
        return text;
      } catch (e) { if (k >= tries || REFUSED.test(e.message)) throw e; await wait(4000 * k); }
    }
  };
}
// $$SOE … $$EOE arasındaki CSV satırları; nums: sayı olması gereken sütunlar. Tablo yoksa, boşsa ya da bir sayı bozuksa hata
export function soeRows(text, nums) {
  if (!hasTable(text)) throw new Error('Horizons tablosu yok');
  const rows = text.slice(text.indexOf('$$SOE') + 5, text.indexOf('$$EOE')).trim().split('\n').filter((l) => l.trim()).map((l) => l.split(',').map((x) => x.trim()));
  if (!rows.length) throw new Error('Horizons tablosu boş');
  for (const c of rows) for (const n of nums) if (c[n] === undefined || c[n] === '' || !Number.isFinite(+c[n])) throw new Error(`Horizons satırında sayı yok (sütun ${n}): ${c.join(',').slice(0, 60)}`);
  return rows;
}
const msOf = (jd) => Math.round((+jd - 2440587.5) * 86400000);
// vektör tablosu (VEC_TABLE 1): [{ t (ms), x, y, z (km) }]
export const vecRows = (text) => soeRows(text, [0, 2, 3, 4]).map((c) => ({ t: msOf(c[0]), x: +c[2], y: +c[3], z: +c[4] }));
// yazılacak dosya öncekine göre veri yitiriyor mu: yiten her şeyin listesi (boşsa yazılabilir). Kaynağın bir günlük aksaması iyi veriyi ezmesin
export function losses(next, old) {
  const out = [];
  if (!old) return out;
  const n0 = Object.keys(old.scenes || {}).length, n1 = Object.keys(next.scenes).length; if (n1 < n0 - 2) out.push(`sahne ${n0} → ${n1}`);
  for (const [p, list] of Object.entries(old.moons || {})) for (const m of list) if (!(next.moons[p] || []).some((x) => x.slug === m.slug)) out.push(`uydu ${p}/${m.slug}`);
  for (const [p, b] of Object.entries(old.bodies || {})) {
    if (!next.scenes[p]) continue;
    const x = next.bodies[p]; if (!x) { out.push(`yönelim ${p}`); continue; }
    if (b.w && !x.w) out.push(`dönme açısı ${p}`);
    const say = (s) => (s || []).filter((q) => q.every(Number.isFinite)).length, s0 = say(b.sun), s1 = say(x.sun);      // bozuk (null) örnekler sayılmaz
    // yıllık 73 örneğin çoğu gerekli; yollara göre eklenen sık örneklerin sayısı yol kısalınca azalabilir
    if (s1 < 0.8 * Math.min(s0, 73)) out.push(`Güneş yönü ${p}: ${s0} → ${s1}`);
  }
  return out;
}
