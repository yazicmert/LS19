// Laboratuvar › Lagrange noktaları sınaması (Node): lagrange.js saf hesabı analitik sonuçlarla ve yayımlanmış değerlerle karşılaştırılır,
// arayüz sözleşmesi (deney kaydı, sayfa, bağlantı anahtarları) denetlenir. Tarayıcı akışı: tools/lab_deneme.mjs
import fs from 'fs';
import * as G from '../js/lagrange.js';
import * as C from '../js/cr3bp.js';
import { LINK_KEYS } from '../js/labtext.js';
import { AY_LINK_KEYS } from '../js/aytext.js';
import { EXPERIMENTS } from '../js/labui.js';
import { appSrc } from './appsrc.js';

let ok = true;
const check = (c, m, info = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + m + (info ? ' — ' + info : '')); ok = ok && !!c; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const EM = G.SYSTEMS.em, SE = G.SYSTEMS.se;

console.log('beş nokta');
for (const S of [EM, SE, G.systemOf('ozel', 0.2)]) {
  const P = G.points(S.mu), g = Math.max(...P.map((p) => Math.hypot(...G.gradOmega(p.x, p.y, 0, S.mu))));
  check(g < 1e-12, `${S.name} (μ = ${S.mu.toPrecision(4)}): beş noktada da potansiyelin eğimi sıfır`, g.toExponential(1));
}
const P = G.points(EM.mu);
check(near(P[3].x, 0.5 - EM.mu, 1e-15) && near(P[3].y, Math.sqrt(3) / 2, 1e-15) && near(P[4].y, -Math.sqrt(3) / 2, 1e-15), 'L4/L5 eşkenar üçgen köşelerinde: (½ − μ, ±√3/2)');
check(near(P[0].x, C.xL(1), 1e-12) && near(P[1].x, C.xL(2), 1e-12), 'L1/L2 halo kodunun (cr3bp.js › xL) değeriyle aynı');
check(near(P[3].C, 3 - EM.mu * (1 - EM.mu), 1e-14) && P[0].C > P[1].C && P[1].C > P[2].C && P[2].C > P[3].C, 'Jacobi: C_L4 = 3 − μ(1−μ) ve C1 > C2 > C3 > C4');
// yayımlanmış Dünya–Ay CR3BP değerleri (Szebehely 1967; Koon, Lo, Marsden, Ross 2011): C1 3,18834, C2 3,17216, C3 3,01215, C4 2,98800
check([3.18834, 3.17216, 3.01215, 2.988].every((c, k) => near(P[k].C, c, 6e-6)), 'Dünya–Ay Jacobi sabitleri yayımlanmış değerlerle (5 basamak)', P.slice(0, 4).map((p) => p.C.toFixed(5)).join(' / '));
const I = P.map((p) => G.pointInfo(p, EM));
check(near(I[0].d2Km, 58000, 400) && near(I[1].d2Km, 64500, 400), 'Dünya–Ay L1 Ay\'dan ≈ 58.000 km, L2 ≈ 64.500 km', `${Math.round(I[0].d2Km)} / ${Math.round(I[1].d2Km)} km`);
const Ise = G.points(SE.mu).map((p) => G.pointInfo(p, SE));
check(near(Ise[1].d2Km, 1.5e6, 2e4), 'Güneş–Dünya L2 Dünya\'dan ≈ 1,5 milyon km (JWST)', `${Math.round(Ise[1].d2Km)} km`);
for (const mu of [1e-4, 1e-6, 1e-8]) {
  const Q = G.points(mu), h = Math.cbrt(mu / 3), g1 = 1 - mu - Q[0].x, g2 = Q[1].x - (1 - mu);
  check(Math.abs(g1 / h - 1) < 3 * h && Math.abs(g2 / h - 1) < 3 * h, `μ = ${mu}: L1/L2'nin küçük cisme uzaklığı Hill yarıçapına (μ/3)^(1/3) yaklaşır`, `${(g1 / h).toFixed(5)} / ${(g2 / h).toFixed(5)}`);
}

console.log('kararlılık');
check(P.slice(0, 3).every((p) => !p.lin.stable) && P.slice(3).every((p) => p.lin.stable), 'Dünya–Ay: L1, L2, L3 kararsız (eyer); L4, L5 kararlı (μ < Routh sınırı)');
check(near(G.MU_ROUTH, 0.0385209, 1e-7), 'Routh sınırı μ_R = (1 − √(23/27))/2 = 0,03852');
for (const [mu, st] of [[G.MU_ROUTH * 0.98, true], [G.MU_ROUTH * 1.02, false]]) check(G.points(mu)[3].lin.stable === st, `μ = ${mu.toFixed(5)}: L4 ${st ? 'kararlı' : 'kararsız'} (27·μ(1−μ) ${st ? '<' : '>'} 1)`);
check(near(I[0].efoldDays, 1.48, 0.01) && near(Ise[1].efoldDays, 23.4, 0.3), 'e-katlanma süresi: Dünya–Ay L1 1,48 gün, Güneş–Dünya L2 23,4 gün (kaynaklarda ~23 gün)', `${I[0].efoldDays.toFixed(3)} / ${Ise[1].efoldDays.toFixed(2)} gün`);

console.log('deney (tam tümleme)');
let r = G.runFrom(EM, 'L1', { dr: [10, 0, 0], days: 30 });
check(r.outcome === 'leave' && r.growthMeas && Math.abs(r.growthMeas / r.growthLin - 1) < 0.03, 'L1\'e 10 km hatayla bırakılan araç ayrılır; ölçülen büyüme hızı doğrusal kuramla %3 içinde', `${r.growthMeas.toFixed(4)} / ${r.growthLin.toFixed(4)} 1/gün, ayrılış ${r.tLeave.toFixed(1)} gün`);
check(r.dC < 1e-9, 'Jacobi sabiti tümleme boyunca korunur', r.dC.toExponential(1));
r = G.runFrom(SE, 'L2', { dr: [100, 0, 0], days: 730 });
check(r.outcome === 'leave' && Math.abs(r.growthMeas / r.growthLin - 1) < 0.03, 'Güneş–Dünya L2: 100 km hata ~7 ayda noktayı terk ettirir', `${r.tLeave.toFixed(0)} gün`);
r = G.runFrom(EM, 'L4', { dr: [100, 0, 0], days: 365 });
check(r.outcome === 'stay' && r.maxKm < 5000 && r.dC < 1e-9, 'L4\'e 100 km hatayla bırakılan araç bir yıl çevresinde salınır (Truva noktası)', `en çok ${Math.round(r.maxKm)} km`);
r = G.runFrom(G.systemOf('ozel', 0.05), 'L4', { dr: [100, 0, 0], days: 365 });
check(r.outcome !== 'stay', 'μ = 0,05 (Routh sınırının üstü): aynı L4 deneyinde araç noktadan ayrılır', r.outcome);
for (const [dv, son, ad] of [[[100, 0, 0], 'hit2', 'L1\'den Ay\'a doğru +100 m/s: Ay\'a çarpar'], [[1000, 0, 0], 'escape', 'L1\'den +1.000 m/s: sistemden kaçar']]) {
  r = G.runFrom(EM, 'L1', { dv, days: 60 });
  check(r.outcome === son && r.tEnd < 60 && r.t.length === r.d.length && r.pts.length === r.t.length, `${ad}; tümleme orada durur, örnekler tutarlı`, `${r.outcome}, ${r.tEnd.toFixed(1)} gün`);
}
// kararsız kipin payı: bağımsız başvuru. 40 basamaklı 6×6 özdeğer ayrışımı (mpmath; uygulamanın kapalı formülünden ayrı): x yönünde birim hatanın büyüyen konum bileşeni
{
  const bek = [['em', 0, 0, 0, 0.6561177142], ['em', 0, 1, 0, 0.1108568189], ['em', 0, 0, 1, 0.1703179849], ['em', 0, 1, 1, 0.07836792928], ['em', 1, 0, 0, 0.788837248], ['em', 1, 1, 0, 0.1475424401], ['em', 1, 0, 1, 0.2307109086], ['em', 1, 1, 1, 0.1454037659], ['em', 2, 0, 0, 16.25116489], ['em', 2, 1, 0, 0.4832773676], ['em', 2, 0, 1, 0.9567413572], ['em', 2, 1, 1, 8.040492095], ['se', 0, 0, 0, 0.7095342168], ['se', 0, 1, 0, 0.1272792415], ['se', 0, 0, 1, 0.1969939906], ['se', 0, 1, 1, 0.1053077897], ['se', 1, 0, 0, 0.7178084355], ['se', 1, 1, 0, 0.1295911848], ['se', 1, 0, 1, 0.2007943462], ['se', 1, 1, 1, 0.1094858419], ['se', 2, 0, 0, 1061.905325], ['se', 2, 1, 0, 0.4999955661], ['se', 2, 0, 1, 0.9999884719], ['se', 2, 1, 1, 530.95125]];
  const kotu = bek.filter(([s, k, dir, dv, x]) => { const S = G.SYSTEMS[s], q = G.points(S.mu)[k], e = [0, 0, 0]; e[dir] = 1; const y = dv ? G.unstableShare(q, S.mu, [0, 0, 0], e) : G.unstableShare(q, S.mu, e); return !(Math.abs(y / x - 1) < 1e-6); });
  check(!kotu.length && G.unstableShare(P[0], EM.mu, [0, 0, 1]) === 0 && G.unstableShare(P[3], EM.mu, [1, 0, 0]) === null, `kararsız kipin payı sayısal özvektörlerle aynı (${bek.length} durum); z hatası bu kipi uyarmaz; kararlı noktada pay yok`, JSON.stringify(kotu));
  const say = [['L1', 30], ['L2', 30], ['L3', 180]].map(([id, days]) => { const q = G.runFrom(EM, id, { dr: [10, 0, 0], days }); return [id, q.tLin, q.tLeave]; });
  check(say.every(([, a, b]) => Math.abs(a / b - 1) < 0.03), 'doğrusal kuramın çıkış süresi tümlemeyle %3 içinde: L1, L2 ve hatanın 16 katının büyüdüğü L3', say.map(([id, a, b]) => `${id} ${a.toFixed(1)}/${b.toFixed(1)}`).join(', '));
}
// bağımsız başvuru: 30. dereceden Taylor serisi, 128 bit kayan nokta (yerel hata 10⁻²⁶)
for (const [s, id, o, son, gun, tol] of [
  ['em', 'L1', { dr: [10, 0, 0], days: 60 }, 'leave', 12.21736, 0.002],
  ['em', 'L2', { dv: [0, 1, 0], days: 60 }, 'escape', 35.14855, 0.002],
  ['em', 'L3', { dr: [10, 0, 0], days: 365 }, 'escape', 257.2459, 0.002],
  ['se', 'L2', { dr: [10, 0, 0], days: 365 }, 'leave', 273.9856, 0.002],
  ['em', 'L1', { dv: [100, 0, 0], days: 60 }, 'hit2', 35.97751, 0.002],
  ['em', 'L1', { dv: [1000, 0, 0], days: 60 }, 'escape', 8.350079, 0.002],
  ['em', 'L4', { dv: [100, 0, 0], days: 60 }, 'leave', 3.729374, 0.002]]) {
  const q = G.runFrom(G.SYSTEMS[s], id, o), g = son === 'leave' ? q.tLeave : q.tEnd;
  check(q.outcome === son && Math.abs(g - gun) < tol, `${s} ${id} ${JSON.stringify(o)}: ${son} anı 128 bitlik tümlemeyle aynı`, `${g.toFixed(4)} / ${gun.toFixed(4)} gün`);
}
{
  const yargi = (S, id, o) => { const q = G.runFrom(S, id, o); return [q, G.verdict(q, S)]; };
  let [q, w] = yargi(EM, 'L3', { dr: [10, 0, 0], days: 60 });
  check(q.outcome === 'stay' && w.kind === 'info' && /henüz ayrılmadı/.test(w.title) && /kararsızdır/.test(w.detail), 'L3, 60 gün: sınırın içinde ama kararsız → "kalır" denmez', w.title);
  [q, w] = yargi(EM, 'L4', { dr: [10000, 0, 0], days: 60 });
  check(q.outcome === 'leave' && /kararlıdır/.test(w.detail) && !/kararsız/.test(w.detail), 'L4, 10.000 km hata: ayrılır, ama nokta için kararsız denmez');
  [q, w] = yargi(EM, 'L1', { dr: [58000, 0, 0], days: 30 });
  check(q.outcome === 'in2' && q.t.length === 1 && w.kind === 'info', 'L1\'den Ay\'a 58.000 km: araç Ay\'ın içinde başlar, tümlenmez');
  check(yargi(EM, 'L1', { dr: [1e6, 0, 0], days: 30 })[0].outcome === 'out' && yargi(EM, 'L1', { dr: [0, 40000, 0], days: 5 })[0].tLeave === 0, 'sistemin dışında ve yakının dışında başlayan araç ayrı söylenir');
  check(G.runFrom(EM, 'L4', { dv: [10, 0, 0], days: 60 }).growthMeas === null, 'yalnız hız hatasında ölçülen oran uydurulmaz');
  check(G.runFrom(EM, 'L1', { dr: [10, 0, 0], days: 3650 }).t.length > 5000, 'uzun denemede yol sık örneklenir');
}
{
  const yargi = (S, id, o) => { const r = G.runFrom(S, id, o); return [r, G.verdict(r, S)]; };
  const [q, w] = yargi(EM, 'L4', { dr: [10, 0, 0], days: 60 }), [q2, w2] = yargi(EM, 'L4', { dr: [10, 0, 0], days: 120 }), [q3, w3] = yargi(SE, 'L4', { dv: [0, 1, 0], days: 3650 });
  check(q.outcome === 'stay' && w.kind === 'info' && /en uzun salınım 92 gün/.test(w.detail) && w2.kind === 'good', 'L4: bir salınım (91,6 gün) tamamlanmadan "kalır" denmez', w.title + ' / ' + w2.title);
  check(q3.outcome === 'stay' && w3.kind === 'info' && G.runFrom(SE, 'L4', { dv: [0, 1, 0], days: 7000 }).tLeave < 7000, 'Güneş–Dünya L4, 1 m/s, 10 yıl: hüküm açık bırakılır (sınır 16. yılda aşılır)', w3.title);
  check(/Güneş'in çekimi bu modelde yok/.test(G.gunesNotu(q2, EM)) && !G.gunesNotu(q3, SE) && !G.gunesNotu(G.runFrom(EM, 'L1', { dr: [10, 0, 0], days: 30 }), EM), 'Güneş uyarısı yalnız Dünya–Ay L4/L5 hükmünde');
}
const v = G.verdict(G.runFrom(EM, 'L2', { dr: [10, 0, 0], days: 30 }), EM);
check(v.kind === 'bad' && /L2 noktasında kalmaz/.test(v.title) && /uzaklaştı/.test(v.detail), 'yargı kartı: kararsız noktada "kalmaz"');

console.log('halo yörüngeleri');
for (const sp of [{ L: 1, Az: G.HALO_AZ[1][0] }, { L: 1, Az: G.HALO_AZ[1][1] }, { L: 2, Az: G.HALO_AZ[2][0] }, { L: 2, Az: G.HALO_AZ[2][1] }]) {
  const h = G.haloOf(sp);
  check(Math.abs(h.Az - sp.Az) < 5 && h.closeKm < 0.01 && h.stability > 1, `L${sp.L} halo Az = ${sp.Az} km (aralığın ucu): yakınsar, bir periyot sonra kapanır`, `${h.periodDays.toFixed(2)} gün, kapanma ${h.closeKm.toExponential(1)} km, ν ${h.stability.toFixed(0)}`);
}
{
  const bad = []; let n = 0;
  for (const L of [1, 2]) for (let Az = G.HALO_AZ[L][0]; Az <= G.HALO_AZ[L][1]; Az += 1000) { n++; try { const h = G.haloOf({ L, Az }); if (Math.abs(h.Az - Az) > 5 || h.closeKm > 0.01) bad.push(`L${L} ${Az}`); } catch (e) { bad.push(`L${L} ${Az}: ${e.message}`); } }
  check(!bad.length, `arayüzdeki kaydırıcının her değeri (1.000 km adım, ${n} üye) yakınsar ve kapanır`, bad.join(', '));
}
const nr = G.haloOf({ nrho: true });
check(near(nr.rpKm, 3228.13, 0.1) && near(nr.raKm, 71234.9, 0.5), 'NRHO perilünü ve apolünü bağımsız tümleyiciyle (DOP853, 20.000 örnek) aynı: 3.228,1 / 71.234,9 km (yayımlanan 9:2 perilünü ≈ 3.233 km)', `${nr.rpKm.toFixed(2)} / ${nr.raKm.toFixed(1)}`);
check(near(nr.periodDays, C.SYNODIC_DAYS / 4.5, 1e-6) && nr.rpKm < 4000 && nr.stability < 3 && nr.preset === 'NRHO', 'NRHO 9:2: periyot kameri ayın 2/9\'u (6,56 gün), Ay\'a ~3.300 km, neredeyse kararlı', `${nr.periodDays.toFixed(3)} gün, ${Math.round(nr.rpKm)} km, ν ${nr.stability.toFixed(2)}`);
check(G.haloOf({ L: 2, Az: 13000 }).preset === 'L2' && G.haloOf({ L: 1, Az: 10000 }).preset === 'L1' && G.haloOf({ L: 2, Az: 99999 }).Az <= G.HALO_AZ[2][1] + 5, 'Ay görevi profilleriyle eşleşen üyeler tanınır; aralık dışı genlik kırpılır');

console.log('bağlantı ve sözleşme');
check(G.LG_LINK_KEYS.every((k) => !LINK_KEYS.includes(k) && !AY_LINK_KEYS.includes(k)), 'bağlantı anahtarları saptırma ve Ay görevi anahtarlarıyla çakışmaz');
const st = { sys: 'ozel', mu: 0.03, point: 'L4', drKm: 100, dvMps: 0.5, dir: 'y', days: 365, Cj: 3.0123456, haloL: '2', haloAz: 20000 };
const back = G.lgStateFromLink(new URLSearchParams(G.lgLinkFromState(st)));
check(back.sys === 'ozel' && back.mu === 0.03 && back.point === 'L4' && back.drKm === 100 && back.dvMps === 0.5 && back.dir === 'y' && back.days === 365 && back.Cj === st.Cj && back.haloL === '2' && back.haloAz === 20000, 'bağlantı → durum gidiş-dönüş');
{
  // Güneş–Dünya: C(L1) − C(L2) ≈ 4·10⁻⁶; bağlantıyı açan kapıların aynı durumunu görmeli (varsayılan C, C(L2), C(L3) düğmeleri)
  const P = G.points(G.systemOf('se').mu), durum = (c) => JSON.stringify(G.gates(c, P)), git = (Cj) => G.lgStateFromLink(new URLSearchParams(G.lgLinkFromState({ ...st, sys: 'se', Cj }))).Cj;
  check([0.5 * (P[0].C + P[1].C), P[0].C, P[1].C, P[2].C].every((c) => durum(git(c)) === durum(c)), 'Güneş–Dünya: paylaşılan enerji kapıların durumunu değiştirmez');
  check(G.lgStateFromLink(new URLSearchParams({ sistem: 'se', enerji: '3.00089' })).Cj === 3.00089, 'eski (5 haneli) bağlantılar okunur');
}
check([['0,5', 0.5], ['0.5', 0.5], ['1.234,5', 1234.5], ['1,234.5', 1234.5], ['12', 12], ['a', null], ['', null], ['-1', null], ['1,2,3', null]].every(([s, x]) => G.lgAlan('drKm', s) === x), 'sayı alanı ondalık virgülü ve noktayı okur');
check(G.lgAlan('drKm', '1.000', ',') === 1000 && G.lgAlan('drKm', '1,000', '.') === 1000 && G.lgAlan('drKm', '1.5', ',') === 1.5 && G.lgAlan('drKm', '1,5', '.') === 1.5 && G.lgStateFromLink(new URLSearchParams({ sapma: '1.125' })).drKm === 1.125, 'yazılan "1.000" (Türkçe) ve "1,000" (İngilizce) bindir; bağlantıdaki "1.125" ondalıktır');
check(G.fmtKm(10) === '10 km' && G.fmtKm(12.34) === '12,3 km' && G.fmtKm(999999.9) === '1,00 milyon km' && G.fmtKm(0.04) === '40 m' && G.muText(3.0404e-6) === '3,04·10⁻⁶' && G.kaymaText(0) === '< 10⁻¹⁵' && G.kaymaText(5.12e-12) === '5,1·10⁻¹²', 'uzaklık, kütle oranı ve kayma yazımı', [G.fmtKm(12.34), G.muText(3.0404e-6), G.kaymaText(5.12e-12)].join(' '));
check(G.lgStateFromLink(new URLSearchParams({ genlik: '12345' })).haloAz === 12000 && G.lgStateFromLink(new URLSearchParams({ genlik: '999999' })).haloAz === 34000, 'bağlantıdaki genlik kaydırıcının adımına ve aralığına oturur');
check(G.cDigits(G.points(SE.mu)) === 6 && G.cDigits(P) === 4 && (() => { const q = G.points(1e-7), d = G.cDigits(q); return q[0].C.toFixed(d) !== q[1].C.toFixed(d); })(), 'Jacobi sabitleri C(L1) ile C(L2) ayrılacak kadar basamakla yazılır (μ = 10⁻⁷\'de de)');
console.log('noktada kalma (düzenli düzeltme)');
{
  const kos = (S, id, dr, dv, araGun, days, o) => G.runKept(S, id, { dr: [dr, 0, 0], dv: [dv, 0, 0], araGun, days, ...o }), oran = (r) => r.dvYil / r.dvKuram;
  const a = kos(SE, 'L2', 1, 1e-3, 21, 36500), b = kos(EM, 'L1', 1, 1e-2, 1.5, 3650), c = kos(EM, 'L2', 1, 1e-2, 1.5, 3650);
  check([a, b, c].every((r) => r.outcome === 'kept' && near(oran(r), 1, 0.05)), 'tümlemedeki yıllık Δv kapalı biçimli kuramla %5 içinde (Güneş–Dünya L2, Dünya–Ay L1 ve L2)', [a, b, c].map((r) => `${r.dvYil.toFixed(3)}/${r.dvKuram.toFixed(3)}`).join(', '));
  check(near(kos(SE, 'L2', 10, 1e-2, 21, 36500).dvYil / a.dvYil, 10, 0.1), '10 kat ölçüm hatası 10 kat Δv ister');
  check(kos(EM, 'L1', 1, 1e-2, 10, 730).outcome === 'lost' && kos(EM, 'L1', 1, 1e-2, 10, 730).dvYil === null, 'Dünya–Ay L1: 10 günde bir düzeltme yetmez, araç ayrılır');
  const p = G.points(SE.mu)[1], ef = SE.T_s / 86400 / p.lin.growth, dv = (k) => G.tutKuram(p, SE, 1, 1e-3, k * ef);
  check(dv(G.TUT_ORAN) < dv(G.TUT_ORAN - 0.05) && dv(G.TUT_ORAN) < dv(G.TUT_ORAN + 0.05), 'TUT_ORAN: Δv burada en az', `${(G.TUT_ORAN * ef).toFixed(1)} gün, ${dv(G.TUT_ORAN).toFixed(3)} m/s/yıl`);
  check(JSON.stringify(kos(EM, 'L1', 1, 1e-2, 2, 200)) === JSON.stringify(kos(EM, 'L1', 1, 1e-2, 2, 200)) && kos(EM, 'L1', 1, 1e-2, 2, 200, { tohum: 2 }).dvYil !== kos(EM, 'L1', 1, 1e-2, 2, 200).dvYil, 'aynı tohum aynı sonuç');
  check([EM, SE].map((S) => G.points(S.mu).filter((q) => G.tutulur(q, S)).map((q) => q.id).join()).join(' ') === 'L1,L2,L3 L1,L2', 'Dünya–Ay L1–L3, Güneş–Dünya L1 ve L2 (L3 onlarca yılda ayrılır)');
  const q = G.lgStateFromLink(new URLSearchParams(G.lgLinkFromState({ ...st, tut: true, araGun: 2.5 })));
  check(q.tut === true && q.araGun === 2.5 && !('duzeltme' in G.lgLinkFromState({ ...st, tut: false, araGun: 2.5 })) && G.lgStateFromLink(new URLSearchParams({ duzeltme: '0.01' })).araGun === 0.5, 'bağlantı düzeltme aralığını taşır, sınırlar');
}
const bad = G.lgStateFromLink(new URLSearchParams({ sistem: 'mars', nokta: 'L7', sapma: '-1', yonu: 'w', sure: '0', kutle: '9' }));
check(!bad.sys && !bad.point && bad.drKm == null && !bad.dir && bad.days == null && bad.mu === G.MU_MAX && G.lgStateFromLink(new URLSearchParams({ hedef: '1' })) === null, 'bozuk değerler atılır, μ sınırlanır; anahtar yoksa durum yok');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), app = appSrc();
check(EXPERIMENTS.lagrange && EXPERIMENTS.lagrange.engine === 'sky' && /id="lab-lagrange"/.test(html) && /data-exp="lagrange"/.test(html), 'deney kaydı, ağaç düğmesi ve sayfa');
check(/LG_LINK_KEYS/.test(app) && /exp !== 'lagrange'/.test(app), 'app.js: Lagrange anahtarları yalnız o deneyde adreste kalır');
console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
