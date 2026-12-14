// Ay inişinde yerel ivme ve komut geçişleri. Konum km, hız km/s, ivme km/s².
// Bu hesaplar görev döngüsü ve efemeris yüklenmeden sınanabilir.
import { add, sub, scale, norm, dot } from './vec3.js';

const V_TOUCH = -0.001, TILT_MAX_LOW = 40 * Math.PI / 180;

// Sabit yerçekiminde itkisiz uçuşun hedefe göre konum ve hız hataları.
// 6 ZEM / τ² − 2 ZEV / τ doğrudan itki ivmesidir. Yerçekimi iki
// terimde zaten −3g + 2g = −g olarak yer alır.
export function zemThrust(p, v, g, pf, vf, tgo) {
  return p.map((x, k) => {
    const zem = pf[k] - (x + v[k] * tgo + 0.5 * g[k] * tgo * tgo);
    const zev = vf[k] - (v[k] + g[k] * tgo);
    return 6 * zem / (tgo * tgo) - 2 * zev / tgo;
  });
}

// Süreler saniye cinsinden. Serbest güdüm son inişe doğrudan geçer.
export const CMD = {
  FOH: true,           // Plan düğümleri arasında doğrusal ara değer
  JOIN: true,          // Yeni planı son komuta bağla
  HANDOVER: 4.0,       // Dengeli plandan son inişe geçiş
  HANDOVER_FAST: 1.0,  // ZEM/ZEV evreleri arasındaki geçiş
  MINTHR_RATE: 15,
  PRE: 10.0,           // Dengeli planda son iniş yönüne dönmeye başla
};

// Büyüklük doğrusal, yön sabit açısal hızla değişir.
export function blendVec(a, b, s) {
  const na = norm(a), nb = norm(b), lin = () => add(scale(a, 1 - s), scale(b, s));
  if (na < 1e-12 || nb < 1e-12) return lin();
  const ua = scale(a, 1 / na), ub = scale(b, 1 / nb);
  const th = Math.acos(Math.max(-1, Math.min(1, dot(ua, ub))));
  const m = na + (nb - na) * s;
  if (th < 1e-6) return scale(ua, m);
  if (Math.PI - th < 1e-3) return lin();                                           // ters yönler: küresel ara değer tanımsız
  const st = Math.sin(th);
  return scale(add(scale(ua, Math.sin((1 - s) * th) / st), scale(ub, Math.sin(s * th) / st)), m);
}

// Sadece geçiş boyunca yumuşat. Başlangıç ve bitişte karışımın eğimi sıfırdır.
export class CommandBlend {
  constructor() { this.v0 = null; this.t0 = 0; this.dur = 0; this.last = null; }
  start(t, dur) {
    if (!this.last || dur <= 0) return;
    this.v0 = this.last;
    this.t0 = t;
    this.dur = dur;
  }
  apply(t, thr, dir, thrMin) {
    let v = scale(dir, thr);
    if (this.v0) {
      const s = (t - this.t0) / this.dur;
      if (s >= 1) this.v0 = null;
      else v = blendVec(this.v0, v, s * s * (3 - 2 * s));
    }
    this.last = v;
    const n = norm(v);
    if (n <= 1e-9) return [thr, dir];
    return [Math.min(1, Math.max(thrMin, n)), scale(v, 1 / n)];
  }
}

// Yerel çerçevede +z yukarıdır. En küçük gazda eğimi, istenen yatay
// ivmeyi karşılayacak biçimde seç. Motor komutu daha sonra gazı sınırlar.
export function limitTilt(at, aMin = 0) {
  const hz = Math.hypot(at[0], at[1]);
  if (at[2] <= 0 || (aMin > 0 && Math.hypot(...at) < aMin)) {
    const sinTilt = aMin > 0 && hz > 1e-15 ? Math.min(Math.sin(TILT_MAX_LOW), hz / aMin) : 0;
    const k = 1e-9; // Sıfırdan farklı tut ki yön normalleştirilebilsin.
    at[0] = hz > 1e-15 ? (at[0] / hz) * sinTilt * k : 0;
    at[1] = hz > 1e-15 ? (at[1] / hz) * sinTilt * k : 0;
    at[2] = Math.sqrt(1 - sinTilt * sinTilt) * k;
  } else if (Math.atan2(hz, at[2]) > TILT_MAX_LOW) {
    const k = (Math.tan(TILT_MAX_LOW) * at[2]) / hz;
    at[0] *= k;
    at[1] *= k;
  }
  return at;
}

// Son inişte yatay konum ve hızı sönümle. Dikey hız hedefi yüzeyde −1 m/s.
export const TERM = { KP: 0.06, KD: 0.5, KV: 1.2 };
export function terminalAccel(p, v, g, aMin = 0, horizontalVariance = 0) {
  // Konum belirsizliği irtifayı aştıkça hedef düzeltmesini azalt.
  // Radarın ölçtüğü yatay hızı sönümlemeyi sürdür. Varyans m².
  const h2 = (1000 * Math.max(0, p[2])) ** 2;
  const kp = horizontalVariance > 0 ? TERM.KP * h2 / (h2 + horizontalVariance) : TERM.KP;
  const vzr = V_TOUCH - 0.07 * Math.max(p[2], 0);
  const a = [
    -kp * p[0] - TERM.KD * v[0],
    -kp * p[1] - TERM.KD * v[1],
    TERM.KV * (vzr - v[2]),
  ];
  const at = limitTilt(sub(a, g), aMin);
  if (p[2] < 0.003) { at[0] = 0; at[1] = 0; }
  return at;
}

// Yeniden çözümün ilk aralığında yönü önceki komuttan ikinci düğüme döndür.
// İki doğrusal parçanın ortalaması (a + 2m + b)/4, planın ilk itki
// büyüklüğüne eşit olsun. Plan ivmeleri m/s² cinsinden.
export function joinPlan(previous, solution, t) {
  const next = solution.u[1], a = norm(previous), b = norm(next);
  const mid = Math.max(0, 2 * norm(solution.u[0]) - 0.5 * (a + b));
  const x = Math.min(1, Math.max(0, t / solution.dt));
  const dir = blendVec(previous, next, x), length = norm(dir);
  const magnitude = x < 0.5 ? a + (mid - a) * 2 * x : mid + (b - mid) * (2 * x - 1);
  return length > 1e-12 ? scale(dir, magnitude / length) : dir;
}
