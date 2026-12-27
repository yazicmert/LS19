// Araç ve durum (engine.js'ten ayrıldı): kademeli araç, 'E' | 'M' | 'N' çerçevelerinde konum/hız durumu, yörünge öğeleri. Çerçeveler: engine.js.
import { add, sub, scale, dot, cross, norm } from './vec3.js';
import { SOI_M, moonPos, moonVel } from './engineeph.js';

// görüntü/arayüz için 'Ay çevresi' yarıçapı (fizikteki merkez cisim geçişinden bağımsız): halo görevlerinde halo'yu kapsar
export let MOON_ZONE = SOI_M;
export function setMoonZone(r) { MOON_ZONE = r; }

// ------------------------------------------------------------------ araç
export class Vehicle {
  constructor(stages) { this.stages = stages.map((s) => ({ ...s, prop0: s.prop0 != null ? s.prop0 : s.prop, dry0: s.dry0 != null ? s.dry0 : s.dry })); this.k = 0; }       // prop0/dry0: başlangıç yakıtı (tank doluluğu) ve kuru kütlesi (RCS yakıtı kuru kütleden düşer)
  get active() { return this.stages[this.k]; }
  mass() { let m = 0; for (let i = this.k; i < this.stages.length; i++) m += this.stages[i].dry + this.stages[i].prop; return m; }
  separate() { this.k += 1; }
  clone() { const v = new Vehicle(this.stages); v.k = this.k; return v; }
}
export const dummyVehicle = () => new Vehicle([{ name: 'x', dry: 1, prop: 0, T: 0, isp: 1 }]);

// ------------------------------------------------------------------ durum
export class State {
  constructor(t, r, v, central = 'E') { this.t = t; this.r = r.slice(); this.v = v.slice(); this.central = central; }
  copy() { return new State(this.t, this.r, this.v, this.central); }
  // geosentrik (yer merkezli eylemsiz) durum: 'E' ve 'N' zaten öyledir
  geo() { return this.central === 'M' ? [add(this.r, moonPos(this.t)), add(this.v, moonVel(this.t))] : [this.r, this.v]; }
  seleno() { return this.central === 'M' ? [this.r, this.v] : [sub(this.r, moonPos(this.t)), sub(this.v, moonVel(this.t))]; }
  // durumu başka çerçeveye kesin dönüştür ('E' | 'M' | 'N'); aynı çerçeveyse kopya
  toFrame(central) {
    if (central === this.central) return this.copy();
    if (central === 'M') { const [rs, vs] = this.seleno(); return new State(this.t, rs, vs, 'M'); }
    const [g, gv] = this.geo(); return new State(this.t, g, gv, central);
  }
  // Ay çerçevesindeki ('M') durumun eşdeğeri: N-cisim çerçevesinde araç Ay'ın etki küresinin içindeyse doğru (etki küresi modunda central === 'M')
  inMoonFrame() { return this.central === 'M' || (this.central === 'N' && norm(sub(this.r, moonPos(this.t))) < SOI_M); }
  switchIfNeeded() {
    if (this.central === 'N') return false;                  // N-cisim: tek çerçeve, geçiş yok
    const [rs, vs] = this.seleno(), d = norm(rs);
    if (this.central === 'E' && d < SOI_M * 0.98) { this.r = rs; this.v = vs; this.central = 'M'; return true; }
    if (this.central === 'M' && d > SOI_M * 1.02) { const [g, gv] = this.geo(); this.r = g; this.v = gv; this.central = 'E'; return true; }
    return false;
  }
}

// ------------------------------------------------------------------ yörünge öğeleri
export function elements(r, v, mu) {
  const rn = norm(r), vn = norm(v), h = cross(r, v), hn = norm(h);
  const En = 0.5 * vn * vn - mu / rn;
  const a = Math.abs(En) > 1e-14 ? -mu / (2 * En) : Infinity;
  const rv = dot(r, v);
  const ev = scale(sub(scale(r, vn * vn - mu / rn), scale(v, rv)), 1 / mu);
  const e = norm(ev), p = (hn * hn) / mu;
  return { a, e, h, evec: ev, p, rp: p / (1 + e), ra: e < 1 ? p / (1 - e) : Infinity, energy: En,
           inc: Math.acos(Math.max(-1, Math.min(1, h[2] / hn))) };
}
