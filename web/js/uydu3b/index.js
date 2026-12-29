// Uydu çizimi. Her uydu nokta olarak başlar; kameraya en yakın görünen 1500'ü ailesinin modelini alır (ornek.js), birkaç km'ye gelinen uydu gerçek (NASA) modeliyle çizilir (yakin.js):
//   const u = new UyduCizimi(scene); u.inst.loadAll();
//   u.listeKur(aileler, gercekler);                                   // yeni uydu listesi
//   gizle = u.guncelle({ t, eye, camera, … });                        // her kare; bundan yakındaki noktalar gizlenir (noktaAyari, nearHide)
//   u.models.active(uid) → gerçek modeli çizili mi · u.models.onLoad(kayıt, 'start' | 'error') · u.inst.sizeOf(aile) → boy (m)
// Hangi uydunun hangi modeli, aileyi ve grubu alacağı tur.js'tedir (saf veri; iş parçacığı ve Node da kullanır). Dışarıdan yalnız bu iki dosya içe aktarılır.
// Yörünge hesabı, listenin indirilmesi, seçim ve kartlar burada değildir (satlayer.js). Belge: docs/modeller.md. Sınama: test_uydu3b.js, test_satinstancer.js, test_cizim.js.
import * as THREE from 'three';
import { SatInstancer } from './ornek.js';
import { SatModels } from './yakin.js';
import { SAT_GROUPS } from './tur.js';

// Nokta bulutunun (temel3b/nokta.js) uydulara özgü kısmı. Uzaktan kabuk gibi, yakından tek tek seçilebilir noktalar; yerden bakışta (obsView) yıldız gibi sabit boy,
// ufkun altı gizli, Dünya'nın gölgesindekiler soluk (gözle görülmez). nearHide: bundan yakın uydu 3B modelle çizilir, noktası gizlidir
const GLSL = { ek: 'uniform vec3 sunDir; uniform float obsView, nearHide;', kenar: '0.14', parlak: ['1.25', '1.6'],
  boy: 'obsView > 0.5 ? max(1.6, s * 0.75) * px : s * px * clamp(pow(18000.0 / max(d, 1.0), 0.65), 1.0, 7.0)',
  gorunur: 'd > nearHide && (obsView < 0.5 || dot(p + kay, kay) < 0.0)',
  isik: '(obsView > 0.5 && dot(p, sunDir) < 0.0 && length(p - dot(p, sunDir) * sunDir) < 6378.0) ? 0.22 : 1.0' };
export const noktaAyari = () => ({ gruplar: SAT_GROUPS, glsl: GLSL, uniforms: { sunDir: { value: new THREE.Vector3(1, 0, 0) }, obsView: { value: 0 }, nearHide: { value: 0 } } });

export class UyduCizimi {
  constructor(scene) { this.inst = new SatInstancer(scene); this.models = new SatModels(scene); this.gercekler = new Map(); }
  // aileler: her uydunun aile anahtarı · gercekler: Map(uydunun sırası → { uid, key, name }), yalnız gerçek modeli olanlar
  listeKur(aileler, gercekler) { this.gercekler = gercekler; this.inst.setFamilies(aileler); }
  // k: { t, eye (ICRF, km), camera, h (tuval, px), gunes (birim), P, V (konumlar ve hızlar), dt (onlardan bu yana, s), mask, groups, mu, kesin(sıra) → konum,
  //      yer(kayıt, t) → konum, ekler (listede olmayan modelliler: Ay uyduları), aileler, modeller (çizilsin mi) }. Dönen: noktaların gizleneceği uzaklık (km)
  guncelle(k) {
    const { inst, models } = this;
    inst.update(k.P, k.V, k.dt, k.eye, k.camera, k.h, k.mask, k.groups, k.mu, k.aileler, this.gercekler, (uid) => models.active(uid), k.kesin);
    models.setEntries([...(inst.ready ? inst.realNear : this.gercekler.values()), ...k.ekler]);           // aileler hazır değilse tüm liste
    if (k.modeller) models.update(k.t, k.eye, k.yer, k.gunes); else models.hideAll();
    return Math.max(models.hideRadius, inst.hideRadius);
  }
}
