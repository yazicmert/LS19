// Uçuş telemetrisinin yönelim ve kontrol bölümü (telemetry.js; 6-DOF): kütle özellikleri, RCS ve gimbal yetkileri, RCS yakıtı.
import { massProps, stageSpec } from './rigidbody.js';
import { CTL } from './attctl.js';
import { norm } from './vec3.js';

// k. kademenin o anki yakıt ve RCS tüketimiyle kütle özellikleri
function anlikKutle(s, stages, rcsUsed) {
  const sim = stages.map((x, j) => ({ ...x, prop0: x.prop, prop: j === s.k ? s.prop : x.prop, dry: j === s.k ? x.dry - rcsUsed : x.dry }));
  return massProps(sim, s.k);
}

// s: durum (worker): { q, w (gövde açısal hızı, rad/s), att: Dyn6.diag() (err, mode, g, tq, tqRcs, tqTvc, duty, sat), rcsUsed (kg, etkin kademe), k, prop, thr }; stages: tasarım kademeleri.
// Kütle özellikleri (rigidbody.massProps) o anki yakıt ve RCS tüketimiyle yeniden kurulur; yetkiler kademenin RCS/TVC değerlerinden: RCS tork yetkisi 2·n·F·kol (N·m),
// gimbal torku azami T·ℓ·tan(δmaks) (ℓ: kütle merkezi–gimbal kolu), açısal ivme yetkisi = tork / eylemsizlik.
export function attitudeInfo(s, stages) {
  const a = s.att, st = stages && stages[s.k];
  if (!a || !st) return null;
  const { rcs, tvc, ctl, role } = stageSpec(st), rcsUsed = s.rcsUsed || 0, mp = anlikKutle(s, stages, rcsUsed), w = s.w || a.w;
  const rcsMax = [0, 1, 2].map((i) => 2 * rcs.n[i] * rcs.F * 1000 * rcs.arm[i]), rcsLeft = Math.max(0, rcs.prop - rcsUsed);
  const T = s.prop > 0 ? (s.thr || 0) * st.T : 0, tvcOn = T > 0 && mp.ell > CTL.ELL_MIN, gMax = Math.tan(tvc.max * Math.PI / 180);
  const tvcMax = tvcOn ? T * 1000 * mp.ell * gMax : 0;
  return { mode: a.mode, err: a.err, errT: a.errT || 0, w, wMag: norm(w), tq: a.tq, tqRcs: a.tqRcs, tqTvc: a.tqTvc, duty: a.duty, g: a.g, gMag: Math.hypot(a.g[0], a.g[1]), gMax, sat: a.sat,
    I: mp.I, ell: mp.ell, zCg: mp.zCg, m: mp.m, rcsMax, tvcMax, alphaRcs: [0, 1, 2].map((i) => rcsMax[i] / mp.I[i]), alphaTvc: tvcMax / mp.I[0],
    rcsUsed, rcsCap: rcs.prop, rcsLeft, rcsFrac: rcs.prop > 0 ? rcsLeft / rcs.prop : null, wLimit: ctl.wMax * Math.PI / 180, tvcOn, role };
}
