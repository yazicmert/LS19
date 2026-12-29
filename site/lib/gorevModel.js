// Görev sayfasındaki 3B model: kararın tek yeri (çizen components/missionSections.jsx, denetleyen test/test_teleskop.mjs). Yalnız sunucuda. Sırayla:
//   1) gezegen aracının modeli (lib/craft.js)   2) teleskobunki (lib/teleskopmodel.js)   3) yüklerden NASA modeli olan uydununki
//   4) göreve adını veren gözlemevinin kendi çizimimiz (lib/sattype.js); /sat sayfasındaki gibi "bizim çizimimiz" diye yazılır
// Hiçbiri yoksa null; bilinen teleskopta nedeni MODELSIZ'dadır ve sayfada yazar.
import CAT from '../data/satcat.json';
import { craftById, modelsOf } from './craft.js';
import { SATS } from './satellites.js';
import { catGcat, catTables } from './satcat.js';
import { satType } from './sattype.js';
import { telModel } from './teleskopmodel.js';

const SATIR = new Map(CAT.sats.map((r) => [r[0], r])), TABLO = catTables(CAT), sade = (s) => String(s || '').toLowerCase();
// GCAT'ın gökbilim uydusu saydığı ve göreve adını veren yük: paylaşımlı fırlatmadaki küçük uydu görevin modeli gibi gösterilmez
function cizim(m) {
  for (const p of m.p) {
    if (p.L !== 'c' || !(sade(m.n).includes(sade(p.n)) || sade(p.n).includes(sade(m.n)))) continue;
    const gcat = catGcat(CAT, TABLO, SATIR.get(p.k)), T = gcat && /\bAST\b/.test(gcat.category || '') ? satType({ id: p.k, name: p.n, gcat }) : null;
    if (T) return { T, name: p.n };
  }
  return null;
}
// { arac: [{ src, part, name, yaw }] } | { uydu: kayıt } | { cizim: { T, name } } | null
export function gorevModel(m) {
  const craft = m.cr ? craftById(m.cr) : null, arac = craft ? modelsOf(craft) : [];
  if (arac.length) return { arac: arac.map((x) => ({ ...x, name: craft.name })) };
  const tel = telModel(m.id); if (tel) return { arac: [tel] };
  const uydu = m.p.map((p) => (p.L === 's' ? SATS.find((o) => o.norad === p.k) : null)).find((o) => o && o.model); if (uydu) return { uydu };
  const c = cizim(m); return c ? { cizim: c } : null;
}
