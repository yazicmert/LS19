// /api/gp?group=active — CelesTrak GP (OMM JSON). CelesTrak kuralı: aynı grup 2 saatten sık indirilmez -> CDN ve örnek belleği 2 sa tutar.
// CelesTrak bulut IP'sini engellerse özel veri deposundaki (LS19-data) 2 saatlik kopyaya düşer (yalnız "active" grubu; _lib.js).
// /api/gp?catnr=5 — tek uydu (NORAD): etkin listede olmayan, görevi bitmiş ama yörüngedeki yükler (Fırlatmalar > yükler > 3B'de izle).
// CelesTrak kaydı yoksa (atmosfere girmiş ya da izlenmiyor) 404.
// &fmt=col: liste sütunlu biçimde ({ n, cols }, _ortak.js ommColumns; ~%30 küçük). Varsayılan OMM dizisi kalır (dağıtım sırasında açık eski sekmeler bozulmasın).
import { sorgu, sun, fail, celestrakGetir, celestrakOrMirror, celestrakGroupUrl, celestrakCatnrUrl, gpGecerli, ommColumns, NORAD_OK, GP_GROUPS, PERIODS } from './_lib.js';
const HATA = 'CelesTrak verisi alınamadı: ', secenek = { ttl: PERIODS.gp, swr: 6 * PERIODS.gp, hata: HATA };
export async function GET(req) {
  const g = sorgu(req, ['group', 'fmt', 'catnr'], 'gp'); if (g.yanit) return g.yanit;
  if (g.q.has('catnr')) return one(g.q.get('catnr'));
  const group = g.q.get('group') || 'active', col = g.q.get('fmt') === 'col';
  if (!GP_GROUPS.has(group)) return fail('bilinmeyen grup', 400);
  if (g.q.has('fmt') && !col) return fail('bilinmeyen biçim', 400);
  return sun(`gp:${group}:${col ? 'col' : 'omm'}`, { ...secenek, loader: async () => {
    const r = group === 'active' ? await celestrakOrMirror(celestrakGroupUrl(group), 'gp_active.json') : { txt: await celestrakGetir(celestrakGroupUrl(group), { timeoutMs: 40000 }), kaynak: 'CelesTrak', yas: 0 };
    if (!gpGecerli(r.txt)) throw new Error('beklenmeyen yanıt');                                         // "GP data has not updated…" düz metni JSON diye saklanmasın
    return { body: col ? JSON.stringify(ommColumns(JSON.parse(r.txt))) : r.txt, headers: { 'X-LS19-Kaynak': encodeURIComponent(r.kaynak), 'X-LS19-Yas': String(r.yas) } };
  } });
}
async function one(s) {
  if (!NORAD_OK(s)) return fail('geçersiz NORAD numarası', 400);
  const n = +s;
  return sun('gp:catnr:' + n, { ...secenek, loader: async () => {
    const txt = await celestrakGetir(celestrakCatnrUrl(n), { timeoutMs: 20000 });
    if (gpGecerli(txt) && JSON.parse(txt).some((o) => +o.NORAD_CAT_ID === n)) return { body: txt, headers: { 'X-LS19-Kaynak': 'CelesTrak', 'X-LS19-Yas': '0' } };
    if (/^\s*</.test(txt)) throw new Error('beklenmeyen yanıt');                                         // bakım sayfası "kayıt yok" sayılmasın
    return { body: { hata: 'güncel yörünge verisi yok' }, status: 404 };                                 // "No GP data found" düz metni
  } });
}
