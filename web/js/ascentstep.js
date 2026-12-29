// Kalkışın kare hesabı (ascentplay.js'ten ayrıldı; AscentPlayer'a karıştırılır): yol üstündeki durum, ayrılan kademelerin balistiği, rampa çerçevesi, çekim ve hız seçimi,
// yayın bandının ve göstergenin değerleri. Sahneye Kalkis.durum (kalkis3b/kare.js) ile gider.
import { fmtMet } from './ascent.js';
import { atmosphere, massState, sampleAt } from './ascentsim.js';
import { qMul } from './attitude.js';
import { directShot, autoWarp, SITES, siteEye, sight, soundSpeed } from './launchcam.js';
import { MU_E as MU, OMEGA_E as OMEGA, ellipsoidAlt } from './geo.js';
import { cross, dot } from './vec3.js';
import { fmt } from './format.js';

// (0,0,1) → d döndüren birim kuaterniyon [x, y, z, w]
function quatZto(d) {
  const c = d[2];
  if (c < -0.999999) return [1, 0, 0, 0];
  const s = Math.sqrt((1 + c) * 2);
  return [-d[1] / s, d[0] / s, 0, s / 2];
}
const xEtrafinda = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
const birim = (v) => { const n = Math.hypot(...v); return v.map((c) => c / n); };
// yerel yatay eksenler (up: yerel dikey): doğu ve kuzey
export function yatayEksenler(up) {
  const east = birim([-up[1], up[0], 0]);
  return { east, north: cross(up, east) };
}
// ayrılan parçanın bir adımı (h s, yerinde): çekim + dönen havada sürüklenme (β ≈ 2000 kg/m²); r km, v km/s, alt: irtifa (km)
function balistikAdim({ r, v }, R, alt, h) {
  const va = [v[0] + OMEGA * r[1], v[1] - OMEGA * r[0], v[2]], sp = Math.hypot(...va), rho = atmosphere(alt).rho;
  const D = 0.5 * rho * (sp * 1000) ** 2 / 2000 / 1000, g = MU / (R * R * R);
  for (let k = 0; k < 3; k++) {
    v[k] += h * (-g * r[k] - (sp > 0 ? D * va[k] / sp : 0));
    r[k] += h * v[k];
  }
}
// Mach: yere göre hız / ses hızı (U.S. Standard Atmosphere 1976, 86 km'ye dek); rampada 0, üstünde tanımsız
function machSayisi(met, h, vRel) {
  if (!(met > 0)) return 0;
  return h < 86 ? vRel / soundSpeed(atmosphere(h).T) : null;
}
// eksenel ivme (g₀): benzetimin hız türevi − yerçekimi = itki − sürüklenme; kademe arası süzülmede ~0
function eksenelIvme(samples, real) {
  const a = sampleAt(samples, real - 0.5), b = sampleAt(samples, real + 0.5), dt = (b.t - a.t) || 1;
  const r = 0.5 * (a.r + b.r), vr = 0.5 * (a.vr + b.vr), vt = 0.5 * (a.vt + b.vt);
  const ar = (b.vr - a.vr) / dt - vt * vt / r + MU / (r * r), at = (b.vt - a.vt) / dt + vr * vt / r;
  return Math.hypot(ar, at) / 9.80665e-3;
}
// yere göre hız: fiziksel yolda benzetimin hızı (çizilen yolun yayı giriş noktasına ölçekli; ascent.js)
function yereGoreHiz(s) {
  if (s.sim) return s.sim.v;
  return s.vRel ? Math.hypot(...s.vRel) : 0;
}
// yaklaşık kütle (kg): kalkış kütlesi × model oranı
function kutle(veh, ms, met) {
  if (!veh || !veh.m0) return null;
  return ms && met >= 0 ? veh.m0 * 1000 * ms.frac : veh.m0 * 1000;
}

export class AscentStep {
  // çizim konumu: sahnede Dünya küre (R_E), rampa ise WGS-84 elipsoidinde — alçakta küre yüzeyine yaslanır (20 km'de söner); telemetri gerçek konumu kullanır
  drawR(r) {
    const u = Math.hypot(...r), h = u - this.path.R0, lift = (this.E.R_E - this.path.R0) * Math.max(0, 1 - h / 20);
    return r.map((c) => c * (1 + lift / u));
  }

  // ---------------------------------------------------------------- her kare: canlandırma durumu (scene.update'e giden x); yörüngeye girilince null
  tick(dt) {
    const P = this.path, k0 = this.A.tIns / P.T, dts = dt * this.warp;                  // k0: canlandırma süresi → gerçek uçuş süresi
    this.t += dts;
    if (this.t >= P.tIns) { this.stop(); return null; }
    const s = P.at(this.t), met = this.t - P.tLaunch, real = met * this.A.tIns / P.T, q = quatZto(s.dir);
    this.real = real;                                                                 // gerçek uçuş zamanı (kalkışa göre s): fragman hızı buna göre verir
    const yigin = this.ayrilmalar(s, met, q, k0);
    this.parcalariUcur(dts, k0);
    const pad = this.rampaCercevesi(), shot = this.cekimSec(s, real, pad);
    const thr = met >= 0 && (s.stage == null || s.stage >= 0) ? 1 : 0;                  // kademe arası süzülmede motor sönük
    // irtifa HUD ile aynı tanım (WGS-84, gerçek kutup; yol yüksekliği s.h rampa yarıçapına göredir ve girişte görev irtifasından ~70 m sapardı)
    const hG = Math.max(0, ellipsoidAlt(s.r, this.E.earthIcrfToItrf(this.t)[2])), vRel = yereGoreHiz(s), X = this.ascX(s, real, met, hG, vRel);
    this.updTele(real, met, hG, vRel, this.asamaAdi(real, met), shot, X);
    const { sunUp, sunDir } = this.gunes(s), prop = (this.A.props || [])[Math.max(0, s.stage ?? 0)];
    this.world.kalkis.durum({ cut: yigin.cut, hidden: yigin.hidden, thr, h: s.h, pAmb: atmosphere(s.h).p, sunUp, prop, shot, met: real, dtFlight: dts * k0, q: s.q || 0, sunDir,
      pad, debris: this.debris.map((d) => this.parcaCizimi(d)) });
    this.duyurular(real, yigin.last);
    this.durumYazisi(this.durumMetni(s, real, met, hG, yigin.last, Math.abs(k0 - 1) > 0.005));
    this.atifYaz(this.world.asc && s.h < 40 ? this.world.asc.credit : '');
    const x = { ...this.base, t: this.t, r: s.r, v: s.v, q, k: 0, thr: 0, phase: 'KALKIS', debris: [], local: null, att: null };
    this.hud = { ...x, altKm: hG, asc: this.gosterge(real, met, vRel, thr, X) };
    return { ...x, r: this.drawR(s.r) };
  }

  // ---------------------------------------------------------------- ayrılan kademeler
  // o ana dek olan ayrılmalar: { cut (kesme yüksekliği, m), hidden (atılan parçalar), last (son olay) }; yeni ayrılan parça kendi balistik yoluna girer
  ayrilmalar(s, met, q, k0) {
    let cut = 0, last = null;
    const hidden = new Set();
    for (const e of this.events) {
      if (!(met >= e.tScaled)) continue;
      if (e.cut != null) cut = Math.max(cut, e.cut);
      if (e.part) hidden.add(e.part);
      last = e;
      if (!this.done.has(e)) this.parcaAyir(e, s, q, k0, hidden);
    }
    return { cut, hidden, last };
  }
  parcaAyir(e, s, q, k0, hidden) {
    this.done.add(e);
    const back = s.dir.map((c) => -0.004 * c);                                       // geriye 4 m/s ayrılma itişi
    // kimlik tekil ve artan: listedeki sıradan (length + 1) türetilseydi yere düşüp silinen bir parçanın kimliği sonraki ayrılmaya geçer, sahne o kimliğin
    // eski modelini (ör. birinci kademe) yeni parçanın yerinde gökyüzünde yeniden gösterirdi
    this.debris.push({ id: ++this.debId, lo: this.prevCut, hi: e.cut ?? 0, part: e.part || null, hidden: [...hidden].filter((p) => p !== e.part),
      r: s.r.slice(), v: s.v.map((c, k) => c / k0 + back[k]), q0: q, age: 0, spin: 0.15 + 0.1 * Math.random() });
    if (e.cut != null) this.prevCut = e.cut;
  }
  // parçalar gerçek zamanda uçar: yolun hızı canlandırma saniyesi başınadır (s.v), çekim gerçek saniyede; canlandırma gerçek uçuştan kısa/uzunsa (k0 ≠ 1)
  // aynı zaman ölçeğinde birleştirilmezse kademe fazla yükselip aracın üstüne çıkar ve bir süre sonra gökyüzünde yeniden belirirdi
  parcalariUcur(dts, k0) {
    for (const d of this.debris) { this.propagate(d, dts * k0); d.age += dts * k0; }
    this.debris = this.debris.filter((d) => !d.gone && d.age < 900);
  }
  // ayrılan kademe: ayrılma anındaki durumdan balistik (ters kare çekim + dönen havada sürüklenme)
  propagate(d, dt) {
    for (let left = dt; left > 1e-6;) {
      const h = Math.min(0.5, left), R = Math.hypot(...d.r), alt = R - this.path.R0;
      if (alt < 0) { d.gone = true; return; }
      balistikAdim(d, R, alt, h);
      left -= h;
    }
  }
  // sahneye giden parça: yavaş takla atar
  parcaCizimi(d) {
    return { id: d.id, lo: d.lo, hi: d.hi, part: d.part, hidden: d.hidden, r: this.drawR(d.r), q: qMul(d.q0, xEtrafinda(d.spin * d.age * 0.02)) };
  }

  // ---------------------------------------------------------------- rampa, Güneş, çekim
  // rampa çerçevesi (Dünya ile döner; çizim konumu, km) ve uçuş yönü (drEN: yatay, doğu/kuzey bileşenleri)
  rampaCercevesi() {
    const up = this.path.padAt(this.t), { east, north } = yatayEksenler(up), [de, dn] = this.drEN;
    return { pos: up.map((c) => c * this.E.R_E), east, north, up, dr: east.map((c, i) => c * de + north[i] * dn) };
  }
  // Güneş'in araçtan yönü ve yüksekliğinin sinüsü
  gunes({ r, up }) {
    const sun = this.E.sunPos(this.t), d = [sun[0] - r[0], sun[1] - r[1], sun[2] - r[2]], n = Math.hypot(...d);
    return { sunUp: dot(d, up) / n, sunDir: d.map((c) => c / n) };
  }
  // yayın kurgusu (launchcam.js): çekim seçimi ve otomatik hız. Gerçek kameralar: yer izleme montajı ve takip uçağı rampa çerçevesinde sabit;
  // roketi yalnız ufkun üstündeyken görürler
  cekimSec(s, real, padP) {
    const rv = this.drawR(s.r), RE = this.E.R_E, sim = this.path.sim;
    const see = { track: sight(siteEye(padP, SITES.track), rv, RE), air: sight(siteEye(padP, SITES.air), rv, RE) };
    const shot = directShot({ met: real, events: this.A.events, maxQ: sim && sim.maxQ, user: this.camUser, see });
    if (this.userWarp) return shot;
    const w = autoWarp(real, shot.slow);
    if (w !== this.warp) { this.warp = w; this.syncBar(); }
    return shot;
  }

  // ---------------------------------------------------------------- yayın bandı ve yazılar
  asamaAdi(real, met) {
    if (met < 0) return 'GERİ SAYIM';
    const nSep = (this.A.events || []).filter((e) => e.cut != null && real >= e.t).length;                // kademe süzülmesinde de doğru kademe
    return `${nSep + 1}. KADEME`;
  }
  maxQ() { return this.path.sim && this.path.sim.maxQ; }
  duyurular(real, last) {
    const mq = this.maxQ();
    for (const c of this.callouts || []) {                                             // anonslar (kule, Mach 1, motor kesme)
      if (!(real >= c.t && real < c.t + 8) || this.coShown.has(c)) continue;
      this.coShown.add(c); this.flash(c.name, 3000);
    }
    if (last && last !== this.lastEv) { this.lastEv = last; this.flash(last.name); }                            // yeni olay: yayın alt yazısı
    else if (mq && !this.qShown && real >= mq.t && real < mq.t + 20) { this.qShown = true; this.flash(`MAX-Q · ${(mq.q / 1000).toFixed(0)} kPa`); }
  }
  // canlandırma gerçek zamanlıdır (tasarım roketin kendi giriş süresini kullanır: design.js ascentTime); eski bir tasarımda süre farklıysa (scaled) gerçek uçuş zamanı da yazılır
  olayMetni(real, met, last, scaled) {
    if (met < 0) return `${this.ad} rampada · T−${Math.floor(-met)} s`;
    const olay = last ? ` · ${last.name} (${fmtMet(last.t)})` : '';
    return scaled ? `${this.ad} · gerçek uçuşta ${fmtMet(real)}${olay}` : `${this.ad}${olay}`;
  }
  durumMetni(s, real, met, hG, last, scaled) {
    const mq = this.maxQ(), nearQ = mq && Math.abs(real - mq.t) < 6 ? ` · MAX-Q ${(mq.q / 1000).toFixed(0)} kPa` : '';
    const basinc = s.q != null && met > 0 && s.h < 100 ? ` · q ${fmt(s.q / 1000, 1)} kPa` : '';
    return this.olayMetni(real, met, last, scaled) + ` · irtifa ${fmt(hG, hG < 10 ? 1 : 0)} km` + basinc + nearQ;
  }
  durumYazisi(metin) {
    if (metin === this.lastMsg) return;
    this.txt.textContent = metin; this.lastMsg = metin;
  }
  atifYaz(cr) {
    if (this.quiet) {                                                                  // sessiz kip: atıf fragmanın bindirmesinde
      if (cr === this.lastCredit) return;
      this.lastCredit = cr;
      if (this.onCredit) this.onCredit(cr);
    } else if (this.credit && this.credit.textContent !== cr) { this.credit.textContent = cr; this.placeTele(); }
  }

  // ---------------------------------------------------------------- gösterge
  // gösterge (hud.js): kalkışta roketin kendi değerleri — yere göre hız (bantla aynı), yaklaşık kütle, yanan kademenin kalan yakıtı, itki; görev aracının (yörüngede
  // başlayan fizik) kütlesi ve yakıtı değil. Yakıt satırı: yanan kademe (kalan yakıt oranı); kademe arası süzülmede ateşlenecek kademe (dolu), son yanma bittiyse son kademe
  gosterge(real, met, vRel, thr, X) {
    const veh = this.A.veh, ms = veh ? massState(veh, real) : null, lastT1 = veh ? veh.stages[veh.stages.length - 1].t1 : 0;
    const burning = met < 0 || (ms && ms.si >= 0), after = !burning && real >= lastT1;
    let left = after ? null : 1;
    if (met >= 0 && burning) left = ms.left;
    const asc = { spd: vRel, ...X, m: kutle(veh, ms, met), thr, stage: burning ? 'Yanan kademe' : after ? 'Son kademe' : 'Sıradaki kademe', left };
    return asc;
  }
  // türetilmiş değerler: Mach, yer menzili (benzetimin yayı − Dünya dönüşü; fiziksel yol yoksa rampa ile alt nokta arası), eksenel ivme, eylemsiz hız (km/s; görev fiziğine
  // geçişte gösterge bununla sürer)
  ascX(s, real, met, hG, vRel) {
    const P = this.path;
    let gAx = met > 0 ? null : 1;
    if (met > 0 && P.sim) gAx = eksenelIvme(P.sim.samples, real);
    const down = s.sim ? s.sim.down : P.R0 * Math.acos(Math.max(-1, Math.min(1, dot(birim(s.r), P.padAt(this.t)))));
    return { mach: machSayisi(met, hG, vRel), down, gAx, vIn: s.sim ? s.sim.vi : Math.hypot(...s.v) };
  }
}
