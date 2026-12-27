// LS19 sinematik "fragman" yönetmeni: görevi baştan oynatır, çekim listesine göre kamerayı ve zaman hızını yönetir, bölüm kartlarını gösterir.
//   · Çekimler görev planındaki olaylara (INS, TLI, SEP, MCC, LOI, DOI, SEP2, PDI, INDI) bağlıdır; her çekimin gerçek süresi (dur) ve "gerçek süre → benzetim zamanı" eğrisi (T) vardır.
//   · Zaman hızı kapalı çevrim: istenen benzetim zamanı eğrisinden ileri besleme + hata düzeltmesi (fizik worker'ına 'warp' komutu); yakış sırasında sınır, böylece yakışlar atlanmaz.
//   · Kamera düzenekleri: LVLH (araç çevresi), gövde çerçevesi (motor yakın planı), omuz üstü (Dünya/Ay arkada), iniş yeri (yerden), geniş (Dünya/Ay/Sistem). scene.js 'CINE' kipi bunları çağırır.
//   · Bindirmeler cinemaui.js + css/cinema.css; son işlem (bloom, film) scene.js setCinematic → post.js.
//   · Yapımcı kurgusu (producer.js, "Yapımcı masası"): bölümleri açıp kapar, kamerayı, uzunluğu, metinleri, tempoyu, görünümü ve sesi seçer; fizik ve olay sırası değişmez.
import * as THREE from 'three';
import * as E from './engine.js';
import { VIEW } from './moonsite.js';
import { ellipsoidAlt } from './geo.js';
import { LANDING_PHASES as POWERED } from './telemetry.js';
import { CineUI } from './cinemaui.js';
import { fmtDur, fmtOku } from './format.js';
import { rocketOf } from './rockets.js';
import { CineAudio } from './cineaudio.js';
import { LOC, translateText, isEn, t as tr } from './i18n.js';
import { normalize, loadCut, applyCut, filmLook, loadFonts, GROUPS, GROUP_OF } from './producer.js';
import { uydumEtkin as uydum } from './usersat.js';
import { uydumSahneKur } from './usermodel.js';

const { add, sub, scale, dot, cross, norm, unit } = E;
const KM = 0.001;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); };
const fmt = (x, d = 0) => (Number.isFinite(x) ? x.toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const arr = (v) => [v.x, v.y, v.z];

// ---------------------------------------------------------------- tekdüze monoton kübik (PCHIP): gerçek süre (τ) → benzetim zamanı; türevi ileri besleme zaman hızıdır
export function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = Math.max(1e-9, xs[i + 1] - xs[i]); d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  const end = (h0, h1, d0, d1) => { let s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); if (Math.sign(s) !== Math.sign(d0)) s = 0; else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(s) > 3 * Math.abs(d0)) s = 3 * d0; return s; };
  if (n === 2) m[0] = m[1] = d[0];
  else {
    for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); } }
    m[0] = end(h[0], h[1], d[0], d[1]); m[n - 1] = end(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
  }
  return (x) => {
    x = clamp(x, xs[0], xs[n - 1]); let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
    const dy = ((6 * t2 - 6 * t) * ys[i] + (3 * t2 - 4 * t + 1) * h[i] * m[i] + (-6 * t2 + 6 * t) * ys[i + 1] + (3 * t2 - 2 * t) * h[i] * m[i + 1]) / h[i];
    return [y, Math.max(0, dy)];
  };
}

// ---------------------------------------------------------------- araç çerçeveleri ve düzenek yardımcıları
// etkin motor çıkışının, yığının üst ve alt ucunun gövde z'si (m): scene.js place/yığın düzeniyle aynı
function stackZ(W, x) {
  const P = W.place, k = x.k || 0, nSt = W.nStages, last = nSt - 1, orbLen = nSt > 2 ? P.orb.len : 0, top = 3.05 + orbLen;
  const engine = k === last ? P.lander.exitZ : (nSt > 2 && k === 1) ? -3.05 + P.orb.exitZ : -top + P.stage.exitZ;
  const bottom = k === last ? -2.9 : engine;
  return { engine, top: 1.1, bottom, mid: (1.1 + bottom) / 2 };
}
// kamera pozunu mevcut (VEHICLE/EARTH/MOON/SYSTEM/EMB/SITE) kamera kipiyle hesapla: scene.cameraPose'u geçici cam ile çağırır
function viaCam(W, x, info, cam) {
  const cur = W.cam; W.cam = { ...cur, ...cam }; let p; try { p = W.cameraPose(x, info); } finally { W.cam = cur; } return p;
}
const shiftPose = (p, off) => ({ ...p, eye: add(p.eye, off), target: add(p.target, off) });
// ağırlık merkezine göre gövde ekseni z boyunca öteleme (ICRF vektörü, km)
const bodyOff = (q, z) => arr(V([0, 0, z * KM]).applyQuaternion(q));

// ---------------------------------------------------------------- düzenekler: her biri (c, p, e) → { eye, target, up, fov }; c: bağlam, p: çekim parametreleri, e: yumuşatılmış τ
const RIG = {
  // araç çevresinde LVLH küresel (az, el, dist km); look: gövde ekseni boyunca bakış noktası ('mid': yığın ortası)
  lvlh(c, p, e) {
    const a = (k) => (Array.isArray(p[k]) ? lerp(p[k][0], p[k][1], e) : p[k]);
    let pose = viaCam(c.W, c.x, c.info, { mode: 'VEHICLE', az: a('az'), el: a('el'), dist: a('dist') });
    if (p.look !== undefined) { const z = p.look === 'mid' ? stackZ(c.W, c.x).mid : p.look; pose = shiftPose(pose, bodyOff(c.q, z)); }
    return { ...pose, fov: a('fov') };
  },
  // gövde çerçevesinde: eye/tgt = [başlangıç, bitiş] (m); ref:'engine' ise z, etkin motor çıkışına göre ölçülür; up: 'local' (dikey) | 'body'
  body(c, p, e) {
    const S = stackZ(c.W, c.x), rz = p.ref === 'engine' ? S.engine : p.ref === 'mid' ? S.mid : 0;
    const lerp3 = (a, b) => [lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e)];
    const E3 = lerp3(p.eye[0], p.eye[1]), T3 = lerp3(p.tgt[0], p.tgt[1]);
    const eye = add(c.info.vehPos, arr(V([E3[0] * KM, E3[1] * KM, (E3[2] + rz) * KM]).applyQuaternion(c.q)));
    const target = add(c.info.vehPos, arr(V([T3[0] * KM, T3[1] * KM, (T3[2] + rz) * KM]).applyQuaternion(c.q)));
    const up = p.up === 'body' ? arr(V([0, 1, 0]).applyQuaternion(c.q)) : c.f.up;
    return { eye, target, up, fov: lerp(p.fov[0], p.fov[1], e) };
  },
  // omuz üstü: kamera Dünya/Ay'ın görünen tarafında araçtan "uzakta" durur (araç ön planda, cisim arkada); dist/side/lift metre
  ots(c, p, e) {
    const a = (k) => (Array.isArray(p[k]) ? lerp(p[k][0], p[k][1], e) : p[k]);
    const cen = p.body === 'M' ? c.info.rm : [0, 0, 0], away = unit(sub(c.info.vehPos, cen));
    const vel = sub(c.x.v, p.body === 'M' ? E.moonVel(c.x.t) : [0, 0, 0]);
    let lat = cross(away, unit(vel)); if (norm(lat) < 1e-6) lat = cross(away, [0, 0, 1]); lat = unit(lat);
    const up2 = unit(cross(lat, away));
    const z = p.look === 'mid' ? stackZ(c.W, c.x).mid : 0, tgt = add(c.info.vehPos, bodyOff(c.q, z));
    const eye = add(add(add(tgt, scale(away, a('dist') * KM)), scale(lat, a('side') * KM)), scale(up2, a('lift') * KM));
    return { eye, target: add(tgt, scale(away, -a('aim') * a('dist') * KM)), up: up2, fov: a('fov') };
  },
  // yerden: iniş yerinin yaklaşma eksenli çerçevesinde (x ileri, y yan, h yükseklik; m) sabit gözlemci; araca bakar (fixed: iniş noktasına bakar, tripod: araç kadraja iner), görüş açısı mesafeye göre
  ground(c, p, e) {
    const a = (k) => (Array.isArray(p[k]) ? lerp(p[k][0], p[k][1], e) : p[k]);
    const t = c.x.t, up = unit(VIEW.site.icrf(t)), s = add(c.info.rm, VIEW.site.icrf(t));
    const ax = c.info.drAxis || unit(cross([0, 0, 1], up)), xx = unit(sub(ax, scale(up, dot(ax, up)))), yy = cross(up, xx);
    const obs = add(s, add(add(scale(xx, a('x') * KM), scale(yy, a('y') * KM)), scale(up, a('h') * KM)));
    const tgt = add(p.fixed ? s : c.info.vehPos, scale(up, (a('aimUp') || 0) * KM)), dM = norm(sub(tgt, obs)) * 1000;
    const fov = clamp(2 * Math.atan(a('frame') / Math.max(5, dM)) * 180 / Math.PI, p.fovMin || 12, p.fovMax || 55);
    return { eye: obs, target: tgt, up, fov };
  },
  // Dünya/Ay/Sistem etrafında geniş: cam = { mode, az, el, dist } (ya da (c, e) → cam); fov
  wide(c, p, e) {
    const cam = typeof p.cam === 'function' ? p.cam(c, e) : Object.fromEntries(Object.entries(p.cam).map(([k, v]) => [k, Array.isArray(v) ? lerp(v[0], v[1], e) : v]));
    const pose = viaCam(c.W, c.x, c.info, cam);
    const tilt = typeof p.tilt === 'function' ? p.tilt(c, e, cam) : Array.isArray(p.tilt) ? lerp(p.tilt[0], p.tilt[1], e) : (p.tilt || 0);
    if (tilt) {                                                       // bakışı yukarı/aşağı yatır (cismin kadrajda alçak durması): kamera sağ ekseni etrafında döndür
      const dir = sub(pose.target, pose.eye), len = norm(dir), r = unit(cross(dir, pose.up)), up = unit(cross(r, dir));
      pose.target = add(pose.eye, scale(add(scale(unit(dir), Math.cos(tilt)), scale(up, Math.sin(tilt))), len));
    }
    return { ...pose, fov: Array.isArray(p.fov) ? lerp(p.fov[0], p.fov[1], e) : p.fov };
  },
};

// aydınlık takip: kamera aracın Güneş'in aydınlattığı tarafında, hedef cismin (Ay/Dünya) ters yönünden bakar — araç ön planda aydınlık, cisim arkada.
// sun: Güneş yönünün ağırlığı (cismin ters yönü 1); az: kamera yönünü cisim ekseni çevresinde döndürür (rad); aim: bakışı cisme doğru kaydırır (uzaklığın katı)
RIG.sunChase = (c, p, e) => {
  const a = (k) => (Array.isArray(p[k]) ? lerp(p[k][0], p[k][1], e) : p[k]);
  const veh = c.info.vehPos, cen = p.body === 'M' ? c.info.rm : [0, 0, 0], bU = unit(sub(cen, veh)), sU = unit(sub(E.sunPos(c.x.t), veh));
  let dir = unit(add(scale(sU, a('sun')), scale(bU, -1)));
  const az = a('az'), cz = Math.cos(az), sz = Math.sin(az), kd = dot(bU, dir);      // Rodrigues: cisim ekseni çevresinde döndür
  dir = unit(add(add(scale(dir, cz), scale(cross(bU, dir), sz)), scale(bU, kd * (1 - cz))));
  const z = p.look === 'mid' ? stackZ(c.W, c.x).mid : 0, tgt0 = add(veh, bodyOff(c.q, z)), d = a('dist') * KM;
  let up = sub([0, 0, 1], scale(dir, dir[2])); up = norm(up) < 1e-6 ? [0, 1, 0] : unit(up);
  return { eye: add(tgt0, scale(dir, d)), target: add(tgt0, scale(bU, a('aim') * d)), up, fov: a('fov') };
};
// kullanıcının uydusu (usersat.js): uydunun yörünge çerçevesinde (LVLH) küresel; uzaklık uydu boyunun k katı (en az min km), yukarısı radyal (Dünya altta)
RIG.sat = (c, p, e) => {
  const S = c.sat; if (!S) return RIG.lvlh(c, { az: [2.35, 3.05], el: [0.24, 0.13], dist: [0.075, 0.048], fov: [34, 30], look: 'mid' }, e);
  const a = (k) => (Array.isArray(p[k]) ? lerp(p[k][0], p[k][1], e) : p[k]);
  // aydınlık taraf: temel yön, yörünge normali (araç uydunun arkasında) ile Güneş yönünün ortası; az/el bu yönün çevresinde süzülür
  const { R, S: Sv, W } = S.cer, sun = unit(sub(E.sunPos(c.x.t), S.pos)), b = unit(add(W, scale(sun, 1.1)));
  const az0 = Math.atan2(dot(b, W), dot(b, Sv)), el0 = Math.asin(clamp(dot(b, R), -1, 1)) * 0.5;
  const az = az0 + a('az'), el = clamp(el0 + a('el'), -0.5, 0.7), d = Math.max(a('min'), S.boy * KM * a('k'));
  const dir = add(add(scale(Sv, Math.cos(el) * Math.cos(az)), scale(W, Math.cos(el) * Math.sin(az))), scale(R, Math.sin(el)));
  return { eye: add(S.pos, scale(dir, d)), target: S.pos, up: R, fov: a('fov') };
};
// yapımcının "geniş" kamerası (producer.js camRig): araç cisme yakınken Dünya ya da Ay bütünüyle (Güneş'in aydınlattığı yüz kameraya dönük, uzaklık aracınkine göre:
// araç kadrajda kalır), yolculukta (iki cisimden de uzak) Dünya–Ay sistemi yukarıdan; yavaş süzülme
RIG.wideBody = (c, p, e) => {
  const rm = E.moonPos(c.x.t), rE = norm(c.x.r), rM = norm(sub(c.x.r, rm));
  let cam;
  if (p.body === 'M' && rM < 30000) cam = lightCam(c.x, lerp(1, 0.8, e) * Math.max(6600, rM * 2.2), 0.9, 0.3, lerp(0.7, 0.35, e), 0.24, 'MOON', rm);
  else if (p.body !== 'M' && rE < 45000) cam = lightCam(c.x, lerp(1, 0.83, e) * Math.max(17500, rE * 2.2), 0.85, 0.35, lerp(-0.3, 0.25, e), 0.14);
  else cam = { mode: 'SYSTEM', az: lerp(-1.75, -1.4, e), el: lerp(0.95, 0.7, e), dist: lerp(700000, 560000, e) };
  return { ...viaCam(c.W, c.x, c.info, cam), fov: p.fov || 42 };
};
// Güneş'in aydınlattığı yüz kameraya dönük bakış: göz yönü = Güneş ve araç yönlerinin ağırlıklı toplamı (Dünya merkezli)
export function lightCam(x, dist, wSun, wVeh, dAz = 0, dEl = 0, mode = 'EARTH', cen = [0, 0, 0]) {
  const d = unit(add(scale(unit(sub(E.sunPos(x.t), cen)), wSun), scale(unit(sub(x.r, cen)), wVeh)));
  return { mode, az: Math.atan2(d[1], d[0]) + dAz, el: clamp(Math.asin(clamp(d[2], -1, 1)) + dEl, -1.4, 1.4), dist };
}
// Dünya kıyısı bileşimi: araç görünen diskin kıyısına yakın, Güneş'in aydınlattığı yüz kameraya dönük (açılış çekimi)
export function limbCam(x, dist, theta) {
  const u = unit(x.r), s = unit(E.sunPos(x.t));
  const w = unit(sub(s, scale(u, dot(s, u))));
  const ev = add(scale(u, Math.cos(theta)), scale(w, Math.sin(theta)));
  return { mode: 'EARTH', az: Math.atan2(ev[1], ev[0]), el: Math.asin(clamp(ev[2], -1, 1)), dist };
}

// ---------------------------------------------------------------- kalkış açılışı (ascentplay.js sessiz kipte oynar; hız buradan)
// Kalkış zaman hızı (gerçek uçuş saniyesine göre): geri sayım ve kalkış (kule, ilk saniyeler) gerçek zamanda; her ayrılmanın (kademe, yan/katı itici, burun
// kaportası, kaçış kulesi: araç üstü kameradan görünür) çevresi yavaş; aralar ×24, son ayrılmadan sonra ×50. Geçişler uzaklığa göre doğrusal rampadır:
// pencereye d uçuş saniyesi kala hız ≈ yavaş + 2·d (ekranda ~1–2 s).
export const ASC = { FROM: -6, LIFT: 10, SLOW: 1.6, PRE: 2, POST: 4, MID: 24, LATE: 50, RAMP: 2 };
export function ascentWarp(real, events, tIns) {
  const seps = (events || []).filter((e) => (e.cut != null || e.part) && e.t > ASC.LIFT && e.t < tIns).map((e) => e.t);
  const lastSep = seps.length ? Math.max(...seps) : ASC.LIFT;
  let w = real >= lastSep + ASC.POST ? ASC.LATE : ASC.MID;
  w = Math.min(w, 1 + ASC.RAMP * Math.max(0, real - ASC.LIFT));                      // kalkıştan sonra yavaşça hızlan
  for (const t of seps) {                                                           // ayrılma penceresi [t − PRE, t + POST]
    const d = real < t - ASC.PRE ? t - ASC.PRE - real : real > t + ASC.POST ? real - t - ASC.POST : 0;
    w = Math.min(w, ASC.SLOW + ASC.RAMP * d);
  }
  return Math.max(1, Math.min(ASC.LATE, w));
}
// kalkış açılışının ekran süresi (s): hız çizelgesinin tersinin tümlevi, from → to (uçuş s; varsayılan yörüngeye giriş)
export function ascentDuration(events, tIns, from = ASC.FROM, to = tIns) {
  let sum = 0; for (let r = from; r < Math.min(to, tIns); r += 0.25) sum += Math.min(0.25, Math.min(to, tIns) - r) / ascentWarp(r + 0.125, events, tIns);
  return sum;
}

// ---------------------------------------------------------------- olay alt yazıları: görev olayları (mission.js log) ve gösterim olayları (groundnet.js)
// cueOf(e) → { text, pri } | null. pri: 3 yakış, ayrılma, Ay'ın arkası, ağ devri; 1 gölge, pasifleştirme. İstasyon devri ve kısa LOS/AOS gösterilmez (sık ve önemsiz).
const num = (m, re) => { const r = re.exec(m || ''); return r ? r.slice(1).map(fmtOku) : null; };
const NET_TXT = { NSN: 'Yakın Uzay Ağı', DSN: 'Derin Uzay Ağı', TDRS: 'TDRS' };
export function cueOf(e) {
  const k = e.key || '', m = e.msg || '';
  if (k === 'SEP-SPRING') { const d = num(m, /yaylar ([\d.,]+) m\/s/); return { text: d ? `Kelepçe bandı açıldı · yaylar ${fmt(d[0], 1)} m/s` : 'Kelepçe bandı açıldı', pri: 3 }; }
  if (k === 'SEP-TURN') return { text: 'Kademe CCAM yönelimine dönüyor', pri: 3 };
  if (k === 'SEP-CCAM') return { text: 'CCAM · kademe hidrazin iticileriyle uzaklaşıyor', pri: 3 };
  if (k === 'SEP-CCAM_END') { const d = num(m, /uzaklık ([\d.,]+) m/); return { text: d ? `CCAM tamam · iniş aracına ${fmt(d[0], 0)} m` : 'CCAM tamam', pri: 3 }; }
  if (k === 'SEP-BD') return { text: 'Kademe kalan yakıtını boşaltıyor', pri: 3 };
  if (k === 'SEP-EOM') return { text: 'TLI kademesi pasifleştirildi', pri: 1 };
  if (/^MCC-\d$/.test(k)) return { text: `${k} · rota düzeltmesi Δv ${fmt(e.dvm ?? 0, 2)} m/s`, pri: 3 };
  if (/^TCM-\d$/.test(k)) return { text: `${k} · rota düzeltmesi Δv ${fmt(e.dvm ?? 0, 2)} m/s`, pri: 3 };
  if (k === 'LOI-1_END') { if (/yarım kaldı/.test(m)) return { text: 'LOI-1 yarım kaldı', pri: 3, yarim: true }; const p = num(m, /periselen ([\d.,]+) km, aposelen ([\d.,]+) km/); return { text: p ? `LOI-1 tamam · ${fmt(p[0], 1)} × ${fmt(p[1], 1)} km` : 'LOI-1 tamam', pri: 3 }; }
  if (k === 'LOI-2') return { text: `LOI-2 · daireselleştirme Δv ${fmt(e.dvm ?? 0, 2)} m/s`, pri: 3 };
  if (k === 'LOI_END') { if (/yarım kaldı/.test(m)) return { text: 'LOI yarım kaldı', pri: 3, yarim: true }; const p = num(m, /periselen ([\d.,]+) km, aposelen ([\d.,]+) km/); return { text: p ? `Ay yörüngesi · ${fmt(p[0], 1)} × ${fmt(p[1], 1)} km` : 'Ay yörüngesinde', pri: 3 }; }
  if (k === 'DOI') return { text: 'DOI · alçalma yörüngesine geçiş', pri: 3 };
  if (k === 'DOI_END') { if (/yarım kaldı/.test(m)) return { text: 'DOI yarım kaldı', pri: 3, yarim: true }; const p = num(m, /periselen ([\d.,]+) km/); return { text: p ? `DOI tamam · periselen ${fmt(p[0], 1)} km` : 'DOI tamam', pri: 3 }; }
  // LOS/AOS: yalnız Ay'ın arkası; ikisi de aynı ölçütle (halo yörüngesinde istasyon boşluklarının AOS'u, kaybı hiç söylenmeden art arda yazılıyordu)
  if (k === 'LOS') return e.cause === 'moon' ? { text: "LOS · Ay'ın arkasında, Dünya ile bağlantı yok", pri: 3 } : null;
  if (k === 'AOS') return e.cause === 'moon' && e.dur != null && e.dur >= 300 ? { text: `AOS · bağlantı yeniden kuruldu (${fmt(e.dur / 60, 0)} dk sessizlik)`, pri: 3 } : null;
  if (k === 'NET') return { text: `Ağ devri · ${NET_TXT.NSN} → ${NET_TXT[e.net] || e.net}`, pri: 3 };
  // motorlu iniş ve son metreler (Apollo 11 çağrıları gibi)
  if (k === 'CALL') { const c = num(m, /^([\d.,]+) m: alçalış ([\d.,]+) m\/s/); return c ? { text: `${fmt(c[0], 0)} m · alçalış ${fmt(c[1], 1)} m/s`, pri: 2, irtifa: true } : null; }
  if (k === 'GATE') { const c = num(m, /irtifa ([\d.,]+) m/); return { text: c ? `Son iniş kapısı · ${fmt(c[0], 0)} m` : 'Son iniş kapısı', pri: 2, irtifa: true }; }
  if (k === 'LOW_FUEL') return { text: 'Düşük yakıt · %5', pri: 3 };
  if (k === 'FUEL') { const c = num(m, /([\d.,]+) s/); return c ? { text: `Yakıt · askıda kalmaya ${fmt(c[0], 0)} s`, pri: 3 } : null; }
  if (k === 'DUST') { const c = num(m, /yüzeyden ([\d.,]+) m/); return { text: c ? `Toz kalkıyor · motor çıkışı ${fmt(c[0], 0)} m yukarıda` : 'Toz kalkıyor', pri: 2, irtifa: true }; }
  if (k === 'CONTACT') return { text: 'Temas ışığı · sonda yüzeye değdi', pri: 3, hemen: true };
  if (k === 'ENGINE_STOP') return { text: 'Motor durduruldu · araç ayaklarına oturuyor', pri: 3, hemen: true };
  if (k === 'TOUCH_ENV') { const c = num(m, /eğim ([\d.,]+)°/); return { text: c ? `Temas zarfı içinde · eğim ${fmt(c[0], 1)}°` : 'Temas zarfı', pri: 1 }; }
  // yüzey evresi (touchdown.js POST_LANDING; Apollo 11 zamanları)
  if (k === 'ENGINE_SAFE') return { text: 'Motor emniyete alındı', pri: 3 };
  if (k === 'TILT') { const c = num(m, /dikeyden ([\d.,]+)°/); return { text: c ? `Yüzeyde duruş · dikeyden ${fmt(c[0], 1)}° eğik` : 'Yüzeyde duruş raporu', pri: 3 }; }
  if (k === 'DPS_VENT') return { text: 'İniş kademesi tankları tahliye ediliyor', pri: 3 };
  if (k === 'STAY_T1') return { text: 'Yüzeyde kalış kararı (T1): KAL', pri: 3 };
  if (k === 'ECL_IN') return { text: e.by === 'Ay' ? "Ay'ın gölgesine giriş" : "Dünya'nın gölgesine giriş", pri: 1 };
  if (k === 'ECL_OUT') return { text: e.by === 'Ay' ? "Ay'ın gölgesinden çıkış" : "Dünya'nın gölgesinden çıkış", pri: 1 };
  return null;
}

// ---------------------------------------------------------------- çekim listesi (plan olaylarından); P: anahtar → benzetim zamanı (s); durum x: worker durumu
const isBurn = (x) => (x.thr || 0) > 0.01;
// kullanıcının uydusu: çekim başı, ayrılma, çekim sonu (yörüngeye girişten sonra, s)
export const SAT_T = { t0: 180, ayr: 215, son: 600 };
export function buildShots(P, opts = {}) {
  const S = [], has = (k) => P[k] != null, tliBurn = opts.tliBurn || 275, loiBurn = opts.loiBurn || 170;
  const add_ = (s) => { S.push(s); return s; };
  const t = (k, o = 0) => P[k] + o;
  const land = opts.landing === 'zem' ? 'ZEM/ZEV güdümü' : 'Yakıt-optimal güdüm';
  // 0 açılış
  // kalkış açılışı oynandıysa (opts.ascent) LS19 kartı kalkışta gösterilmiştir: açılış çekimi yörüngeye girişin bölüm kartını taşır
  const openCard = opts.ascent ? { chapter: { short: 'Yörünge', title: 'YÖRÜNGEDE', sub: (c) => `Park yörüngesi · ${fmt(c.alt, 0)} km · ${fmt(norm(c.x.v), 2)} km/s`, at: 0.8, hold: 3.8 } }
    : { card: { kind: 'open', at: 0.9, hold: 4.4, title: 'LS19', sub: "Dünya'dan Ay'a · gerçek efemeris · N-cisim fiziği" } };
  add_({ id: 'open', dur: 6.5, wmax: 80, T: () => [[0, P.INS], [1, P.INS + 180]], ...openCard,
    rig: { type: 'wide', cam: (c, e) => limbCam(c.x, lerp(26000, 19500, e), lerp(1.12, 1.0, e)), tilt: (c, e, cam) => Math.asin(Math.min(0.99, E.R_E / cam.dist)) + 0.11, fov: 42 }, beacon: true, noStrip: true, dip: false });
  // 0b kullanıcının uydusu (opts.userSat = { ad }; usersat.js): araca bağlı görünür, SAT_T.ayr'da ayrılıp yörüngede süzülür; kamera uyduya bakar (araç arkada)
  const us = opts.userSat;
  if (us) {
    const u0 = P.INS + SAT_T.t0;
    add_({ id: 'sat-deploy', dur: 9, wmax: 120, T: () => [[0, u0], [0.3, P.INS + SAT_T.ayr + 25], [1, P.INS + SAT_T.son]],
      chapter: { short: 'Uydum', title: String(us.ad || 'Uydum').toLocaleUpperCase(LOC), user: !!us.ad, sub: (c) => `Yörüngeye bırakılıyor · ${fmt(c.alt, 0)} km`, at: 1.0, hold: 3.8 },
      rig: { type: 'sat', az: [-0.4, 0.35], el: [0.22, 0.08], k: [6.5, 3.2], min: [0.016, 0.009], fov: [36, 30] }, dip: true });
  }
  // 1 park yörüngesi: geniş zaman atlaması, sonra araca yaklaşma
  if (has('TLI')) {
    add_({ id: 'park-wide', dur: 5.5, wmax: 5000, T: () => [[0, P.INS + (us ? SAT_T.son : 180)], [1, Math.max(P.INS + (us ? SAT_T.son + 220 : 400), t('TLI', -420))]], chapter: { short: 'Park', title: 'PARK YÖRÜNGESİ', sub: (c) => `Dünya çevresinde ${fmt(c.alt, 0)} km irtifada`, at: 0.2, hold: 3.6 },
      rig: { type: 'wide', cam: (c, e) => lightCam(c.x, lerp(17500, 13800, e), 0.85, 0.35, lerp(-0.35, 0.45, e), lerp(0.2, 0.05, e)), fov: 42 }, lines: true, osc: true, beacon: true, dip: true });
    add_({ id: 'park-close', dur: 5.5, wmax: 400, T: () => [[0, t('TLI', -420)], [0.62, t('TLI', -70)], [1, t('TLI', -7)]], rig: { type: 'lvlh', az: [2.35, 3.05], el: [0.24, 0.13], dist: [0.075, 0.048], fov: [34, 30], look: 'mid' }, dip: true });
    // 2 TLI: ateşleme (motor yakın planı) → yakış. Yakış süresi tasarıma bağlı: zaman hızı yakış durumundan (itki, geçen süre) gelir, çekim yakış bitince kapanır
    add_({ id: 'tli-ignite', dur: 7, wmax: 60, T: () => [[0, t('TLI', -7)], [1, t('TLI', 40)]], wf: (x, c) => (c.burnT < 0 ? clamp((P.TLI - x.t) / 2.2, 1, 20) : c.burnT < 2.2 ? 1 : 5), until: (x, c) => c.burnT > 4.2, minT: 3, shake: 0.7,
      chapter: { short: 'TLI', title: "AY'A TRANSFER YAKIŞI", sub: (c) => `TLI · ${fmt(norm(c.x.v), 2)} km/s'den hızlanıyor`, at: 1.0, hold: 3.8 },
      rig: { type: 'body', ref: 'engine', eye: [[7, -3.5, -17], [12, -2, -24]], tgt: [[0, 0, 4], [0, 0, 2]], fov: [30, 36], up: 'body' } });
    add_({ id: 'tli-burn', dur: 9, wmax: 90, T: () => [[0, t('TLI', 40)], [1, t('TLI', tliBurn)]], wf: (x) => (isBurn(x) ? 28 : 4), until: (x, c) => c.burnT >= 0 && !isBurn(x), minT: 3, shake: 0.5,
      rig: { type: 'lvlh', az: [2.55, 3.55], el: [0.18, 0.34], dist: [0.055, 0.075], fov: [30, 36], look: 'mid' } });
  }
  // 3 kademe ayrılması
  if (has('SEP')) {
    // ayrılma, sonra kademenin CCAM'i (SEP + 100…370 s: dönüş, hidrazin itişi; alt yazılar) — kamera geri çekilir, iniş aracı ve uzaklaşan kademe birlikte
    add_({ id: 'sep', dur: 12, wmax: 5000, T: () => [[0, Math.max(t('TLI', tliBurn + 40), P.SEP - 2400)], [0.32, t('SEP', -50)], [0.43, t('SEP', -3)], [0.68, t('SEP', 32)], [1, t('SEP', 400)]],
      chapter: { short: 'Ayrılma', title: 'KADEME AYRILMASI', sub: 'TLI kademesi atılır', at: 4.6, hold: 3.4 }, flashOnSep: true,
      rigs: [{ to: 0.32, rig: { type: 'ots', body: 'E', dist: [70, 95], side: [34, 22], lift: [14, 18], aim: 0.06, fov: [32, 36], look: 'mid' } },
        { to: 0.68, rig: { type: 'lvlh', az: [1.15, 1.95], el: [0.1, 0.2], dist: [0.07, 0.095], fov: [34, 38], look: -7 } },
        { to: 1, rig: { type: 'lvlh', az: [1.95, 2.45], el: [0.2, 0.32], dist: [0.095, 0.32], fov: [38, 34], look: -7 } }] });
    // 4 Ay'a yolculuk
    const tc0 = t('SEP', 400), tcEnd = (has('LOI') ? P.LOI : P.SEP + 300000) - 1200, span = Math.max(4000, tcEnd - tc0), a = Math.min(span * 0.18, 90000), b = Math.min(span * 0.12, 40000);
    add_({ id: 'coast-a', dur: 4.5, wmax: 30000, T: () => [[0, tc0], [1, tc0 + a]], chapter: { short: 'Yolculuk', title: "AY'A YOLCULUK", sub: (c) => `Dünya'dan ${fmt(c.alt, 0)} km uzakta`, at: 0.3, hold: 3.4 },
      rig: { type: 'ots', body: 'E', dist: [30, 44], side: [13, 19], lift: [5, 8], aim: 0.04, fov: [40, 44], look: 'mid' }, dip: true });      // yakın takip: araç ön planda büyük, Dünya arkada küçülür
    // ortada: önce Dünya–Ay sistemi yukarıdan (gidiş yolu), sonra aracın arkasından hedefe — Ay önde büyür (yakın plan; iz çizgisi aracın içinden geçmesin diye yok)
    const tcM = tc0 + a + (tcEnd - b - tc0 - a) * 0.5;
    add_({ id: 'coast-b', dur: 5, wmax: 40000, T: () => [[0, tc0 + a], [1, tcM]], rig: { type: 'wide', cam: { mode: 'SYSTEM', az: [-1.75, -1.55], el: [0.8, 0.62], dist: [620000, 540000] }, fov: 40, yaw: -0.17 }, lines: true, syn: true, tags: true, beacon: true, dip: true });   // Ay'la dönen çerçeve, yörünge düzlemine yukarıdan: Dünya solda, Ay sağda, gidiş yolu S biçiminde
    add_({ id: 'coast-b2', dur: 5.5, wmax: 40000, T: () => [[0, tcM], [1, tcEnd - b]], rig: { type: 'sunChase', body: 'M', sun: 1.1, az: [-0.25, 0.2], dist: [36, 27], aim: 0.12, fov: [42, 38], look: 'mid' }, dip: true });
    add_({ id: 'coast-c', dur: 4.5, wmax: 20000, T: () => [[0, tcEnd - b], [1, tcEnd]], rig: { type: 'wide', cam: (c, e) => ({ mode: 'MOON', az: lerp(0.9, 1.5, e), el: 0.32, dist: lerp(90000, 9000, smooth(e)) }), fov: 40 }, lines: true, beacon: true, dip: false });
  }
  // 5 LOI
  if (has('LOI')) {
    add_({ id: 'loi-approach', dur: 4.5, wmax: 800, T: () => [[0, t('LOI', -1200)], [1, t('LOI', -15)]], rig: { type: 'ots', body: 'M', dist: [80, 70], side: [-36, -28], lift: [10, 6], aim: 0.08, fov: [34, 38], look: 'mid' }, dip: true });
    add_({ id: 'loi-burn', dur: 9, wmax: 90, T: () => [[0, t('LOI', -15)], [1, t('LOI', loiBurn)]], wf: (x, c) => (c.burnT < 0 ? clamp((P.LOI - x.t) / 2.2, 1.5, 40) : c.burnT < 2.5 ? 1 : 18), until: (x, c) => c.burnT >= 2.5 && !isBurn(x), minT: 3, shake: 0.5,
      chapter: { short: 'LOI', title: 'AY YÖRÜNGESİNE GİRİŞ', sub: (c) => `LOI · Ay'a göre ${fmt(c.vrel * 1000, 0)} m/s`, at: 0.8, hold: 3.6 },
      rigs: [{ to: 0.3, rig: { type: 'body', ref: 'engine', eye: [[9, -3.5, -12], [11, -2.5, -16]], tgt: [[0, 0, 4], [0, 0, 3]], fov: [32, 36], up: 'body' } },
        { to: 1, rig: { type: 'lvlh', az: [2.6, 3.7], el: [0.2, 0.3], dist: [0.05, 0.07], fov: [32, 36], look: 'mid' } }] });
    // 6 Ay yörüngesi: zaman atlaması
    const tl0 = t('LOI', loiBurn + 40), tl1 = Math.min(has('SEP2') ? P.SEP2 - 110 : has('PDI') ? P.PDI - 400 : tl0 + 12000, tl0 + 18000);       // en çok ~2,7 tur gösterilir; kalanı sonraki çekimin başında kararma altında geçilir
    add_({ id: 'llo', dur: 8, wmax: 2600, T: () => [[0, tl0], [1, Math.max(tl0 + 600, tl1)]], chapter: { short: 'Ay yörüngesi', title: 'AY YÖRÜNGESİ', sub: (c) => `Ay çevresinde ${fmt(c.alt, 0)} km irtifada`, at: 0.25, hold: 3.4 },
      rig: { type: 'wide', cam: (c, e) => lightCam(c.x, lerp(6400, 4300, e), 0.9, 0.3, lerp(0.95, 0.45, e), lerp(0.32, 0.2, e), 'MOON', E.moonPos(c.x.t)), fov: 42, yaw: [0.34, 0.24] }, lines: true, osc: true, beacon: true, dip: true });   // Güneş'in aydınlattığı yüz (gece yüzü değil); Ay kadrajın sağında (kart solda)
  }
  // 7 iniş kademesinin ayrılması
  if (has('SEP2')) {
    add_({ id: 'sep2', dur: 7.5, wmax: 400, T: () => [[0, t('SEP2', -110)], [0.35, t('SEP2', -6)], [0.45, t('SEP2', 0)], [1, t('SEP2', 70)]], chapter: { short: 'Kademe', title: 'İNİŞ KADEMESİ AYRILIR', sub: 'Ay yörünge kademesi geride kalır', at: 0.9, hold: 3.6 }, flashOnSep: true,
      rig: { type: 'lvlh', az: [1.5, 2.3], el: [0.12, 0.2], dist: [0.05, 0.04], fov: [30, 28], look: 'mid' }, dip: true });
  }
  // 8 motorlu iniş: zaman hızı irtifaya göre (planın tahmini temas anı gerçekten saparken de doğru yavaşlar); çekimler irtifa/evre koşullarıyla biter
  if (has('PDI') && has('INDI')) {
    const alt = (x) => (x.local ? x.local.p[2] : Infinity);
    // irtifa (km) → hedef zaman hızı: log-doğrusal ara değerleme; son metrelerde yavaş çekim
    const LW = [[12, 60], [4, 40], [1.6, 22], [0.6, 12], [0.25, 8], [0.08, 5.5], [0.025, 3.2], [0.008, 1.7], [0, 1.0]];
    const landWarp = (x) => { const a = Math.max(0, alt(x)); if (!Number.isFinite(a) || a > LW[0][0]) return LW[0][1]; for (let i = 0; i < LW.length - 1; i++) { const [a0, w0] = LW[i], [a1, w1] = LW[i + 1]; if (a <= a0 && a >= a1) { const k = (a0 - a) / Math.max(1e-9, a0 - a1); return Math.exp(lerp(Math.log(w0), Math.log(w1), k)); } } return LW[LW.length - 1][1]; };
    add_({ id: 'pdi', dur: 10, wmax: 70, T: () => [[0, t('PDI', -14)], [0.14, t('PDI', 0)], [1, t('PDI', 240)]], wf: (x, c) => (c.burnT < 0 ? clamp((P.PDI + 16 - x.t) / 2.2, 1.5, 40) : c.burnT < 2.4 ? 1.2 : landWarp(x)), until: (x) => alt(x) < 1.3 && x.t > P.PDI + 60, minT: 4, shake: 0.35,
      chapter: { short: 'İniş', title: 'MOTORLU İNİŞ', sub: land, at: 1.0, hold: 3.6 },
      rigs: [{ to: 0.2, rig: { type: 'body', ref: 'engine', eye: [[6, -2.5, -5], [7, -1.5, -8]], tgt: [[0, 0, 1.5], [0, 0, 1]], fov: [28, 32], up: 'body' } },
        { to: 1, rig: { type: 'lvlh', az: [2.1, 2.45], el: [0.12, 0.08], dist: [0.055, 0.04], fov: [34, 30], look: 'mid' } }], dip: true });
    add_({ id: 'approach', dur: 8, wmax: 40, T: () => [[0, t('PDI', 200)], [1, P.INDI]], wf: landWarp, until: (x) => alt(x) < 0.034, minT: 3, shake: 0.3,
      rig: { type: 'lvlh', az: [2.9, 2.3], el: [0.05, 0.13], dist: [0.04, 0.032], fov: [32, 28], look: 'mid' } });
    add_({ id: 'touchdown', dur: 14, wmin: 0.3, wmax: 20, T: () => [[0, P.INDI - 30], [1, P.INDI + 10]], wf: landWarp,
      until: (x, c) => (x.phase === 'INDI' || x.done) && c.sinceLand > 4.5, minT: 4, shake: 0.25,
      chapter: { short: 'Temas', title: 'TEMAS', sub: (c) => c.touch, at: 'land', hold: 3.8 },
      rig: { type: 'ground', x: [-22, -19], y: [60, 54], h: [1.3, 1.15], frame: [10, 7], fovMin: 6, fovMax: 46, aimUp: [-0.8, -1.3] } });      // alçak, yakın yer kamerası inen aracı izler: temasta araç kadrajın ortasında ve büyük
    // kapanış: yüzey evresi (temastan +7 s motor emniyeti, +18 s duruş raporu, +45 s tank tahliyesi, +89 s kalış kararı; alt yazılar) — ~×7
    add_({ id: 'outro', dur: 17, wmin: 1, wmax: 9, T: () => [[0, P.INDI + 5], [0.2, P.INDI + 10], [1, P.INDI + 96]], closing: true,
      rig: { type: 'lvlh', az: [-2.5, -1.7], el: [0.1, 0.3], dist: [0.03, 0.075], fov: [34, 30], look: -1.2, yaw: [0.2, 0.26] } });
  }
  return S;
}

// alçalan aracın Ay merkezinden R (km) uzaklığa inmesine kalan süre (s), iki cisim yayı; yay oraya inmiyorsa null
export function inisAni(x, R) {
  const r = sub(x.r, E.moonPos(x.t)), v = sub(x.v, E.moonVel(x.t)), { a, e, rp, ra } = E.elements(r, v, E.MU_M), rn = norm(r);
  if (!(e < 1 && e > 1e-6) || R < rp || R > ra || rn < R) return null;
  const ea = (q) => Math.acos(clamp((1 - q / a) / e, -1, 1)), kep = (u) => u - e * Math.sin(u), E1 = E.dot(r, v) < 0 ? -ea(rn) : ea(rn) - 2 * Math.PI;
  return (kep(-ea(R)) - kep(E1)) / Math.sqrt(E.MU_M / a ** 3);
}

const tStart0 = (s, P) => s.T(P)[0][1], INTRO_S = 3.4;
// görev kontrol anonsları (konuşma sentezi): olay anahtarı → kısa söz (alt yazı gösterilirken söylenir)
// müzikteki gerilim (nabız) düzeyi, bölüme göre (cineaudio.js intensity): yolculukta sakin, yakışlarda ve inişte yüksek; kapanışta yok
export const GERILIM = { open: 0.15, uydu: 0.25, park: 0.2, tli: 0.8, sep: 0.5, coast: 0.18, loi: 0.7, llo: 0.32, sep2: 0.5, pdi: 0.88, land: 1, outro: 0 };
export const SAY = { CONTACT: 'Temas ışığı', ENGINE_STOP: 'Motor durduruldu', LOS: "Ay'ın arkasındayız, sinyal kaybı", AOS: 'Sinyal alındı', LOI_END: 'Ay yörüngesindeyiz', STAY_T1: 'Yüzeyde kalış kararı: kal' };
const COUNT = isEn ? ['one', 'two', 'three', 'four', 'five'] : ['bir', 'iki', 'üç', 'dört', 'beş'];
// ---------------------------------------------------------------- yönetmen
const IPUCU = '<kbd>Esc</kbd> çık · <kbd>Boşluk</kbd> duraklat · <kbd>→</kbd> sonraki çekim · <kbd>M</kbd> ses aç/kapat';
export class Cinema {
  // host: { world, send(msg), ui, root (DOM), latest() → son durum, play(on), running(), hidden() → sekme gizli ve fizik duraklatılmış, onStart(), onStop(), onError(hata) }
  constructor(host) {
    this.h = host; this.on = false; this.state = 'idle'; this.opts = { scale: 1 };
    this.q = new THREE.Quaternion(); this.qInit = false; this.cu = null;
    this.i = -1; this.shot = null; this.shotT = 0; this.wall = 0; this.warpCmd = 1; this.lastSend = 0; this.lastStrip = 0; this.paused = false; this.pending = null;
    this.run = 0; this.catchUp = null; this.askida = false; this.saved = null;
    this.keyHandler = null; this.moveHandler = null; this.activeTimer = 0; this.timer = 0; this.lastStep = 0; this.lastPose = 0;
  }
  get ui() { return this.cu || (this.cu = new CineUI(this.h.root)); }

  // plan (ui.plan) → anahtar:zaman; temas gerçekleştiyse INDI gerçek temas anıdır (plan tahmini ±40 s sapar: kapanış çekimi yüzey olaylarını kaçırmasın)
  planMap(anma = false) { const P = {}; for (const p of this.h.ui.plan || []) P[p.key] = p.t; if (!anma && this.simLand != null) P.INDI = this.simLand; return P; }

  // gösterimi kur ve başlat → başladı mı. Yükleme beklenirken durdurulursa ya da yeni gösterim başlatılırsa (run değişir) bu çağrı yalnız kendi eklediğini geri alıp çekilir;
  // bir şey yüklenemezse her şey sökülür (on = false), kullanıcıya onError ile söylenir. onceki: yeniden izlemede (restart) ilk gösterimin sakladığı durum
  async start(opts = {}, onceki = null) {
    if (this.on || !this.h.latest() || !this.h.ui.plan || !this.h.ui.plan.length) return false;
    this.on = true; const run = ++this.run, gecerli = () => this.on && this.run === run;
    this.state = 'boot'; this.opts0 = opts; this.simLand = null; this.landed = false; this.wasBurn = false; this.paused = false; this.kuruldu = false;
    // yapımcı kurgusu: verilmediyse tarayıcıda saklanan (yoksa yönetmenin kurgusu); tempo süre ölçeğiyle çarpılır (?cine=0.5 ile birlikte)
    this.cut = normalize(opts.cut || loadCut()); this.evFloor = null;
    this.opts = { ...opts, scale: (opts.scale || 1) * this.cut.tempo };
    const W = this.h.world, chk = document.querySelector('#chkAutoWarp'), x = this.h.latest();
    const kalkis = this.h.ascent && this.h.ascent();                                  // düğmeyle açılmış kalkış sürüyorsa: ondan önceki kamera
    this.saved = onceki || { t: x.t, cam: { ...W.cam, ...(kalkis && W.cam.mode === 'LAUNCH' ? kalkis.camPrev : null) }, fov: W.camera && W.camera.fov, autoWarp: chk ? chk.checked : true, running: this.h.running(), warp: x.warpSet || 1 };
    this.keyHandler = (e) => this.key(e); window.addEventListener('keydown', this.keyHandler, true);          // yüklenirken de Esc vazgeçirir
    this.h.onStart && this.h.onStart();
    try { if (!(await this.hazirla(gecerli))) { if (!this.on) await W.setCinematic(false); return false; } }
    catch (e) {
      console.error('Fragman kurulamadı', e);
      if (gecerli()) { this.stop(); if (this.h.onError) this.h.onError(e); }
      return false;
    }
    this.kur();
    return true;
  }
  // yüklenenler: son işlem, kullanıcının uydusu, yazı tipleri; false: bu arada durduruldu
  async hazirla(gecerli) {
    const W = this.h.world;
    await W.setCinematic(true, { onLevel: (l) => this.onLevel(l), level: this.opts.quality });
    if (!gecerli()) return false;
    if (W.post && W.post.setLook) W.post.setLook(filmLook(this.cut));                // film dokusu ve renk düzeni
    // kullanıcının uydusu (bölüm açıksa): model IndexedDB'den çözülür, sahneye eklenir; scene.js her karede cine.place ile yerleştirir
    const uydu = uydum() && this.cut.ch.uydu.on && W.scene ? await uydumSahneKur(W.scene) : null;
    if (!gecerli()) { if (uydu) uydu.kaldir(); return false; }
    this.uydu = uydu;
    W.cine.place = uydu ? (x, info, rel, q) => {
      if (!this.uydu || !this.P0) return;
      if (W.asc) { this.uydu.obj.visible = false; return; }                              // kalkışta kaportanın içindedir: rampada görünmez
      this.uydu.yerlestir(x, info, rel, q, this.P0.INS + SAT_T.ayr, this.P0.TLI ?? Infinity);
    } : null;
    const A = this.h.ascent && this.h.ascent();                                      // düğmeyle açılmış ya da önceki filmden yüklenmekte olan kalkış: bitmeden film başlamaz
    if (A && (A.active || A.starting)) { await A.stop(); if (!gecerli()) return false; }
    await loadFonts([this.cut.hFont, this.cut.tFont]);                               // seçilen yazı tipleri (en çok 1,5 s beklenir)
    return gecerli();
  }
  // yüklendi: bindirmeler, ses, tuşlar, çekim listesi ve denetim zamanlayıcısı (beklemesiz: yarıda kalamaz)
  kur() {
    const W = this.h.world, ui = this.ui, K = this.cut, disa = this.opts.export; this.kuruldu = true;
    ui.root.classList.remove('ended', 'closing', 'kunye', 'nostrip'); ui.f.hint.innerHTML = IPUCU; ui.look(K); ui.bug(K.over || translateText('Ay görevi'), K.title || 'LS19');
    ui.enter(); ui.fade(1, 0); ui.quality(W.cine.level === 'ultra' ? '4K' : 'HD');
    this.audio = disa ? disa.recorder : new CineAudio({ mood: K.mood, sfx: K.sfx }); if (!this.opts.preview) this.audio.start();   // dışa aktarımda ses kaydedilir (exporter.js), çalınmaz
    ui.plain = !!this.opts.export; ui.root.classList.toggle('exporting', !!disa);
    ui.setMuted(this.audio.muted); ui.muteBtn.onclick = () => this.toggleMute();
    this.moveHandler = () => { ui.root.classList.add('active'); clearTimeout(this.activeTimer); this.activeTimer = setTimeout(() => ui.root.classList.remove('active'), 2600); };
    window.addEventListener('pointermove', this.moveHandler, { passive: true });
    ui.exitBtn.onclick = () => this.stop();
    ui.editBtn.hidden = !this.h.openDesk; ui.editBtn.onclick = () => this.h.openDesk && this.h.openDesk();
    // görev baştan: worker 'restarted' dönünce (app.js onRestarted) çekimler başlar
    this.h.send({ cmd: 'autoWarp', on: false });
    // kalkış açılışı: tasarımın roketi kalkış verisi taşıyorsa ve kalkış oynatıcısı varsa (önizlemede yok)
    const D = this.h.ui.design, rk = D && D.STAGES && D.STAGES[0] ? rocketOf(D.STAGES[0].rocket) : null, RA = rk && rk.ascent;
    this.asc = !this.opts.preview && this.opts.ascent !== false && K.ch.asc.on && RA && this.h.ascent && this.h.ascent()
      ? { events: RA.events || [], tIns: RA.tIns, dur: ascentDuration(RA.events || [], RA.tIns), rocket: rk.name, site: ((D.LAUNCH && D.LAUNCH.site) || rk.pad || '').replace(/\s*\([^()]*\)\s*$/, '') } : null;          // rampa adı (koordinatsız)
    this.P0 = this.planMap();                                                         // çekim eğrileri bu nesneyi kapanışta tutar (temas anı sonradan buraya yazılır)
    this.i = -1; this.shot = null; this.pending = null; this.catchUp = null; this.askida = false; this.lastStep = performance.now(); this.cues = []; this.cueNext = 0; this.cueSon = null;
    this.shots = this.cekimler();
    ui.ticks(this.tickMarks());
    if (this.opts.preview) { this.state = 'preview'; ui.fade(0, 0); }               // deneme: çekimler elle (preview) gösterilir, görev yeniden kurulmaz
    else { this.h.send({ cmd: 'restart' }); this.restartAt = performance.now(); }
    // denetim, çizimden bağımsız zamanlayıcıyla (kare hızı düşse de zaman hızı ve çekim süreleri gerçek zamanda yürür)
    this.timer = setInterval(() => { const now = performance.now(), dt = Math.min(0.25, (now - this.lastStep) / 1000); this.lastStep = now; this.tick(dt); }, 30);
  }
  // kurgunun çekim listesi (bölüm sıra numaralarıyla; kalkış bölümü 01)
  cekimler() {
    const L = applyCut(buildShots(this.P0, { landing: this.h.landing && this.h.landing(), ascent: !!this.asc, userSat: this.satOpt(this.cut) }), this.cut);
    let n = this.asc ? 1 : 0; for (const s of L) if (s.chapter) s.chIdx = ++n;
    this.chTotal = n; return L;
  }
  // fragmanda kullanıcının uydusu: yüklendiyse ve bölümü açıksa { ad }
  satOpt(K) { return this.uydu && K.ch.uydu.on ? { ad: this.uydu.ad } : null; }
  satAt(x, info, W) {                                                             // kamera için uydunun bu karedeki konumu (scene.js yerleştirmesiyle aynı hesap)
    const k = this.uydu && this.P0 && this.uydu.konum(x, info, W.attQ, this.P0.INS + SAT_T.ayr, this.P0.TLI ?? Infinity);
    return k ? { pos: k.p, cer: k.cer, boy: this.uydu.boy } : null;
  }
  dropSat() { const W = this.h.world; if (W && W.cine) W.cine.place = null; if (this.uydu) { this.uydu.kaldir(); this.uydu = null; } }
  // Yapımcı masası için bu görevdeki bölümler (plan olaylarına göre; plan yoksa hepsi): { k, name, title, sub, live (alt yazı canlı veriden) }
  chapterInfo() {
    const D = this.h.ui.design, rk = D && D.STAGES && D.STAGES[0] ? rocketOf(D.STAGES[0].rocket) : null, hasAsc = !!(rk && rk.ascent && this.h.ascent);
    const P = this.planMap(), planned = (this.h.ui.plan || []).length > 0, shots = planned ? buildShots(P, { landing: this.h.landing && this.h.landing(), ascent: hasAsc, userSat: uydum() }) : [];
    return GROUPS.filter((g) => (g.k === 'asc' ? hasAsc || !planned : !planned || shots.some((s) => GROUP_OF[s.id] === g.k))).map((g) => {
      const s = shots.find((q) => GROUP_OF[q.id] === g.k && (q.chapter || q.card)), c = s && (s.chapter || s.card);
      const title = g.k === 'asc' ? g.title : g.k === 'outro' ? 'İNİŞ BAŞARILI' : c ? c.title : '', sub = g.k === 'asc' ? null : g.k === 'outro' ? 'LS19 · Look Star 19' : c ? c.sub : null;
      return { k: g.k, name: g.name, title, sub: typeof sub === 'string' ? sub : '', live: typeof sub !== 'string' };
    });
  }
  // kurgunun tahmini süresi (s): kalkış açılışı (uçuş zamanına göre) + çekimler (süre, zaman hızı sınırı, tempo). Kapatılan bölümlerin kararma altındaki
  // geçişi ve hesap duraklamaları sayılmaz (≈). Plan yoksa null.
  // parts: true ise { total, parts: { bölüm → s } } (Yapımcı masasının zaman şeridi)
  estimate(cut, parts = false) {
    if (!(this.h.ui.plan || []).length) return null;
    const K = normalize(cut), D = this.h.ui.design, rk = D && D.STAGES && D.STAGES[0] ? rocketOf(D.STAGES[0].rocket) : null, RA = rk && rk.ascent, asc = !!(RA && K.ch.asc.on && this.h.ascent);
    const P = this.planMap(true), shots = applyCut(buildShots(P, { landing: this.h.landing && this.h.landing(), ascent: asc, userSat: uydum() && K.ch.uydu.on ? uydum() : null }), K), by = {};
    let sum = asc ? ascentDuration(RA.events || [], RA.tIns) : 0; if (asc) by.asc = sum;
    for (const s of shots) { const T = s.T(P), span = Math.max(0, T[T.length - 1][1] - T[0][1]), d = Math.max(s.dur, span / ((s.wmax || 20000) * 0.85)) * K.tempo; sum += d; if (s.grp) by[s.grp] = (by[s.grp] || 0) + d; }
    return parts ? { total: sum, parts: by } : sum;
  }
  // bölüm kartı: yapımcının konumu (bölümün kendi seçimi ya da genel), süre ölçeği; 'none' kart göstermez (bölüm çizelgede kalır)
  chapterCard(s, c, hold) {
    const ch = s.chapter, pos = s.cardPos || this.cut.cardPos; if (pos === 'none') return null;
    return this.ui.card({ kind: 'chapter', idx: s.chIdx, total: this.chTotal, title: ch.title, sub: typeof ch.sub === 'function' ? ch.sub(c) : ch.sub, hold: hold ? hold * this.cut.hold : 0, user: ch.user, userSub: ch.userSub, pos: pos === 'bl' ? '' : pos });
  }
  // fragman oynarken yapımcının değişikliği (Yapımcı masası, yanaşık ya da ayrı pencere): görünüm, yazı, renk, ses hemen; çekim listesi yeniden kurulur
  // (bölüm, kamera, uzunluk, metin, geçiş gelecek çekimlere; o anki çekimin kamerası ve kartı da hemen). Fizik ve geçmiş çekimler değişmez.
  liveCut(cut) {
    if (!this.on) return;
    const K = normalize(cut), W = this.h.world;
    const olcek0 = this.opts.scale; this.cut = K; this.opts.scale = ((this.opts0 && this.opts0.scale) || 1) * K.tempo;
    if (W.post && W.post.setLook) W.post.setLook(filmLook(K));
    loadFonts([K.hFont, K.tFont]);
    this.ui.look(K); this.ui.bug(K.over || translateText('Ay görevi'), K.title || 'LS19');
    if (this.audio && this.audio.setMix) this.audio.setMix({ mood: K.mood, sfx: K.sfx });
    if (!this.shots || !this.P0 || this.state === 'ended') return;
    this.listeyiDegistir(this.cekimler(), olcek0);
    const cur = this.shot, started = cur && this.i >= 0;
    this.ui.ticks(this.tickMarks()); if (started) this.ui.progress(this.progressAt(this.i, clamp(this.shotT / Math.max(0.1, this.durOf(cur)), 0, 1)));
    if (this.state === 'preview' && started) this.previewCards(cur);                // önizleme: kart ve alt yazı yeni ayarlarla
  }
  // oynayan gösterimin çekim listesini yenisiyle değiştir: süren çekim yerinde kalır (kamerası sıçramaz), sıradaki hedefler (yakalama, kararma sonrası) yeni listede
  // kimlikleriyle bulunur (sıra numaraları eski listenindi). olcek0: değişiklikten önceki film hızı ölçeği (süren çekimin eski süresi onunla hesaplanır)
  listeyiDegistir(fresh, olcek0 = this.opts.scale) {
    const cur = this.shot, W = this.h.world, P = this.planMap(), hedef = (this.state === 'catch' && this.catchUp && this.catchUp.shot) || (this.pending && this.pending.shot) || null;
    if (cur && this.i >= 0) {
      const j = fresh.findIndex((s) => s.id === cur.id);
      if (j >= 0) {                                                                  // çekim kurguda: kamerası, kartı, bayrakları, uzunluğu hemen
        const f = fresh[j], oldDur = (cur.durEff || cur.dur) * olcek0;
        for (const key of ['rig', 'rigs', 'shake', 'lines', 'osc', 'beacon', 'syn', 'tags', 'cardPos', 'chapter', 'card', 'narr', 'userCam', 'chIdx', 'dur']) cur[key] = f[key];
        if (!f.rigs) delete cur.rigs;
        cur.durEff = Math.max(cur.dur, Math.max(0, cur.tEnd - cur.tStart) / ((cur.wmax || 20000) * 0.85));
        const kay = oldDur > 0 ? this.shotT * (this.durOf(cur) / oldDur - 1) : 0; this.shotT += kay;    // τ korunur: kamera sıçramaz
        for (const k of ['burnStart', 'landT', 'cardAt']) if (this[k] != null) this[k] += kay;             // yakış, temas ve kart anları da kayar: geçen süreleri değişmez
        W.cine.lines = !!cur.lines; W.cine.syn = !!cur.syn; W.cine.osc = !!cur.osc; W.cine.beacon = !!cur.beacon; this.qInit = false;
        fresh[j] = cur; this.i = j;
      } else {                                                                       // bölümü kapatıldı: bu çekim biter, sonra kurgudaki ilk sonraki çekim (yakalama ile)
        const nx = fresh.findIndex((s) => tStart0(s, P) >= cur.tStart), at = nx < 0 ? fresh.length : nx;
        if (fresh[at]) fresh[at].afterCut = true;
        fresh.splice(at, 0, cur); this.i = at;
      }
    }
    this.shots = fresh;
    if (!hedef) return;
    const ayni = fresh.findIndex((s) => s.id === hedef.id), t0 = tStart0(hedef, P);
    const n = ayni >= 0 ? ayni : fresh.findIndex((s, k) => k > this.i && tStart0(s, P) >= t0 - 1);      // hedefin bölümü kapatıldı: ondan sonraki ilk çekim
    if (n < 0) { this.pending = null; this.ui.slate(null); this.finish(); return; }
    if (ayni < 0) fresh[n].afterCut = true;
    if (this.state === 'catch') this.yakala(n); else this.pending.shot = fresh[n];
  }
  // kararma altında çekimin başlangıcına hızla ilerle (tick 'catch'); süren yakalamanın süresi (t0) korunur
  yakala(i) {
    const s = this.shots[i], t0 = this.state === 'catch' && this.catchUp ? this.catchUp.t0 : this.wall;
    this.catchUp = { shot: s, tStart: tStart0(s, this.planMap()) - (s.wf ? 20 : 0), t0, cut: !!s.afterCut, w: 0, name: s.grp ? (GROUPS.find((g) => g.k === s.grp) || {}).name : '' };
    this.state = 'catch';
  }
  // önizlemede kartlar ve anlatıcı notu
  previewCards(s) {
    const x = this.h.latest(), ui = this.ui; ui.cards.textContent = '';
    if (s.chapter) this.chapterCard(s, this.ctxText(x), 0);
    if (s.card && s.cardPos !== 'none') ui.card({ kind: s.card.kind, title: s.card.title, sub: s.card.sub, hold: 0, user: s.card.user, userSub: s.card.userSub });
    if (s.closing) this.closingCard(x);
    if (s.narr) ui.cue(s.narr, 600000, true); else ui.cue('', 0);
    ui.tags(s.tags && this.cut.tags ? this.tagsFor(x) : []);
  }
  // anlatıcı notu (yapımcının yazdığı): olay alt yazısı yerinde okunacak kadar kalır; isteğe bağlı konuşma sentezi (görev kontrol hattı tonları olmadan)
  narrate(text, key) {
    if (!text || !this.on) return;
    const ms = clamp(text.length * 75, 3600, 9500);
    this.ui.cue(text, ms, true); this.cueNext = this.wall + ms / 1000 + 0.4;
    if (this.audio && this.cut.narrate) this.audio.say('narr-' + key, text, { quindar: false });
  }
  // başlık kartının alt satırları: kalkış tarihi (UTC), roket ve rampa
  titleLines() {
    const a = this.asc || {}, ms = E.utcMsFromT ? E.utcMsFromT(this.h.ui.tLaunch || 0) : null;
    const date = ms != null && Number.isFinite(ms) ? new Date(ms).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) + ' · ' + new Date(ms).toISOString().slice(11, 16) + ' UTC' : '';
    return [date, [a.rocket, a.site].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
  }
  // geniş çekimlerde cisim etiketleri (çekimde tags: true): Dünya, Ay ve araç ekrandaki yerlerinde, uzaklıklarıyla
  tagsFor(x) {
    const W = this.h.world, cam = W.camera, eye = W.eye, cv = W.canvas; if (!eye || !cv) return [];
    const w = cv.clientWidth, h = cv.clientHeight, rm = E.moonPos(x.t), v = this._tv || (this._tv = new THREE.Vector3()), out = [];
    const put = (k, name, sub, p) => { v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]).project(cam); if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.9) return; out.push({ k, name, sub, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }); };
    const km = (d) => fmt(d, 0) + ' km', rE = norm(x.r), rM = norm(sub(x.r, rm));
    put('E', translateText('Dünya'), '', [0, 0, 0]); put('M', translateText('Ay'), km(norm(rm)), rm);
    put('V', 'LS19', `${translateText("Dünya'ya")} ${km(rE)} · ${translateText("Ay'a")} ${km(rM)}`, x.r);
    return out;
  }
  ascDur() { return this.asc ? this.asc.dur * this.opts.scale : 0; }
  tickMarks() { const a = this.ascDur(), sum = a + this.shots.reduce((q, s) => q + this.durOf(s), 0); let acc = a; const out = this.asc ? [{ p: 0, label: translateText('Kalkış') }] : []; for (const s of this.shots) { if (s.chapter) out.push({ p: acc / sum, label: translateText(s.chapter.short || '') }); acc += this.durOf(s); } return out; }
  durOf(s) { return (s.durEff || s.dur) * this.opts.scale; }

  onRestarted() {
    if (!this.on || this.state !== 'boot') return;
    this.state = 'wait'; this.restartAt = performance.now();
  }

  // gösterimin kurduğu her şeyi sök (durdurma ve yeniden izleme): zamanlayıcı, tuşlar, kalkış oynatıcısı, ses, uydu, kamera bayrakları, bindirmeler
  sok(aninda = false) {
    clearInterval(this.timer); this.timer = 0; clearTimeout(this.activeTimer);
    if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler, true);
    if (this.moveHandler) window.removeEventListener('pointermove', this.moveHandler);
    this.keyHandler = this.moveHandler = null;
    this.stopAscent();
    if (this.audio) { this.audio.stop(); this.audio = null; }
    const c = this.h.world.cine; c.rig = null; c.syn = c.lines = c.osc = c.beacon = false; this.dropSat();
    this.pending = null; this.catchUp = null;
    if (this.cu) { this.cu.leave(aninda); this.cu.previewBar(null); }
  }
  stop() {
    if (!this.on) return;
    this.on = false; this.state = 'idle';                                             // önce kapanır: sökülen kalkış oynatıcısının bitişi görevi oynatmaz (app.js onEnd)
    this.sok();
    const W = this.h.world, S = this.saved;
    Object.assign(W.cam, S.cam);
    if (S.cam.userFov && S.fov && W.camera) { W.camera.fov = S.fov; W.camera.updateProjectionMatrix(); }       // elle yakınlaştırılmış görüş açısı
    if (this.kuruldu) {
      this.h.send({ cmd: 'autoWarp', on: S.autoWarp }); this.h.send({ cmd: 'warp', value: S.warp });
      const chk = document.querySelector('#chkAutoWarp'); if (chk) chk.checked = S.autoWarp;
    }
    if (!this.kuruldu) { /* yüklenirken vazgeçildi ya da yüklenemedi: görev hiç değişmedi, olduğu yerde sürer */ }
    else if (this.opts.preview) {                                                          // bölüm önizlemesi benzetimi o ana sardı: önceki ana ve oynama durumuna dön
      if (S.t != null) this.h.send({ cmd: 'seek', t: S.t, play: S.running });
      this.h.play(S.running);
    } else {                                                                          // fragman görevin girişidir: çıkınca (Esc, Çık, bitiş, dışa aktarım) görev
      this.h.send({ cmd: 'restart' }); this.h.play(false);                            // kaldığı yerden sürmez; baştan kurulur ve duraklatılmış bekler
    }
    W.setCinematic(false);
    this.h.onStop && this.h.onStop();
    if (this.h.onShot) this.h.onShot({ on: false, grp: null, preview: false });
    if (this.opts.fromDesk === true && this.h.openDesk) setTimeout(() => this.h.openDesk({ back: true }), 0);   // ayrı pencereden ('pop') açılan önizleme masayı burada açmaz   // önizleme Yapımcı masasından açıldıysa masaya dön
  }

  // kalite rozeti (4K: iç çözünürlük 3840 × 2160; HD: ekran çözünürlüğü); kademe düşünce kısa bilgi kartı
  onLevel(l) { if (!this.cu) return; this.cu.quality(l === 'ultra' ? '4K' : 'HD'); if (l !== 'ultra') this.cu.cue(translateText(l === 'high' ? 'Yüksek: 4K yerine ekran çözünürlüğü' : l === 'medium' ? 'Orta: çizgi parlama ve MSAA kapalı' : 'Düşük: son işlem kapalı'), 2600); }   // küçük alt yazı: başlık ve bölüm kartlarının yerini almaz

  key(e) {
    if (this.opts.export) {                                                         // dışa aktarım: tuşlar panelin (İptal); panel dışındakiler de kaydı etkilemez
      if (!(e.target && e.target.closest && e.target.closest('.xpanel'))) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    if (e.target && e.target.closest && e.target.closest('#cineDesk')) return;      // yanaşık Yapımcı masası: tuşlar masanın (yazı, Esc)
    const k = e.key.toLowerCase();
    if (k === 'escape') { e.preventDefault(); e.stopPropagation(); this.stop(); return; }
    if (this.state === 'boot') { e.preventDefault(); e.stopPropagation(); return; }                                 // yükleniyor: yalnız Esc
    if (this.state === 'preview') { if (!(e.target && e.target.closest && e.target.closest('.cine-pv'))) e.stopPropagation(); return; }     // önizleme: yalnız Esc ve önizleme çubuğu
    if (k === ' ') { e.preventDefault(); e.stopPropagation(); this.setPaused(!this.paused); return; }
    if (k === 'arrowright') { e.preventDefault(); e.stopPropagation(); this.skip(); return; }
    if (k === 'm') { e.preventDefault(); e.stopPropagation(); this.toggleMute(); return; }
    if (k === 'r' && (this.state === 'ended' || this.state === 'run')) { e.preventDefault(); e.stopPropagation(); this.restart(); return; }
    if (k === 'y' && this.h.openDesk) { e.preventDefault(); e.stopPropagation(); this.h.openDesk(); return; }       // Yapımcı masası (gösterim kapanır)
    e.stopPropagation();                                                          // sinematik kipte diğer kısayollar kapalı
  }
  setPaused(on) {
    this.paused = on; if (this.state !== 'ascent' && this.state !== 'asc-boot' && this.state !== 'intro') this.h.play(!on); this.ui.paused = on;   // kalkışta fizik zaten duraklı (kalkış oynatıcısı hızı 0'a çeker)
    const hint = this.ui.f.hint; hint.innerHTML = on ? '<kbd>Boşluk</kbd> devam · <kbd>Esc</kbd> çık' : IPUCU; hint.classList.toggle('show', on);
    if (!on) this.ui.showHint(false);
  }
  toggleMute() { if (!this.audio) return; this.audio.setMuted(!this.audio.muted); this.ui.setMuted(this.audio.muted); }
  skip() { if (this.state === 'ascent') { this.stopAscent(); return; } if (this.shot && !this.shot.closing) this.endShot(true); }
  // yeniden izle: aynı ayarlar ve şu anki kurguyla (oynarken değişmiş olabilir) baştan; ilk gösterimden önceki kamera ve zaman hızı saklı kalır (çıkınca onlara dönülür)
  async restart() {
    const o = { ...this.opts0, cut: this.cut }, onceki = this.saved;
    this.on = false; this.state = 'idle'; this.sok(true);
    await this.h.world.setCinematic(false);
    return this.start(o, onceki);
  }

  // ----- çekim yaşam döngüsü
  // çekimi kur (zaman eğrisi, kamera, bayraklar); atlama mantığı startShot'ta
  beginShot(i, tau0 = 0) {
    const P = this.planMap(), W = this.h.world, s = this.shots[i], x = this.h.latest();
    if (this.audio && this.audio.intensity) this.audio.intensity(GERILIM[s.grp] ?? 0.3);
    this.i = i; this.shot = s; this.shotT = tau0 * this.durOf(s); this.cardDone = false; this.cardAt = null; this.narrDone = false; this.landT = null; this.burnStart = null; this.sepSeen = (x.debris || []).length; this.qInit = false;
    const T = s.T(P); s.keys = T; s.f = pchip(T.map((k) => k[0]), T.map((k) => k[1])); s.tEnd = T[T.length - 1][1]; s.tStart = T[0][1];
    // süre: istenen zaman hızı sınırını aşmasın (aşıyorsa uzar)
    const span = Math.max(0, s.tEnd - s.tStart); s.durEff = Math.max(s.dur, span / ((s.wmax || 20000) * 0.85));
    W.cam.auto = false; W.cam.mode = 'CINE'; W.cine.rig = (xx, info, ww) => this.pose(xx, info, ww);
    W.cine.lines = !!s.lines; W.cine.syn = !!s.syn; W.cine.osc = !!s.osc; W.cine.beacon = !!s.beacon;
    const ui = this.ui; ui.root.classList.toggle('nostrip', !!s.noStrip); ui.root.classList.remove('kunye');
    if (this.h.onShot) this.h.onShot({ on: true, grp: s.grp || null, preview: this.state === 'preview' || !!this.opts.preview });
    ui.progress(this.progressAt(i, tau0));
  }
  startShot(i) {
    const s = this.shots[i];
    if (!s) { this.finish(); return; }
    const x = this.h.latest(), P = this.planMap(), T = s.T(P), tEnd = T[T.length - 1][1];
    if (x.t >= tEnd - 0.5 && !s.closing && !s.wf) { this.i = i; this.endShot(false); return; }               // sim zaten geçmiş: çekim atlanır
    // sim planlanan başlangıcın gerisindeyse (hesap duraklaması vb.): kararma altında hızla ilerletilir, sonra çekim başlar
    // yapımcının çıkardığı bölümün ardından (afterCut) durum güdümlü çekimler de yakalanır: hedef, olaydan biraz önce (plan tahmini sapabilir)
    const gap = tStart0(s, P) - x.t;
    // olayı hâlâ uzaktaysa (geç gelen PDI) durum güdümlü çekim de yakalanır: kendi hız sınırıyla (×40) dakikalarca beklerdi
    if ((!s.wf && gap > 4) || (s.afterCut && gap > 60) || gap > 300) {
      this.yakala(i); this.ui.fade(1, 260); return;
    }
    this.beginShot(i);
    const ui = this.ui;
    if (s.flashIn && !this.reduced) ui.flash();                                    // yapımcının geçişi: beyaz parlama
    // ekran kararmışsa (kararmalı çekim, giriş kartı, kalkış sonrası ya da atlanan kararmalı çekimin bıraktığı kararma) her zaman açılır: kararma istemeyen
    // (dip: false) çekim de olsa. Yoksa çekim boyunca ekran siyah kalır (girişten sonra "open"; park-close atlanınca TLI çekimleri)
    if (s.dip || ui.dark > 0) ui.fade(0, this.state === 'wait' || this.state === 'post-asc' ? 900 : 520);
    this.state = 'run'; this.warpCmd = Math.max(1, Math.min(this.warpCmd, 2));
  }
  startShotNoCatch(i) { this.ui.slate(null); this.beginShot(i); const s = this.shots[i]; if (s.flashIn && !this.reduced) this.ui.flash(); this.ui.fade(0, 520); this.state = 'run'; }
  // deneme: çekimi τ anında göster (sim o ana atlanır ve durur); beginShot + kart/şerit hemen
  // opts: start seçenekleri (cut: kurgu, fromDesk: Yapımcı masasından; Esc masaya döndürür), grp: id yerine bölüm (ilk çekimi)
  async preview(id, tau = 0.5, tOverride = null, opts = {}) {
    if (!this.on) { const ok = await this.start({ preview: true, quality: this.opts.quality, ...opts }); if (!ok) return false; }
    const i = this.shots.findIndex((q) => (id ? q.id === id : q.grp === opts.grp)), s = this.shots[i]; if (!s) return false;
    const P = this.planMap(), T = s.T(P), f = pchip(T.map((k) => k[0]), T.map((k) => k[1])), tSim = tOverride != null ? tOverride : f(tau)[0];
    const ui = this.ui, name = s.grp ? translateText((GROUPS.find((g) => g.k === s.grp) || {}).name || '') : s.id;
    if (this.opts.fromDesk) { ui.fade(1, 0); ui.slate(translateText('Önizleme hazırlanıyor'), name); }
    this.h.send({ cmd: 'seek', t: tSim });
    const t0 = performance.now(), run = this.run;
    const tA = (this.h.latest() || {}).t ?? tSim;
    while (performance.now() - t0 < 40000) {
      await new Promise((r) => setTimeout(r, 200)); if (!this.on || this.run !== run) return false; const x = this.h.latest(); if (x && Math.abs(x.t - tSim) < 3) break;
      if (this.opts.fromDesk && x) { const t0m = Math.min(tA, P.INS ?? tA), pct = Math.round(clamp((x.t - t0m) / ((tSim - t0m) || 1), 0, 0.99) * 100); ui.slate(translateText('Önizleme hazırlanıyor'), `${name} · %${pct} · ${translateText('Esc: vazgeç')}`); }    // benzetim o ana hesaplanıyor
    }
    this.h.play(false); this.paused = true; this.state = 'preview';
    this.beginShot(i, tau); ui.slate(null); ui.fade(0, this.opts.fromDesk ? 300 : 0);
    if (s.flashIn && !this.reduced) ui.flash();
    const x = this.h.latest(); this.previewCards(s);
    this.lastStrip = 0; this.strip(x); ui.progress(this.progressAt(i, tau));
    // önizleme çubuğu: çekim içinde konum (kamera hareketi; benzetim o anda durur), bölümün öteki çekimleri, masaya dön
    if (this.opts.fromDesk) {
      const sib = this.shots.map((q, k) => ({ q, k })).filter((o) => o.q.grp && o.q.grp === s.grp);
      ui.previewBar({ name, tau, shots: sib.length, cur: sib.findIndex((o) => o.k === i),
        onTau: (v) => { this.shotT = v * this.durOf(s); ui.progress(this.progressAt(i, v)); },
        onShot: (n) => { const o = sib[n]; if (o && o.k !== i) this.preview(o.q.id, 0.5); },
        onBack: () => this.stop(), back: this.opts.fromDesk === true ? 'Masaya dön' : 'Önizlemeyi kapat' });
    }
    return true;
  }
  endShot(manual) {
    const nxt = this.i + 1, s = this.shots[nxt];
    if (!s) { this.finish(); return; }
    if (s.dip && !this.pending) { this.ui.fade(1, 280); this.pending = { shot: s, at: this.wall + 0.3 }; } else this.startShot(nxt);
  }
  // soğuk giriş: görev kuruldu, sahne siyah; "LS19 sunar" (ya da yapımcı), tarih ve roket; sonra kalkış açılışı ya da ilk çekim (başlık görüntünün üstünde gelir)
  playIntro() {
    const K = this.cut, ui = this.ui;
    this.state = 'intro'; this.h.play(false); ui.fade(1, 0); if (this.audio && this.audio.intensity) this.audio.intensity(0.06);
    ui.intro(K.producer ? tr('{0} sunar', K.producer) : translateText('LS19 sunar'), this.titleLines());
    this.introT = 0; this.introOut = false;
  }
  tickIntro(dt) {
    if (this.paused) return; this.introT += dt;
    if (!this.introOut && this.introT >= INTRO_S - 0.65) { this.introOut = true; this.ui.intro(null); }
    if (this.introT < INTRO_S) return;
    this.wall = 0;
    if (this.asc) this.startAscent();
    else { this.h.send({ cmd: 'warp', value: 1 }); this.h.play(true); this.startShot(0); }
  }
  finish() {
    this.state = 'ended'; this.ui.fade(0, 0);
    // son kart: kapanış kartından sonra görüntü kararır; amblem, LS19, davet ve adres (dışa aktarılan video da bununla biter)
    const ui = this.ui, url = /^(localhost|127\.|\[?::1)/.test(location.hostname) ? '' : location.host;
    ui.after(600, () => { if (this.on && this.state === 'ended') ui.fade(1, 1400); });
    ui.after(2100, () => { if (this.on && this.state === 'ended') { ui.end(translateText('Kendi Ay görevini tasarla'), url); if (this.audio && this.audio.finale) this.audio.finale(); } });
    const hint = this.ui.f.hint; hint.innerHTML = '<kbd>R</kbd> yeniden izle · <kbd>Y</kbd> kurguyu düzenle · <kbd>Esc</kbd> çık'; hint.classList.add('show');
    this.ui.root.classList.add('ended');
  }

  progressAt(i, tau) {
    const a = this.ascDur(); let sum = a, acc = a; for (let k = 0; k < this.shots.length; k++) { const d = this.durOf(this.shots[k]); if (k < i) acc += d; sum += d; }
    if (i < 0) return (tau * a) / Math.max(1, sum);                                // kalkış açılışı (tau: oynatılan kesir)
    return (acc + tau * this.durOf(this.shots[i])) / Math.max(1, sum);
  }

  // ----- kalkış açılışı: kalkış oynatıcısı (ascentplay.js) sessiz kipte; fizik worker'ı onun süresince duraklar, bitince görev girişten sürer (app.js onEnd)
  async startAscent() {
    const A = this.h.ascent(), a = this.asc, ui = this.ui;
    this.state = 'asc-boot';
    const run = this.run;
    const ok = await A.start({ quiet: true, from: ASC.FROM, onCue: (text, ms) => { if (this.on && this.state === 'ascent' && this.cut.cues && this.wall >= (this.cueNext || 0)) ui.cue(text, Math.min(ms || 3200, 3600)); }, onCredit: (text) => { if (this.on) ui.credit(text); } });
    if (!this.on || this.run !== run) return;                                          // durduran (sok) ya da yeni film (hazirla) kalkışı da kapattı
    if (!ok) { this.asc = null; ui.ticks(this.tickMarks()); this.h.send({ cmd: 'warp', value: 1 }); this.h.play(true); this.wall = 0; this.startShot(0); return; }
    a.wall0 = this.wall; a.card = false; a.chap = false; a.narr = false; this.cueNext = 0; a.warp = 1; a.real = ASC.FROM; a.prev = ASC.FROM;
    if (this.audio) { this.audio.chapter(0); if (this.audio.intensity) this.audio.intensity(0.55); }
    this.state = 'ascent'; ui.root.classList.remove('nostrip'); ui.fade(0, 900);
  }
  stopAscent() { const A = this.h.ascent && this.h.ascent(); if (A && (A.active || A.starting)) A.stop(); }
  tickAscent(dt) {
    const A = this.h.ascent(), a = this.asc, ui = this.ui;
    if (!A.active) { this.state = 'post-asc'; this.restartAt = performance.now(); ui.fade(1, 0); ui.credit(''); return; }   // bitti: app.js onEnd görevi girişe sarar
    if (!this.paused) this.wall += dt;
    const real = A.real ?? ASC.FROM, prev = a.prev ?? real; a.real = real; a.prev = real;
    // ses: geri sayım (5 … 1), kalkış anonsu, motor (atmosferde güçlü), ayrılmalarda çarpma
    const au = this.audio;
    if (au) {
      // geri sayım: her saniye tık + sayı (yalnız en son geçilen sayı söylenir: kare atlarsa sayılar üst üste binmez); kalkışta uzun ton
      // tık tam saniyede çalar; sayı, konuşma sentezinin ölçülen başlama gecikmesi (au.lead) kadar ERKEN söyletilir ki ses tıkla aynı anda duyulsun
      const ld = au.lead, pl = prev + ld, rl = real + ld;
      const vo = this.cut.voice;                                                    // yapımcı görev kontrol anonslarını kapattıysa tıklar kalır, sözler yok
      for (let n = 5; n >= 1; n--) { if (prev < -n && real >= -n) au.tick(); if (vo && pl < -n && rl >= -n && rl < -n + 0.6) au.say('cd' + n, COUNT[n - 1], { urgent: true }); }
      if (prev < 0 && real >= 0) au.tick(true);
      if (vo && pl < 0 && rl >= 0) au.say('lift', translateText('Ateşleme… kalkış!'), { urgent: true });
      for (const e of a.events) if ((e.cut != null || e.part) && prev < e.t && real >= e.t) au.thump();
      const h = A.hud, thr = h && h.asc ? h.asc.thr : real >= 0 ? 1 : 0;
      au.update(this.paused ? 0 : thr, this.paused ? 1 : a.warp, !h || (h.altKm || 0) < 70);
    }
    const wT = this.paused ? 0 : ascentWarp(real, a.events, a.tIns);
    a.warp = wT > a.warp ? a.warp + (wT - a.warp) * (1 - Math.exp(-dt / 0.35)) : wT;          // artışta yumuşak, azalışta anında (pencereyi kaçırmasın)
    A.warp = a.warp;
    const el = this.wall - a.wall0;
    const K = this.cut, ka = K.ch.asc;
    // başlık kartı: yapımcı varsa "… sunar" üst satırı (üst satır o zaman alt yazının başına geçer), fragman adı
    if (!a.card && el >= 0.5) {
      a.card = true;                                                                 // "… sunar" ve tarih soğuk girişte (playIntro): burada görev adı ve roket
      ui.card({ kind: 'title', over: K.over || translateText('Ay görevi'), userOver: !!K.over, title: K.title || 'LS19', user: !!K.title, sub: [a.rocket, a.site].filter(Boolean).join(' · '), hold: 4.6 * K.hold });
    }
    if (!a.chap && real >= 2.5) {
      a.chap = true; if (this.audio) this.audio.chapter(1);
      const pos = ka.pos !== 'auto' ? ka.pos : K.cardPos;
      if (pos !== 'none') ui.card({ kind: 'chapter', idx: 1, total: this.chTotal, title: ka.title || 'KALKIŞ', user: !!ka.title, sub: ka.sub || `${a.rocket}${a.site ? ' · ' + a.site : ''}`, userSub: !!ka.sub, hold: 3.8 * K.hold, pos: pos === 'bl' ? '' : pos });
    }
    if (ka.narr && !a.narr && real >= 6) { a.narr = true; this.narrate(ka.narr, 'asc'); }
    // veri şeridi: kalkış oynatıcısının göstergesi (WGS-84 irtifa, yere göre hız)
    const now = performance.now();
    if (now - this.lastStrip >= 120 && A.hud) {
      this.lastStrip = now; const h = A.hud, met = Math.round(real), spd = h.asc ? h.asc.spd : 0;
      const fa = (x) => (x > 2 ? fmt(x, x > 100 ? 0 : 1) + ' km' : fmt(x * 1000, 0) + ' m'), fv = (v) => (v > 0.1 ? fmt(v, 3) + ' km/s' : fmt(v * 1000, 0) + ' m/s');
      ui.strip({ met: met < 0 ? 'T−' + fmtDur(-met) : 'T+' + fmtDur(met), phase: real < 0 ? 'Geri sayım' : 'Kalkış', chap: 'Aşama', k1: 'İrtifa', v1: fa(Math.max(0, h.altKm || 0)), k2: 'Hız', v2: fv(spd), warp: A.warp > 1.05 ? 'Hızlandırılmış' : 'Gerçek zaman' });
    }
    ui.progress(this.progressAt(-1, clamp(ascentDuration(a.events, a.tIns, ASC.FROM, real) / Math.max(1, a.dur), 0, 1)));   // uçuş zamanına göre (kare hızından bağımsız)
  }

  // kamera pozu (scene.cameraPose → CINE kipi)
  pose(x, info, W) {
    const s = this.shot; if (!s) return null;
    // denetim 30 ms'de bir yürür, kare her ekran yenilemesinde çizilir: aradaki süre eklenir (yoksa kamera basamak basamak ilerler)
    const nowP = performance.now(), ara = this.state === 'run' && !this.paused && !this.askida ? clamp((nowP - this.lastStep) / 1000, 0, 0.25) : 0;
    const dur = this.durOf(s), tau = clamp((this.shotT + ara) / Math.max(0.1, dur), 0, 1), e = smooth(tau);
    // yumuşatılmış yönelim (RCS/yönelim titremesi kamerayı sallamasın)
    const dtf = Math.min(0.1, (nowP - this.lastPose) / 1000 || 0.016); this.lastPose = nowP;
    if (W.attQ) { if (!this.qInit) { this.q.copy(W.attQ); this.qInit = true; } else this.q.slerp(W.attQ, 1 - Math.exp(-dtf / 0.35)); }
    const up = unit(sub(info.vehPos, info.central === 'M' ? info.rm : [0, 0, 0]));
    const c = { W, x, info, q: this.q, f: { up }, alt: this.alt(x, info), rE: norm(x.r), sat: this.satAt(x, info, W) };
    let r = s.rig; if (s.rigs) { r = s.rigs[s.rigs.length - 1].rig; for (const q of s.rigs) { if (tau <= q.to) { r = q.rig; break; } } }
    let k = e; if (s.rigs) { let lo = 0; for (const q of s.rigs) { if (tau <= q.to) { k = smooth((tau - lo) / Math.max(1e-6, q.to - lo)); break; } lo = q.to; } }
    const pose = RIG[r.type](c, r, k);
    // Ay yüzeyinin altına inen kamera (motor yakın planı, eksi yükseklikli özel kamera; araç alçalırken) yüzeyin 2 m üstünde kalır
    if (info.central === 'M') { const d = sub(pose.eye, info.rm), n = norm(d), enAz = VIEW.site.r + 0.002; if (n < enAz) pose.eye = add(info.rm, scale(d, enAz / n)); }
    const yaw = Array.isArray(r.yaw) ? lerp(r.yaw[0], r.yaw[1], k) : (r.yaw || 0);
    if (yaw) {                                                                       // bakışı dikey eksen etrafında döndür: özneyi kadrajın bir yanına kaydırır (bindirme metni için yer)
      const d = sub(pose.target, pose.eye), u = unit(pose.up), co = Math.cos(yaw), si = Math.sin(yaw), cr = cross(u, d), dd = dot(u, d);
      pose.target = add(pose.eye, add(add(scale(d, co), scale(cr, si)), scale(u, dd * (1 - co))));
    }
    // el kamerası titreşimi: yakış sırasında hafif (tek sinüs toplamı)
    const sh = (s.shake || 0) * (isBurn(x) ? 1 : 0.2) * (this.reduced ? 0 : 1);
    if (sh > 0) {
      const t = this.wall + ara, n1 = Math.sin(t * 7.3) + 0.6 * Math.sin(t * 13.9 + 1.7), n2 = Math.sin(t * 6.1 + 0.5) + 0.6 * Math.sin(t * 15.3 + 2.3);
      const dir = sub(pose.target, pose.eye), len = norm(dir), r1 = unit(cross(dir, pose.up)), u1 = unit(cross(r1, dir));
      pose.target = add(pose.eye, add(dir, add(scale(r1, len * 0.0016 * sh * n1), scale(u1, len * 0.0016 * sh * n2))));
    }
    return pose;
  }
  // irtifa (HUD ile aynı tanım): Dünya'da gerçek kutupla WGS-84, Ay'da ortalama yarıçap; alçalma yörüngesinden (DOI sonu) temasa iniş yeri yüzeyine göre (referans
  // PDI'da değişse irtifa iniş başlarken ~2 km yükselmiş görünürdü)
  alt(x, info) {
    const rs = norm(sub(x.r, E.moonPos(x.t))), nearM = rs < E.MOON_ZONE;
    return nearM ? (x.local && POWERED.has(x.phase) ? x.local.p[2] : rs - (x.phase === 'INIS_SUZULME' ? VIEW.site.r : E.R_M)) : ellipsoidAlt(x.r, E.earthIcrfToItrf(x.t)[2]);
  }

  // ----- olay alt yazıları: kuyruk, 2,4 s arayla; kuyruk dolunca düşük öncelikliler, eşitlerde eskiler düşer (8 s'den eskiler de).
  // İrtifa söyleyen yazı (irtifa) hemen altındaki şeritle çelişmesin: yenisi bekleyeni siler, birbirini 1,2 s'de izler, 0,6 s'den eskiyen gösterilmez.
  // Temas ve motor durdurma (hemen) sıra beklemez; yalnız birbirini 1,2 s bekler
  onEvents(evs, disp) {
    if (!this.on || (this.state !== 'run' && this.state !== 'ended') || this.pending || !this.cut.cues) return;      // bitişten sonra da (yüzey olayları sürer); yapımcı alt yazıları kapattıysa yok
    const q = this.cues || (this.cues = []);
    for (const e of [...evs, ...disp]) { if (this.evFloor != null && e.t != null && e.t < this.evFloor) continue; const c = cueOf(e); if (!c) continue;
      if (c.irtifa || c.hemen) for (let i = q.length - 1; i >= 0; i--) if (q[i].irtifa) q.splice(i, 1);
      q.push({ ...c, key: e.key, at: this.wall }); }
    if (q.length > 3) { q.sort((a, b) => b.pri - a.pri || b.at - a.at); q.length = 3; q.sort((a, b) => a.at - b.at); }
  }
  tickCues() {
    const q = this.cues; if (!q || !q.length) return;
    for (let i = q.length - 1; i >= 0; i--) if (this.wall - q[i].at > (q[i].irtifa ? 0.6 : 8)) q.splice(i, 1);
    const acil = q.findIndex((c) => c.hemen), n = acil >= 0 ? acil : 0, c = q[n], o = this.cueSon; if (!c) return;
    const once = o && ((c.hemen && !o.hemen) ? 0 : (c.hemen && o.hemen) || (c.irtifa && o.irtifa) ? o.at + 1.2 : null);     // bu yazı en erken ne zaman çıkabilir (null: genel aralık)
    if (this.wall < (once ?? this.cueNext ?? 0)) return;
    q.splice(n, 1); this.cueSon = { at: this.wall, irtifa: c.irtifa, hemen: c.hemen };
    this.ui.cue(c.text, 2600); this.cueNext = this.wall + 2.4;
    if (this.audio) { if (c.key === 'CONTACT') this.audio.beep(); if (SAY[c.key] && !c.yarim && this.cut.voice) this.audio.say(c.key + (c.key === 'LOS' || c.key === 'AOS' ? Math.floor(this.wall) : ''), translateText(SAY[c.key])); }
  }

  // Plandaki anlar anma değeridir; fizik sıradaki yakışın gerçek anını bilince (tNext) sonraki çekimler ona göre kurulur (P0'ı eğriler kapanışta tutar):
  // LOI yakışın süresine bağlıdır (en yakın geçişten yarı süre önce); DOI ve ona bağlı ayrılma, PDI, temas iniş yerinin yörünge altına gelmesini bekler (NRHO'da ~50 dk geç)
  gercekAnlar(x) {
    const P = this.P0; if (!P || !(x.t < x.tNext)) return;
    if (P.LOI != null && x.t < P.LOI && Math.abs(x.tNext - P.LOI) < 600) P.LOI = x.tNext;
    const k = x.phase === 'AY_YORUNGESI' ? 'DOI' : x.phase === 'INIS_SUZULME' ? 'PDI' : null;
    if (!k || P[k] == null || x.tNext < P[k] - 2000) return;                          // Ay yörüngesinde sıradaki yakış LOI-2 de olabilir (DOI'den en az bir tur önce)
    const d = x.tNext - P[k]; if (d) for (const q of ['DOI', 'SEP2', 'PDI', 'INDI']) if (P[q] != null && (k === 'DOI' || q === 'PDI' || q === 'INDI')) P[q] += d;
    // Ay yörünge kademesi irtifa ölçütüyle ayrılır (hSep): o yüksekliğe iniş anı iki cisim yayından; plandaki "PDI − 200 s" 8–149 s sapar, ayrılma çekimden önce oluyordu
    const D = this.h.ui.design; if (k === 'PDI' && P.SEP2 != null && x.k === 1 && D && D.SEP2) { const dt = inisAni(x, VIEW.site.r + D.SEP2.hSep); if (dt != null) P.SEP2 = x.t + dt; }
    // süren Ay yörüngesi çekimi, öne gelen olayın önünde biter
    const s = this.shot, son = P.SEP2 != null ? P.SEP2 - 110 : P.PDI - 400; if (s && s.id === 'llo' && son < s.tEnd) s.tEnd = Math.max(x.t, son);
  }

  // ----- her kare (app.js, world.update'ten önce)
  tick(dt) {
    if (!this.on) return;
    const x = this.h.latest(); if (!x) return;
    this.reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.gercekAnlar(x);
    const ui = this.ui;
    // sekme gizli ve fizik duraklatılmış: gösterim de bekler (yoksa dönünce film, aracın henüz varmadığı sahnede olurdu)
    const askida = !this.opts.export && !!(this.h.hidden && this.h.hidden());
    if (askida !== this.askida) { this.askida = askida; if (this.audio && this.audio.suspend) this.audio.suspend(askida); }
    if (askida) return;
    if (this.state === 'boot' || this.state === 'preview' || this.state === 'asc-boot') return;
    if (this.state === 'intro') { this.tickIntro(dt); return; }
    if (this.state === 'ascent') { this.tickAscent(dt); return; }
    if (this.state === 'post-asc') {                                                // kalkış bitti: görev girişe sarılınca (t ≈ INS) çekimler başlar
      const P = this.planMap();
      if (!this.paused && performance.now() - this.restartAt > 250 && Math.abs(x.t - P.INS) < 400) { this.h.send({ cmd: 'warp', value: 1 }); this.h.play(true); this.startShot(0); }
      return;
    }
    if (this.state === 'catch') {
      const c = this.catchUp; c.tStart = tStart0(c.shot, this.P0) - (c.shot.wf ? 20 : 0);                 // gerçek an yolda kesinleşebilir
      const behind = c.tStart - x.t;
      if (c.cut && this.wall - c.t0 > 0.6) this.ui.slate(translateText('Kurgu: sahne atlanıyor') + (c.name ? ' → ' + translateText(c.name) : ''), 'T+' + fmtDur(Math.max(0, x.t - (this.h.ui.tLaunch || 0))));
      if (behind <= 0.8 || this.wall - c.t0 > (c.cut ? 90 : 30)) {
        this.evFloor = c.tStart - 30; this.cues = [];                              // geçilen sürenin olayları (worker'dan geç gelir) sonraki sahnede alt yazı olmasın
        this.state = 'run'; this.warpCmd = 1; this.lastUntil = undefined; this.h.send({ cmd: 'warp', value: 1 }); this.catchUp = null; this.startShotNoCatch(this.shots.indexOf(c.shot)); }
      else { const w = c.w = Math.max(c.w, clamp(behind / 0.9, 1, 40000)); this.warpCmd = w; if (performance.now() - this.lastSend > 60) { this.lastSend = performance.now(); this.lastUntil = undefined; this.h.send({ cmd: 'warp', value: w, until: c.tStart }); } if (!this.paused) this.wall += dt; }      // yakalama: hız sabit kalır (kalan süreyle azalsa ekran 4–6 s siyah kalıyordu), hedefin ötesine 'until' geçirmez
      return;
    }
    if (this.state === 'wait') {
      // yeni görev kuruldu ve ilk durum geldi mi (t ≈ INS)
      const P = this.planMap();
      if (performance.now() - this.restartAt > 250 && Math.abs(x.t - P.INS) < 400) {
        this.wall = 0; this.playIntro();
      }
      return;
    }
    if (!this.paused) this.wall += dt;
    if (this.pending && this.wall >= this.pending.at) { const n = this.shots.indexOf(this.pending.shot); this.pending = null; this.startShot(n); }
    const s = this.shot; if (!s) return;
    if (this.state === 'ended') { this.tickCues(); this.strip(x); return; }
    if (!this.paused) this.shotT += dt;
    const dur = this.durOf(s), tau = clamp(this.shotT / dur, 0, 1);
    // zaman hızı: ileri besleme (eğri türevi) + hata düzeltmesi; yakışta üst sınır
    const [Tn, dT] = s.f(tau), ff = dT / dur;                                       // dur süre ölçeğini zaten içerir (durOf)
    const err = Tn - x.t, wBurn = isBurn(x) ? 90 : Infinity;
    if (isBurn(x)) { if (this.burnStart == null) this.burnStart = this.shotT; }          // yakış bitince burnT korunur (until bunu görür)
    const cx = { tau, shotT: this.shotT, burnT: this.burnStart != null ? this.shotT - this.burnStart : -1, sinceLand: this.landT != null ? this.shotT - this.landT : -1 };
    let w = s.wf ? s.wf(x, cx) : ff + err / 0.8;
    // yaklaşma sınırlayıcı: zaman hedefli çekimlerde kalan benzetim süresi / 0.45 s'den hızlı gidilmez (worker→ana iş parçacığı gecikmesi yüzünden hedef aşılmasın)
    if (!s.wf && !s.until) w = Math.min(w, Math.max(s.wmin ?? 1, (s.tEnd - x.t) / 0.45));
    w = clamp(w, s.wmin ?? 1, Math.min(s.wmax || 20000, wBurn));
    if (x.phase === 'INDI' || x.done) { if (this.landT == null) this.landT = this.shotT; if (!this.landed) { this.landed = true; if (this.audio && this.audio.land) this.audio.land(); } if (this.simLand == null) { this.simLand = x.result && x.result.tContact != null ? x.result.tContact : x.t; if (this.P0) this.P0.INDI = this.simLand; } } else this.landT = null;
    if (this.paused) w = 1;
    // zaman hedefli çekimde benzetim çekimin bitişini geçemez (until): ana iş parçacığı takılınca (uzun kare, parça yükleme) son komut ×20 000'de kalıp
    // fizik işçisi bir sonraki çekimin olayını (ör. LOI yakışı) tek seferde geçiyordu; sınırda bekler, sonraki çekim yeni komutla açar
    const un = !s.wf && !s.until ? s.tEnd : null;
    // kararma sürerken çekimden kalan benzetim süresi tamamlanır: sonraki çekim siyah ekranda beklemeden başlar. Durum güdümlü çekimde sim olayı geçmesin: ×1
    const kalan = this.pending && !this.paused ? (un != null ? clamp((un - x.t) / Math.max(0.05, this.pending.at - this.wall), 1, Math.min(s.wmax || 20000, wBurn)) : 1) : 0;
    // artışta yumuşak, azalışta anında (olayı geçmesin)
    this.warpCmd = kalan || (w > this.warpCmd ? this.warpCmd + (w - this.warpCmd) * (1 - Math.exp(-dt / 0.35)) : w);
    if (performance.now() - this.lastSend > 60 && (un !== this.lastUntil || Math.abs(this.warpCmd - (this.lastWarp || 0)) > Math.max(0.02, 0.02 * this.warpCmd))) { this.lastSend = performance.now(); this.lastWarp = this.warpCmd; this.lastUntil = un; this.h.send({ cmd: 'warp', value: this.warpCmd, until: un }); }
    // olaylar: ayrılma parlaması
    const nd = (x.debris || []).length; if (nd > this.sepSeen) { if (s.flashOnSep && !this.reduced) ui.flash(); if (this.audio) this.audio.thump(); this.sepSeen = nd; }
    if (this.audio) this.audio.update(this.paused || !isBurn(x) ? 0 : x.thr, this.warpCmd, false);
    const yanar = isBurn(x) && !this.paused; if (yanar && !this.wasBurn && this.audio && this.audio.hit) this.audio.hit(0.9); this.wasBurn = yanar;      // ateşleme: darbe (çekim değişse de bir kez)
    // kartlar
    const atT = s.chapter && (s.chapter.at === 'land' ? (this.landT != null ? this.shotT - this.landT >= 0.2 : false) : this.shotT >= s.chapter.at);
    if (!this.cardDone && s.chapter && atT) {
      this.cardDone = true; const c = this.ctxText(x), ch = s.chapter;
      if (this.audio) this.audio.chapter(s.chIdx);
      this.chapterCard(s, c, ch.hold);
    }
    if (!this.cardDone && s.card && this.shotT >= s.card.at) { this.cardDone = true; if (s.cardPos !== 'none') ui.card({ kind: s.card.kind, title: s.card.title, sub: s.card.sub, hold: s.card.hold * this.cut.hold, user: s.card.user, userSub: s.card.userSub }); }
    if (s.closing && !this.cardDone && this.shotT >= 3.2) { this.cardDone = true; if (this.audio) this.audio.chapter(7); this.closingCard(x); }
    // anlatıcı notu: bölüm kartından ~1,4 s sonra (kartsız çekimde 1 s'de)
    if (this.cardDone && this.cardAt == null) this.cardAt = this.shotT;
    if (s.narr && !this.narrDone && (this.cardAt != null ? this.shotT >= this.cardAt + 1.4 : !s.chapter && !s.card && !s.closing && this.shotT >= 1)) { this.narrDone = true; this.narrate(s.narr, s.grp || s.id); }
    this.tickCues();
    ui.tags(s.tags && this.cut.tags && !this.pending ? this.tagsFor(x) : []);
    // veri şeridi (8 Hz) ve ilerleme
    this.strip(x); ui.progress(this.progressAt(this.i, tau));
    // çekim sonu: sim hedefine vardı mı / erken bitiş koşulu / zaman aşımı
    if (!this.pending && !s.closing) {
      const early = s.until && this.shotT >= (s.minT || 1) * this.opts.scale && s.until(x, cx);
      const reached = s.wf ? this.shotT >= dur * 3 : tau >= 1 && (x.t >= s.tEnd - Math.max(2, 0.012 * (s.tEnd - s.tStart), 0.3 * (this.warpCmd || 1)) || this.shotT >= dur * 2.2);
      if (early || reached) this.endShot(false);
    }
    if (s.closing && this.shotT >= dur) this.finish();
  }

  // başlık ve alt yazılar için bağlam
  ctxText(x) {
    const rm = E.moonPos(x.t), rs = sub(x.r, rm), vrel = norm(sub(x.v, E.moonVel(x.t)));
    const r = x.result, touch = r && r.v_mps ? `dikey ${fmt(Math.abs(r.v_mps[2]), 2)} m/s · yatay ${fmt(Math.hypot(r.v_mps[0], r.v_mps[1]), 2)} m/s` : 'iniş tamamlandı';
    const st = (this.h.ui.design && this.h.ui.design.STAGES && this.h.ui.design.STAGES[0] && this.h.ui.design.STAGES[0].name) || 'TLI kademesi';
    return { x, alt: this.alt(x), rE: norm(x.r), rM: norm(rs), vrel, touch, stage: st };
  }

  strip(x) {
    const now = performance.now(); if (now - this.lastStrip < 120) return; this.lastStrip = now;
    const ui = this.ui, rE = norm(x.r), rm = E.moonPos(x.t), rsv = sub(x.r, rm), rs = norm(rsv), nearM = rs < E.MOON_ZONE, met = x.t - (this.h.ui.tLaunch || 0);
    let alt = this.alt(x); if (Math.abs(alt) < 5e-5) alt = 0;
    const vRel = nearM ? (x.local && x.local.p[2] < 50 ? norm(x.local.v) : norm(sub(x.v, E.moonVel(x.t)))) : norm(x.v);
    const fa = (a) => (a > 100 ? fmt(a, 0) + ' km' : a > 2 ? fmt(a, 2) + ' km' : fmt(a * 1000, 1) + ' m'), fv = (v) => (v > 0.1 ? fmt(v, 3) + ' km/s' : fmt(v * 1000, 1) + ' m/s');
    let k1 = 'İrtifa', v1 = fa(alt), k2 = 'Hız', v2 = fv(vRel);
    if (!nearM && rE > 60000) { k1 = "Dünya'ya"; v1 = fa(rE); k2 = "Ay'a"; v2 = fa(rs); }
    else if (x.local && x.local.p[2] < 20) { const up = unit(rsv), vs = sub(x.v, E.moonVel(x.t)), vr = sub(vs, cross(E.omegaMoon(x.t), rsv)); k2 = 'Dikey hız'; v2 = fmt(Math.abs(dot(vr, up)) * 1000, 1) + ' m/s'; }
    if (x.phase === 'INDI' && x.result && x.result.v_mps) { k2 = 'Temas hızı'; v2 = fmt(Math.abs(x.result.v_mps[2]), 2) + ' m/s'; }
    const w = x.warp || 1;
    ui.strip({ met: 'T+' + fmtDur(met), phase: this.h.ui.phaseLabel ? this.h.ui.phaseLabel(x.phase) : x.phase, chap: this.state === 'ended' ? 'Gösterim bitti' : 'Aşama', k1, v1, k2, v2, warp: w > 1.05 ? 'Hızlandırılmış' : 'Gerçek zaman' });
  }

  closingCard(x) {
    const ui = this.ui, r = x.result || {}, ok = !!x.result && r.ok !== false;                    // sonuç yoksa (iniş tamamlanmadan bittiyse) başarı yazılmaz
    (async () => {
      const dvUsed = (x.dv || 0) * 1000, met = x.t - (this.h.ui.tLaunch || 0);
      const stats = await ui.summary([
        { label: 'Görev süresi', text: 'T+' + fmtDur(met) },
        { label: 'Kullanılan Δv', value: dvUsed, unit: 'm/s', format: { maximumFractionDigits: 0 } },
        ...(r.v_mps ? [{ label: 'Temas: dikey', value: Math.abs(r.v_mps[2]), unit: 'm/s', format: { minimumFractionDigits: 2, maximumFractionDigits: 2 } }] : []),
        { label: 'Kalan yakıt', value: r.prop != null ? r.prop : (x.prop || 0), unit: 'kg', format: { maximumFractionDigits: 0 } }]);
      const K = this.cut, ko = K.ch.outro;                                             // yapımcı: kapanış başlığı ve sözü (başarısız görevde başlık yine "GÖREV SONA ERDİ")
      const d = ui.card({ kind: 'close', title: ok ? ko.title || 'İNİŞ BAŞARILI' : 'GÖREV SONA ERDİ', user: ok && !!ko.title, sub: ko.sub || (K.title ? K.title : 'LS19 · Look Star 19'), userSub: !!(ko.sub || K.title), extra: '' });
      ui.root.classList.add('nostrip');                                               // özet kartı aynı değerleri gösterir: veri şeridi söner (zaman çizelgesi kalır)
      d.appendChild(stats.box); setTimeout(() => stats.run(), 1100);
      // jenerik: veri ve model kaynakları (özetten sonra belirir)
      const cr = ui.credits([...(K.producer ? [[translateText('Yapımcı'), K.producer, true]] : []), [translateText('Efemeris ve yönelim'), 'JPL DE440 · IAU/IERS · GRAIL (GRGM)'], [translateText('Modeller'), 'NASA 3D Resources'],
        [translateText('Görüntü ve harita'), 'NASA GIBS · NASA Trek (LRO WAC, Kaguya TC ©JAXA/SELENE) · Solar System Scope (CC BY 4.0) · Sentinel-2 cloudless 2016 (EOX, CC BY 4.0) · USGS The National Map · © OpenStreetMap (ODbL) · © OpenMapTiles · OpenFreeMap · AWS Terrain Tiles (Mapzen; USGS 3DEP, SRTM, GMTED2010, ETOPO1)'], [translateText('Benzetim'), translateText('LS19 · gerçek efemeris, N-cisim fiziği')]]);
      d.appendChild(cr); ui.after(4200, () => { ui.root.classList.add('kunye'); cr.classList.add('in'); });          // künye belirirken zaman çizelgesi söner: kaynak satırları okunur kalır
    })();
  }
}
