// Sinematik kamera düzenekleri (cinema.js'ten ayrıldı): çekimin ayarları ve çekim içindeki konumdan kamera pozu { eye, target, up, fov }.
//   LVLH (araç çevresi), gövde çerçevesi (motor yakın planı), omuz üstü (Dünya/Ay arkada), iniş yeri (yerden), geniş (Dünya/Ay/Sistem), kullanıcının uydusu.
//   Ayrıca çekim içi düzenek seçimi ve pozun son rötuşları: yüzeyin üstünde tutma, yana kaydırma, el kamerası titreşimi.
import * as THREE from 'three';
import * as E from './engine.js';
import { VIEW } from './moonsite.js';
import { clamp, lerp, smooth, ara } from './cinemath.js';

const { add, sub, scale, dot, cross, norm, unit } = E;
const KM = 0.001;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const arr = (v) => [v.x, v.y, v.z];
const DUNYA = [0, 0, 0];

// ---------------------------------------------------------------- araç çerçeveleri ve düzenek yardımcıları
// etkin motor çıkışının, yığının üst ve alt ucunun gövde z'si (m): scene.js place/yığın düzeniyle aynı
function stackZ(W, x) {
  const P = W.place, k = x.k || 0, last = W.nStages - 1, orbVar = W.nStages > 2;
  const top = 3.05 + (orbVar ? P.orb.len : 0);
  let engine = -top + P.stage.exitZ;
  if (k === last) engine = P.lander.exitZ;
  else if (orbVar && k === 1) engine = -3.05 + P.orb.exitZ;
  const bottom = k === last ? -2.9 : engine;
  return { engine, mid: (1.1 + bottom) / 2 };
}
// kamera pozunu mevcut (VEHICLE/EARTH/MOON/SYSTEM/EMB/SITE) kamera kipiyle hesapla: scene.cameraPose'u geçici cam ile çağırır
function viaCam(c, cam) {
  const W = c.W, cur = W.cam;
  W.cam = { ...cur, ...cam };
  try { return W.cameraPose(c.x, c.info); } finally { W.cam = cur; }
}
// gövde eksenlerinde verilen nokta/yön (m → ICRF vektörü, km)
const govdeden = (q, x, y, z) => arr(V([x * KM, y * KM, z * KM]).applyQuaternion(q));
// bakış noktasının ağırlık merkezinden ötelemesi, gövde ekseni boyunca ('mid': yığın ortası)
const bakisOtesi = (c, look) => govdeden(c.q, 0, 0, look === 'mid' ? stackZ(c.W, c.x).mid : look);
const hedef = (c, p) => add(c.info.vehPos, bakisOtesi(c, p.look || 0));
const cisimMerkezi = (c, p) => (p.body === 'M' ? c.info.rm : DUNYA);
// v'yi birim eksen u çevresinde a kadar döndür (Rodrigues)
function dondur(v, u, a) {
  const co = Math.cos(a);
  return add(add(scale(v, co), scale(cross(u, v), Math.sin(a))), scale(u, dot(u, v) * (1 - co)));
}

// ---------------------------------------------------------------- düzenekler: her biri (c, p, e) → { eye, target, up, fov }; c: bağlam, p: çekim ayarları (sayı ya da [ilk, son]), e: yumuşatılmış τ
export const RIG = {
  // araç çevresinde LVLH küresel (az, el, dist km); look: gövde ekseni boyunca bakış noktası ('mid': yığın ortası)
  lvlh(c, p, e) {
    const pose = viaCam(c, { mode: 'VEHICLE', az: ara(p.az, e), el: ara(p.el, e), dist: ara(p.dist, e) });
    if (p.look !== undefined) {
      const o = bakisOtesi(c, p.look);
      pose.eye = add(pose.eye, o);
      pose.target = add(pose.target, o);
    }
    pose.fov = ara(p.fov, e);
    return pose;
  },
  // gövde çerçevesinde: eye/tgt = [başlangıç, bitiş] (m); ref:'engine' ise z, etkin motor çıkışına göre ölçülür; up: 'local' (dikey) | 'body'
  body(c, p, e) {
    const S = stackZ(c.W, c.x), rz = p.ref ? S[p.ref] : 0;
    const nokta = ([a, b]) => add(c.info.vehPos, govdeden(c.q, lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e) + rz));
    const up = p.up === 'body' ? arr(V([0, 1, 0]).applyQuaternion(c.q)) : c.f.up;
    return { eye: nokta(p.eye), target: nokta(p.tgt), up, fov: ara(p.fov, e) };
  },
  // omuz üstü: kamera Dünya/Ay'ın görünen tarafında araçtan "uzakta" durur (araç ön planda, cisim arkada); dist/side/lift metre
  ots(c, p, e) {
    const away = unit(sub(c.info.vehPos, cisimMerkezi(c, p))), vel = sub(c.x.v, p.body === 'M' ? E.moonVel(c.x.t) : DUNYA);
    let lat = cross(away, unit(vel));
    if (norm(lat) < 1e-6) lat = cross(away, [0, 0, 1]);
    lat = unit(lat);
    const up = unit(cross(lat, away)), tgt = hedef(c, p), dist = ara(p.dist, e);
    const eye = add(add(add(tgt, scale(away, dist * KM)), scale(lat, ara(p.side, e) * KM)), scale(up, ara(p.lift, e) * KM));
    return { eye, target: add(tgt, scale(away, -ara(p.aim, e) * dist * KM)), up, fov: ara(p.fov, e) };
  },
  // yerden: iniş yerinin yaklaşma eksenli çerçevesinde (x ileri, y yan, h yükseklik; m) sabit gözlemci; araca bakar (fixed: iniş noktasına bakar, tripod: araç kadraja iner), görüş açısı mesafeye göre
  ground(c, p, e) {
    const yer = VIEW.site.icrf(c.x.t), up = unit(yer), s = add(c.info.rm, yer);
    const ax = c.info.drAxis || unit(cross([0, 0, 1], up)), xx = unit(sub(ax, scale(up, dot(ax, up)))), yy = cross(up, xx);
    const eye = add(s, add(add(scale(xx, ara(p.x, e) * KM), scale(yy, ara(p.y, e) * KM)), scale(up, ara(p.h, e) * KM)));
    const target = add(p.fixed ? s : c.info.vehPos, scale(up, (ara(p.aimUp, e) || 0) * KM)), dM = norm(sub(target, eye)) * 1000;
    const fov = clamp(2 * Math.atan(ara(p.frame, e) / Math.max(5, dM)) * 180 / Math.PI, p.fovMin || 12, p.fovMax || 55);
    return { eye, target, up, fov };
  },
  // Dünya/Ay/Sistem etrafında geniş: cam = { mode, az, el, dist } (ya da (c, e) → cam); fov
  wide(c, p, e) {
    const cam = typeof p.cam === 'function' ? p.cam(c, e) : Object.fromEntries(Object.entries(p.cam).map(([k, v]) => [k, ara(v, e)]));
    const pose = viaCam(c, cam), tilt = typeof p.tilt === 'function' ? p.tilt(c, e, cam) : ara(p.tilt, e) || 0;
    if (tilt) {                                                       // bakışı yukarı/aşağı yatır (cismin kadrajda alçak durması): kamera sağ ekseni etrafında döndür
      const dir = sub(pose.target, pose.eye), len = norm(dir), up = unit(cross(unit(cross(dir, pose.up)), dir));
      pose.target = add(pose.eye, scale(add(scale(unit(dir), Math.cos(tilt)), scale(up, Math.sin(tilt))), len));
    }
    pose.fov = ara(p.fov, e);
    return pose;
  },
  // aydınlık takip: kamera aracın Güneş'in aydınlattığı tarafında, hedef cismin (Ay/Dünya) ters yönünden bakar — araç ön planda aydınlık, cisim arkada.
  // sun: Güneş yönünün ağırlığı (cismin ters yönü 1); az: kamera yönünü cisim ekseni çevresinde döndürür (rad); aim: bakışı cisme doğru kaydırır (uzaklığın katı)
  sunChase(c, p, e) {
    const veh = c.info.vehPos, bU = unit(sub(cisimMerkezi(c, p), veh)), sU = unit(sub(E.sunPos(c.x.t), veh));
    const dir = unit(dondur(unit(add(scale(sU, ara(p.sun, e)), scale(bU, -1))), bU, ara(p.az, e)));
    const tgt = hedef(c, p), d = ara(p.dist, e) * KM;
    const dik = sub([0, 0, 1], scale(dir, dir[2])), up = norm(dik) < 1e-6 ? [0, 1, 0] : unit(dik);
    return { eye: add(tgt, scale(dir, d)), target: add(tgt, scale(bU, ara(p.aim, e) * d)), up, fov: ara(p.fov, e) };
  },
  // kullanıcının uydusu (usersat.js): uydunun yörünge çerçevesinde (LVLH) küresel; uzaklık uydu boyunun k katı (en az min km), yukarısı radyal (Dünya altta)
  sat(c, p, e) {
    const S = c.sat;
    if (!S) return RIG.lvlh(c, { az: [2.35, 3.05], el: [0.24, 0.13], dist: [0.075, 0.048], fov: [34, 30], look: 'mid' }, e);
    // aydınlık taraf: temel yön, yörünge normali (araç uydunun arkasında) ile Güneş yönünün ortası; az/el bu yönün çevresinde süzülür
    const { R, S: Sv, W } = S.cer, sun = unit(sub(E.sunPos(c.x.t), S.pos)), b = unit(add(W, scale(sun, 1.1)));
    const az = Math.atan2(dot(b, W), dot(b, Sv)) + ara(p.az, e);
    const el = clamp(Math.asin(clamp(dot(b, R), -1, 1)) * 0.5 + ara(p.el, e), -0.5, 0.7);
    const d = Math.max(ara(p.min, e), S.boy * KM * ara(p.k, e));
    const dir = add(add(scale(Sv, Math.cos(el) * Math.cos(az)), scale(W, Math.cos(el) * Math.sin(az))), scale(R, Math.sin(el)));
    return { eye: add(S.pos, scale(dir, d)), target: S.pos, up: R, fov: ara(p.fov, e) };
  },
  // yapımcının "geniş" kamerası (producer.js camRig): araç cisme yakınken Dünya ya da Ay bütünüyle (Güneş'in aydınlattığı yüz kameraya dönük, uzaklık aracınkine göre:
  // araç kadrajda kalır), yolculukta (iki cisimden de uzak) Dünya–Ay sistemi yukarıdan; yavaş süzülme
  wideBody(c, p, e) {
    const x = c.x, rm = E.moonPos(x.t), rE = norm(x.r), rM = norm(sub(x.r, rm));
    let cam = { mode: 'SYSTEM', az: lerp(-1.75, -1.4, e), el: lerp(0.95, 0.7, e), dist: lerp(700000, 560000, e) };
    if (p.body === 'M' && rM < 30000) cam = lightCam(x, lerp(1, 0.8, e) * Math.max(6600, rM * 2.2), 0.9, 0.3, lerp(0.7, 0.35, e), 0.24, 'MOON', rm);
    else if (p.body !== 'M' && rE < 45000) cam = lightCam(x, lerp(1, 0.83, e) * Math.max(17500, rE * 2.2), 0.85, 0.35, lerp(-0.3, 0.25, e), 0.14);
    const pose = viaCam(c, cam);
    pose.fov = p.fov || 42;
    return pose;
  },
};

// Güneş'in aydınlattığı yüz kameraya dönük bakış: göz yönü = Güneş ve araç yönlerinin ağırlıklı toplamı (Dünya merkezli)
export function lightCam(x, dist, wSun, wVeh, dAz = 0, dEl = 0, mode = 'EARTH', cen = DUNYA) {
  const d = unit(add(scale(unit(sub(E.sunPos(x.t), cen)), wSun), scale(unit(sub(x.r, cen)), wVeh)));
  return { mode, az: Math.atan2(d[1], d[0]) + dAz, el: clamp(Math.asin(clamp(d[2], -1, 1)) + dEl, -1.4, 1.4), dist };
}
// Dünya kıyısı bileşimi: araç görünen diskin kıyısına yakın, Güneş'in aydınlattığı yüz kameraya dönük (açılış çekimi)
export function limbCam(x, dist, theta) {
  const u = unit(x.r), s = unit(E.sunPos(x.t)), w = unit(sub(s, scale(u, dot(s, u))));
  const ev = add(scale(u, Math.cos(theta)), scale(w, Math.sin(theta)));
  return { mode: 'EARTH', az: Math.atan2(ev[1], ev[0]), el: Math.asin(clamp(ev[2], -1, 1)), dist };
}

// ---------------------------------------------------------------- çekimin o andaki pozu
// çok düzenekli çekimde (rigs: { to, rig }) τ'nun düştüğü parça
function parcaNo(rigs, tau) {
  let i = 0;
  while (i < rigs.length - 1 && tau > rigs[i].to) i++;
  return i;
}
// c: bağlam (W, x, info, q, f, sat), s: çekim, tau: çekim içindeki konum 0–1, sallanti: el kamerası titreşimi (0: yok), t: gösterim saati (s)
export function cekimPozu(c, s, tau, sallanti, t) {
  let r = s.rig, k = smooth(tau);
  if (s.rigs) {
    const i = parcaNo(s.rigs, tau), lo = i ? s.rigs[i - 1].to : 0;
    r = s.rigs[i].rig;
    k = smooth((tau - lo) / Math.max(1e-6, s.rigs[i].to - lo));
  }
  const pose = RIG[r.type](c, r, k), yaw = ara(r.yaw, k);
  if (c.info.central === 'M') yuzeyinUstunde(pose, c.info.rm);
  if (yaw) yanaKaydir(pose, yaw);
  if (sallanti > 0) titret(pose, sallanti, t);
  return pose;
}
// Ay yüzeyinin altına inen kamera (motor yakın planı, eksi yükseklikli özel kamera; araç alçalırken) yüzeyin 2 m üstünde kalır
function yuzeyinUstunde(pose, rm) {
  const d = sub(pose.eye, rm), n = norm(d), enAz = VIEW.site.r + 0.002;
  if (n < enAz) pose.eye = add(rm, scale(d, enAz / n));
}
// bakışı dikey eksen etrafında döndür: özneyi kadrajın bir yanına kaydırır (bindirme metni için yer)
function yanaKaydir(pose, yaw) {
  pose.target = add(pose.eye, dondur(sub(pose.target, pose.eye), unit(pose.up), yaw));
}
// el kamerası titreşimi (iki sinüs toplamı)
function titret(pose, guc, t) {
  const n1 = Math.sin(t * 7.3) + 0.6 * Math.sin(t * 13.9 + 1.7), n2 = Math.sin(t * 6.1 + 0.5) + 0.6 * Math.sin(t * 15.3 + 2.3);
  const dir = sub(pose.target, pose.eye), len = norm(dir), sag = unit(cross(dir, pose.up)), yukari = unit(cross(sag, dir));
  pose.target = add(pose.eye, add(dir, add(scale(sag, len * 0.0016 * guc * n1), scale(yukari, len * 0.0016 * guc * n2))));
}
