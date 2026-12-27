// Fırlatma veritabanının (firlatma_db.mjs) yük aileleri ve arama sözcükleri.
// Aile: ad kökü -> en sık amaç, araştırma alanı, program, sınıf, sahip, ülke, sayı, ilk/son yıl (canlı fırlatmanın adından çıkarım için, js/payloadresolve.js)
import { nameStem } from '../web/js/payloads.js';
import { KALABALIK } from './firlatma_yuk.mjs';

const artir = (m, k) => { if (k) m.set(k, (m.get(k) || 0) + 1); };
const enSik = (m) => [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] || '';
const kokler = (o) => new Set([o.ad, ...(o.ad2 ? o.ad2.split(' · ') : []), o.pr].filter(Boolean).map(nameStem).filter(Boolean));

function aileyeEkle(fam, kok, o, y) {
  if (!fam.has(kok)) fam.set(kok, { n: 0, k: new Map(), d: new Map(), pr: new Map(), s: new Map(), o: new Map(), y0: y, y1: y });
  const f = fam.get(kok);
  f.n++; f.y0 = Math.min(f.y0, y); f.y1 = Math.max(f.y1, y);
  for (const alan of ['k', 'd', 'pr', 's']) artir(f[alan], o[alan]);
  if (o.o) artir(f.o, o.o[0] + '|' + o.o[2]);
}
function aileKaydi(f) {
  const [sahip, ulke] = enSik(f.o).split('|');
  return [enSik(f.k), enSik(f.d), enSik(f.pr), enSik(f.s), sahip || '', ulke || '', f.n, f.y0, f.y1];
}
// Yalnız 2010'dan beri yükü olan ya da en az 5 yüklü aileler (yaklaşan fırlatmalar için; dosya ~80 KB sıkıştırılmış)
export function yukAileleri(by, yearOf) {
  const fam = new Map();
  for (const [tg, list] of by) for (const o of list) for (const kok of kokler(o)) aileyeEkle(fam, kok, o, yearOf.get(tg));
  return Object.fromEntries([...fam].filter(([, f]) => f.y1 >= 2010 || f.n >= 5).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([kok, f]) => [kok, aileKaydi(f)]));
}

// aramada fırlatmanın kendi adında geçmeyen program, yük ve Vikipedi adları (PS-1 "Sputnik 1" diye de bulunur)
export function aramaSozcukleri(list, mis, pl) {
  const have = `${mis} ${pl}`.toLowerCase(), adlar = list.length <= KALABALIK ? list.flatMap((o) => [o.ad, o.we, o.wt]) : [];
  return [...new Set([...list.map((o) => o.pr), ...adlar])].filter((w) => w && !have.includes(w.toLowerCase())).join(' · ');
}
