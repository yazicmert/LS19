// Kalkış sahnesi (scene.js'ten ayrıldı; World'e karıştırılır): tam fırlatma aracı, rampa ve çok çözünürlüklü yer görüntüsü + kabartma (padground.js), Preetham gökyüzü,
// alev ve alev ışığı, kalkış bulutu, ayrılan kademeler ve kalkış yayını kamerası. Burada kurulum ve bırakma vardır; yükleme ascentload.js'te, roketin değerleri ve kopyası
// ascentrocket.js'te, kare güncellemesi ascentframe.js, ascentground.js ve ascentdebris.js'te, kamera ascentpose.js'te.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LaunchSmoke, motorAlevi } from './etki3b/index.js';
import { buildPad, ML } from './padmodels.js';
import { OsmBuildings } from './osmbuildings.js';
import { VAB, CRAWLER, vabPlacement, namedLines, crawlerPark } from './kscmodels.js';
import { CloudLayers, hazeLength, sunDim as cloudSunDim } from './clouds.js';
import { PadGround, R_M } from './padground.js';
import { KM, alevRengi, alevBoyu, roketOlcusu, kesikKopya } from './ascentrocket.js';
import { AscentLoad, ascKey, crawlerRampasi } from './ascentload.js';
import { AscentFrame } from './ascentframe.js';
import { AscentGround } from './ascentground.js';
import { AscentDebris } from './ascentdebris.js';
import { AscentPose } from './ascentpose.js';
import { mixin } from './mixin.js';

export { ascKey };

// gökyüzü kubbesi: derinlik testiyle (rampa, roket ve Dünya önünde kalır); yarıçap ufkun ötesine (_skyFor) — yalnız ufkun üstünde görünür
function gokKubbesi(malzeme) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), malzeme);
  sky.scale.setScalar(80); sky.renderOrder = -9; sky.frustumCulled = false;
  return sky;
}
const boyu = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y;

export class AscentView {
  // ------------------------------------------------------------------ kalkış canlandırması (ascent.js): tam fırlatma aracı
  // kalkış sahnesini bırak: katman sınıfları kendi kaynaklarını, burada kurulanlar (roket kopyaları, alev, rampa yapıları, ayrılan kademeler) geometri ve malzemesiyle atılır.
  // userData.ortak: önbellekteki GLB'ler ve gökyüzü malzemesi (sonraki kalkışta yeniden kullanılır) kalır. Atılmazsa her kalkışta onlarca malzeme ve geometri birikiyordu
  _dropAscent(A) {
    this.vehicle.remove(A.root);
    for (const k of ['smoke', 'ground', 'clouds', 'osm', 'nature']) if (A[k]) A[k].dispose();
    this.scene.remove(A.world);
    const at = (o) => {
      if (o.geometry && !o.geometry.userData.ortak && !o.isSprite) o.geometry.dispose();                 // Sprite geometrisi three'de tektir
      for (const m of [].concat(o.material || [])) if (!m.userData.ortak) m.dispose();
    };
    for (const r of [A.root, A.world, A.template]) r.traverse(at);
  }
  // spec: { lv: 'saturnv' | 'sls' | 'f9' | 'fh' | 'vulcan' | 'generic', prop: 'hydrolox' | 'kerolox' | 'solid', pad, padKey, site } → araç grubundaki iniş aracı/kademeler
  // gizlenir, roket gösterilir. Model birimi metre, roket ekseni +Y, taban y = 0 → gövde çerçevesi (+z itki ekseni). Kademe ayrılması: kesme düzlemiyle (cut, m) alt kısım
  // çizilmez; parça etiketli olanlar (booster, fairing, las) gizlenir. null: kalkış biter, araç geri gelir.
  async setAscent(spec) {
    const veh = this.vehicle, gen = this._ascGen = (this._ascGen || 0) + 1;                // çağrı kimliği: yükleme sürerken gelen yeni çağrı eskisini geçersiz kılar
    this.aracaDon();
    if (!spec) return;
    // bütün beklemeler (model, gökyüzü gölgelendiricisi, Mobile Launcher) sahneye dokunmadan ÖNCE: yükleme sürerken ikinci bir çağrı gelirse (ör. yavaş ağda düğmeye
    // yeniden basılması) bu çağrı hiçbir şey eklemeden çıkar. Eskiden iki çağrı da roket ve dünya grubunu ekliyor, sıraya göre görünen roket gizli kalabiliyordu.
    const { template, skyMat, mlScene } = await this.kalkisModelleri(spec);
    if (gen !== this._ascGen) return false;
    const L = kesikKopya(template, 1), olcu = roketOlcusu(spec.lv);
    for (const c of veh.children) { c.userData.ascHidden = c.visible; c.visible = false; }
    veh.add(L.root);
    const alev = this.aleviKur(L.root, spec.prop, olcu.alev);
    // dünya nesneleri (kameraya göre konumlanır): gökyüzü kubbesi, rampa + yer görüntüsü, ayrılan kademeler
    const world = new THREE.Group(), sky = gokKubbesi(skyMat), pad = new THREE.Group();
    this.scene.add(world); world.add(sky, pad);
    pad.scale.setScalar(KM); pad.matrixAutoUpdate = false;
    const { padProps, taban } = this.rampayiKur(pad, spec, mlScene);
    const smoke = new LaunchSmoke(pad, KM, { scale: olcu.buyuk ? 1 : 0.65, trenchDir: [0, 0, 1] });             // alev çukuru kuzey–güney (LC-39A/B gibi)
    // len: roket boyu (m, +Y; kalkış kamerasının kadrajı) · state: son ascentFrame girdisi · roll: gövdenin rampadaki duruşu (ilk karede bulunur)
    const A = this.asc = { root: L.root, inner: L.inner, model: L.model, plane: L.planes[0], ...alev, smoke, cut: 0, spec, template, world, sky, pad, padProps,
      debris: new Map(), state: null, credit: '', len: boyu(template), radius: olcu.govde, taban, roll: null };
    if (spec.site) this.cevreyiKur(A, spec);
    A.clouds = new CloudLayers(THREE, pad);                                          // gerçek hava (setAscentWeather): veri gelene dek açık hava
    A.wxDim = 1;
    this.renderer.localClippingEnabled = true;
  }
  // önceki kalkış sahnesini bırakır, gizlenen iniş aracını ve kademeleri geri getirir
  aracaDon() {
    if (this.asc) { this._dropAscent(this.asc); this.asc = null; }
    for (const c of this.vehicle.children) {
      if (c.userData.ascHidden === undefined) continue;
      c.visible = c.userData.ascHidden; delete c.userData.ascHidden;
    }
    this.renderer.localClippingEnabled = false;
  }
  // motor alevi (yakıtın renginde) ve ışığı. holder: kalan yığının tabanı (ascentFrame taşır)
  aleviKur(root, yakit, yaricap) {
    const holder = new THREE.Group(), [hot, cool, isima] = alevRengi(yakit).map((c) => c.clone());
    root.add(holder);
    const flame = motorAlevi(holder, { exitZ: 0, exitR: yaricap }, yaricap * alevBoyu(yakit), hot, cool, 1.0, { widen: 2.4, diamonds: 0.3, kS: 3.0 }, isima, 3.0);
    flame.renderOrder = 6; flame.userData.glow.renderOrder = 7;                      // kalkış bulutunun (5) üstünde: alev dumanın içinden parlar
    // alevin ışığı: roket gövdesini, rampayı ve kalkış bulutunu turuncu aydınlatır (alevin 3 çap altında; mesafeyle kare azalır)
    const plumeLight = new THREE.PointLight(0xffb070, 0, 0, 2);
    plumeLight.position.set(0, 0, -yaricap * 3); holder.add(plumeLight);
    return { holder, flame, plumeLight };
  }
  // rampa yapıları (padmodels.js; rampaya göre: servis kulesi, alev hendeği, yıldırım kuleleri ve telleri, su kulesi, VIF) ve SLS'te Mobile Launcher.
  // padProps: temsilî yapılar (gerçekleri görününce gizlenir) · taban: roket tabanının rampa zemininden yüksekliği (m)
  rampayiKur(pad, spec, mlScene) {
    if (mlScene) {                                                                   // ayakları zeminde, kulesi kuzeyde (padmodels.js ML); roket güvertedeki destek ayaklarında
      const m = mlScene.clone(true);
      m.rotation.y = ML.rotY; pad.add(m);
    }
    const B = buildPad(THREE, mergeGeometries, spec.padKey || 'generic', { ml: spec.pad === 'ml' });
    pad.add(B.group);
    return { padProps: [...B.parts], taban: mlScene ? ML.taban : B.top };
  }
  // yer: rampa çevresinin iç içe uydu görüntüsü ve kabartması (kaba seviyeler önce gelir; atıf yüklenen kaynağa göre), 3B binalar ve NASA modelleri
  cevreyiKur(A, spec) {
    const { pad } = A;
    // ön yükleme (preloadAscent) aynı rampa içinse zemin ve binalar hazır: grubu rampaya taşı (indirme ve çözme yok)
    const P = this._pre && this._pre.key === ascKey(spec) ? this._pre : null;
    if (P) this._pre = null; else this.dropPreload();                                // başka rampanınsa bırakılır (bellek, süren indirme)
    if (P) pad.add(P.G);
    this.zeminiKur(A, P);
    this.binalariKur(A, P);
  }
  zeminiKur(A, P) {
    const onGround = (G) => { if (this.asc && this.asc.ground === G) this.asc.credit = G.credit(); };
    A.ground = P ? P.ground : new PadGround(THREE, A.pad, A.spec.site, { onProgress: onGround });
    if (P) { A.ground.onProgress = onGround; onGround(A.ground); } else A.ground.load();
  }
  // açık veri 3B binalar (anahtarsız; herkese açık sitenin varsayılanı): OSM binaları OpenFreeMap karolarından; rampa çevresinde yeterince yapı varsa
  // prosedürel kuleler gizlenir (gerçek yapılar OSM'de), yoksa kalır. VAB gerçek yerinde NASA modeliyle çizilir, OSM'deki aynı bina gizlenir
  binalariKur(A, P) {
    const vab = vabPlacement(A.spec.site), onReady = (O) => this.binalarGeldi(A, O);
    A.ksc = [];
    A.osm = P ? P.osm : new OsmBuildings(THREE, A.pad, A.spec.site, { onReady });
    if (P && P.osmReady) onReady(P.osm); else if (P) P.onOsm = onReady;
    if (vab) {
      if (!P) A.osm.exclude.push(vab.rect);
      this.kscModeli(A, 'vab', VAB.file, vab);
    }
    if (!P) A.osm.load();
  }
  binalarGeldi(A, O) {
    if (this.asc !== A) return;
    A.osmPad = O.nearPad() >= 3; A.creditT = 0;
    // SLS'in rampası LC-39B'de Crawler, Crawlerway üzerinde park hâlinde
    const park = crawlerRampasi(A.spec) && crawlerPark(O.tiles.flatMap(({ t, layers }) => namedLines(layers.transportation_name, t, A.spec.site)));
    if (park) this.kscModeli(A, 'crawler', CRAWLER.file, park);
  }
  // NASA 3D Resources modeli (kscmodels.js) rampa çevresinde; kabartma gelince zemine oturur (ascentground.js)
  kscModeli(A, key, file, { x, z, rotY }) {
    this._glb(key, file).then((m) => {
      if (this.asc !== A || !m) return;
      const o = m.clone(true);
      o.position.set(x, -(x * x + z * z) / (2 * R_M), z); o.rotation.y = rotY; o.userData.xz = [x, z];
      A.pad.add(o); A.ksc.push(o); A.kscDem = false;
    });
  }
  // kalkış saatinin gerçek havası (clouds.js cloudState: alçak/orta/yüksek örtü, görüş): bulut katmanları, zemin pusu, bulut altında Güneş ve gökyüzü
  setAscentWeather(c) {
    const A = this.asc;
    if (!A || !c) return;
    A.clouds.set(c); A.wx = c; A.wxDim = cloudSunDim(c);
    if (A.ground) { A.ground.u.hazeL.value = hazeLength(c.visKm); A.ground.u.sunDim.value = A.wxDim; }
  }
}
mixin(AscentView, AscentLoad, AscentFrame, AscentGround, AscentDebris, AscentPose);
