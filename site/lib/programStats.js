// görev programlarının istatistikleri (lib/programs.js kuralları × lib/gorevler.js görevleri). Yalnız sunucuda: sayfalar kullanır.
// Her görev en çok bir programa girer; hesap modül yüklenirken bir kez yapılır.
import { MISSIONS } from './gorevler.js';
import { PROGRAMS, GROUPS, programOf } from './programs.js';

const BY = new Map(PROGRAMS.map((p) => [p.slug, []])), OF = new Map();
let launched = 0;
// kalkmamış fırlatma (nl) programına bağlanır ama fırlatmalarında sayılmaz
for (const m of MISSIONS) { const p = programOf(m); if (p) { OF.set(m.id, p); if (!m.nl) { BY.get(p.slug).push(m); launched++; } } }
// görevin programı (yoksa null) ve programın görevleri (tarih sıralı)
export const programOfMission = (m) => OF.get(m.id) || null;
export const programMissions = (slug) => BY.get(slug) || [];
export const PROGRAMMED = launched;
export function programStats(p) {
  const l = BY.get(p.slug) || [], ok = l.filter((m) => m.ok === 'S').length, fail = l.filter((m) => m.ok === 'F').length, y0 = +l[0].d.slice(0, 4), y1 = +l.at(-1).d.slice(0, 4);
  const yr = new Map(); for (const m of l) { const y = +m.d.slice(0, 4), v = yr.get(y) || [0, 0]; v[0]++; if (m.ok === 'F') v[1]++; yr.set(y, v); }
  const years = []; for (let y = y0; y <= y1; y++) { const v = yr.get(y) || [0, 0]; years.push({ y, n: v[0], f: v[1] }); }
  const peak = years.reduce((a, b) => (b.n > a.n ? b : a), years[0]);
  const rk = new Map(); for (const m of l) if (m.lv) { const v = rk.get(m.lv) || { lv: m.lv, lvs: m.lvs || null, n: 0 }; v.n++; rk.set(m.lv, v); }
  const rockets = [...rk.values()].sort((a, b) => b.n - a.n || (a.lv < b.lv ? -1 : 1)).slice(0, 3);
  // oran: tek başarısızlık da %100 görünmesin (en çok %99)
  return { n: l.length, ok, fail, part: l.length - ok - fail, rate: l.length ? (ok === l.length ? 100 : Math.min(99, Math.round((100 * ok) / l.length))) : 0, first: l[0], last: l.at(-1), y0, y1, years, peak, rockets };
}
// dizin sayfası: gruplara göre (ilk fırlatma yılına göre sıralı) programlar ve özetleri
export function programGroups() {
  return GROUPS.map((g) => ({ g, items: PROGRAMS.filter((p) => p.group === g).map((p) => ({ p, s: programStats(p) })).sort((a, b) => a.s.y0 - b.s.y0 || (a.p.slug < b.p.slug ? -1 : 1)) }));
}
