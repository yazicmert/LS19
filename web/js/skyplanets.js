// Gezegenler (skyview.js'ten ayrıldı; World'e karıştırılır): Güneş sistemi, gezegen odağı ve yerden bakışta gezegenlerin yeri, küre ayrıntısı, dokusu,
// halkası, yörüngesi ve adı; gezegen bilgisi ve fareyle seçme. Nesneleri planetbuild.js kurar.
import * as THREE from 'three';
import * as E from './engine.js';
import { BODIES } from './ephem.js';
import { etOf } from './live.js';
import { PLANETS, PLANET_VIS, planetQuaternion, loadPlanetTextures, orbitRing, ORBIT_REFRESH } from './planets.js';
import { israrla } from './israr.js';
import { unit3, sphereGeometry, chordSag } from './scenegeom.js';
import { K_EMB } from './camerarig.js';
import { cizgiYaz } from './cizgi.js';
import { add, sub, scale, dot, norm, unit } from './vec3.js';

const GUNES = 0, EMB = 3, AY = 4;                                              // efemeris numaraları (EMB: Dünya–Ay kütle merkezi)
const AU = 149597870.7, ISIK_KM_S = 299792.458;
const KURE_DILIM = [32, 64, 128], KURE_ENCOK = 256;                            // gezegen küresinin boylam dilimleri: kabadan inceye, en incesi
const LOD_IN = 0.2, LOD_OUT = 0.3;                                             // piksel: kabaya geçme ve ince ağa dönme eşiği
const KURE_PX = 5, DOKU_PX = 6, ATM_PX = 3;                                    // görünen yarıçap (piksel): küre işaretin yerini alır, doku iner, atmosfer çizilir
const izdusum = new THREE.Vector3();
// seçilen gezegenin (ya da asteroidin) çevresinde Güneş sistemi de çizilir
export const gezegenOdagi = (cam) => cam.mode === 'FOCUS' && cam.focus && (cam.focus.kind === 'planet' || cam.focus.kind === 'ast');

function gizleGezegen(pl) {
  pl.d.style.display = 'none'; pl.scr = null;
  if (pl.atm) pl.atm.visible = false;
}
function halkaYerlestir(pl) {
  const u = pl.ring.material.uniforms;
  pl.ring.position.copy(pl.m.position); u.pc.value.copy(pl.m.position); u.sunDir.value.copy(pl.mesh.material.uniforms.sunDir.value);
}
function dokuTak(pl, { map, ring, tam }) {
  const u = pl.mesh.material.uniforms;
  if (map) { u.map.value = map; u.hasMap.value = 1; }
  if (ring && pl.ring) { u.ringMap.value = ring; pl.ring.material.uniforms.ringMap.value = ring; }
  return tam;
}

export class SkyPlanets {
  planetGeo(i, t) { const L = this.live.L, et = etOf(t); return sub(L.body(i, et)[0], L.body(EMB, et)[0]); }
  planetInfo(i, t) {
    const L = this.live.L, et = etOf(t), [p, v] = L.body(i, et), [ps, vs] = L.body(GUNES, et), [pe] = L.body(EMB, et), info = PLANETS[i], dE = norm(sub(p, pe)), ortak = { name: info.name, R: info.R, dEarth: dE / AU, lightMin: dE / ISIK_KM_S / 60 };
    if (i === GUNES) return { ...ortak, spinDays: 360 / PLANET_VIS[GUNES].W[1] };
    const rh = sub(p, ps), vh = sub(v, vs), mu = BODIES[GUNES].gm + BODIES[i].gm, el = E.elements(rh, vh, mu);
    return { ...ortak, dSun: norm(rh) / AU, v: norm(vh),
      periodDays: el.a > 0 ? 2 * Math.PI * Math.sqrt(el.a ** 3 / mu) / 86400 : NaN, a: el.a / AU, e: el.e };
  }
  planetName(i) { return PLANETS[i] ? PLANETS[i].name : BODIES[i].name; }
  pickPlanet(mx, my) {
    let best = this.pickSun(mx, my);
    for (const pl of this.planets) {
      if (!pl.scr || (!PLANETS[pl.i] && pl.i !== EMB)) continue;
      const d = Math.hypot(pl.scr[0] - mx, pl.scr[1] - my), lim = Math.max(14, pl.appR || 0);
      if (d <= lim && (!best || d < best.d)) best = { kind: 'planet', i: pl.i, d };
    }
    return best;
  }

  // her kare
  updatePlanets(t, eye) {
    const yerden = this.cam.mode === 'OBS', acik = (this.full || yerden) && !!this.live;
    for (const pl of this.planets) this.showPlanet(pl, acik && !(yerden && pl.i === EMB), yerden);
    if (!acik) return;
    if (this.plT == null || Math.abs(t - this.plT) > ORBIT_REFRESH) { this.plT = t; this.plOrb = {}; }
    // karenin ortak değerleri: sun, earth: Güneş'in ve Dünya–Ay kütle merkezinin durumu ([konum, hız]), sunG: Güneş'in Dünya'ya göre yeri, ust: gözlemcinin başucu
    const L = this.live.L, et = etOf(t), sun = L.body(GUNES, et), earth = L.body(EMB, et);
    const f = { L, et, eye, yerden, sun, earth, sunG: sub(sun[0], earth[0]), ust: yerden && this.obsPose ? this.obsPose(t).up : null };
    for (const pl of this.planets) if (!(yerden && pl.i === EMB)) this.updatePlanet(pl, f);
  }
  showPlanet(pl, on, yerden) {
    pl.m.visible = on; pl.o.visible = on && !yerden;
    if (pl.mesh) pl.mesh.visible = on;
    if (pl.ring) pl.ring.visible = on;
    if (!on) gizleGezegen(pl);
  }
  updatePlanet(pl, f) {
    const { eye } = f, info = PLANETS[pl.i], [p, v] = f.L.body(pl.i, f.et), geo = sub(p, f.earth[0]), dCam = norm(sub(geo, eye));
    pl.geo = geo; pl.m.position.set(geo[0] - eye[0], geo[1] - eye[1], geo[2] - eye[2]);
    pl.appR = info ? info.R / dCam * (this.canvas.clientHeight / 2) / Math.tan(this.camera.fov * Math.PI / 360) : 0;
    pl.m.visible = pl.appR < KURE_PX;                                           // yakından işaret yerine küre
    if (pl.mesh) this.updatePlanetMesh(pl, info, p, dCam, f);
    if (pl.ring) halkaYerlestir(pl);
    if (!f.yerden) this.updatePlanetOrbit(pl, p, v, f);
    this.updatePlanetLabel(pl, f);
  }
  updatePlanetMesh(pl, info, p, dCam, f) {
    this.planetLod(pl, info.R, dCam - info.R);
    pl.mesh.position.copy(pl.m.position); pl.mesh.material.uniforms.sunDir.value.copy(unit3(sub(f.sun[0], p)));
    planetQuaternion(info, pl.vis, f.et, pl.mesh.quaternion);                   // IAU dönme fazı: dokudaki özellikler gerçek yerinde
    if (pl.atm) pl.atm.position.copy(pl.m.position);
    if (!pl.texReq && pl.appR >= DOKU_PX && this.base != null) {                // yaklaşınca dokuyu indir
      pl.texReq = true;
      israrla(() => loadPlanetTextures(this.base, pl.vis).then((doku) => dokuTak(pl, doku)));
    }
  }
  // ayrıntı düzeyi: küre ağının ekrandaki en kötü kiriş hatası (Dünya/Ay ile aynı ölçüt: lodErr) 0,2 pikselin altındaki en kaba dilim sayısı; ince ağa
  // 0,3 pikselde dönülür. Güneş sistemi görünümünde dokuz küre birkaç piksellikken 256×128 (toplam 524 bin üçgen) çiziliyordu. h: yüzeye uzaklık (km)
  planetLod(pl, R, h) {
    const cur = pl.seg || KURE_ENCOK;
    let N = KURE_ENCOK;
    for (const n of KURE_DILIM) if (this.lodErr(h, chordSag(R, n)) <= (n < cur ? LOD_IN : LOD_OUT)) { N = n; break; }
    if (N === cur) return;
    pl.geos = pl.geos || { [KURE_ENCOK]: pl.mesh.geometry };
    pl.geos[N] = pl.geos[N] || sphereGeometry(R, N, N / 2);
    pl.mesh.geometry = pl.geos[N]; pl.seg = N;
  }
  // yörünge Güneş'e bağlı: Güneş'in O ANKİ konumuna taşınır; elips ORBIT_REFRESH'te bir yenilenir
  updatePlanetOrbit(pl, p, v, f) {
    if (!this.plOrb[pl.i]) this.plOrb[pl.i] = pl.i === EMB ? this.embOrbit(p, v, f) : orbitRing(sub(p, f.sun[0]), sub(v, f.sun[1]), BODIES[GUNES].gm + BODIES[pl.i].gm);
    cizgiYaz(pl.o, this.plOrb[pl.i], f.sunG, f.eye);
  }
  // Dünya–Ay kütle merkezinin yörüngesi (Dünya'nın kendi hızı Ay yüzünden ±12 m/s oynar, anlık elipsi aydan aya ±125.000 km nefes alırdı)
  embOrbit(p, v, { L, et, sun }) {
    const [pm, vm] = L.body(AY, et), c = add(p, scale(sub(pm, p), K_EMB)), w = add(v, scale(sub(vm, v), K_EMB));
    return orbitRing(sub(c, sun[0]), sub(w, sun[1]), BODIES[GUNES].gm + BODIES[EMB].gm + BODIES[AY].gm);
  }
  updatePlanetLabel(pl, f) {
    const e = this.eye, g = pl.geo, v = izdusum.set(g[0] - e[0], g[1] - e[1], g[2] - e[2]).project(this.camera);
    const gizli = (!!f.ust && dot(unit(sub(g, e)), f.ust) < -0.01) || this.behindSun(g, f.sunG, e);              // gözlemcide ufkun altı, Güneş'in ardı
    if (gizli) {
      pl.m.visible = false;
      if (pl.mesh) pl.mesh.visible = false;
      if (pl.ring) pl.ring.visible = false;
    }
    if (pl.atm) pl.atm.visible = !!(pl.mesh && pl.mesh.visible) && pl.appR >= ATM_PX;
    if (gizli || v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { pl.d.style.display = 'none'; pl.scr = null; return; }
    const sx = ((v.x + 1) / 2) * this.canvas.clientWidth, sy = ((1 - v.y) / 2) * this.canvas.clientHeight;
    pl.scr = [sx, sy];
    pl.d.style.display = 'block'; pl.d.style.transform = `translate(${sx}px, ${sy - 10 - Math.min(pl.appR || 0, 400)}px) translate(-50%, -100%)`;
  }
}
