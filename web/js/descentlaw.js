// İniş güdümünün yasaları (mission.js'ten ayrıldı; saf hesap): ZEM/ZEV, son iniş yasası, yatış sınırı, komutların yumuşak birleştirilmesi.
// Yerel çerçeve: x menzil (yaklaşma yönü), y sol, z yukarı; km, km/s, km/s².
import * as E from './engine.js';
const { add, sub, scale, dot, norm } = E;

export const GATE_HI = { x: -0.700, z: 1.500, vx: 0.045, vz: -0.035 }, GATE_LO = { x: 0.0, z: 0.250, vx: 0.0, vz: -0.018 };
export const G_HI = [GATE_HI.x, 0, GATE_HI.z], V_HI = [GATE_HI.vx, 0, GATE_HI.vz], G_LO = [GATE_LO.x, 0, GATE_LO.z], V_LO = [GATE_LO.vx, 0, GATE_LO.vz];
export const TILT_MAX_LOW = 40 * Math.PI / 180;
const V_TOUCH = -0.001, ZEM_FREEZE = 3.0;

// ---------------------------------------------------------------- komutların birleştirilmesi
// a'dan b'ye ara değer: büyüklük doğrusal, yön küresel (eşit açısal hızla). Doğrusal vektör karışımı büyüklük değişirken dönmeyi uca yığar (gaz 0,24 → 0,10 inerken adım başına 0,7° → 3,4°).
export function blendVec(a, b, s) {
  const na = norm(a), nb = norm(b), lin = () => add(scale(a, 1 - s), scale(b, s));
  if (na < 1e-12 || nb < 1e-12) return lin();
  const ua = scale(a, 1 / na), ub = scale(b, 1 / nb), th = Math.acos(Math.max(-1, Math.min(1, dot(ua, ub)))), m = na + (nb - na) * s;
  if (th < 1e-6) return scale(ua, m);
  if (Math.PI - th < 1e-3) return lin();                                           // ters yönler: küresel ara değer tanımsız
  const st = Math.sin(th);
  return scale(add(scale(ua, Math.sin((1 - s) * th) / st), scale(ub, Math.sin(s * th) / st)), m);
}
// Güdüm yasası değişirken (plan → son iniş yasası) komut sıçramaz: önceki komutla yenisi arasında dur saniyede yumuşak adım (smoothstep; sıfır eğimle başlar, biter).
// Komut gaz × yön vektörü olarak harmanlanır. Süreklilik yalnız geçişte kurulur; sonrasında yasa gecikmesiz uygulanır (güdüm döngüsüne kalıcı gecikme eklenmez).
export class Join {
  constructor() { this.v0 = null; this.t0 = 0; this.dur = 0; this.last = null; }
  start(t, dur) { if (this.last && dur > 0) { this.v0 = this.last; this.t0 = t; this.dur = dur; } }
  apply(t, thr, dir, thrMin) {
    let v = scale(dir, thr);
    if (this.v0) { const s = (t - this.t0) / this.dur; if (s >= 1) this.v0 = null; else { const f = s * s * (3 - 2 * s); v = blendVec(this.v0, v, f); } }
    this.last = v;
    const n = norm(v); return n > 1e-9 ? [Math.min(1.0, Math.max(thrMin, n)), scale(v, 1 / n)] : [thr, dir];
  }
}

// ---------------------------------------------------------------- ZEM/ZEV
// ZEM/ZEV: kapıya (pf, vf) tgo s'de varan en az çabalı yolun TOPLAM ivmesi (yerçekimi dahil; itki = a − g, bir kez çıkarılır). İvme bu yolda zamanla doğrusaldır.
export const zemAccel = (p, v, pf, vf, tgo) => [0, 1, 2].map((k) => (6 * (pf[k] - p[k] - v[k] * tgo)) / (tgo * tgo) - (2 * (vf[k] - v[k])) / tgo);
// bir evrenin komutu: (kalan süre, p, v, pf, vf) → toplam ivme. Kazançlar tgo → 0'da sonsuza gider: son ZEM_FREEZE s'ye girilince yol o andaki GERÇEK kalan süreyle bir
// kez daha çözülür ve doğrusal ivme profili (a + j·Δt) sonuna dek uygulanır. Uçuş ve devralmadaki öngörü aynı işlevi kullanır; her evre yeni bir zemLeg() ile başlar
export const zemLeg = () => {
  let fr = null;
  return (left, p, v, pf, vf) => {
    if (fr) return fr.a.map((x, k) => x + fr.j[k] * (fr.left - left));
    const tgo = Math.max(left, 0.5), a = zemAccel(p, v, pf, vf, tgo);
    if (left <= ZEM_FREEZE) fr = { left, a, j: a.map((x, k) => (2 * (vf[k] - v[k] - x * tgo)) / (tgo * tgo)) };
    return a;
  };
};

// ---------------------------------------------------------------- yatış sınırı ve son iniş yasası
// yerel çerçevede (x, y yatay, z yukarı) istenen itki ivmesini sınırla: itki ASLA aşağı yönde olamaz ve dikeyden TILT_MAX_LOW'dan fazla yatmaz.
// aMin (km/s²; en küçük gazın ivmesi): istenen itki en küçük gazın altındaysa (ya da aşağı yöndeyse) itki en küçük gazla verilir ve yön, istenen YATAY ivmeyi
// karşılayacak kadar yatırılır (sin φ = |a_yatay| / aMin, en çok TILT_MAX_LOW). Böylece komut yönü süreklidir: eskiden dikey bileşen sıfırın altına inince
// komut bir adımda 40° yatıktan dikeye atlıyordu (ZEM/ZEV ve serbest güdümde son iniş yasasının en küçük gaz bölgesi).
export function limitTilt(at, maxTilt = TILT_MAX_LOW, aMin = 0) {
  if (at[2] <= 0 || (aMin > 0 && Math.hypot(at[0], at[1], at[2]) < aMin)) {
    const hz = Math.hypot(at[0], at[1]), sn = aMin > 0 && hz > 1e-15 ? Math.min(Math.sin(maxTilt), hz / aMin) : 0, k = 1e-9;          // k: büyüklük (gaz en küçüğe kırpılır)
    at[0] = hz > 1e-15 ? (at[0] / hz) * sn * k : 0; at[1] = hz > 1e-15 ? (at[1] / hz) * sn * k : 0; at[2] = Math.sqrt(1 - sn * sn) * k;
    return at;
  }
  const hz = Math.hypot(at[0], at[1]);
  if (Math.atan2(hz, at[2]) > maxTilt) { const k = (Math.tan(maxTilt) * at[2]) / hz; at[0] *= k; at[1] *= k; }
  return at;
}
// Son iniş yasası (yerel çerçevede PD): yatay konum/hız sönümü + dikey hız profili; itki asla aşağı yönde değildir ve dikeyden TILT_MAX_LOW'dan fazla yatmaz.
// Yönelim fizik durumudur (hız sınırlı dönüş); dengeli optimal plan kapıya dikeye yakın biter (OPT_DESCENT CONE çizelgesi), böylece bu yasaya geçişte büyük bir dönme gerekmez.
// p, v km ve km/s; döner: gereken itki ivmesi (yerel, km/s²)
export const TERM = { KP: 0.06, KD: 0.5, KV: 1.2 };
export function terminalAccel(p, v, g, aMin = 0) {
  const vzr = V_TOUCH - 0.07 * Math.max(p[2], 0.0), a = [-TERM.KP * p[0] - TERM.KD * v[0], -TERM.KP * p[1] - TERM.KD * v[1], TERM.KV * (vzr - v[2])], at = sub(a, g);
  limitTilt(at, TILT_MAX_LOW, aMin);
  if (p[2] < 0.003) { at[0] = 0; at[1] = 0; }
  return at;
}
// Son iniş yasası bu durumdan iniş yerine yumuşak iner mi? Yasa sabit kütleyle ve gaz sınırlarıyla sonuna dek uçurulur: alçalırken kapatamayacağı kadar uzakta
// (ör. 150 m yukarıda, 650 m yanda) olan araç yere yatay hızla çarpar. aFull: tam gazın itki ivmesi (km/s²)
export function terminalReach(p0, v0, g, aFull, thrMin) {
  const p = p0.slice(), v = v0.slice(), h = 0.25;
  for (let t = 0; t < 400 && p[2] > 0.001; t += h) {
    const at = terminalAccel(p, v, g, thrMin * aFull), n = norm(at), k = Math.min(aFull, Math.max(thrMin * aFull, n)) / n;
    for (let i = 0; i < 3; i++) { const a = at[i] * k + g[i]; p[i] += v[i] * h + 0.5 * a * h * h; v[i] += a * h; }
  }
  return p[2] <= 0.001 && Math.hypot(p[0], p[1]) < 0.02 && Math.hypot(v[0], v[1]) < 0.0008 && v[2] > -0.0025;
}
// Son iniş yasasının kapıdan (yükseklik h, km) temas yüksekliğine inebildiği en büyük (en küçük gazın itkisi / kapıdaki ağırlık) oranı. Oran bunu aşarsa araç yere varmadan
// durur ve yakıtı bitene dek yükselir: kütle azaldıkça en küçük gaz ağırlığı daha çok aşar. ve: egzoz hızı (km/s), g: yerçekimi, hTemas: motorun kesildiği yükseklik (km)
export function minThrustLimit(ve, g, h, hTemas) {
  const iner = (oran) => {
    const dt = 0.25, gv = [0, 0, -g]; let z = h, v = V_TOUCH - 0.07 * h, aMin = oran * g;
    while (z > hTemas && v < 0) {
      const a = Math.max(aMin, terminalAccel([0, 0, z], [0, 0, v], gv, aMin)[2]);
      z += v * dt + 0.5 * (a - g) * dt * dt; v += (a - g) * dt; aMin *= Math.exp((a * dt) / ve);
    }
    return z <= hTemas;
  };
  let lo = 1, hi = 2;
  for (let k = 0; k < 20; k++) { const o = (lo + hi) / 2; if (iner(o)) lo = o; else hi = o; }
  return lo;
}
