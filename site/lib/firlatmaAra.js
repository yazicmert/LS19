// yaklaşan fırlatma araması (/api/launches): ad, roket, fırlatan, görev, program ve rampa; tür sözcüğünde ("launch", "fırlatma") sıradakiler
import { getUpcoming } from './launches.js';
import { netLabel } from './i18n.js';
import { ara } from './siteAra.js';
import { turOf } from './aramaTur.js';

const anahtar = (l) => [l.name, l.vehicle, l.provider, l.mission.name, l.pad.name, l.pad.location, ...l.programs].filter(Boolean);
export async function firlatmaBul(q, lang = 'en', n = 5, getir = getUpcoming) {
  if (!String(q || '').trim() || q.length > 40) return [];
  const up = await getir({ atBuild: false });
  const rows = turOf(q)?.g === 'lc' ? up.launches : ara(up.launches, q, anahtar);
  return rows.slice(0, n).map((l) => ({ id: l.id, n: l.name, d: netLabel(lang, l.net, l.precision) }));
}
