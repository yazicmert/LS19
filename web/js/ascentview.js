// Kalkış sahnesi (scene.js'ten ayrıldı; World'e karıştırılır): tam fırlatma aracı, rampa ve çok çözünürlüklü yer görüntüsü + kabartma (padground.js), Preetham gökyüzü,
// alev ve alev ışığı, kalkış bulutu, ayrılan kademeler ve kalkış yayını kamerası (LAUNCH: yer → takip → araç üstü; kurgu launchcam.js'te).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { makeLaunchVehicle, splitAbove, LAS_Y } from './rocketmodels.js';
import { modelDoku } from './modeldoku.js';
import { LaunchSmoke } from './launchfx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildPad, foldArm, padRoll, ML } from './padmodels.js';
import { OMEGA_E } from './geo.js';
import { OsmBuildings } from './osmbuildings.js';
import { OsmNature } from './osmnature.js';
import { VAB, CRAWLER, vabPlacement, namedLines, crawlerPark } from './kscmodels.js';
import { CloudLayers, hazeLength, sunDim as cloudSunDim } from './clouds.js';
import { PadGround, R_M } from './padground.js';
import { Google3D, g3dSettings, g3dUsable } from './google3d.js';
import { shake as camShake, SITES, siteEye } from './launchcam.js';
import { setPlume, makeGlow } from './fx.js';
import { add, sub, scale, dot, cross, norm, unit } from './vec3.js';

// kalkış sahnesinin kimliği (ön yükleme eşleşmesi): roket türü, rampa düzeni ve konumu
export const ascKey = (s) => [s.lv, s.pad, s.padKey, s.site ? s.site.lat.toFixed(5) + ',' + s.site.lon.toFixed(5) : '-'].join('|');

const KM = 0.001;                        // m -> km
// kalkış alevinin renkleri (sıcak çekirdek, soğuk dış, ışıma): gazyağı turuncu, katı yakıt beyaz-sarı, hidrolox soluk mavi, metan (BE-4) mavi-turuncu
const PLUME_COL = {
  kerolox: [new THREE.Color(2.6, 1.7, 0.9), new THREE.Color(0.7, 0.32, 0.12), new THREE.Color(1.7, 1.0, 0.5)],
  solid: [new THREE.Color(3.2, 2.8, 2.2), new THREE.Color(0.9, 0.6, 0.35), new THREE.Color(2.0, 1.7, 1.2)],
  hydrolox: [new THREE.Color(1.9, 2.2, 3.2), new THREE.Color(0.12, 0.24, 1.3), new THREE.Color(0.8, 1.0, 1.7)],
  methalox: [new THREE.Color(2.0, 2.0, 2.8), new THREE.Color(0.5, 0.3, 0.9), new THREE.Color(1.1, 1.0, 1.6)],
};

export class AscentView {
  // ------------------------------------------------------------------ kalkış canlandırması (ascent.js): tam fırlatma aracı
  // spec: { lv: 'saturnv' | 'sls' | 'f9' | 'fh' | 'vulcan' | 'generic', prop: 'hydrolox' | 'kerolox' } → araç grubundaki iniş aracı/kademeler gizlenir, roket gösterilir.
  // Model birimi metre, roket ekseni +Y, taban y = 0 → gövde çerçevesi (+z itki ekseni). Kademe ayrılması: kesme düzlemiyle (cut, m) alt kısım çizilmez; parça etiketli
  // olanlar (booster, fairing, las) gizlenir. null: kalkış biter, araç geri gelir.
  // kalkış sahnesini bırak: katman sınıfları kendi kaynaklarını, burada kurulanlar (roket kopyaları, alev, rampa yapıları, ayrılan kademeler) geometri ve malzemesiyle atılır.
  // userData.ortak: önbellekteki GLB'ler ve gökyüzü malzemesi (sonraki kalkışta yeniden kullanılır) kalır. Atılmazsa her kalkışta onlarca malzeme ve geometri birikiyordu
  _dropAscent(A) {
    this.vehicle.remove(A.root);
    for (const k of ['smoke', 'ground', 'clouds', 'osm', 'nature', 'g3d']) if (A[k]) A[k].dispose();
    if (A.world) this.scene.remove(A.world);
    for (const r of [A.root, A.world, A.template]) if (r) r.traverse((o) => {
      if (o.geometry && !o.geometry.userData.ortak && !o.isSprite) o.geometry.dispose();                 // Sprite geometrisi three'de tektir
      for (const m of [].concat(o.material || [])) if (!m.userData.ortak) m.dispose();
    });
  }
  async setAscent(spec) {
    const veh = this.vehicle, gen = this._ascGen = (this._ascGen || 0) + 1;                // çağrı kimliği: yükleme sürerken gelen yeni çağrı eskisini geçersiz kılar
    if (this.asc) { this._dropAscent(this.asc); this.asc = null; }
    for (const c of veh.children) if (c.userData.ascHidden !== undefined) { c.visible = c.userData.ascHidden; delete c.userData.ascHidden; }
    this.renderer.localClippingEnabled = false;
    if (!spec) return;
    const glb = (k, f) => this._glb(k, f);
    // bütün beklemeler (model, gökyüzü gölgelendiricisi, Mobile Launcher) sahneye dokunmadan ÖNCE: yükleme sürerken ikinci bir çağrı gelirse (ör. yavaş ağda düğmeye
    // yeniden basılması) bu çağrı hiçbir şey eklemeden çıkar. Eskiden iki çağrı da roket ve dünya grubunu ekliyor, sıraya göre görünen roket gizli kalabiliyordu.
    // Saturn V modeli yüklenemezse roketsiz kalkış yerine ölçüden çizilen genel roket gösterilir.
    const template = (spec.lv === 'saturnv' ? await glb('saturnv', 'models/rockets/saturnv.glb') : null) || makeLaunchVehicle(spec.lv === 'saturnv' ? 'generic' : spec.lv);
    if (spec.lv === 'saturnv' && template.userData.yedek) template.scale.set(5.03 / 1.7, 110.6 / 54, 5.03 / 1.7);      // yedek gövde Saturn V boyunda: kademe kesmeleri (42,1; 72,9 m) onun ölçüsündedir
    const skyMat = await (this._skyMatP || (this._skyMatP = this.skyMaterial())), mlScene = spec.pad === 'ml' ? await glb('ml', 'models/rockets/ml.glb') : null;
    if (gen !== this._ascGen) return false;
    // kesme düzlemli kopya: keep = [alt, üst] (m; üst yoksa yalnız alt sınır), parça = yalnız o etiketli parça görünür
    const prep = (src, nPlanes) => {
      const m = src.clone(true), planes = Array.from({ length: nPlanes }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
      m.traverse((o) => { if (!o.isMesh) return; o.material = [].concat(o.material).map((x) => { const c = x.clone(); c.userData.ortak = false; c.clippingPlanes = planes; c.side = THREE.DoubleSide; return c; }); if (o.material.length === 1) o.material = o.material[0]; });
      const inner = new THREE.Group(); inner.rotation.x = Math.PI / 2; inner.add(m);
      const root = new THREE.Group(); root.add(inner); root.scale.setScalar(KM);
      return { root, inner, model: m, planes };
    };
    const L = prep(template, 1);
    for (const c of veh.children) { c.userData.ascHidden = c.visible; c.visible = false; }
    veh.add(L.root);
    const C = (r, g, b) => new THREE.Color(r, g, b), ker = spec.prop !== 'hydrolox', sol = spec.prop === 'solid';
    const plumeR = spec.lv === 'saturnv' ? 4.5 : spec.lv === 'sls' ? 4.0 : spec.lv === 'fh' ? 5.0 : spec.lv === 'vulcan' ? 2.4 : 1.7;
    const holder = new THREE.Group(); L.root.add(holder);
    // alev rengi: gazyağı turuncu, katı yakıt (alüminyum) parlak beyaz-sarı, hidrolox soluk
    const hot = sol ? C(3.2, 2.8, 2.2) : ker ? C(2.6, 1.7, 0.9) : C(1.9, 2.2, 3.2), cool = sol ? C(0.9, 0.6, 0.35) : ker ? C(0.7, 0.32, 0.12) : C(0.12, 0.24, 1.3);
    const flame = this._addPlume(holder, { exitZ: 0, exitR: plumeR }, plumeR * (sol ? 26 : ker ? 22 : 15), hot, cool, 1.0, { widen: 2.4, diamonds: 0.3, kS: 3.0 }, sol ? C(2.0, 1.7, 1.2) : ker ? C(1.7, 1.0, 0.5) : C(0.8, 1.0, 1.7), 3.0);
    flame.renderOrder = 6; if (flame.userData.glow) flame.userData.glow.renderOrder = 7;      // kalkış bulutunun (5) üstünde: alev dumanın içinden parlar
    // alevin ışığı: roket gövdesini, rampayı ve kalkış bulutunu turuncu aydınlatır (alevin 3 çap altında; mesafeyle kare azalır)
    const plumeLight = new THREE.PointLight(0xffb070, 0, 0, 2); plumeLight.position.set(0, 0, -plumeR * 3); holder.add(plumeLight);
    // dünya nesneleri (kameraya göre konumlanır): gökyüzü kubbesi, rampa + yer görüntüsü, ayrılan kademeler
    const world = new THREE.Group(); this.scene.add(world);
    // gökyüzü kubbesi: derinlik testiyle (rampa, roket ve Dünya önünde kalır); yarıçap ufkun ötesine (ascentFrame) — yalnız ufkun üstünde görünür
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), skyMat);
    sky.scale.setScalar(80); sky.renderOrder = -9; sky.frustumCulled = false; world.add(sky);
    const pad = new THREE.Group(); pad.scale.setScalar(KM); pad.matrixAutoUpdate = false; world.add(pad);
    const padProps = [];                                                                 // temsilî rampa (beton, çukur, direkler): gerçek 3B karolar varken gizlenir
    if (spec.pad === 'ml') {
      // Mobile Launcher ayakları zeminde, kulesi kuzeyde (padmodels.js ML); roket güvertedeki destek ayaklarında: rampa zemini roket tabanının 'taban' m altında (applyAscent)
      if (mlScene) { const m = mlScene.clone(true); m.rotation.y = ML.rotY; pad.add(m); }
    }
    // rampa yapıları (padmodels.js; rampaya göre: servis kulesi, alev hendeği, yıldırım kuleleri ve telleri, su kulesi, VIF): Google 3B karolar varken gizlenir
    let taban = 0;                                                                       // roket tabanının rampa zemininden yüksekliği (m)
    { const B = buildPad(THREE, mergeGeometries, spec.padKey || 'generic', { ml: spec.pad === 'ml' }); pad.add(B.group); padProps.push(...B.parts); taban = mlScene ? ML.taban : B.top; }
    const len = new THREE.Box3().setFromObject(template).getSize(new THREE.Vector3()).y;      // roket boyu (m, +Y): kalkış kamerasının kadrajı
    const radius = { saturnv: 5.05, sls: 4.2, fh: 1.83, f9: 1.83, vulcan: 2.7 }[spec.lv] || 2.0;     // gövde yarıçapı (m): araç üstü kameranın yeri
    const big = spec.lv === 'saturnv' || spec.lv === 'sls' || spec.lv === 'fh';
    const smoke = new LaunchSmoke(pad, KM, { scale: big ? 1 : 0.65, trenchDir: [0, 0, 1] });             // alev çukuru kuzey–güney (LC-39A/B gibi)
    this.asc = { root: L.root, inner: L.inner, model: L.model, plane: L.planes[0], holder, flame, plumeLight, smoke, cut: 0, spec, template, prep, world, sky, pad, padProps, debris: new Map(), state: null, credit: '', len, radius, taban, roll: null };
    // yer: rampa çevresinin iç içe uydu görüntüsü ve kabartması (kaba seviyeler önce gelir; atıf yüklenen kaynağa göre)
    if (spec.site) {
      // ön yükleme (preloadAscent) aynı rampa içinse zemin ve binalar hazır: grubu rampaya taşı (indirme ve çözme yok)
      const P = this._pre && this._pre.key === ascKey(spec) ? this._pre : null; if (P) this._pre = null; else this.dropPreload();      // başka rampanınsa bırakılır (bellek, süren indirme)
      if (P) pad.add(P.G);
      const onGround = (G) => { if (this.asc && this.asc.ground === G) this.asc.credit = G.credit(); };
      const ground = this.asc.ground = P ? P.ground : new PadGround(THREE, pad, spec.site, { onProgress: onGround });
      if (P) { ground.onProgress = onGround; onGround(ground); } else ground.load();
      // açık veri 3B binalar (anahtarsız; herkese açık sitenin varsayılanı): OSM binaları OpenFreeMap karolarından; rampa çevresinde yeterince yapı varsa
      // prosedürel kuleler gizlenir (gerçek yapılar OSM'de), yoksa kalır. Google 3B karolar açıkken bu katman da gizlenir.
      const A = this.asc;
      // NASA 3D Resources modelleri (kscmodels.js): VAB gerçek yerinde (OSM'deki aynı bina gizlenir); SLS'in rampası LC-39B'de Crawler, Crawlerway üzerinde park hâlinde
      A.ksc = [];
      const put = (key, file, x, z, rotY) => glb(key, file).then((m) => {
        if (this.asc !== A || !m) return;
        const o = m.clone(true); o.position.set(x, -(x * x + z * z) / (2 * R_M), z); o.rotation.y = rotY; o.userData.xz = [x, z]; pad.add(o); A.ksc.push(o); A.kscDem = false;
      });
      const vab = vabPlacement(spec.site);
      const osmReady = (O) => {
        if (this.asc !== A) return;
        A.osmPad = O.nearPad() >= 3; A.creditT = 0;
        const park = (spec.pad === 'ml' || spec.padKey === 'LC-39B') && crawlerPark(O.tiles.flatMap(({ t, layers }) => namedLines(layers.transportation_name, t, spec.site)));
        if (park) put('crawler', CRAWLER.file, park.x, park.z, park.rotY);
      };
      if (P) { A.osm = P.osm; if (P.osmReady) osmReady(P.osm); else P.onOsm = osmReady; if (vab) put('vab', VAB.file, vab.x, vab.z, vab.rotY); }
      else {
        A.osm = new OsmBuildings(THREE, pad, spec.site, { onReady: osmReady });
        if (vab) { A.osm.exclude.push(vab.rect); put('vab', VAB.file, vab.x, vab.z, vab.rotY); }
        A.osm.load();
      }
      if (g3dUsable()) this.setGoogle3D(true);                                          // isteğe bağlı: rampa çevresi Google 3B karolarıyla (google3d.js)
    }
    this.asc.clouds = new CloudLayers(THREE, pad);                                    // gerçek hava (setAscentWeather): veri gelene dek açık hava
    this.asc.wxDim = 1;
    this.renderer.localClippingEnabled = true;
  }
  // kalkış saatinin gerçek havası (clouds.js cloudState: alçak/orta/yüksek örtü, görüş): bulut katmanları, zemin pusu, bulut altında Güneş ve gökyüzü
  setAscentWeather(c) {
    const A = this.asc; if (!A || !c) return;
    A.clouds.set(c); A.wx = c; A.wxDim = cloudSunDim(c);
    if (A.ground) { A.ground.u.hazeL.value = hazeLength(c.visKm); A.ground.u.sunDim.value = A.wxDim; }
  }
  // Google 3B karoları (google3d.js): kalkış sürerken aç/kapa; ayarlar (anahtar) google3d.js'te. onStatus: durum değişince (ayar paneli)
  setGoogle3D(on) {
    const A = this.asc; if (!A || !A.spec.site) return;
    if (A.g3d) { A.g3d.dispose(); A.g3d = null; if (A.ground) A.ground.u.holeR.value = 0; for (const p of A.padProps) p.visible = true; }
    const s = g3dSettings();
    if (!on || !(s.key || s.url)) { if (this.onG3dStatus) this.onG3dStatus(null); return; }
    A.g3d = new Google3D({ THREE, parent: A.pad, site: A.spec.site, key: s.key, url: s.url, renderer: this.renderer, camera: this.camera, base: this.base,
      onStatus: (g) => { if (this.onG3dStatus && this.asc && this.asc.g3d === g) this.onG3dStatus(g); } });
    A.g3d.start();
  }
  // kalkış gökyüzü: three.js resmî Sky eklentisi (Preetham analitik gün ışığı modeli: Rayleigh + Mie saçılması, Güneş konumuna göre renk, ufukta beyazlaşma).
  // Sahnenin logaritmik derinliğine uyarlanır (uzak düzleme itilmez: ufuk mesafesindeki kubbe yıldızları örter, Dünya'yı örtmez) ve irtifayla saydamlaşır (skyFade).
  // Eklenti yüklenemezse düz renkli kubbe.
  // GLB önbelleği (roket, Mobile Launcher, VAB, Crawler); yüklenemeyen model önbellekte kalmaz (sonraki denemede yeniden istenir)
  // Mobile Launcher dosyada tam metal (metalik = 1) ama yerde ortam yansıması yok: boyalı çelik gibi mat çizilir (VAB ve Crawler'da da öyle: tools/ksc_modelleri.mjs)
  _glb(k, f) {
    const C = this._lvCache || (this._lvCache = {});
    return C[k] || (C[k] = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(this.base + f).then((g) => {
      modelDoku(g.scene, { metalTavan: k === 'ml' ? 0 : null });
      if (k === 'saturnv') splitAbove(g.scene, LAS_Y, 'las');                               // kaçış kulesi ayrı parça (T+3:18'de atılır)
      if (k === 'ml') foldArm(THREE, g.scene);                                            // ekip erişim kolu kalkışta geri çekilmiştir
      g.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.userData.ortak = true; for (const m of [].concat(o.material)) m.userData.ortak = true; });
      return g.scene;
    }).catch(() => { delete this._lvCache[k]; return null; }));
  }
  // kalkış ön yüklemesi: setAscent'in beklediği her şey (roket ve rampa modelleri, gökyüzü gölgelendiricisi) ve rampa çevresi (uydu görüntüsü, kabartma,
  // OSM binaları, VAB/Crawler) görünmez bir grupta önceden hazırlanır. setAscent aynı rampa için grubu sahneye taşır: kalkış beklemeden açılır.
  // Başka rampa/roket istenince eski ön yükleme bırakılır. Döner: modeller hazır olunca çözülen söz
  preloadAscent(spec) {
    if (!spec) return Promise.resolve(false);
    const key = ascKey(spec);
    if (this._pre && this._pre.key === key) return this._pre.ready;
    this.dropPreload();
    const jobs = [this._skyMatP || (this._skyMatP = this.skyMaterial())];
    if (spec.lv === 'saturnv') jobs.push(this._glb('saturnv', 'models/rockets/saturnv.glb'));
    if (spec.pad === 'ml') jobs.push(this._glb('ml', 'models/rockets/ml.glb'));
    const P = { key, G: new THREE.Group() };
    if (spec.site) {
      P.ground = new PadGround(THREE, P.G, spec.site, {}); P.ground.load();
      const vab = vabPlacement(spec.site);
      P.osm = new OsmBuildings(THREE, P.G, spec.site, { onReady: (O) => { P.osmReady = true; if (P.onOsm) P.onOsm(O); } });
      if (vab) { P.osm.exclude.push(vab.rect); jobs.push(this._glb('vab', VAB.file)); }
      if (spec.pad === 'ml' || spec.padKey === 'LC-39B') jobs.push(this._glb('crawler', CRAWLER.file));
      P.osm.load();
    }
    P.ready = Promise.all(jobs).then(() => true, () => false);
    this._pre = P; return P.ready;
  }
  dropPreload() { const P = this._pre; this._pre = null; if (!P) return; if (P.ground) P.ground.dispose(); if (P.osm) P.osm.dispose(); }
  async skyMaterial() {
    try {
      const { Sky } = await import('three/addons/objects/Sky.js'), S = Sky.SkyShader;
      const vs = '#include <common>\n#include <logdepthbuf_pars_vertex>\n' + S.vertexShader.replace('gl_Position.z = gl_Position.w; // set z to camera.far', '#include <logdepthbuf_vertex>');
      const fs = '#include <logdepthbuf_pars_fragment>\nuniform float skyFade, skyGain; uniform vec3 skyTint;\n' + S.fragmentShader.replace('vec3 direction = normalize( vWorldPosition - cameraPosition );', '#include <logdepthbuf_fragment>\n\t\t\tvec3 direction = normalize( vWorldPosition - cameraPosition );')
        .replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * skyGain * skyTint, skyFade );');
      if (!vs.includes('logdepthbuf_vertex') || !fs.includes('skyFade );')) throw new Error('Sky gölgelendiricisi beklenen biçimde değil');
      const u = THREE.UniformsUtils.clone(S.uniforms); Object.assign(u, { skyFade: { value: 0 }, skyGain: { value: 0.8 }, skyTint: { value: new THREE.Vector3(1, 1, 1) } });
      u.turbidity.value = 2.6; u.rayleigh.value = 1.3; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;
      const m = new THREE.ShaderMaterial({ name: 'LS19Sky', uniforms: u, vertexShader: vs, fragmentShader: fs, side: THREE.BackSide, transparent: true, depthWrite: false });
      m.userData.preetham = m.userData.ortak = true; return m;
    } catch (e) {
      const m = new THREE.MeshBasicMaterial({ color: 0x5f8fd8, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false });
      m.userData.ortak = true; return m;
    }
  }
  // kalkış karesi: o = { cut (m), hidden (Set), thr, h (km), pAmb (Pa), sunUp (Güneş yüksekliğinin sinüsü), pad: { pos, east, north, up } (çizim konumu, km),
  //   debris: [{ id, lo, hi, part, hidden, r (çizim, km), q }] } — konumlar update() içinde kameraya göre uygulanır (applyAscent)
  ascentFrame(o) {
    const A = this.asc; if (!A) return;
    A.state = o; A.cut = o.cut;
    // gövdenin rampadaki duruşu: yan iticiler doğu–batı (padmodels.js padRoll). Kalkış anındaki dikey, rampanın şimdiki dikeyi Dünya'nın dönüşü kadar geri alınarak bulunur;
    // açı uçuş boyunca sabittir (ayrılan parçalar da aynı açıyla çizilir)
    if (A.roll == null && o.pad) { const w = -OMEGA_E * (o.met || 0), c = Math.cos(w), n = Math.sin(w), u = o.pad.up; A.roll = padRoll([u[0] * c - u[1] * n, u[0] * n + u[1] * c, u[2]]); A.inner.rotation.y = A.roll; }
    A.model.traverse((x) => { const p = x.userData.part; if (p) x.visible = !o.hidden.has(p); });
    A.holder.position.set(0, 0, o.cut);                                                   // alev kalan yığının tabanında (gövde çerçevesi, m)
    setPlume(A.flame, o.thr);
    // alev ortam basıncı düştükçe genişler ve uzar; şok elmasları alçakta belirgin, yükseldikçe söner (aşırı/az genleşmiş jet)
    const pr = Math.max(0, Math.min(1, o.pAmb / 101325)), wid = 1 + 1.5 * Math.pow(1 - pr, 0.6), len = 1 + 0.8 * (1 - pr);
    A.flame.scale.x *= wid; A.flame.scale.y *= wid; A.flame.scale.z *= len;
    A.flame.material.uniforms.diamonds.value = 0.32 * pr;
    // rampa yakınında alev zeminde kesilir (roket dik: eksen boyunca zemine uzaklık = roket tabanının yüksekliği): yoksa zeminin altına uzanıp kamerada zeminin önünde görünür
    A.flame.material.uniforms.yer.value = o.h < 0.5 ? Math.max(0.01, (o.h * 1000 + o.cut + A.taban) / (A.flame.userData.len * A.flame.scale.z)) : 1e3;
    const g = A.flame.userData.glow; if (g) { g.visible = o.thr > 0.01; g.material.color.copy(g.userData.col).multiplyScalar(o.thr); g.userData.now = g.material.color.clone(); }
    // alev rengi o anda yanan kademenin yakıtına göre (ör. Saturn V: S-IC gazyağı → S-II/S-IVB hidrolox)
    if (o.prop && o.prop !== A.propNow) { A.propNow = o.prop; const c = PLUME_COL[o.prop] || PLUME_COL.kerolox; const u = A.flame.material.uniforms; u.hot.value.copy(c[0]); u.cool.value.copy(c[1]); const gl = A.flame.userData.glow; if (gl) gl.userData.col.copy(c[2]); }
    // alev ışığı: itkiyle, yakıt rengine göre (gece kalkışında gövde ve bulut belirgin turuncu)
    const day = Math.max(0, Math.min(1, (o.sunUp + 0.1) / 0.35));
    if (A.plumeLight) { const c = (PLUME_COL[o.prop] || PLUME_COL.kerolox)[2]; A.plumeLight.color.setRGB(c.r, c.g, c.b).multiplyScalar(1 / Math.max(c.r, c.g, c.b)); A.plumeLight.intensity = 0.006 * o.thr * (1 + 0.6 * (1 - day)); }
  }
  // gökyüzü KAMERANIN bulunduğu yerden görüldüğü gibi: yer kamerası roket 150 km'deyken de mavi gökyüzü görür, takip uçağı (18 km) lacivert, araç üstü kamera
  // irtifada siyah. h: kameranın irtifası (km), sunUp: kameranın yerinde Güneş yüksekliğinin sinüsü, up: kameranın yerel dikeyi,
  // expo: pozlama (tele izleme kameraları parlak alevi ölçer: ufuk yakını gökyüzü beyaza doymaz, koyu maviye iner ve uzaktaki alev seçilir)
  _skyFor(h, sunUp, sunDir, up, expo = 1) {
    const A = this.asc, SM = A.sky.material, day = Math.max(0, Math.min(1, (sunUp + 0.1) / 0.35)), op = Math.exp(-h / 7.5) * (0.25 + 0.75 * day);
    A.sky.scale.setScalar(Math.max(80, 1.3 * Math.sqrt(2 * 6378 * Math.max(0.3, h))));                   // ufuk uzaklığı √(2 R h) ötesi
    if (SM.userData.preetham) {
      // irtifada gökyüzü koyulaşırken griye değil laciverde döner (saçılan ışık maviye kayar; Preetham modeli gözlemciyi yerde varsayar)
      const hb = Math.max(0, Math.min(1, (h - 2) / 23)), sb = hb * hb * (3 - 2 * hb); SM.uniforms.skyTint.value.set(1 - 0.75 * sb, 1 - 0.45 * sb, 1 + 0.3 * sb);
      SM.uniforms.skyGain.value = 0.8 * expo * (0.55 + 0.45 * (this.asc.wxDim ?? 1));                 // kapalı havada gökyüzü sönük (bulut altında)
      SM.uniforms.skyFade.value = Math.min(0.985, Math.exp(-h / 22) * (0.35 + 0.65 * day)); if (sunDir) SM.uniforms.sunPosition.value.set(...sunDir); SM.uniforms.up.value.set(...up);
    } else { SM.opacity = Math.min(0.97, op); SM.color.setRGB(0.04 + 0.30 * day, 0.06 + 0.50 * day, 0.12 + 0.82 * day); }
  }
  // update() içinden: kameraya göre konumlar (rel) — rampa, kademe parçaları, gökyüzü
  applyAscent(rel) {
    const A = this.asc, o = A && A.state; if (!o) return;
    A.root.updateMatrixWorld(true);
    const base = A.inner.localToWorld(new THREE.Vector3(0, o.cut, 0)), tip = A.inner.localToWorld(new THREE.Vector3(0, o.cut + 1, 0));
    A.plane.setFromNormalAndCoplanarPoint(tip.sub(base).normalize(), base);
    A.sky.position.set(0, 0, 0);
    // kameranın yeri (sahne kameraya göre: Dünya merkezi = earth.position): irtifa, yerel dikey, Güneş yüksekliği → gökyüzü
    const camUpV = this.earth.position.clone().negate(), camR = camUpV.length(), camH = Math.max(0, camR - R_M / 1000); camUpV.multiplyScalar(1 / camR);
    const sd = o.sunDir || [1, 0, 0], camSunUp = camUpV.x * sd[0] + camUpV.y * sd[1] + camUpV.z * sd[2];
    const tele = o.shot && (o.shot.shot === 'track' || o.shot.shot === 'air');
    this._skyFor(camH, camSunUp, o.sunDir, [camUpV.x, camUpV.y, camUpV.z], tele ? 0.16 : 1);
    // uzaktaki roket (yer izleme 1.000 km'de, takip uçağı): gövde ve alev pikselin altına düşer; gerçek tele kamerada alev parlak bir nokta olarak görünür —
    // parıltı en az ~10 piksel çizilir ve uzakta parlaklaşır (yakında alevin kendi boyutu ve rengi geçerli)
    const gl = A.flame.userData.glow;
    if (gl) {
      if (gl.userData.base == null) gl.userData.base = gl.scale.x;
      const wp = gl.getWorldPosition(new THREE.Vector3()), dKm = wp.length(), H = this.canvas.clientHeight || 800;
      const minKm = dKm * 2 * Math.tan((this.camera.fov * Math.PI / 180) * 10 / H / 2);           // 10 piksellik açının o uzaklıktaki karşılığı (km)
      const ws = new THREE.Vector3(); gl.parent.getWorldScale(ws); const k = Math.max(gl.userData.base, minKm / Math.max(1e-12, ws.x));   // ws: yerel birim → km
      gl.scale.set(k, k, 1);
      if (gl.userData.now) gl.material.color.copy(gl.userData.now).multiplyScalar(Math.min(2.5, 1 + 0.5 * (k / gl.userData.base - 1)));
    }
    if (o.pad) {
      const P = o.pad, p = rel(add(P.pos, scale(P.up, -A.taban * KM))), E3 = new THREE.Vector3(...P.east), U = new THREE.Vector3(...P.up), S = new THREE.Vector3(...P.north).multiplyScalar(-1);
      A.pad.matrix.makeBasis(E3, U, S).scale(new THREE.Vector3(KM, KM, KM)).setPosition(p); A.pad.matrixWorldNeedsUpdate = true;
      if (A.ground) {                                                                      // zemin: Güneş, kamera irtifası (pus), alevin ışığı (dünya km)
        const plume = PLUME_COL[o.prop] || PLUME_COL.kerolox, pc = plume[2], pm = Math.max(pc.r, pc.g, pc.b);
        A.ground.frame({ sunDir: o.sunDir, sunUp: o.sunUp, h: camH, plumeW: base, thr: o.thr, plumeCol: pc.clone().multiplyScalar(1 / pm) });
        let on = false;
        if (A.g3d) {                                                                     // Google 3B: aynı ışık/pus; hazırken zemin içeriyi boşaltır, temsilî rampa ve OSM binaları gizlenir
          A.g3d.frame(A.ground.u, camH);
          on = A.g3d.ready && A.g3d.visible; A.ground.u.holeR.value = on ? A.g3d.radiusM * 0.985 : 0;
        }
        // görünürlük: rampa zemini/hendek Google yokken; prosedürel kuleler OSM'de rampa yapıları yoksa (osmPad) ve Google yokken; OSM binaları Google yokken
        // uydu görüntüsü (en ince seviye) gelince: OSM çatıları görüntüden boyanır; prosedürel rampa zemini ve hendek gizlenir (gerçekleri görüntüde)
        const imgFine = A.ground.u.L0 && A.ground.u.L0.value.w > 0;
        if (A.osm && A.osm.ready && !A.osmColored && (imgFine || A.ground.done)) { A.osmColored = true; A.osm.recolor((la, lo) => A.ground.sample(la, lo), A.ground.heightAt ? (e, s) => A.ground.groundAt(e, s) : null); }
        // doğal unsurlar (osmnature.js): zemin tamamlanınca (görüntü + kabartma) kurulur; kabartma sonradan gelirse binalar ve doğa yeniden oturtulur
        if (A.osm && A.osm.ready && A.osmColored && !A.nature && (A.ground.done || A.ground.hasDem)) {
          A.nature = new OsmNature(THREE, A.pad, A.spec.site); if (A.osm.nature) A.nature.setData(A.osm.nature); else A.nature.addTiles(A.osm.tiles); A.nature.build(A.ground); A.natureDem = A.ground.hasDem;
        }
        if (A.nature && !A.natureDem && A.ground.hasDem) { A.natureDem = true; A.nature.build(A.ground); A.osm.recolor((la, lo) => A.ground.sample(la, lo), (e, s) => A.ground.groundAt(e, s)); }
        if (A.nature) { const nowN = performance.now(); A.nature.visible = !on; A.nature.frame({ pad: A.pad, sunDir: o.sunDir, day: A.ground.u.day.value, dt: Math.min(0.1, (nowN - (A.natT || nowN)) / 1000), camH, camera: this.camera, Hpx: this.renderer.domElement.height }); A.natT = nowN; }
        for (const p of A.padProps) { const v = !on && !(A.osmPad && p.userData.kind === 'struct') && !(imgFine && p.userData.kind === 'base'); if (p.visible !== v) p.visible = v; }
        if (A.osm) A.osm.visible = !on;
        if (A.ksc) for (const k of A.ksc) {                                              // NASA modelleri: Google 3B açıkken gizli; kabartma gelince zemine oturur
          k.visible = !on;
          if (!A.kscDem && A.ground.hasDem) { const [x, z] = k.userData.xz; k.position.y = A.ground.groundAt(x, z) - 0.5 - (x * x + z * z) / (2 * R_M); }
        }
        if (A.ksc && A.ground.hasDem) A.kscDem = true;
        const now = performance.now();
        if (!A.creditT || now - A.creditT > 1000) {                                      // atıf: zemin görüntüsü + görünen 3B katman (OSM ya da Google)
          A.creditT = now; const g = on ? A.g3d.attribution() : A.osm ? A.osm.credit() : '';
          A.credit = [A.ground.credit(), g].filter(Boolean).join(' · ');
        }
      }
      if (A.clouds) { const cm2 = new THREE.Vector3().applyMatrix4(A.pad.matrix.clone().invert()); A.clouds.frame({ sunUp: o.sunUp, cam: [cm2.x, cm2.y, cm2.z], dt: o.dtFlight ?? 0 }); }   // bulut katmanları: kamera rampa çerçevesinde (m)
      if (A.smoke) {                                                                       // kalkış bulutu rampa çerçevesinde (m): roket tabanı ve kamera oraya taşınır
        const inv = A.pad.matrix.clone().invert(), rb = base.clone().applyMatrix4(inv), cm = new THREE.Vector3().applyMatrix4(inv);
        A.smoke.update(o.met ?? 0, o.dtFlight ?? 0, { rocket: [rb.x, rb.y, rb.z], thr: o.thr, sunUp: o.sunUp, cam: [cm.x, cm.y, cm.z], sunDir: o.sunDir });
      }
    }
    const seen = new Set();
    for (const d of o.debris || []) {
      let e = A.debris.get(d.id);
      if (!e) {
        e = A.prep(A.template, 2); e.inner.rotation.y = A.roll || 0; A.world.add(e.root); A.debris.set(d.id, e);
        e.model.traverse((x) => { if (x.isMesh) x.visible = !d.part; });
        if (d.part) e.model.traverse((x) => { if (x.userData.part === d.part) x.traverse((y) => { y.visible = true; }); });
        else e.model.traverse((x) => { const p = x.userData.part; if (p && d.hidden.includes(p)) x.visible = false; });
      }
      rel(d.r, e.root.position); e.root.quaternion.set(d.q[0], d.q[1], d.q[2], d.q[3]); e.root.updateMatrixWorld(true);
      const lo = d.part ? -1e4 : d.lo, hi = d.part ? 1e4 : d.hi;
      const b0 = e.inner.localToWorld(new THREE.Vector3(0, lo, 0)), b1 = e.inner.localToWorld(new THREE.Vector3(0, hi, 0)), n = b1.clone().sub(b0).normalize();
      e.planes[0].setFromNormalAndCoplanarPoint(n, b0); e.planes[1].setFromNormalAndCoplanarPoint(n.clone().negate(), b1);
      // tele kameralarda (yer izleme, takip uçağı) ayrılan parça gövdesi birkaç pikselin altına inince Güneş'te parlayan nokta olarak izlenir (gerçek izleme
      // görüntülerindeki gibi): yer kamerasında kademe "kaybolup" uçak kamerasında yeniden belirmez, iki çekimde de aynı parça görünür
      if (!e.glint) { e.glint = makeGlow(new THREE.Color(1.5, 1.45, 1.35), 1); e.glint.renderOrder = 4; A.world.add(e.glint); }
      const dKm = e.root.position.length(), Hpx = this.canvas.clientHeight || 800, pxKm = dKm * 2 * Math.tan((this.camera.fov * Math.PI / 180) / 2) / Hpx;
      const bodyPx = (d.part ? 12 : Math.max(8, d.hi - d.lo)) / 1000 / Math.max(1e-12, pxKm), kG = tele ? Math.min(1, Math.max(0, (7 - bodyPx) / 4)) : 0;
      e.glint.visible = kG > 0.01 && (o.sunUp ?? 1) > -0.12;
      if (e.glint.visible) { e.glint.position.copy(e.root.position); const sG = pxKm * (d.part ? 5 : 7); e.glint.scale.set(sG, sG, 1); e.glint.material.opacity = kG; }
      seen.add(d.id);
    }
    for (const [id, e] of A.debris) if (!seen.has(id)) { A.world.remove(e.root); e.model.traverse((x) => { for (const m of [].concat(x.material || [])) m.dispose(); }); if (e.glint) { A.world.remove(e.glint); e.glint.material.dispose(); } A.debris.delete(id); }
  }

  // LAUNCH (kalkış canlandırması): her çekim gerçek bir yayın kamerasıdır (launchcam.js kurgu ve görünürlük):
  //   geniş (helikopter) · rampa dibi (uzaktan kumandalı) · YER İZLEME: rampanın 1,4 km yanında, yerden 12 m, tele objektif (en dar 1°, ~2000 mm sınıfı);
  //   kalkışta rampa ve ufuk kadrajda, sonra roketi uçuşun sonuna dek (ufkun altına inene dek) yerden izler — yerden ayrılmaz · TAKİP UÇAĞI: 18,3 km irtifada,
  //   70 km uçuş yönünde, 40 km yanda; tele kamera (en dar 0,4°) · ARAÇ ÜSTÜ: gövdenin yanında, geriye bakar. Kamera yerleri sabittir (sürüklenmez).
  launchPose(x, info) {
    if (!(this.asc && this.asc.state && this.asc.state.pad && info.axis)) return null;
    const o = this.asc.state, P = { ...o.pad, pos: add(o.pad.pos, scale(o.pad.up, -this.asc.taban * KM)) }, h = o.h || 0, L = (this.asc.len || 60) / 1000, shot = (o.shot && o.shot.shot) || 'track', met = o.met || 0;
    const cutK = (o.cut || 0) / 1000, base = add(info.vehPos, scale(info.axis, cutK)), mid = add(info.vehPos, scale(info.axis, (cutK + L) / 2));   // kalan yığının tabanı ve ortası
    const up = P.up, dr = P.dr || P.east, side = cross(up, dr);
    const key = o.shot ? o.shot.key : shot; if (key !== this.ascShotKey) { this.ascShotKey = key; this.ascAim = null; }       // kesme: operatör gecikmesi sıfırlanır
    const sh = (eye, dist) => add(eye, camShake(shot, met, { thr: o.thr, q: o.q || 0, dist }));
    // yer kameraları: operatör roketi biraz gecikmeli izler (tele objektifte roket kadrajda hafif kayar); izleme hatası görüş açısının %18'ini aşmaz
    // (izleme montajı ve uçaktaki dengeli kamera hedefi kadrajda tutar; hızlı oynatmada da roket kadrajdan çıkmaz)
    const aimLag = (eye, tgt, tau, fov) => {
      const d = unit(sub(tgt, eye)), k = 1 - Math.exp(-(this._dtCam || 0.016) / tau);
      let a = this.ascAim ? unit(add(scale(this.ascAim, 1 - k), scale(d, k))) : d;
      const maxA = 0.18 * fov * Math.PI / 180, c = Math.max(-1, Math.min(1, dot(a, d)));
      if (Math.acos(c) > maxA) { const pp = sub(a, scale(d, c)), pn = norm(pp); a = pn > 1e-12 ? add(scale(d, Math.cos(maxA)), scale(pp, Math.sin(maxA) / pn)) : d; }
      this.ascAim = a; return add(eye, scale(a, norm(sub(tgt, eye))));
    };
    const fovFit = (span, d, lo = 2.5, hi = 55) => Math.min(hi, Math.max(lo, 2 * Math.atan(span * 0.62 / d) * 180 / Math.PI));
    // yer kamerası kabartmanın (dağlık rampalar: Xichang, Vandenberg) altında kalmasın: o noktadaki zeminin en az 'clear' m üstüne kaldırılır
    const G = this.asc.ground, north = P.north;
    const G3 = this.asc.g3d && this.asc.g3d.ready && this.asc.g3d.visible ? this.asc.g3d : null;
    const lift = (eye, clear) => {
      if (!G || (!G.heightAt && !G3)) return eye;
      const rl = sub(eye, P.pos), e = dot(rl, P.east) * 1000, s = -dot(rl, north) * 1000, hy = dot(rl, up) * 1000;
      const g3 = G3 ? G3.surfaceAt(e, s) : null, gy = Math.max(G.heightAt ? G.groundAt(e, s) : 0, g3 ?? -1e9);   // 3B karolarda bina/ağaç tepesi de
      return hy < gy + clear ? add(eye, scale(up, (gy + clear - hy) / 1000)) : eye;
    };
    if (shot === 'wide') {                                                               // geri sayım: ~2,7 km'den, 120 m yükseklikten alçak hava çekimi — roket, rampa kompleksi ve
      // ufuk birlikte (yatık bakış ~2–4°: gerçek rampa görüntüsü şeritlenmeden görünür); kamera yavaşça yana kayar (yayınlardaki helikopter/dron çekimi gibi)
      const drift = (met + 10) * 0.012, g = lift(add(add(P.pos, scale(side, -2.6 + drift * 0.3)), add(scale(dr, -0.8 + drift), scale(up, 0.12))), 60);
      const tg = add(P.pos, scale(up, L * 0.7)), d = norm(sub(tg, g));
      return { eye: g, target: tg, up, fov: fovFit(L * 3.2, d) };
    }
    if (shot === 'pad') {                                                                // rampa dibi: 160 m'den, yerden 3 m, motorlara ve aleve yukarı bakan geniş açı
      const g = lift(add(add(P.pos, scale(side, -0.13)), add(scale(dr, 0.09), scale(up, 0.003))), 3), tg = add(info.vehPos, scale(info.axis, L * 0.38));
      return { eye: sh(g, 0.16), target: aimLag(g, tg, 0.12, 46), up, fov: 46 };
    }
    if (shot === 'onboard') {                                                            // araç üstü: gövdenin yanında, aşağı (geriye) bakar; Dünya ve alev, ayrılan kademe
      // kamera yan iticilerin arasında: SLS ve Falcon Heavy'de iticiler gövdenin ±x'inde (kamera ±z'de; +x'te itici gövdesinin içinde kalırdı), ötekilerde batı yüzünde
      // (uçuş doğuya yatınca üstte: geriye bakışta ufuk altta)
      const yan = this.asc.spec.lv === 'sls' || this.asc.spec.lv === 'fh', rad = new THREE.Vector3(yan ? 0 : -1, 0, yan ? 1 : 0).applyQuaternion(this.asc.inner.quaternion).applyQuaternion(this.attQ), rd = [rad.x, rad.y, rad.z], ax = info.axis;
      const R = (this.asc.radius || 2) / 1000, m = o.shot.mount != null ? o.shot.mount / 1000 : L * 0.62;
      const e = add(add(info.vehPos, scale(ax, m)), scale(rd, R + 0.0028));                 // gövdeden 2,8 m dışarıda, ~9° dışa eğik
      const tg = add(add(e, scale(ax, -0.08)), scale(rd, 0.0125));
      return { eye: sh(e, 1), target: tg, up: rd, fov: 62 };
    }
    const Pd = { pos: P.pos, up, dr };
    if (shot === 'air') {                                                                // takip uçağı: yerel dikey yukarı; kadraj roket + alev (irtifada alev genişler)
      const e = siteEye(Pd, SITES.air), d = norm(sub(mid, e)), span = L * (1.2 + 2.5 * Math.min(1, h / 40)), fov = fovFit(span, d, 0.4, 25);
      return { eye: sh(e, d), target: aimLag(e, mid, 0.2, fov), up: unit(e), fov };          // otomatik izleyicili dengeli kamera: gecikme kısa
    }
    const g = lift(siteEye(Pd, SITES.track), 12);                                      // yer izleme: uçuş yönü kadrajın sağına akar
    // kadraj: roketin tepesinden aşağıda rampaya (yükseldikçe en çok 2,5 roket boyu aşağıya) kadar — rampa ve ufuk kalkışta kadrajda kalır, sonra roket izlenir;
    // uzaklaştıkça objektif en dar açısına (1°) iner ve roket küçülür (gerçek izleme kameralarındaki gibi)
    const a = Math.max(0, dot(sub(base, P.pos), up)), top = add(info.vehPos, scale(info.axis, L * 1.05)), bot = sub(base, scale(up, Math.min(a + 0.03, 2.5 * L)));
    const tG = scale(add(top, bot), 0.5), span = norm(sub(top, bot)), dG = norm(sub(tG, g));
    const fov = fovFit(span, dG, 1.0, 50);
    return { eye: sh(g, dG), target: aimLag(g, tG, 0.35, fov), up, fov };
  }
}
