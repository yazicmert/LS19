// LS19 iniş seyrüseferi (L2): güdüm gerçek durumu değil, aracın kendi kestirimini kullanır. Saf kod (DOM yok), Node'da sınanır: test/test_landnav.js.
//
// Model (hata durumu biçiminde Kalman süzgeci; Ay merkezli eylemsiz ICRF eksenleri, SI birimleri):
//   kestirim = gerçek + e, e = [e_r (m), e_v (m/s)]. Gerçek durum fizikten (mission.js) gelir; kestirimin gerçekten farkı fiziksel olarak şöyle evrilir:
//   • IMU ilerletmesi (her fizik adımı): ivmeölçer kütleçekim dışı ivmeyi ölçer (itki/kütle); hatası sabit sapma b_a + eksen kaçıklığı μ×a + gürültü.
//     ė_v = G·e_r + δa (G: çekim gradyanı, kestirim yanlış yerde olduğu için çekimi yanlış hesaplar), ė_r = e_v.
//   • PDI'da başlangıç hatası: yer izlemesinden (yörünge belirleme) gelen konum/hız hatası, yerel eksenlerde (menzil, yan, yukarı) çekilir.
//   • Ölçümler (her NAV.DT = 2 s; Apollo LGC iniş radarı verisini 2 s'lik güdüm döngüsünde işler: Bennett, NASA TM X-58040, NTRS 19700024568):
//       radar altimetre: yüzeye göre irtifa h + sapma + gürültü; radar hız ölçer: yüzeye göre hız (3 eksen) + gürültü;
//       arazi göreli seyrüsefer (TRN, kamera + harita eşleme): 3 eksen konum; SLIM'de görüntü seyrüseferi engelden kaçınmadan önce ~50 m'de ≤ 10 m (≈3–4 m)
//       doğruluk verdi (JAXA, https://global.jaxa.jp/press/2024/01/20240125-1_e.html).
//     Her ölçümün kesilme (dropout) olasılığı vardır. Ölçüm kestirimden NAV.GATE·σ'dan fazla saparsa "makul değil" sayılıp reddedilir (makullük sınaması).
//   • Kalıcı ret kuralı (ispace HAKUTO-R M1 dersi: yazılım krater kenarında ani irtifa değişimini "algılayıcı arızası" sayıp doğru altimetre verisini kalıcı
//     reddetti, araç yüzeyde sandığı anda ~5 km yüksekteydi: https://ispace-inc.com/news-en/?p=4691, ispace Mission 1 debriefing): altimetre NAV.PERSIST döngü üst üste reddedilir ve
//     ölçümler kendi içinde tutarlıysa (arazi kabartmasının irtifayı gerçekten değiştirebildiği NAV.H_TERRAIN üstünde) kestirimin dikey belirsizliği büyütülüp
//     altimetre yeniden kabul edilir; bu irtifanın altında (iniş yeri düz ve önceden incelenmiş) tutarlı ama kestirimle uyuşmayan altimetre arızalı sayılır,
//     iniş IMU + hız ölçer (+ TRN) ile sürer. IM-2'de lazer altimetre girişim ve gürültüyle bozuldu (https://spacepolicyonline.com/news/im-2s-imperfect-landing-due-to-altimeter-interference-south-pole-lighting-conditions/):
//     sınama gürültülü/sapmalı ölçümü süzgeçten uzak tutar.
// (v): kaynaksız model değeri. Tüm rastgelelik tohumludur (aynı tohum → aynı uçuş).
import { uniform, rng, sampleSeed } from './random.js';
import { add, scale, dot, cross, norm } from './vec3.js';

export const NAV = {
  DT: 2.0,                                         // s: ölçüm döngüsü (Apollo, Bennett TM X-58040)
  INIT: { pos: [300, 300, 60], vel: [0.3, 0.3, 0.2] },     // PDI'da 1σ hata: konum (m) ve hız (m/s), yerel menzil/yan/yukarı (v)
  IMU: { bias: 5e-4, mis: 1e-4, noise: 2e-3 },     // ivmeölçer sapması 1σ (m/s², ~50 µg), eksen kaçıklığı (rad), hız rastgele yürüyüşü (m/s/√s) (v)
  ALT: { hOn: 15000, sig0: 1.0, sigRel: 0.01, bias: 1.0, drop: 0.05 },   // altimetre: devreye girdiği irtifa (m), gürültü max(sig0, sigRel·h) (m), sapma 1σ (m), kesilme olasılığı (v)
  VEL: { hOn: 8000, sig0: 0.05, sigRel: 0.01, drop: 0.05 },              // hız ölçer: devreye girdiği irtifa (m), gürültü max(sig0, sigRel·|v|) (m/s) (v)
  TRN: { hOn: 15000, hOff: 50, sig0: 1.0, sigRel: 0.002, drop: 0.1 },    // TRN: çalıştığı irtifa aralığı (m; alt sınır SLIM'deki 50 m), gürültü max(sig0, sigRel·h) (m) (v)
  GATE: 4.0, PERSIST: 5, H_TERRAIN: 2000,          // makullük kapısı (σ), kalıcı ret döngü sayısı, arazi kabartmasının irtifayı değiştirebildiği irtifa (m) (v)
};

// Başlangıç ve IMU için önceki Marsaglia kutupsal dizisini koru.
function imuNormal(seed) {
  const u = uniform(seed);
  let spare = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let x, y, r;
    do { x = 2 * u() - 1; y = 2 * u() - 1; r = x * x + y * y; } while (r >= 1 || r === 0);
    const factor = Math.sqrt(-2 * Math.log(r) / r);
    spare = y * factor;
    return x * factor;
  };
}
const channels = { alt: 1, vel: 2, trn: 3 };
const zeros6 = () => Array.from({ length: 6 }, () => new Array(6).fill(0));

export class LandNav {
  // o: { seed, init (off: [menzil, yan, yukarı] m sabit ek PDI hatası), imu, alt, vel, trn (NAV alt kümelerini geçersiz kılar; trn: false kapatır), persist (false: kalıcı ret kuralı yok — ispace M1 davranışı),
  //      faults: [{ sensor: 'alt', bias: m, below: m (gerçek irtifa bu değerin altındayken), above: m }, { sensor: 'alt'|'vel'|'trn', drop: true, below, above }] }
  constructor(o = {}) {
    this.seed = (o.seed ?? 1) >>> 0;
    this.cfg = { INIT: { ...NAV.INIT, ...(o.init || {}) }, IMU: { ...NAV.IMU, ...(o.imu || {}) }, ALT: { ...NAV.ALT, ...(o.alt || {}) }, VEL: { ...NAV.VEL, ...(o.vel || {}) },
      TRN: o.trn === false ? null : { ...NAV.TRN, ...(o.trn || {}) } };
    this.persist = o.persist !== false;
    this.faults = Object.fromEntries(Object.keys(channels).map((k) => [k, (o.faults || []).filter((f) => f.sensor === k)]));
    this.ph = new Float64Array(6);
    this.ev = [];
  }
  note(t, key, msg) { this.ev.push({ t, key, msg }); }
  // PDI: gerçek durum (km, km/s), yerel eksenler (satırlar: menzil, yan, yukarı)
  init(t, rs, vs, Rf) {
    this.ev.length = 0;
    this.P = zeros6();
    this.epoch = this.t = this.tCov = t;
    this.cycle = 0;
    this.st = {
      alt: { on: false, ys: [], dead: false, n: 0, nRej: 0 },
      vel: { on: false, n: 0, nRej: 0 }, trn: { on: false, n: 0, nRej: 0 },
    };
    this.noise = imuNormal(this.seed);
    const n = this.noise, C = this.cfg, I = C.INIT;
    const off = I.off || [0, 0, 0], dl = [n() * I.pos[0] + off[0], n() * I.pos[1] + off[1], n() * I.pos[2] + off[2]], dvl = [n() * I.vel[0], n() * I.vel[1], n() * I.vel[2]];
    const toI = (l) => add(add(scale(Rf[0], l[0]), scale(Rf[1], l[1])), scale(Rf[2], l[2]));
    const er = toI(dl), ev = toI(dvl); this.e = [...er, ...ev];
    for (let i = 0; i < 3; i++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {          // P0 = Rfᵀ diag(σ²) Rf
      this.P[a][b] += Rf[i][a] * Rf[i][b] * I.pos[i] ** 2; this.P[a + 3][b + 3] += Rf[i][a] * Rf[i][b] * I.vel[i] ** 2;
    }
    this.ba = [n() * C.IMU.bias, n() * C.IMU.bias, n() * C.IMU.bias]; this.mu = [n() * C.IMU.mis, n() * C.IMU.mis, n() * C.IMU.mis];
    this.bAlt = n() * C.ALT.bias;
    this.note(t, 'NAV', `Seyrüsefer: PDI durum hatası ${norm(dl).toFixed(0)} m, ${norm(dvl).toFixed(2)} m/s (yer izlemesi); IMU ile ilerletiliyor`);
  }
  // fizik adımı: t'ye kadar hata durumunu ilerlet. aThr: son aralıkta uygulanan gerçek kütleçekim dışı ivme (km/s², ICRF), rs Ay merkezli konum (km)
  propagate(t, aThr, rs, mu = 4902.800066) {
    const dt = t - this.t; if (!(dt > 0)) return;
    const C = this.cfg.IMU, e = this.e, r2 = dot(rs, rs);
    const k = mu / (r2 * Math.sqrt(r2)), radial = 3 * dot(rs, e) / r2;
    const mis = cross(this.mu, aThr);
    const sigma = dot(aThr, aThr) > 0 ? C.noise / Math.sqrt(dt) : 0;
    // İvme adım boyunca sabit kabul edilir. Konum, adımın başındaki hızdan ilerler.
    for (let i = 0; i < 3; i++) {
      const gravity = k * (rs[i] * radial - e[i]);
      const dv = (gravity + this.ba[i] + 1000 * mis[i] + sigma * this.noise()) * dt;
      e[i] += (e[i + 3] + 0.5 * dv) * dt;
      e[i + 3] += dv;
    }
    this.t = t;
  }
  // kovaryans: son ölçümden bu yana (sabit hız modeli + ivme gürültüsü q = sapma² + gürültü²/dt yaklaşığı)
  covProp(t) {
    const dt = t - this.tCov; if (!(dt > 0)) return;
    const P = this.P, C = this.cfg.IMU, q = C.bias ** 2 * dt + C.noise ** 2;          // m²/s³ eşdeğeri: sapma rastgele yürüyüş gibi ele alınır (v)
    // Φ = [[I, I dt], [0, I]]. Önce konum bloğu, sonra çapraz bloklar, en son hız.
    const dt2 = dt * dt;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      P[i][j] += dt * (P[i + 3][j] + P[i][j + 3]) + dt2 * P[i + 3][j + 3];
    }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      P[i][j + 3] += dt * P[i + 3][j + 3];
      P[j + 3][i] = P[i][j + 3];
    }
    for (let i = 0; i < 3; i++) {
      P[i][i] += q * dt2 * dt / 3;
      P[i][i + 3] += q * dt2 / 2;
      P[i + 3][i] = P[i][i + 3];
      P[i + 3][i + 3] += q * dt;
    }
    this.tCov = t;
  }
  // skaler ölçüm: h (6), y = z − tahmin (yenilik), R gürültü varyansı. Döner { ok, nis }
  scalar(h, y, Rv, gate = NAV.GATE) {
    const P = this.P, ph = this.ph;
    let S = Rv;
    for (let i = 0; i < 6; i++) {
      let v = 0;
      for (let j = 0; j < 6; j++) v += P[i][j] * h[j];
      ph[i] = v;
      S += h[i] * v;
    }
    if (!(S > 0) || !Number.isFinite(S) || !Number.isFinite(y) || Rv < 0) return { ok: false, nis: Infinity, S };
    const nis = y / Math.sqrt(S);
    if (Math.abs(nis) > gate) return { ok: false, nis, S };
    // P − (P h)(P h)ᵀ/S simetrik. Yalnız alt üçgen hesaplanır.
    for (let i = 0; i < 6; i++) {
      const gain = ph[i] / S;
      this.e[i] += gain * y;
      for (let j = 0; j <= i; j++) P[j][i] = P[i][j] = P[i][j] - gain * ph[j];
    }
    return { ok: true, nis, S };
  }
  // Ölçümler, fizik adımlarının bittiği anlara göre kaymasın. Atlanan döngüye sahte veri eklenmez.
  due(t) { return t >= this.epoch + (this.cycle + 1) * NAV.DT - 1e-9; }
  sample(sensor, cfg, h) {
    const random = rng(sampleSeed(this.seed, this.cycle, channels[sensor]));
    if (random.u() < cfg.drop) return null;
    let bias = 0;
    for (const f of this.faults[sensor]) {
      if ((f.below != null && h >= f.below) || (f.above != null && h <= f.above)) continue;
      if (f.drop) return null;
      bias += f.bias || 0;
    }
    return { bias, normal: random.normal };
  }
  // Rf: yerel eksenler, h: gerçek irtifa (m), vrel: yüzeye göre hız (km/s).
  measure(t, { Rf, h, vrel, radial = Rf[2] }) {
    if (!this.due(t)) return;
    const cycle = Math.floor((t - this.epoch + 1e-9) / NAV.DT);
    if (cycle !== this.cycle + 1) this.st.alt.ys.length = 0;
    this.cycle = cycle;
    this.covProp(t);
    const { ALT, VEL, TRN } = this.cfg;
    const alt = this.st.alt;
    const radar = !alt.dead && h < ALT.hOn ? this.sample('alt', ALT, h) : null;
    if (radar) this.altitude(t, h, radial, radar);
    else alt.ys.length = 0;

    if (h < VEL.hOn) {
      const vel = this.sample('vel', VEL, h);
      if (vel) {
        if (!this.st.vel.on) this.note(t, 'NAV_VEL', `İniş radarı: hız verisi alındı (${(h / 1000).toFixed(1)} km)`);
        this.vector(this.st.vel, Rf, 3, vel, Math.max(VEL.sig0, VEL.sigRel * norm(vrel) * 1000));
      }
    }
    if (!TRN) return;
    const trn = this.st.trn;
    if (h < TRN.hOn && h > TRN.hOff) {
      const camera = this.sample('trn', TRN, h);
      if (camera) {
        if (!trn.on) this.note(t, 'NAV_TRN', `Arazi göreli seyrüsefer (kamera + harita) devrede (${(h / 1000).toFixed(1)} km)`);
        this.vector(trn, Rf, 0, camera, Math.max(TRN.sig0, TRN.sigRel * h));
      }
    } else if (trn.on && h <= TRN.hOff && !trn.off) {
      trn.off = true;
      this.note(t, 'NAV_TRN', `Arazi göreli seyrüsefer bitti (${h.toFixed(0)} m): son metreler IMU, radar irtifa ve hızıyla`);
    }
  }
  // Gerçek konum/hız her iki tarafta aynıdır, yenilikte birbirini götürür.
  vector(state, axes, offset, sample, sigma) {
    state.on = true;
    const e = this.e, row = [0, 0, 0, 0, 0, 0];
    for (const axis of axes) {
      let y = sample.bias + sigma * sample.normal();
      for (let i = 0; i < 3; i++) {
        row[offset + i] = axis[i];
        y -= axis[i] * e[offset + i];
      }
      state.n++;
      if (!this.scalar(row, y, sigma * sigma).ok) state.nRej++;
    }
  }
  altitude(t, h, up, sample) {
    const A = this.st.alt, cfg = this.cfg.ALT;
    if (!A.on) this.note(t, 'NAV_ALT', `İniş radarı: irtifa verisi alındı (${(h / 1000).toFixed(1)} km)`);
    A.on = true;
    const sig = Math.max(cfg.sig0, cfg.sigRel * h), row = [...up, 0, 0, 0];
    const err = dot(up, this.e), y = this.bAlt + sample.bias + sample.normal() * sig - err;
    const r = this.scalar(row, y, sig * sig);
    A.n++;
    if (r.ok) { A.ys.length = 0; return; }
    A.nRej++;
    const ys = A.ys;
    if (!ys.length) this.note(t, 'NAV_REJ', `Makullük sınaması: altimetre kestirimden ${y.toFixed(1)} m sapıyor (${Math.abs(r.nis).toFixed(1)}σ), veri reddedildi`);
    if (ys.length === NAV.PERSIST) ys.shift();
    ys.push(y);
    if (!this.persist || ys.length < NAV.PERSIST) return;
    const m = ys.reduce((s, x) => s + x, 0) / ys.length;
    const sd = Math.sqrt(ys.reduce((s, x) => s + (x - m) ** 2, 0) / ys.length);
    if (sd >= 3 * sig + 0.05 * Math.abs(m)) return;
    const hEst = h + err;
    if (hEst > NAV.H_TERRAIN) {
      const v = m * m;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) this.P[i][j] += v * up[i] * up[j];
      this.scalar(row, y, sig * sig, Infinity);
      this.note(t, 'NAV_ACCEPT', `Altimetre ${NAV.PERSIST * NAV.DT} s tutarlı biçimde ${m.toFixed(0)} m farklı ölçüyor: arazi kabartması sayıldı, veri yeniden kabul edildi`);
      ys.length = 0;
    } else {
      A.dead = true;
      this.note(t, 'NAV_FAULT', `Altimetre arızalı sayıldı (${NAV.PERSIST * NAV.DT} s boyunca ${m.toFixed(0)} m tutarlı sapma, ${(hEst).toFixed(0)} m irtifada): iniş IMU, hız ölçer ve TRN ile sürüyor`);
    }
  }
  // kestirim (km, km/s): gerçek + hata
  estimate(rs, vs) { const e = this.e; return [add(rs, scale(e.slice(0, 3), 1e-3)), add(vs, scale(e.slice(3), 1e-3))]; }
  // Konum kovaryansının yerel yatay düzlemdeki izi, m².
  horizontalVariance(up) {
    let variance = 0;
    for (let i = 0; i < 3; i++) {
      variance += this.P[i][i];
      for (let j = 0; j < 3; j++) variance -= up[i] * this.P[i][j] * up[j];
    }
    return Math.max(0, variance);
  }
  sigma() { const P = this.P; return { pos: Math.sqrt(P[0][0] + P[1][1] + P[2][2]), vel: Math.sqrt(P[3][3] + P[4][4] + P[5][5]) }; }
}
