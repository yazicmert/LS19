// Uydu geçiş tahmini ve yer izi için saf hesaplar (tarayıcı ve Node'da çalışır; efemeris sağlayıcısından bağımsız).
//   Konum: SGP4 (satellite.js) -> TEME; TEME -> PEF yer dönüşü GMST (IAU-82) ile: Vallado'nun SGP4 için önerdiği standart yol (nütasyon zaten TEME'nin içinde).
//   İhmaller: UT1 yerine UTC (|UT1−UTC| ≤ 0,9 s; 2026'da ≈ 0,09 s → ekvatorda ≈ 40 m) ve kutup hareketi (≤ 0,5″ ≈ 15 m). Skyfield'a göre: test/test_passes.js.
//   Güneş: düşük duyarlıklı analitik formül (Astronomical Almanac, ~0,01°) — gölge ve alacakaranlık için fazlasıyla yeterli.
//   Gözlemci: WGS-84 elipsoidi.
import * as S from '../lib/satellite.esm.js';
import { WGS84_A, WGS84_F, ecfFromGeodetic, geodeticFromEcf } from './geo.js';
import { compass16 } from './i18n.js';
import { kadir, GOZ_SINIRI } from './parlaklik.js';

export const R_E = WGS84_A;
const AU = 149597870.7;
const D2R = Math.PI / 180;

export function gmst(ms) { return S.gstime(new Date(ms)); }
export function eciToEcf(p, g) { const c = Math.cos(g), s = Math.sin(g); return [c * p[0] + s * p[1], -s * p[0] + c * p[1], p[2]]; }
export { ecfFromGeodetic, geodeticFromEcf };                // geo.js
// Gözlemci kamerası için gerçek konum ve yerel dikey: WGS-84 elipsoidi üstünde nokta ve elipsoid normali (jeodezik dikey), dönüş M ile
// (M: ECF -> hedef çerçeve satır matrisi; ECF için birim). Küre üstüne konan nokta 41° enlemde 23 km sapar: 580 km'deki ISS'te ≈ 2,3° yön hatası.
export function observerFrame(lat, lon, h, M = null) {
  const f = lat * D2R, l = lon * D2R, ecf = ecfFromGeodetic(lat, lon, h), n = [Math.cos(f) * Math.cos(l), Math.cos(f) * Math.sin(l), Math.sin(f)];
  const tv = (v) => (M ? [M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2], M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2], M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2]] : v);
  return { eye: tv(ecf), up: tv(n), east: tv([-Math.sin(l), Math.cos(l), 0]) };
}
// gözlemciden bakış: azimut (kuzeyden saat yönü), yükseklik (derece), menzil (km)
export function lookAngles(obs, ecf) {
  const o = obs.ecf || ecfFromGeodetic(obs.lat, obs.lon, obs.h || 0), f = obs.lat * D2R, l = obs.lon * D2R;
  const d = [ecf[0] - o[0], ecf[1] - o[1], ecf[2] - o[2]];
  const sf = Math.sin(f), cf = Math.cos(f), sl = Math.sin(l), cl = Math.cos(l);
  const e = -sl * d[0] + cl * d[1], n = -sf * cl * d[0] - sf * sl * d[1] + cf * d[2], u = cf * cl * d[0] + cf * sl * d[1] + sf * d[2];
  const rng = Math.hypot(e, n, u);
  return { az: ((Math.atan2(e, n) / D2R) + 360) % 360, el: Math.asin(u / rng) / D2R, range: rng };
}
// Güneş (tarihin ekvator sistemi, km)
export function sunEci(ms) {
  const n = ms / 86400000 + 2440587.5 - 2451545.0;
  const L = (280.460 + 0.9856474 * n) * D2R, g = (357.528 + 0.9856003 * n) * D2R;
  const lam = L + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R, eps = (23.439 - 4e-7 * n) * D2R;
  const R = (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * AU;
  return [R * Math.cos(lam), R * Math.cos(eps) * Math.sin(lam), R * Math.sin(eps) * Math.sin(lam)];
}
// uydu Güneş ışığında mı (Dünya'nın silindirik gölgesi)
function sunlit(p, sun) {
  const sn = Math.hypot(...sun), s = [sun[0] / sn, sun[1] / sn, sun[2] / sn], a = p[0] * s[0] + p[1] * s[1] + p[2] * s[2];
  if (a > 0) return true;
  return Math.hypot(p[0] - a * s[0], p[1] - a * s[1], p[2] - a * s[2]) > R_E;
}
export function propagate(rec, ms) {
  let pv = null; try { pv = S.propagate(rec, new Date(ms)); } catch (e) { return null; }
  if (!pv || !pv.position || !Number.isFinite(pv.position.x)) return null;
  return { p: [pv.position.x, pv.position.y, pv.position.z], v: [pv.velocity.x, pv.velocity.y, pv.velocity.z] };
}
// anlık durum: yer izi noktası, irtifa, gözlemciden bakış, aydınlanma
export function stateAt(rec, ms, obs) {
  const pv = propagate(rec, ms); if (!pv) return null;
  const g = gmst(ms), ecf = eciToEcf(pv.p, g), gd = geodeticFromEcf(ecf), sun = sunEci(ms);
  const out = { ms, eci: pv.p, ecf, lat: gd.lat, lon: gd.lon, alt: gd.h, speed: Math.hypot(...pv.v), sunlit: sunlit(pv.p, sun) };
  if (obs) { const la = lookAngles(obs, ecf); out.az = la.az; out.el = la.el; out.range = la.range; out.obsSunEl = lookAngles(obs, eciToEcf(sun, g)).el; }
  return out;
}
export function compass(az) { return compass16(az); }

// geçişler: [startMs, startMs + days) içinde yükseklik açısı 0°'yi aşan her geçiş (minMaxEl'den alçaklar atılır); pencerenin sonunda süren geçiş
// batışına dek (en çok 1 gün) izlenir; başında süren geçişin gerçek doğuşu geriye doğru aranır, bir günde bulunamazsa p.onceden (doğuş anı ve süre bilinmiyor). Yörüngesi günde bir turdan yavaş uydu bu sürede ufku hiç geçmiyorsa (yer sabit) tek kayıt: { kind: 'sabit', always }.
// Eğik yer eşzamanlılar (QZSS, BeiDou IGSO) ve TESS, Chandra gibi yüksek yörüngeler her gün doğup batar: onların geçişleri de listelenir.
// Taramanın kendisi bir üreteçtir (findPassesIter): her SLICE adımda yield eder, çağıran isterse zaman dilimlerine bölerek çalıştırır
// (3 günlük tarama uydu başına ~90 ms; ana iş parçacığında uzun görev yapmasın). findPasses aynı sonucu tek seferde verir.
export const PASS_SLICE = 256;
export function findPasses(...args) {
  const it = findPassesIter(...args); let r;
  while (!(r = it.next()).done);
  return r.value;
}
export function* findPassesIter(rec, obs, startMs, days = 3, opt = {}) {
  const yavas = rec.no * 1440 / (2 * Math.PI) < 1.1;                         // tur/gün
  const step = opt.stepMs || (yavas ? 120000 : 30000), minMax = opt.minMaxEl ?? 10, end = startMs + days * 86400000, out = [];
  obs = { ...obs, ecf: ecfFromGeodetic(obs.lat, obs.lon, obs.h || 0), std: opt.kadir };
  const elAt = (ms) => { const pv = propagate(rec, ms); return pv ? lookAngles(obs, eciToEcf(pv.p, gmst(ms))).el : NaN; };
  const cross = (a, b, up) => ikiyeBol((ms) => (elAt(ms) > 0) === up, a, b);
  let prev = elAt(startMs), tRise = prev > 0 ? startMs : null, gecti = false, suren = prev > 0;
  for (let ms = startMs + step, k = 0; ms <= end || (gecti && tRise != null && ms <= end + 86400000); ms += step) {
    if (++k % PASS_SLICE === 0) yield k;
    const e = elAt(ms);
    if (!Number.isFinite(e)) { prev = e; continue; }
    if (prev <= 0 && e > 0) { tRise = cross(ms - step, ms, true); gecti = true; }
    else if (prev > 0 && e <= 0) {
      gecti = true;
      if (tRise != null) {
        let onceden = false;
        if (suren) { const d = yield* dogusuBul(elAt, startMs, step); tRise = d.ms; onceden = d.onceden; }          // yalnız batışı bulununca: hep gökte duran uyduda geriye taranmaz
        const tSet = cross(ms - step, ms, false), p = passDetail(rec, obs, tRise, tSet); if (onceden) p.onceden = true;
        if (p.max.el >= minMax) out.push(p);
        tRise = null; suren = false;
        if (opt.max && out.length >= opt.max) break;
      }
    }
    prev = e;
  }
  if (yavas && !gecti) { const s = stateAt(rec, startMs, obs); return s ? [{ kind: 'sabit', always: s.el > 0, az: s.az, el: s.el }] : []; }
  return out;
}
// ms'te ufkun üstünde olan uydunun doğuşu: bir güne dek geri gidilir. onceden: bulunamadı, ms bakılan en eski andır
function* dogusuBul(elAt, ms, step) {
  const ust = (x) => elAt(x) > 0, son = ms - 86400000;
  for (let k = 1; ms - step >= son && Number.isFinite(elAt(ms - step)); ms -= step, k++) {
    if (!ust(ms - step)) return { ms: ikiyeBol(ust, ms - step, ms), onceden: false };
    if (k % PASS_SLICE === 0) yield k;
  }
  return { ms, onceden: true };
}
// kosul a'da yanlış, b'de doğru: değiştiği an (ms, ±0,25 sn)
function ikiyeBol(kosul, a, b) { while (b - a > 500) { const m = (a + b) / 2; if (kosul(m)) b = m; else a = m; } return (a + b) / 2; }
// Çıplak gözle seçilebilecek en büyük uzaklık (km). Büyük uydular 1000 km'de ~4 kadirdir: 5000 km'de ~7,5, sınırın (6) altında; seyrüsefer uyduları
// (20.000 km) ~10, yer sabitler ~11 kadirdir. ISS daha uzaktan seçilir ama hiçbir geçişinde 2500 km'yi aşmaz.
const GOZ_KM = 5000;
// bir geçişin ayrıntısı: doğuş/en yüksek/batış, görünürlük, gökyüzü yolu (kutup çizimi için)
// kind: 'görünür' · 'uzak' (Güneş'te ve gökyüzü karanlık, ama seçilemeyecek kadar uzakta ya da sönük) · 'belirsiz' (aynı koşullar, uydunun boyutu bilinmiyor) · 'gölgede' · 'gündüz'
// obs.std: standart kadir (parlaklik.js); null: bilinmiyor (görünür denmez) · tanımsız: yalnız uzaklık sınırı. visFrom–visTo 'belirsiz'de de verilir (Güneş'te ve karanlıkta olduğu aralık)
function passDetail(rec, obs, tRise, tSet) {
  const N = Math.max(24, Math.min(180, Math.round((tSet - tRise) / 5000))), path = [];
  const std = obs.std, mag = (s) => (Number.isFinite(std) ? kadir(std, s.ecf, obs.ecf, eciToEcf(sunEci(s.ms), gmst(s.ms))) : null);
  const isikli = (s) => s.sunlit && s.obsSunEl < -6, gor = (s) => !!s && isikli(s) && s.el > 0 && (Number.isFinite(std) ? mag(s) < GOZ_SINIRI : s.range < GOZ_KM);
  let max = null, ilk = -1, son = -1, uzak = false, enParlak = null;
  for (let k = 0; k <= N; k++) {
    const ms = tRise + (tSet - tRise) * k / N, s = stateAt(rec, ms, obs); if (!s) continue;
    const vis = gor(s);
    path.push({ ms, az: s.az, el: s.el, vis, sunlit: s.sunlit });
    if (!max || s.el > max.el) max = { ms, az: s.az, el: s.el, range: s.range, sunlit: s.sunlit, obsSunEl: s.obsSunEl };
    if (isikli(s) && s.el > 0 && Number.isFinite(std)) { const m = mag(s); if (enParlak == null || m < enParlak) enParlak = m; }
    if (vis) { if (ilk < 0) ilk = path.length - 1; son = path.length - 1; } else if (isikli(s)) uzak = true;
  }
  // görünür aralığın uçları iki örnek arasında incelenir (saatler süren geçişte örnekler dakikalarca aralıklıdır)
  const an = (ms) => gor(stateAt(rec, ms, obs)), var_ = ilk >= 0, visible = var_ && std !== null;
  const visFrom = !var_ ? null : ilk > 0 ? ikiyeBol(an, path[ilk - 1].ms, path[ilk].ms) : path[ilk].ms;
  const visTo = !var_ ? null : son < path.length - 1 ? ikiyeBol((ms) => !an(ms), path[son].ms, path[son + 1].ms) : path[son].ms;
  // en yüksek noktayı altın oranla incelt
  let a = Math.max(tRise, max.ms - (tSet - tRise) / N), b = Math.min(tSet, max.ms + (tSet - tRise) / N);
  const el = (ms) => { const s = stateAt(rec, ms, obs); return s ? s.el : -90; };
  for (let k = 0; k < 30; k++) { const m1 = b - (b - a) * 0.618, m2 = a + (b - a) * 0.618; if (el(m1) < el(m2)) a = m1; else b = m2; }
  const sm = stateAt(rec, (a + b) / 2, obs); if (sm) max = { ms: sm.ms, az: sm.az, el: sm.el, range: sm.range, sunlit: sm.sunlit, obsSunEl: sm.obsSunEl };
  const r = stateAt(rec, tRise, obs), st = stateAt(rec, tSet, obs), v = var_ ? stateAt(rec, visFrom, obs) : null;
  const dark = max.obsSunEl < -6;
  return { rise: { ms: tRise, az: r ? r.az : NaN }, max, set: { ms: tSet, az: st ? st.az : NaN }, duration: (tSet - tRise) / 1000,
    visible, visFrom, visTo, visAz: v ? v.az : null, visEl: v ? v.el : null, dark, kadir: enParlak, kind: visible ? 'görünür' : var_ ? 'belirsiz' : uzak ? 'uzak' : dark ? 'gölgede' : 'gündüz', path };
}

// ---------------------------------------------------------------- Güneş, Ay ve gezegenler: gözlemciden yön, sonraki doğuş ya da batış
// konum(ms): cismin yer merkezli konumu (ICRF, km); M: ms0 anında ICRF -> ITRF satır matrisi. Sonrası için yalnız Dünya'nın dönüşü ilerletilir (eksenin bir gündeki
// kayması ~0,1″). Dönüş: (ms) => { az, el, range }, hava kırılmasız
const DONME = 7.2921159e-8;                                                // rad/ms
export function gokYonu(konum, M, ms0, obs) {
  const o = { ...obs, ecf: ecfFromGeodetic(obs.lat, obs.lon, obs.h || 0) };
  return (ms) => { const p = konum(ms); return lookAngles(o, eciToEcf(M.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]), DONME * (ms - ms0))); };
}
// Doğuş ve batış: üst kenar (yarıçap R, km) deniz ufkunda görününce; ufukta kırılma 34′ (almanakların uyduğu tanım: Güneş'in merkezi −50′'de).
// Dönüş: { ustte: şu an ufkun üstünde mi, ms: sonraki batış ya da doğuş; 26 saat içinde yoksa null (kutup gündüzü ve gecesi) }
export function sonrakiUfuk(yon, R, ms0) {
  const ustte = (ms) => { const y = yon(ms); return y.el > -34 / 60 - Math.asin(R / y.range) / D2R; }, simdi = ustte(ms0), ADIM = 600000;
  for (let ms = ms0 + ADIM; ms <= ms0 + 26 * 3600e3; ms += ADIM) if (ustte(ms) !== simdi) return { ustte: simdi, ms: ikiyeBol((x) => ustte(x) !== simdi, ms - ADIM, ms) };
  return { ustte: simdi, ms: null };
}

// ---------------------------------------------------------------- Dünya'ya izdüşüm (ECF, km)
// Dünya küre olarak çizilir; harita, elipsoitteki noktayı yer merkezinden gerçek yönüne koyar (gezegen3b/bodyshaders.js VS_BODY): yerdeki nokta da o yöndedir
const kureNoktasi = (n, R) => { const r = R / Math.hypot(n[0], n[1], n[2]); return [n[0] * r, n[1] * r, n[2] * r]; };
// yer izi: ms0 çevresinde [-before, +after] tur, yavaş yörüngede en çok bu kadar yıldız günü. Adım, yerdeki nokta IZ_ADIM dereceden çok kaymayacak
// biçimde uyarlanır (en çok turların n'de biri): eşit zaman adımı eliptik yörüngenin perijesinde onlarca derece atlayıp çizgiyi yerin içine sokuyordu
const IZ_ADIM = 2.5, YILDIZ_GUN = 86164091;
export const IZ_EN_COK = 1024;                                             // tracker.js çizgi arabelleği
export function groundTrack(rec, ms0, before = 0.5, after = 1.5, n = 300, liftKm = 12) {
  const P = 2 * Math.PI / rec.no * 60000, R = R_E + liftKm, enUzun = (before + after) * P / n;
  const nokta = (ms) => { const pv = propagate(rec, ms); return pv && { ms, p: izNoktasi(eciToEcf(pv.p, gmst(ms)), liftKm) }; };
  const yuru = (yon, sure) => {
    const L = []; let q = nokta(ms0), dt = enUzun, kalan = sure;
    while (q && kalan > 1 && L.length < IZ_EN_COK / 2 - 1) {
      const adim = Math.min(dt, kalan), y = nokta(q.ms + yon * adim); if (!y) break;
      const aci = 2 * Math.asin(Math.min(1, Math.hypot(y.p[0] - q.p[0], y.p[1] - q.p[1], y.p[2] - q.p[2]) / (2 * R))) / D2R;
      if (aci > IZ_ADIM * 1.1 && adim > 1000) { dt = adim / 2; continue; }
      L.push(q = y); kalan -= adim; dt = Math.min(enUzun, adim * Math.min(2, Math.max(0.5, IZ_ADIM / (aci + 1e-9))));
    }
    return L;
  };
  const orta = nokta(ms0);
  return { P, pts: [...yuru(-1, Math.min(before * P, before * YILDIZ_GUN)).reverse(), ...(orta ? [orta] : []), ...yuru(1, Math.min(after * P, after * YILDIZ_GUN))] };
}
// uydunun altındaki yer noktası (jeodezik enlem), çizilen kürede
export function izNoktasi(ecf, liftKm = 12) {
  const gd = geodeticFromEcf(ecf);
  return kureNoktasi(ecfFromGeodetic(gd.lat, gd.lon, 0), R_E + liftKm);
}
// izin ms anındaki geçmiş ve gelecek parçaları; ikisi de uydunun o anki yer noktasında (p) buluşur
export function izBol(pts, ms, p) {
  return { gecmis: [...pts.filter((q) => q.ms < ms).map((q) => q.p), p], gelecek: [p, ...pts.filter((q) => q.ms > ms).map((q) => q.p)] };
}
// kapsama dairesi: uydunun ufkunun (0°) yerdeki çizgisi. WGS-84 elipsoidinde kesindir: kutup ekseni a/b ile uzatılınca elipsoit küre olur, teğetler
// teğet kalır; uzatılmış uzayda teğet daire merkez açısı acos(a/|s|) olan dairedir.
// ecf: uydunun konumu (km)
export function footprint(ecf, n = 128, liftKm = 10) {
  const k = 1 / (1 - WGS84_F), s = [ecf[0], ecf[1], ecf[2] * k], r = Math.hypot(...s), u = s.map((x) => x / r), c = Math.min(1, R_E / r), sn = Math.sqrt(1 - c * c);
  const e1 = norm3(cross3(Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], u)), e2 = cross3(u, e1), out = [];
  for (let i = 0; i <= n; i++) {
    const th = 2 * Math.PI * i / n, ct = Math.cos(th) * sn, st = Math.sin(th) * sn, q = [0, 1, 2].map((j) => c * u[j] + ct * e1[j] + st * e2[j]);
    out.push(kureNoktasi([q[0], q[1], q[2] / k], R_E + liftKm));
  }
  return out;
}
// yörünge çizgisinin örnek anları (ms): ms0 ortada, bir tur. Dış merkez açıklıkta eşit aralıklı: perijeden hızlı geçen eliptik yörüngede çizgi köşelenmez
export function turAnlari(rec, ms0, n = 360) {
  const e = rec.ecco, w = rec.no / 60000, M0 = rec.mo + w * (ms0 - (rec.jdsatepoch - 2440587.5 + (rec.jdsatepochF || 0)) * 86400000), out = [];
  let E0 = M0; for (let i = 0; i < 40; i++) { const d = (E0 - e * Math.sin(E0) - M0) / (1 - e * Math.cos(E0)); E0 -= d; if (Math.abs(d) < 1e-12) break; }
  for (let k = 0; k <= n; k++) { const Ek = E0 + (k / n - 0.5) * 2 * Math.PI; out.push(ms0 + (Ek - e * Math.sin(Ek) - M0) / w); }
  return out;
}
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => { const n = Math.hypot(...a); return a.map((x) => x / n); };
