// Fırlatma fazlaması: park düzleminin rampadan geçtiği anlar (fırsatlar) ve tasarımı fırlatma anına oturtan yineleme (görev tasarımı, design.js).
import * as E from './engine.js';
import { ns, ew } from './i18n.js';
import { azInRange } from './pads.js';
import { ascentTime, D2R } from './designcontext.js';
import { designAt, tliStart } from './designtli.js';
import { raiseChainFor } from './designraise.js';
import { fmt } from './format.js';

const { add, sub, scale, dot, cross, norm, unit, mtv } = E, TAU = 2 * Math.PI;
const ASCENT_ARC = 16.0 * Math.PI / 180;         // yörüngeye giriş noktasının rampadan uzaklığı

// ---------------------------------------------------------------- rampa ve park düzlemi
const siteText = (s) => `${s.name} (${Math.abs(s.lat).toFixed(4)}°${ns(s.lat)}, ${Math.abs(s.lon).toFixed(4)}°${ew(s.lon)})`;
export const padName = (site) => site.short || site.name;
// fırlatma rampasının ICRF birim vektörü (küresel Dünya; jeodezik/jeosentrik enlem farkı ~0,2° — azimut ve faz için ihmal edilir)
function siteIcrfOf(site, t) {
  const la = site.lat * D2R, lo = site.lon * D2R, x = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  return mtv(E.earthIcrfToItrf(t), x);
}
const rotz = (a, v) => [Math.cos(a) * v[0] - Math.sin(a) * v[1], Math.sin(a) * v[0] + Math.cos(a) * v[1], v[2]];
// st: ilk manevranın (TLI ya da ilk yükseltme yakışı) başlangıç durumu -> normal(t): düzlem normali (J2 düğüm kayması), n: açısal hız, period
function parkPlane(st, R) {
  const h0 = unit(cross(st.r, st.v)), n = Math.sqrt(E.MU_E / R ** 3), inc = Math.acos(dot(h0, E.precession(st.t)[2]));
  const dOm = -1.5 * n * E.J2_E * (E.R_E / R) ** 2 * Math.cos(inc);
  return { n, period: TAU / n, normal: (t) => rotz(dOm * (t - st.t), h0) };
}
// f'nin [t0, t1] içinde 30 s adımla bulunan sıfır geçişleri
function zeroCrossings(f, t0, t1) {
  const out = [];
  let f0 = f(t0);
  for (let t = t0 + 30; t < t1; t += 30) {
    const f1 = f(t);
    if (f0 * f1 < 0) {
      let a = t - 30, b = t;
      for (let k = 0; k < 40; k++) { const m = 0.5 * (a + b); if (f(a) * f(m) <= 0) b = m; else a = m; }
      out.push(0.5 * (a + b));
    }
    f0 = f1;
  }
  return out;
}

// ---------------------------------------------------------------- fırlatma fırsatları
// tc'de fırlatma: giriş anı, girişten ilk manevraya süzülme, azimut ve tasarımın kayması gereken süre (delta, s)
function opportunity(K, plane, st, tc) {
  const tIns = tc + ascentTime(K.ROCKET), h = plane.normal(tIns), k = siteIcrfOf(K.site, tc);
  const onPlane = (v) => unit(sub(v, scale(h, dot(v, h)))), kp = onPlane(k), tp = onPlane(unit(st.r));
  const ins = add(scale(kp, Math.cos(ASCENT_ARC)), scale(cross(h, kp), Math.sin(ASCENT_ARC)));
  const ang = ((Math.atan2(dot(cross(ins, tp), h), dot(ins, tp)) % TAU) + TAU) % TAU;
  let coast = ang / plane.n;
  while (coast < (K.PARK_REVS - 0.5) * plane.period) coast += plane.period;
  const east = unit(cross([0, 0, 1], k)), north = cross(k, east), d = cross(h, k);
  return { t_launch: tc, t_ins: tIns, coast, delta: tIns + coast - st.t, az: Math.atan2(dot(d, east), dot(d, north)) * 180 / Math.PI };
}
// chain: yükseltme zinciri; yoksa ilk manevra TLI'dır ve park yörüngesi daireseldir
function opportunities(K, sol, chain) {
  const st = chain ? chain.S1 : tliStart(K, sol), plane = parkPlane(st, chain ? norm(st.r) : K.R_PARK);
  const span = (K.PARK_REVS + 1) * plane.period + 30 * 3600;
  const tcs = zeroCrossings((t) => dot(siteIcrfOf(K.site, t), plane.normal(t)), st.t - span, st.t + 30 * 3600);
  return tcs.map((tc) => opportunity(K, plane, st, tc)).filter((o) => !K.site.az || azInRange(o.az, K.site.az));              // menzil güvenliği: izinli azimut dışındaki fırsatlar atılır
}

// ---------------------------------------------------------------- fazlama yinelemesi
// Tasarım ↔ en yakın fırlatma anı; bir fırsatın varışı çözümsüzse sıradaki fırsata (öteki azimut ya da ertesi gün) geçilir
const PHASE_ITERS = 20, PHASE_TOL = 120, NEXT_OPP = '  bu fırsatta varış çözümü yok; sıradaki fırlatma fırsatı deneniyor';
const NO_TLI = 'TLI tasarımı yakınsamadı';
const raiseText = (c) => `  yükseltme: ${c.burns.map((b) => `${fmt(b.dur, 0)} s (apoje ${fmt(b.apoAfter, 0)} km)`).join(' → ')}; park ${fmt(c.leoAlt, 0)} km`;

// p.t, p.x0, p.incT: varış anı, varış bilinmeyenlerinin ilk tahmini, park eğimi · p.sol: hazır ilk tasarım (varsa)
// p.rescan(t, x0, say): eski tahmin yakınsamayınca varış geometrisini yeniden tarayan üreteç → { sol, x0 }
// p.window(t): kaydırmanın izinli aralığı [en az, en çok] (s) · p.frac(it): ilerleme payı · p.report(it, opt): günlük satırı · p.sayRaise: yükseltmeyi yaz
// -> { sol, opt (fırlatma), chain (yükseltme ya da null) }
export function* phaseToLaunch(K, log, p) {
  let { t, x0, sol = null } = p, opt = null, chain = null, alt = [];
  for (let it = 0; it < PHASE_ITERS; it++) {
    const fr = p.frac(it), say = (m) => log(m, fr);
    if (it > 0 || !sol) sol = designAt(K, t, x0, p.incT, say);
    if (!sol && it > 0) ({ sol, x0 } = yield* p.rescan(t, x0, say));
    if (!sol && alt.length) { t = alt.shift(); say(NEXT_OPP); yield; continue; }
    if (!sol) throw new Error(NO_TLI);
    yield;
    x0 = sol.xArr;
    chain = raiseChainFor(K, sol);
    if (chain && p.sayRaise) { say(raiseText(chain)); yield; }
    const [lo, hi] = p.window(t);
    const opts = opportunities(K, sol, chain).filter((o) => o.delta > lo && o.delta < hi).sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
    if (!opts.length) throw new Error(`${padName(K.site)}: fırlatma fırsatı bulunamadı`);
    opt = opts[0];
    say(p.report(it, opt)); yield;
    if (Math.abs(opt.delta) < 1.0) break;
    alt = opts.slice(1, 4).map((o) => t + o.delta);
    t += opt.delta;
  }
  if (!sol || Math.abs(opt.delta) > PHASE_TOL) throw new Error(NO_TLI);      // fazlama oturmadı: fırlatma anı park düzlemiyle uyuşmaz
  return { sol, opt, chain };
}

// tasarım çıktısının iki profilde ortak kayıtları
export const tliRecord = (sol) => ({ x: sol.x, t_ign: sol.t_ign, phat: sol.phat, hhat: sol.hhat });
export const launchRecord = (K, opt) => ({ t_launch: opt.t_launch, t_ins: opt.t_ins, az: opt.az, coast: opt.coast, site: siteText(K.site), siteId: K.site.id, lat: K.site.lat, lon: K.site.lon });
