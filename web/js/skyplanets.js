// Gezegenler (skyview.js'ten ayrıldı; World'e karıştırılır): Güneş sistemi, gezegen odağı ve yerden bakışta gezegenlerin yeri, yörüngesi ve adı;
// Güneş'in yeri; bilgi ve fareyle seçme. Nesneleri scenebuild.js kurar, gövdeleri gezegen3b/ çizer.
import * as THREE from 'three';
import * as E from './engine.js';
import { BODIES } from './ephem.js';
import { etOf } from './live.js';
import { PLANETS, PLANET_VIS } from './gezegen3b/index.js';
import { sunVisible } from './pozlama.js';
import { unit3, orbitRing, ORBIT_REFRESH } from './scenegeom.js';
import { K_EMB } from './camerarig.js';
import { cizgiYaz } from './temel3b/index.js';
import { add, sub, scale, dot, norm, unit } from './vec3.js';

const GUNES = 0, EMB = 3, AY = 4;                                              // efemeris numaraları (EMB: Dünya–Ay kütle merkezi)
const AU = 149597870.7, ISIK_KM_S = 299792.458;
const KURE_PX = 5;                                                             // görünen yarıçap (piksel): bundan büyükse küre işaretin yerini alır
const ORIJIN = [0, 0, 0];
const izdusum = new THREE.Vector3();
// seçilen gezegenin (ya da asteroidin) çevresinde Güneş sistemi de çizilir
export const gezegenOdagi = (cam) => cam.mode === 'FOCUS' && cam.focus && (cam.focus.kind === 'planet' || cam.focus.kind === 'ast');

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
    const f = { L, et, eye, yerden, bakis: this.bakis(), sun, earth, sunG: sub(sun[0], earth[0]), ust: yerden && this.obsPose ? this.obsPose(t).up : null };
    for (const pl of this.planets) if (!(yerden && pl.i === EMB)) this.updatePlanet(pl, f);
  }
  showPlanet(pl, on, yerden) {
    pl.m.visible = on; pl.o.visible = on && !yerden;
    if (pl.govde) pl.govde.goster(on, pl.appR);
    if (!on) { pl.d.style.display = 'none'; pl.scr = null; }
  }
  updatePlanet(pl, f) {
    const { eye } = f, info = PLANETS[pl.i], [p, v] = f.L.body(pl.i, f.et), geo = sub(p, f.earth[0]), dCam = norm(sub(geo, eye));
    pl.geo = geo; pl.m.position.set(geo[0] - eye[0], geo[1] - eye[1], geo[2] - eye[2]);
    pl.appR = info ? info.R / dCam * (this.canvas.clientHeight / 2) / Math.tan(this.camera.fov * Math.PI / 360) : 0;
    pl.m.visible = pl.appR < KURE_PX;                                           // yakından işaret yerine küre
    if (pl.govde) pl.govde.ciz({ yer: pl.m.position, gunes: unit3(sub(f.sun[0], p)), et: f.et, bakis: f.bakis, px: pl.appR, base: this.base });
    if (!f.yerden) this.updatePlanetOrbit(pl, p, v, f);
    this.updatePlanetLabel(pl, f);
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
    if (gizli) pl.m.visible = false;
    if (pl.govde) pl.govde.goster(!gizli, pl.appR);
    if (gizli || v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { pl.d.style.display = 'none'; pl.scr = null; return; }
    const sx = ((v.x + 1) / 2) * this.canvas.clientWidth, sy = ((1 - v.y) / 2) * this.canvas.clientHeight;
    pl.scr = [sx, sy];
    pl.d.style.display = 'block'; pl.d.style.transform = `translate(${sx}px, ${sy - 10 - Math.min(pl.appR || 0, 400)}px) translate(-50%, -100%)`;
  }
  // Güneş, her kare: yeri, ışıması (Dünya ya da Ay örtünce söner; göz cismin yüzeyindeyken ufuk kendisi örter). Dönen: diskin ekrandaki yarıçapı (piksel)
  placeSun(t, sun, rm, eye) {
    const acik = sunVisible(eye, sun, [[ORIJIN, E.R_E], [rm, E.R_M]].filter(([c, r]) => norm(sub(c, eye)) > 1.01 * r));
    this.sunSeen = acik > 0;
    return (this.sunR = this.gunes.ciz({ yer: sub(sun, eye), acik, fov: this.camera.fov, h: this.canvas.clientHeight || 1, film: this.cine.on, oran: this.renderer.getPixelRatio(), et: etOf(t) }));
  }
  // p noktası (km) Güneş'in ardında mı: gezegen adı ve işareti diskin üstüne çizilmesin
  behindSun(p, sun, eye) { const v = sub(p, eye), s = sub(sun, eye), k = dot(s, v) / dot(v, v); return k > 0 && k < 1 && norm(sub(scale(v, k), s)) < PLANETS[GUNES].R; }
  // Güneş'in seçilmesi: ekranda ve örtülmemişse. Gezegenler gibi yalnız Canlı Gökyüzü'nde ve Güneş sistemi görünümünde
  pickSun(mx, my) {
    if (!this.sunSeen || !(this.skyMode || this.full)) return null;
    const p = this.gunes.mesh.position, v = p.clone().project(this.camera);
    if (v.z > 1 || (this.cam.mode === 'OBS' && dot(p.toArray(), this.eye) < 0)) return null;               // arkada ya da gözlemcinin ufkunun altında
    const d = Math.hypot((v.x + 1) / 2 * this.canvas.clientWidth - mx, (1 - v.y) / 2 * this.canvas.clientHeight - my);
    return d <= Math.max(14, this.sunR) ? { kind: 'planet', i: GUNES, d } : null;
  }
}
