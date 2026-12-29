// Kalkış yayınının kameraları (kalkis3b/kalkis.js'ten ayrıldı; World'e karıştırılır). LAUNCH: her çekim gerçek bir yayın kamerasıdır (kurgu ve görünürlük launchcam.js'te):
//   geniş (helikopter) · rampa dibi (uzaktan kumandalı) · YER İZLEME: rampanın 1,4 km yanında, yerden 12 m, tele objektif (en dar 1°, ~2000 mm sınıfı);
//   kalkışta rampa ve ufuk kadrajda, sonra roketi uçuşun sonuna dek (ufkun altına inene dek) yerden izler — yerden ayrılmaz · TAKİP UÇAĞI: 18,3 km irtifada,
//   70 km uçuş yönünde, 40 km yanda; tele kamera (en dar 0,4°) · ARAÇ ÜSTÜ: gövdenin yanında, geriye bakar. Kamera yerleri sabittir (sürüklenmez).
import * as THREE from 'three';
import { shake as camShake, SITES, siteEye } from './launchcam.js';
import { add, sub, scale, dot, cross, norm, unit } from './vec3.js';

const KM = 0.001;                        // m -> km
// span (km) genişliği d (km) uzaktan kadraja sığdıran görüş açısı (°)
const fovFit = (span, d, lo = 2.5, hi = 55) => Math.min(hi, Math.max(lo, 2 * Math.atan(span * 0.62 / d) * 180 / Math.PI));

export class AscentPose {
  launchPose(x, info) {
    const A = this.asc, o = A && A.state;
    if (!(o && o.pad && info.axis)) return null;
    const shot = (o.shot && o.shot.shot) || 'track', key = o.shot ? o.shot.key : shot;
    if (key !== this.ascShotKey) { this.ascShotKey = key; this.ascAim = null; }       // kesme: operatör gecikmesi sıfırlanır
    const K = this.cekimCercevesi(A, o, info, shot);
    if (shot === 'wide') return this.genisCekim(K);
    if (shot === 'pad') return this.rampaDibi(K);
    if (shot === 'onboard') return this.aracUstu(K);
    if (shot === 'air') return this.takipUcagi(K);
    return this.yerIzleme(K);
  }
  // çekimin ortak değerleri (km, birim yönler): Pd (rampa zemini, dikey, uçuş yönü), side (uçuş yönüne dik), v (roket tabanı), ax (roket ekseni), L (boy),
  // base ve mid (kalan yığının tabanı ve ortası), h (irtifa), met (uçuş zamanı, s)
  cekimCercevesi(A, o, { vehPos: v, axis: ax }, shot) {
    const up = o.pad.up, dr = o.pad.dr || o.pad.east, pos = add(o.pad.pos, scale(up, -A.taban * KM)), L = (A.len || 60) / 1000, cutK = (o.cut || 0) / 1000;
    return { A, o, shot, up, dr, side: cross(up, dr), Pd: { pos, up, dr }, v, ax, L, base: add(v, scale(ax, cutK)), mid: add(v, scale(ax, (cutK + L) / 2)), h: o.h || 0, met: o.met || 0 };
  }
  // ses ve basınçla sarsılan kamera (dist: rokete uzaklık, km)
  sarsinti({ shot, met, o }, eye, dist) { return add(eye, camShake(shot, met, { thr: o.thr, q: o.q || 0, dist })); }
  // yer kameraları: operatör roketi biraz gecikmeli izler (tele objektifte roket kadrajda hafif kayar); izleme hatası görüş açısının %18'ini aşmaz
  // (izleme montajı ve uçaktaki dengeli kamera hedefi kadrajda tutar; hızlı oynatmada da roket kadrajdan çıkmaz). Döner: bakılan nokta
  aimLag(eye, tgt, tau, fov) {
    const d = unit(sub(tgt, eye)), k = 1 - Math.exp(-(this._dtCam || 0.016) / tau);
    let a = this.ascAim ? unit(add(scale(this.ascAim, 1 - k), scale(d, k))) : d;
    const maxA = 0.18 * fov * Math.PI / 180, c = Math.max(-1, Math.min(1, dot(a, d)));
    if (Math.acos(c) > maxA) {
      const pp = sub(a, scale(d, c)), pn = norm(pp);
      a = pn > 1e-12 ? add(scale(d, Math.cos(maxA)), scale(pp, Math.sin(maxA) / pn)) : d;
    }
    this.ascAim = a;
    return add(eye, scale(a, norm(sub(tgt, eye))));
  }
  // yer kamerası kabartmanın (dağlık rampalar: Xichang, Vandenberg) altında kalmasın: o noktadaki zeminin en az 'clear' m üstüne kaldırılır
  zeminUstu({ A, o, Pd, up }, eye, clear) {
    const G = A.ground;
    if (!G || !G.heightAt) return eye;
    const rl = sub(eye, Pd.pos), e = dot(rl, o.pad.east) * 1000, s = -dot(rl, o.pad.north) * 1000, hy = dot(rl, up) * 1000, gy = G.groundAt(e, s);
    return hy < gy + clear ? add(eye, scale(up, (gy + clear - hy) / 1000)) : eye;
  }

  // geri sayım: ~2,7 km'den, 120 m yükseklikten alçak hava çekimi — roket, rampa kompleksi ve ufuk birlikte (yatık bakış ~2–4°: gerçek rampa görüntüsü
  // şeritlenmeden görünür); kamera yavaşça yana kayar (yayınlardaki helikopter/dron çekimi gibi)
  genisCekim(K) {
    const { Pd, up, side, dr, L, met } = K, drift = (met + 10) * 0.012;
    const g = this.zeminUstu(K, add(add(Pd.pos, scale(side, -2.6 + drift * 0.3)), add(scale(dr, -0.8 + drift), scale(up, 0.12))), 60);
    const tg = add(Pd.pos, scale(up, L * 0.7)), d = norm(sub(tg, g));
    return { eye: g, target: tg, up, fov: fovFit(L * 3.2, d) };
  }
  // rampa dibi: 160 m'den, yerden 3 m, motorlara ve aleve yukarı bakan geniş açı
  rampaDibi(K) {
    const { Pd, up, side, dr, v, ax, L } = K;
    const g = this.zeminUstu(K, add(add(Pd.pos, scale(side, -0.13)), add(scale(dr, 0.09), scale(up, 0.003))), 3), tg = add(v, scale(ax, L * 0.38));
    return { eye: this.sarsinti(K, g, 0.16), target: this.aimLag(g, tg, 0.12, 46), up, fov: 46 };
  }
  // araç üstü: gövdenin yanında, aşağı (geriye) bakar; Dünya ve alev, ayrılan kademe. Kamera yan iticilerin arasında: SLS ve Falcon Heavy'de iticiler gövdenin ±x'inde
  // (kamera ±z'de; +x'te itici gövdesinin içinde kalırdı), ötekilerde batı yüzünde (uçuş doğuya yatınca üstte: geriye bakışta ufuk altta)
  aracUstu(K) {
    const { A, o, v, ax, L } = K, yan = A.spec.lv === 'sls' || A.spec.lv === 'fh';
    const rad = new THREE.Vector3(yan ? 0 : -1, 0, yan ? 1 : 0).applyQuaternion(A.inner.quaternion).applyQuaternion(this.attQ), rd = [rad.x, rad.y, rad.z];
    const R = (A.radius || 2) / 1000, m = o.shot.mount != null ? o.shot.mount / 1000 : L * 0.62;
    const e = add(add(v, scale(ax, m)), scale(rd, R + 0.0028));                       // gövdeden 2,8 m dışarıda, ~9° dışa eğik
    const tg = add(add(e, scale(ax, -0.08)), scale(rd, 0.0125));
    return { eye: this.sarsinti(K, e, 1), target: tg, up: rd, fov: 62 };
  }
  // takip uçağı: yerel dikey yukarı; kadraj roket + alev (irtifada alev genişler). Otomatik izleyicili dengeli kamera: gecikme kısa
  takipUcagi(K) {
    const { Pd, L, h, mid } = K, e = siteEye(Pd, SITES.air), d = norm(sub(mid, e)), fov = fovFit(L * (1.2 + 2.5 * Math.min(1, h / 40)), d, 0.4, 25);
    return { eye: this.sarsinti(K, e, d), target: this.aimLag(e, mid, 0.2, fov), up: unit(e), fov };
  }
  // yer izleme: uçuş yönü kadrajın sağına akar. Kadraj roketin tepesinden aşağıda rampaya (yükseldikçe en çok 2,5 roket boyu aşağıya) kadar — rampa ve ufuk kalkışta
  // kadrajda kalır, sonra roket izlenir; uzaklaştıkça objektif en dar açısına (1°) iner ve roket küçülür (gerçek izleme kameralarındaki gibi)
  yerIzleme(K) {
    const { Pd, up, v, ax, L, base } = K, g = this.zeminUstu(K, siteEye(Pd, SITES.track), 12), a = Math.max(0, dot(sub(base, Pd.pos), up));
    const top = add(v, scale(ax, L * 1.05)), bot = sub(base, scale(up, Math.min(a + 0.03, 2.5 * L)));
    const tG = scale(add(top, bot), 0.5), span = norm(sub(top, bot)), dG = norm(sub(tG, g)), fov = fovFit(span, dG, 1.0, 50);
    return { eye: this.sarsinti(K, g, dG), target: this.aimLag(g, tG, 0.35, fov), up, fov };
  }
}
