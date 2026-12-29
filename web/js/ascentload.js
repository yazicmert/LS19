// Kalkış sahnesinin yüklenmesi (ascentview.js'ten ayrıldı; World'e karıştırılır): GLB önbelleği, gökyüzü malzemesi ve kalkış ön yüklemesi.
import * as THREE from 'three';
import { makeLaunchVehicle, splitAbove, LAS_Y } from './arac3b/index.js';
import { modelIndir } from './temel3b/index.js';
import { foldArm } from './padmodels.js';
import { OsmBuildings } from './osmbuildings.js';
import { VAB, CRAWLER, vabPlacement } from './kscmodels.js';
import { PadGround } from './padground.js';

const SATURN_GLB = 'models/rockets/saturnv.glb', ML_GLB = 'models/rockets/ml.glb';

// kalkış sahnesinin kimliği (ön yükleme eşleşmesi): roket türü, rampa düzeni ve konumu
export const ascKey = (s) => [s.lv, s.pad, s.padKey, s.site ? s.site.lat.toFixed(5) + ',' + s.site.lon.toFixed(5) : '-'].join('|');
// Crawler'ın park ettiği rampa: SLS'in Mobile Launcher'ı ya da LC-39B
export const crawlerRampasi = (spec) => spec.pad === 'ml' || spec.padKey === 'LC-39B';

// three.js Sky gölgelendiricisinin sahneye uyarlanmış kaynağı: logaritmik derinlik, saydamlık (skyFade), parlaklık (skyGain) ve renk (skyTint)
function gokKaynagi(S) {
  const vs = '#include <common>\n#include <logdepthbuf_pars_vertex>\n' + S.vertexShader.replace('gl_Position.z = gl_Position.w; // set z to camera.far', '#include <logdepthbuf_vertex>');
  const fs = '#include <logdepthbuf_pars_fragment>\nuniform float skyFade, skyGain; uniform vec3 skyTint;\n' + S.fragmentShader
    .replace('vec3 direction = normalize( vWorldPosition - cameraPosition );', '#include <logdepthbuf_fragment>\n\t\t\tvec3 direction = normalize( vWorldPosition - cameraPosition );')
    .replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * skyGain * skyTint, skyFade );');
  if (!vs.includes('logdepthbuf_vertex') || !fs.includes('skyFade );')) throw new Error('Sky gölgelendiricisi beklenen biçimde değil');
  return { vertexShader: vs, fragmentShader: fs };
}

export class AscentLoad {
  // kalkış gökyüzü: three.js resmî Sky eklentisi (Preetham analitik gün ışığı modeli: Rayleigh + Mie saçılması, Güneş konumuna göre renk, ufukta beyazlaşma).
  // Sahnenin logaritmik derinliğine uyarlanır (uzak düzleme itilmez: ufuk mesafesindeki kubbe yıldızları örter, Dünya'yı örtmez) ve irtifayla saydamlaşır (skyFade).
  // Eklenti yüklenemezse düz renkli kubbe.
  async skyMaterial() {
    try {
      const { Sky } = await import('three/addons/objects/Sky.js'), S = Sky.SkyShader, kaynak = gokKaynagi(S);
      const u = THREE.UniformsUtils.clone(S.uniforms);
      Object.assign(u, { skyFade: { value: 0 }, skyGain: { value: 0.8 }, skyTint: { value: new THREE.Vector3(1, 1, 1) } });
      u.turbidity.value = 2.6; u.rayleigh.value = 1.3; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;
      const m = new THREE.ShaderMaterial({ name: 'LS19Sky', uniforms: u, ...kaynak, side: THREE.BackSide, transparent: true, depthWrite: false });
      m.userData.preetham = m.userData.ortak = true;
      return m;
    } catch (e) {
      const m = new THREE.MeshBasicMaterial({ color: 0x5f8fd8, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false });
      m.userData.ortak = true;
      return m;
    }
  }
  // GLB önbelleği (roket, Mobile Launcher, VAB, Crawler); yüklenemeyen model önbellekte kalmaz (sonraki denemede yeniden istenir)
  // Mobile Launcher dosyada tam metal (metalik = 1) ama yerde ortam yansıması yok: boyalı çelik gibi mat çizilir (VAB ve Crawler'da da öyle: tools/ksc_modelleri.mjs)
  _glb(k, f) {
    const C = this._lvCache || (this._lvCache = {});
    return C[k] || (C[k] = modelIndir(this.base + f, { metalTavan: k === 'ml' ? 0 : null }).then((g) => {
      if (k === 'saturnv') splitAbove(g, LAS_Y, 'las');                               // kaçış kulesi ayrı parça (T+3:18'de atılır)
      if (k === 'ml') foldArm(THREE, g);                                            // ekip erişim kolu kalkışta geri çekilmiştir
      g.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.userData.ortak = true;
        for (const m of [].concat(o.material)) m.userData.ortak = true;
      });
      return g;
    }).catch(() => { delete this._lvCache[k]; return null; }));
  }
  // setAscent'in beklediği her şey: roketin asıl modeli, gökyüzü malzemesi, Mobile Launcher
  async kalkisModelleri({ lv, pad }) {
    // Saturn V modeli yüklenemezse roketsiz kalkış yerine ölçüden çizilen genel roket gösterilir
    const template = (lv === 'saturnv' ? await this._glb('saturnv', SATURN_GLB) : null) || makeLaunchVehicle(lv === 'saturnv' ? 'generic' : lv);
    if (lv === 'saturnv' && template.userData.yedek) template.scale.set(5.03 / 1.7, 110.6 / 54, 5.03 / 1.7);      // yedek gövde Saturn V boyunda: kademe kesmeleri (42,1; 72,9 m) onun ölçüsündedir
    const skyMat = await this.gokMalzemesi(), mlScene = pad === 'ml' ? await this._glb('ml', ML_GLB) : null;
    return { template, skyMat, mlScene };
  }
  gokMalzemesi() { return this._skyMatP || (this._skyMatP = this.skyMaterial()); }

  // kalkış ön yüklemesi: setAscent'in beklediği her şey (roket ve rampa modelleri, gökyüzü gölgelendiricisi) ve rampa çevresi (uydu görüntüsü, kabartma,
  // OSM binaları, VAB/Crawler) görünmez bir grupta önceden hazırlanır. setAscent aynı rampa için grubu sahneye taşır: kalkış beklemeden açılır.
  // Başka rampa/roket istenince eski ön yükleme bırakılır. Döner: modeller hazır olunca çözülen söz
  preloadAscent(spec) {
    if (!spec) return Promise.resolve(false);
    const key = ascKey(spec);
    if (this._pre && this._pre.key === key) return this._pre.ready;
    this.dropPreload();
    const jobs = [this.gokMalzemesi()], P = { key, G: new THREE.Group() };
    if (spec.lv === 'saturnv') jobs.push(this._glb('saturnv', SATURN_GLB));
    if (spec.pad === 'ml') jobs.push(this._glb('ml', ML_GLB));
    if (spec.site) this.cevreyiOnYukle(P, spec, jobs);
    P.ready = Promise.all(jobs).then(() => true, () => false);
    this._pre = P;
    return P.ready;
  }
  cevreyiOnYukle(P, spec, jobs) {
    P.ground = new PadGround(THREE, P.G, spec.site, {}); P.ground.load();
    const vab = vabPlacement(spec.site);
    P.osm = new OsmBuildings(THREE, P.G, spec.site, { onReady: (O) => { P.osmReady = true; if (P.onOsm) P.onOsm(O); } });
    if (vab) { P.osm.exclude.push(vab.rect); jobs.push(this._glb('vab', VAB.file)); }
    if (crawlerRampasi(spec)) jobs.push(this._glb('crawler', CRAWLER.file));
    P.osm.load();
  }
  dropPreload() {
    const P = this._pre; this._pre = null;
    if (!P) return;
    if (P.ground) P.ground.dispose();
    if (P.osm) P.osm.dispose();
  }
}
