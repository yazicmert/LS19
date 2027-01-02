// Kalkış sahnesi: tam fırlatma aracı, rampa ve çok çözünürlüklü yer görüntüsü + kabartma (zemin.js), Preetham gökyüzü, alev ve alev ışığı, kalkış dumanı, ayrılan
// kademeler. Kendi durumunu (sahne) taşır. Burada kurulum ve bırakma vardır; yükleme yukle.js'te, roketin değerleri ve kopyası roket.js'te, kare güncellemesi
// kare.js, cevre.js ve parca.js'te. Yayın kameraları dışarıdadır (ascentpose.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LaunchSmoke, motorAlevi } from '../etki3b/index.js';
import { buildPad, ML } from './rampa.js';
import { OsmBuildings } from './bina.js';
import { VAB, CRAWLER, vabPlacement, namedLines, crawlerPark } from './ksc.js';
import { CloudLayers, hazeLength, sunDim as cloudSunDim } from './bulut.js';
import { PadGround, R_M } from './zemin.js';
import { KM, alevRengi, alevBoyu, roketOlcusu, kesikKopya } from './roket.js';
import { Yukleme, ascKey, crawlerRampasi } from './yukle.js';
import { Kare } from './kare.js';
import { Cevre } from './cevre.js';
import { Parcalar } from './parca.js';
import { mixin } from '../mixin.js';

// gökyüzü kubbesi: derinlik testiyle (rampa, roket ve Dünya önünde kalır); yarıçap ufkun ötesine (gokAyarla) — yalnız ufkun üstünde görünür
function gokKubbesi(malzeme) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), malzeme);
  sky.scale.setScalar(80); sky.renderOrder = -9; sky.frustumCulled = false;
  return sky;
}
const boyu = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y;

export class Kalkis {
  // arac: gizlenip yerine roketin konduğu görev aracı (arac3b); base: model dosyalarının kökü (yükleme başlayınca yazılır)
  constructor({ scene, camera, renderer, canvas, arac }) {
    Object.assign(this, { scene, camera, renderer, canvas, arac });
    this.base = ''; this.cagri = 0;
    this.sahne = null;                   // süren kalkışın nesneleri ve son durumu (kur); kalkış yokken null
    this.on = null;                      // ön yükleme (yukle.js onYukle)
  }
  // ------------------------------------------------------------------ kalkış canlandırması (ascent.js): tam fırlatma aracı
  // kalkış sahnesini bırak: katman sınıfları kendi kaynaklarını, burada kurulanlar (roket kopyaları, alev, rampa yapıları, ayrılan kademeler) geometri ve malzemesiyle atılır.
  // userData.ortak: önbellekteki GLB'ler ve gökyüzü malzemesi (sonraki kalkışta yeniden kullanılır) kalır. Atılmazsa her kalkışta onlarca malzeme ve geometri birikiyordu
  birak(A) {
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
  async kur(spec) {
    const gen = ++this.cagri;                // çağrı kimliği: yükleme sürerken gelen yeni çağrı eskisini geçersiz kılar
    this.bitir();
    if (!spec) return;
    // bütün beklemeler (model, gökyüzü gölgelendiricisi, Mobile Launcher) sahneye dokunmadan ÖNCE: yükleme sürerken ikinci bir çağrı gelirse (ör. yavaş ağda düğmeye
    // yeniden basılması) bu çağrı hiçbir şey eklemeden çıkar. Eskiden iki çağrı da roket ve dünya grubunu ekliyor, sıraya göre görünen roket gizli kalabiliyordu.
    const { template, skyMat, mlScene } = await this.kalkisModelleri(spec);
    if (gen !== this.cagri) return false;
    const L = kesikKopya(template, 1), olcu = roketOlcusu(spec.lv);
    this.arac.roketTak(L.root);
    const alev = this.aleviKur(L.root, spec.prop, olcu.alev);
    // dünya nesneleri (kameraya göre konumlanır): gökyüzü kubbesi, rampa + yer görüntüsü, ayrılan kademeler
    const world = new THREE.Group(), sky = gokKubbesi(skyMat), pad = new THREE.Group();
    this.scene.add(world); world.add(sky, pad);
    pad.scale.setScalar(KM); pad.matrixAutoUpdate = false;
    const { padProps, taban } = this.rampayiKur(pad, spec, mlScene);
    const smoke = new LaunchSmoke(pad, KM, { scale: olcu.buyuk ? 1 : 0.65, trenchDir: [0, 0, 1] });             // alev çukuru kuzey–güney (LC-39A/B gibi)
    // len: roket boyu (m, +Y; kalkış kamerasının kadrajı) · state: son durum girdisi · roll: gövdenin rampadaki duruşu (ilk karede bulunur)
    const A = this.sahne = { root: L.root, inner: L.inner, model: L.model, plane: L.planes[0], ...alev, smoke, cut: 0, spec, template, world, sky, pad, padProps,
      debris: new Map(), state: null, credit: '', len: boyu(template), radius: olcu.govde, taban, roll: null };
    if (spec.site) this.cevreyiKur(A, spec);
    A.clouds = new CloudLayers(THREE, pad);                                          // gerçek hava (hava): veri gelene dek açık hava
    A.wxDim = 1;
    this.renderer.localClippingEnabled = true;
  }
  // önceki kalkış sahnesini bırakır, gizlenen iniş aracını ve kademeleri geri getirir
  bitir() {
    this.arac.roketTak(null);
    if (this.sahne) { this.birak(this.sahne); this.sahne = null; }
    this.renderer.localClippingEnabled = false;
  }
  // motor alevi (yakıtın renginde) ve ışığı. holder: kalan yığının tabanı (durum taşır)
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
  // rampa yapıları (rampa.js; rampaya göre: servis kulesi, alev hendeği, yıldırım kuleleri ve telleri, su kulesi, VIF) ve SLS'te Mobile Launcher.
  // padProps: temsilî yapılar (gerçekleri görününce gizlenir) · taban: roket tabanının rampa zemininden yüksekliği (m)
  rampayiKur(pad, spec, mlScene) {
    if (mlScene) {                                                                   // ayakları zeminde, kulesi kuzeyde (rampa.js ML); roket güvertedeki destek ayaklarında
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
    // ön yükleme (onYukle) aynı rampa içinse zemin ve binalar hazır: grubu rampaya taşı (indirme ve çözme yok)
    const P = this.on && this.on.key === ascKey(spec) ? this.on : null;
    if (P) this.on = null; else this.onYukBirak();                                // başka rampanınsa bırakılır (bellek, süren indirme)
    if (P) pad.add(P.G);
    this.zeminiKur(A, P);
    this.binalariKur(A, P);
  }
  zeminiKur(A, P) {
    const onGround = (G, yeni) => {
      const s = this.sahne; if (!s || s.ground !== G) return;
      s.credit = G.credit(); if (yeni) s.osmColored = false;                     // ağ hatasından sonra gelen görüntü: çatılar yeniden boyanır (cevre.js)
    };
    A.ground = P ? P.ground : new PadGround(THREE, A.pad, A.spec.site, { onProgress: onGround });
    if (P) { A.ground.onProgress = onGround; onGround(A.ground); } else A.ground.getir();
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
    if (!P) A.osm.getir();
  }
  binalarGeldi(A, O) {
    if (this.sahne !== A) return;
    A.osmPad = O.nearPad() >= 3; A.creditT = 0;
    // SLS'in rampası LC-39B'de Crawler, Crawlerway üzerinde park hâlinde
    const park = crawlerRampasi(A.spec) && crawlerPark(O.tiles.flatMap(({ t, layers }) => namedLines(layers.transportation_name, t, A.spec.site)));
    if (park) this.kscModeli(A, 'crawler', CRAWLER.file, park);
  }
  // NASA 3D Resources modeli (ksc.js) rampa çevresinde; kabartma gelince zemine oturur (cevre.js)
  kscModeli(A, key, file, { x, z, rotY }) {
    this.glb(key, file).then((m) => {
      if (this.sahne !== A || !m) return;
      const o = m.clone(true);
      o.position.set(x, -(x * x + z * z) / (2 * R_M), z); o.rotation.y = rotY; o.userData.xz = [x, z];
      A.pad.add(o); A.ksc.push(o); A.kscDem = false;
    });
  }
  // kalkış saatinin gerçek havası (bulut.js cloudState: alçak/orta/yüksek örtü, görüş): bulut katmanları, zemin pusu, bulut altında Güneş ve gökyüzü
  hava(c) {
    const A = this.sahne;
    if (!A || !c) return;
    A.clouds.set(c); A.wx = c; A.wxDim = cloudSunDim(c);
    if (A.ground) { A.ground.u.hazeL.value = hazeLength(c.visKm); A.ground.u.sunDim.value = A.wxDim; }
  }
}
mixin(Kalkis, Yukleme, Kare, Cevre, Parcalar);
