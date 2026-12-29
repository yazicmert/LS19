// Kalkış sahnesinin karesi (ascentview.js'ten ayrıldı; World'e karıştırılır): kademe kesmesi, alev ve ışığı, gökyüzü, parıltı, rampanın yeri, bulutlar ve kalkış dumanı.
import * as THREE from 'three';
import { padRoll } from './padmodels.js';
import { OMEGA_E } from './geo.js';
import { R_M } from './padground.js';
import { setPlume } from './etki3b/index.js';
import { add, scale, dot } from './vec3.js';
import { KM, alevRengi } from './ascentrocket.js';

const kis = (x) => Math.max(0, Math.min(1, x));                      // 0–1 aralığına kısar
const gunduz = (sunUp) => kis((sunUp + 0.1) / 0.35);                 // Güneş yüksekliğinin sinüsü → 0 gece, 1 gündüz
const enParlak = (c) => Math.max(c.r, c.g, c.b);

// gövdenin rampadaki duruşu: yan iticiler doğu–batı (padmodels.js padRoll). Kalkış anındaki dikey, rampanın şimdiki dikeyi Dünya'nın dönüşü kadar geri alınarak bulunur
function rampadakiDurus(up, met) {
  const w = -OMEGA_E * met, c = Math.cos(w), n = Math.sin(w);
  return padRoll([up[0] * c - up[1] * n, up[0] * n + up[1] * c, up[2]]);
}
// Preetham gökyüzü: irtifada koyulaşırken griye değil laciverde döner (saçılan ışık maviye kayar; model gözlemciyi yerde varsayar)
function preethamGok(U, { h, day, sunDir, up, expo, wxDim }) {
  const hb = kis((h - 2) / 23), sb = hb * hb * (3 - 2 * hb);
  U.skyTint.value.set(1 - 0.75 * sb, 1 - 0.45 * sb, 1 + 0.3 * sb);
  U.skyGain.value = 0.8 * expo * (0.55 + 0.45 * wxDim);                              // kapalı havada gökyüzü sönük (bulut altında)
  U.skyFade.value = Math.min(0.985, Math.exp(-h / 22) * (0.35 + 0.65 * day));
  if (sunDir) U.sunPosition.value.set(...sunDir);
  U.up.value.set(...up);
}

export class AscentFrame {
  // kalkış karesi: o = { cut (m), hidden (Set), thr, h (km), pAmb (Pa), sunUp (Güneş yüksekliğinin sinüsü), pad: { pos, east, north, up } (çizim konumu, km),
  //   debris: [{ id, lo, hi, part, hidden, r (çizim, km), q }] } — konumlar update() içinde kameraya göre uygulanır (applyAscent)
  ascentFrame(o) {
    const A = this.asc;
    if (!A) return;
    A.state = o; A.cut = o.cut;
    // açı uçuş boyunca sabittir (ayrılan parçalar da aynı açıyla çizilir)
    if (A.roll == null && o.pad) A.inner.rotation.y = A.roll = rampadakiDurus(o.pad.up, o.met || 0);
    A.model.traverse((x) => { const p = x.userData.part; if (p) x.visible = !o.hidden.has(p); });
    A.holder.position.set(0, 0, o.cut);                                                   // alev kalan yığının tabanında (gövde çerçevesi, m)
    this.aleviGuncelle(A, o);
    this.alevIsigi(A.plumeLight, o);
  }
  aleviGuncelle(A, o) {
    const f = A.flame, U = f.material.uniforms, g = f.userData.glow;
    setPlume(f, o.thr);
    // alev ortam basıncı düştükçe genişler ve uzar; şok elmasları alçakta belirgin, yükseldikçe söner (aşırı/az genleşmiş jet)
    const pr = kis(o.pAmb / 101325), wid = 1 + 1.5 * Math.pow(1 - pr, 0.6), len = 1 + 0.8 * (1 - pr);
    f.scale.x *= wid; f.scale.y *= wid; f.scale.z *= len;
    U.diamonds.value = 0.32 * pr;
    // rampa yakınında alev zeminde kesilir (roket dik: eksen boyunca zemine uzaklık = roket tabanının yüksekliği): yoksa zeminin altına uzanıp kamerada zeminin önünde görünür
    U.yer.value = o.h < 0.5 ? Math.max(0.01, (o.h * 1000 + o.cut + A.taban) / (f.userData.len * f.scale.z)) : 1e3;
    g.visible = o.thr > 0.01;
    g.material.color.copy(g.userData.col).multiplyScalar(o.thr); g.userData.now = g.material.color.clone();
    // alev rengi o anda yanan kademenin yakıtına göre (ör. Saturn V: S-IC gazyağı → S-II/S-IVB hidrolox)
    if (!o.prop || o.prop === A.propNow) return;
    A.propNow = o.prop;
    const [hot, cool, isima] = alevRengi(o.prop);
    U.hot.value.copy(hot); U.cool.value.copy(cool); g.userData.col.copy(isima);
  }
  // alev ışığı: itkiyle, yakıt rengine göre (gece kalkışında gövde ve bulut belirgin turuncu)
  alevIsigi(isik, o) {
    const c = alevRengi(o.prop)[2];
    isik.color.setRGB(c.r, c.g, c.b).multiplyScalar(1 / enParlak(c));
    isik.intensity = 0.006 * o.thr * (1 + 0.6 * (1 - gunduz(o.sunUp)));
  }
  // gökyüzü KAMERANIN bulunduğu yerden görüldüğü gibi: yer kamerası roket 150 km'deyken de mavi gökyüzü görür, takip uçağı (18 km) lacivert, araç üstü kamera
  // irtifada siyah. h: kameranın irtifası (km), sunUp: kameranın yerinde Güneş yüksekliğinin sinüsü, up: kameranın yerel dikeyi,
  // expo: pozlama (tele izleme kameraları parlak alevi ölçer: ufuk yakını gökyüzü beyaza doymaz, koyu maviye iner ve uzaktaki alev seçilir)
  _skyFor(h, sunUp, sunDir, up, expo = 1) {
    const A = this.asc, SM = A.sky.material, day = gunduz(sunUp);
    A.sky.scale.setScalar(Math.max(80, 1.3 * Math.sqrt(2 * 6378 * Math.max(0.3, h))));                   // ufuk uzaklığı √(2 R h) ötesi
    if (SM.userData.preetham) { preethamGok(SM.uniforms, { h, day, sunDir, up, expo, wxDim: A.wxDim ?? 1 }); return; }
    SM.opacity = Math.min(0.97, Math.exp(-h / 7.5) * (0.25 + 0.75 * day));
    SM.color.setRGB(0.04 + 0.30 * day, 0.06 + 0.50 * day, 0.12 + 0.82 * day);
  }

  // ---------------------------------------------------------------- update() içinden: kameraya göre konumlar (rel) — rampa, kademe parçaları, gökyüzü
  applyAscent(rel) {
    const A = this.asc, o = A && A.state;
    if (!o) return;
    A.root.updateMatrixWorld(true);
    const base = A.inner.localToWorld(new THREE.Vector3(0, o.cut, 0)), tip = A.inner.localToWorld(new THREE.Vector3(0, o.cut + 1, 0));
    A.plane.setFromNormalAndCoplanarPoint(tip.sub(base).normalize(), base);
    const tele = !!o.shot && (o.shot.shot === 'track' || o.shot.shot === 'air'), camH = this.kameraGogu(o, tele);
    this.uzakParilti(A.flame.userData.glow);
    if (o.pad) {
      this.rampayiYerlestir(A, o.pad, rel);
      if (A.ground) this.zeminKaresi(A, o, base, camH);
      this.bulutlariGuncelle(A, o, base);
    }
    this.parcalariYerlestir(A, o, rel, tele);
  }
  // kameranın yeri (sahne kameraya göre: Dünya merkezi = earth.position): irtifa, yerel dikey, Güneş yüksekliği → gökyüzü. Döner: kameranın irtifası (km)
  kameraGogu(o, tele) {
    const camUpV = this.earth.position.clone().negate(), camR = camUpV.length(), camH = Math.max(0, camR - R_M / 1000);
    camUpV.multiplyScalar(1 / camR);
    const camSunUp = dot([camUpV.x, camUpV.y, camUpV.z], o.sunDir || [1, 0, 0]);
    this.asc.sky.position.set(0, 0, 0);
    this._skyFor(camH, camSunUp, o.sunDir, [camUpV.x, camUpV.y, camUpV.z], tele ? 0.16 : 1);
    return camH;
  }
  // uzaktaki roket (yer izleme 1.000 km'de, takip uçağı): gövde ve alev pikselin altına düşer; gerçek tele kamerada alev parlak bir nokta olarak görünür —
  // parıltı en az ~10 piksel çizilir ve uzakta parlaklaşır (yakında alevin kendi boyutu ve rengi geçerli)
  uzakParilti(gl) {
    const D = gl.userData, dKm = gl.getWorldPosition(new THREE.Vector3()).length(), H = this.canvas.clientHeight || 800;
    if (D.base == null) D.base = gl.scale.x;
    const minKm = dKm * 2 * Math.tan((this.camera.fov * Math.PI / 180) * 10 / H / 2);           // 10 piksellik açının o uzaklıktaki karşılığı (km)
    const kmBirim = gl.parent.getWorldScale(new THREE.Vector3()).x, k = Math.max(D.base, minKm / Math.max(1e-12, kmBirim));      // kmBirim: yerel birim → km
    gl.scale.set(k, k, 1);
    if (D.now) gl.material.color.copy(D.now).multiplyScalar(Math.min(2.5, 1 + 0.5 * (k / D.base - 1)));
  }
  // rampa çerçevesi (x doğu, y yukarı, z güney; m): zemini roket tabanının 'taban' m altında
  rampayiYerlestir(A, P, rel) {
    const p = rel(add(P.pos, scale(P.up, -A.taban * KM))), east = new THREE.Vector3(...P.east), up = new THREE.Vector3(...P.up), south = new THREE.Vector3(...P.north).multiplyScalar(-1);
    A.pad.matrix.makeBasis(east, up, south).scale(new THREE.Vector3(KM, KM, KM)).setPosition(p);
    A.pad.matrixWorldNeedsUpdate = true;
  }
  // bulut katmanları ve kalkış dumanı rampa çerçevesinde (m): roket tabanı ve kamera (sahnenin orijini) oraya taşınır
  bulutlariGuncelle(A, o, base) {
    const inv = A.pad.matrix.clone().invert(), rb = base.clone().applyMatrix4(inv), cm = new THREE.Vector3().applyMatrix4(inv);
    const cam = [cm.x, cm.y, cm.z], dt = o.dtFlight ?? 0;
    A.clouds.frame({ sunUp: o.sunUp, cam, dt });
    A.smoke.update(o.met ?? 0, dt, { rocket: [rb.x, rb.y, rb.z], thr: o.thr, sunUp: o.sunUp, cam, sunDir: o.sunDir });
  }
}
