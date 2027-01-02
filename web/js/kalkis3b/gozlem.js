// Gözlemcinin bulunduğu yer (yerden bakış, gozlemci.js): oranın uydu görüntüsü ve kabartması, binaları, suyu ve ağaçları, o anki bulutu ve görüşü.
// Parçalar kalkış sahnesiyle ortaktır (zemin.js, bina.js, doga.js, bulut.js); burada gözlemciye özgü olan vardır: ufku ince çizen kutupsal ağ,
// gözün yüksekliği, ışık ve canlı hava. Çerçeve: metre; x doğu, y yukarı, z güney; başlangıcı gözlemcinin altındaki zemin.
import * as THREE from 'three';
import { PadGround, PUS_RENGI, zeminAgi } from './zemin.js';
import { OsmBuildings } from './bina.js';
import { OsmNature, inPolygon } from './doga.js';
import { CloudLayers, cloudState, hazeLength, sunDim } from './bulut.js';

const KM = 0.001, GOZ_M = 10, CATI_PAY = 3, YAKIN_M = 40, HAVA_MS = 15 * 60000, HAVA_TEKRAR = 5 * 60000;
const HALKA0 = 1.5, HALKA1 = 3e5;                                              // ilk ve son halka (m): 300 km, 4.000 m'lik dağdan görünen ufkun (225 km) ötesi
const SU_PAYI = 2;                                                             // m: kıyı denizinde verinin gürültüsü su yüzeyinin üstüne çıkmasın
const DUZ = [15, 80];                                                          // gözlemcinin çevresi bu uzaklıkta (m) kabartmaya geçer
const kis = (x) => Math.max(0, Math.min(1, x)), dokunmatik = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

// ağaç ve binalar da zemin gibi uzaklaştıkça havaya karışır (zemin.js'in rengi ve sönüm uzunluğu; u: zeminin değişkenleri)
function puslu(m, u) {
  if (m.userData.puslu) return;
  const once = m.onBeforeCompile; m.userData.puslu = true; m.transparent = true; m.needsUpdate = true;
  m.onBeforeCompile = (sh, r) => {
    once.call(m, sh, r); Object.assign(sh.uniforms, { day: u.day, sunDim: u.sunDim, hazeL: u.hazeL });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float day, sunDim, hazeL;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, ${PUS_RENGI}, (1.0 - exp(-length(vViewPosition) / hazeL)) * 0.92);`);
  };
  m.customProgramCacheKey = () => 'puslu' + once.toString();
}
// zeminin gözlemciye göre yüksekliği (m). Kalkıştakinden farkı: alçak yerler kırpılmaz (yamaçtan vadi görünür), denizin dibi değil yüzeyi alınır
export function yerY(h, h0, d) {
  const k = kis((d - DUZ[0]) / (DUZ[1] - DUZ[0]));
  const y = h < SU_PAYI ? Math.min(0, Math.max(h, Math.min(0, h0))) : h;
  return (y - h0) * k * k * (3 - 2 * k) + 0.25;
}
// kutupsal ağ: yön aralığı her uzaklıkta aynı (0,5°), böylece dağların ufuktaki çizgisi eşit incelikte çıkar; halkalar üstel aralıklı
export function kutupAgi({ lat, lon, heightAt = null, h0 = 0, yon = 720, halka = 160 }) {
  const n = yon * halka + 1, idx = new Uint32Array((yon + 2 * yon * (halka - 1)) * 3), q = Math.log(HALKA1 / HALKA0) / (halka - 1);
  const yer = (k) => { if (!k) return [0, 0]; const j = Math.floor((k - 1) / yon), a = ((k - 1) % yon) * 2 * Math.PI / yon, d = HALKA0 * Math.exp(q * j); return [d * Math.sin(a), -d * Math.cos(a)]; };
  const G = zeminAgi({ lat, lon, n, yer, y: (la, lo, d) => { const h = heightAt ? heightAt(la, lo) : null; return h == null ? 0.25 : yerY(h, h0, d); } });
  let i = 0;
  for (let a = 0; a < yon; a++) {
    const b = (a + 1) % yon; idx[i++] = 0; idx[i++] = 1 + b; idx[i++] = 1 + a;
    for (let j = 0; j < halka - 1; j++) { const p = 1 + j * yon, r = p + yon; idx[i++] = p + a; idx[i++] = p + b; idx[i++] = r + a; idx[i++] = p + b; idx[i++] = r + b; idx[i++] = r + a; }
  }
  return { ...G, idx };
}
class Zemin extends PadGround {
  ag(heightAt, h0) { return kutupAgi({ lat: this.site.lat, lon: this.site.lon, heightAt, h0, ...(dokunmatik() ? { yon: 480, halka: 120 } : {}) }); }
  zeminY(h, d) { return yerY(h, this.hPad || 0, d); }
  get anizo() { return dokunmatik() ? 4 : 8; }                                  // ekranın yarısı zemindir: 16 örnek kareyi belirgin yavaşlatıyordu (docs/performans.md §28)
}
// gözün yerden yüksekliği (m): en az GOZ_M; içinde ya da dibinde durulan binanın çatısının biraz üstü (duvarın içinden bakılmasın)
export const gozYuksekligi = (polys) => polys.reduce((m, p) => (p.d <= YAKIN_M || inPolygon(0, 0, p) ? Math.max(m, p.h + CATI_PAY) : m), GOZ_M);

// ufuk pusunun kubbesi: gökyüzü kubbelerinin önünde, bulutların ardında (çizim sırası −1,5)
function pusKubbesi() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { renk: { value: new THREE.Color() }, up: { value: new THREE.Vector3() }, yuk: { value: 0.05 }, guc: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 renk, up; uniform float yuk, guc; varying vec3 vD;
void main() {
  gl_FragColor = vec4(renk, guc * exp(-max(0.0, asin(clamp(dot(normalize(vD), up), -1.0, 1.0))) / yuk));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  m.renderOrder = -1.5; m.frustumCulled = false; return m;
}

export class GozlemYeri {
  // yer: { lat, lon (°) }; havaAl(lat, lon): o yerin şu anki havası (weather.js canliHava); bilgi(yer, { tz, h }): havayla gelen saat dilimi, kabartmadan yükseklik (km)
  constructor(scene, yer, { havaAl, bilgi = () => {} }) {
    this.yer = yer; this.scene = scene; this.goz = this.hedef = GOZ_M; this.hava = null; this.havaT = 0; this.an = 0;
    const g = this.grup = new THREE.Group(); g.matrixAutoUpdate = false; scene.add(g);
    const Z = this.zemin = new Zemin(THREE, g, yer, { onProgress: (_, yeni) => { if (yeni) this.zeminYeni = true; if (Z.hasDem && !this.hVar) { this.hVar = true; bilgi(yer, { h: Z.hPad / 1000 }); } } });
    this.osm = new OsmBuildings(THREE, g, yer, { yerden: true, onReady: (O) => { this.hedef = gozYuksekligi(O.polys); } });
    this.bulut = new CloudLayers(THREE, g); this.bilgi = bilgi; this.havaAl = havaAl;
    this.pusKubbe = pusKubbesi(); scene.add(this.pusKubbe);
    // zemin ve üstündekiler gökyüzündeki her şeyden sonra çizilir (ufkun altındaki uydu ve gezegen işaretlerini örter); bulutlar Güneş ve yıldızların önünde, uydu işaretlerinin ardında
    Z.mesh.renderOrder = 20; for (const k of this.bulut.meshes) k.m.renderOrder = -1;
    Z.getir(); this.osm.getir();
  }
  // en az bir görüntü seviyesi geldi: temsilî zemin gizlenebilir
  get hazir() { return this.zemin.ready; }
  // her kare. sahne: çizici, kamera ve ışıklar (temel3b/sahne.js); o: { eye, up, east }; sun: Güneş'in yönü (birim); se: Güneş'in yüksekliği (°). Dönüş: bulutun altında kalan ışık (0–1)
  kare({ renderer, camera, ambient, sunLight }, o, sun, se) {
    const now = performance.now(), dt = Math.min(0.1, (now - (this.an || now)) / 1000), gun = kis((Math.sin(se * Math.PI / 180) + 0.1) / 0.35), Z = this.zemin, D = this.hava ? sunDim(this.hava) : 1; this.an = now;
    this.grup.visible = this.pusKubbe.visible = true; this.havayiSor();
    this.goz += (this.hedef - this.goz) * Math.min(1, 3 * dt);
    const u = new THREE.Vector3(...o.up), e = new THREE.Vector3(...o.east), g = new THREE.Vector3().crossVectors(e, u);      // doğu × yukarı = güney
    this.grup.matrix.makeBasis(e, u, g).scale(new THREE.Vector3(KM, KM, KM)).setPosition(u.clone().multiplyScalar(-this.goz * KM)); this.grup.matrixWorldNeedsUpdate = true;
    Z.frame({ sunDir: sun, sunUp: Math.sin(se * Math.PI / 180), h: this.goz * KM }); Z.u.sunDim.value = D; Z.u.hazeL.value = this.hava ? hazeLength(this.hava.visKm) : 22;
    // Güneş battıktan sonra da gökyüzü aydınlatır: gölgenin rengi turuncudan maviye döner, aydınlığı alacakaranlıkla azalır
    const alaca = kis((se + 14) / 14), sicak = kis((se + 4) / 4), los = alaca * (1 - gun); Z.u.golge.value = 0.02 + 0.1 * alaca + 0.12 * los; Z.u.alcakRenk.value.setRGB(0.6 + 0.4 * sicak, 0.7 + 0.02 * sicak, 1 - 0.5 * sicak);
    this.bulut.frame({ sunUp: Math.sin(se * Math.PI / 180), cam: [0, this.goz, 0], dt });
    ambient.intensity = 0.02 + 0.25 * alaca + 0.3 * los + 0.75 * gun;
    this.pus(o, gun, se, D);
    this.binalar(gun);
    if (this.doga) {
      if (this.doga.water) this.doga.water.material.uniforms.skyCol.value.setRGB(0.55, 0.68, 0.84).multiplyScalar(0.02 + 0.13 * alaca + 0.85 * gun);
      this.doga.frame({ pad: this.grup, sunDir: sun, day: gun, dt, camH: this.goz * KM, camera: camera, Hpx: renderer.domElement.height });
    }
    sunLight.intensity *= kis((se + 1) / 7) * D;                              // ufkun altındaki Güneş binaları alttan aydınlatmasın
    return D;
  }
  // gökyüzünün ufka yakın pusu: uzak zeminin karıştığı renkte (zemin.js hazeC), görüş azaldıkça yükselir. Gün batımının renkleri kalsın diye alçak Güneş'te açılır
  pus(o, gun, se, D) {
    const m = this.pusKubbe, r = Math.max(2.5, Math.min(30, 90 / (this.hava ? this.hava.visKm : 24)));
    m.material.uniforms.renk.value.setRGB(0.6 + 0.18 * D, 0.62 + 0.21 * D, 0.64 + 0.26 * D).multiplyScalar(gun).addScalar(0.02 * (1 - gun));
    m.material.uniforms.yuk.value = r * Math.PI / 180; m.material.uniforms.guc.value = Math.max(0.92 * kis((se + 1) / 12), kis((r - 6) / 14)); m.material.uniforms.up.value.set(...o.up);
  }
  // binalar ve doğa: zemin tamamlanınca (ağ hatasından sonra gelirse yeniden) çatı renkleri görüntüden, tabanlar kabartmadan; gece pencerelerin bir bölümü ışıklı
  binalar(gun) {
    const O = this.osm, Z = this.zemin;
    if (O.ready && Z.done && (!this.doga || this.zeminYeni)) {
      this.zeminYeni = false;
      O.recolor((la, lo) => Z.sample(la, lo), (x, z) => Z.groundAt(x, z));
      const N = this.doga = this.doga || this.dogayiKur(O); N.build(Z);
      if (N.water) N.water.renderOrder = 20.5;
      for (const { near, farM } of N.sets) for (const m of [near, farM]) { m.renderOrder = 21; puslu(m.material, Z.u); }          // pus ve bulut ağaçların üstüne boyanmasın
    }
    O.gece.value = kis(1 - 1.6 * gun);
    if (!O.mesh) return;
    O.mesh.renderOrder = 21; puslu(O.mesh.material, Z.u); O.mesh.material.emissive.setScalar(0.003 + 0.039 * gun);
  }
  dogayiKur(O) { const N = new OsmNature(THREE, this.grup, this.yer); if (O.nature) N.setData(O.nature); else N.addTiles(O.tiles); return N; }
  havayiSor() {
    const ms = Date.now(); if (ms < this.havaT) return;
    this.havaT = ms + HAVA_MS;
    this.havaAl(this.yer.lat, this.yer.lon).then((r) => {
      if (this.bitti) return;
      if (!r.h) { this.havaT = Date.now() + HAVA_TEKRAR; if (!this.hava) this.havaYok = true; return; }
      this.hava = cloudState(r.h); this.sicak = r.h.temperature_2m; this.bulut.set(this.hava); this.bilgi(this.yer, { tz: r.tz });
    });
  }
  // künye için: hava, sıcaklık (°C), gözün yüksekliği (m), çizilen kaynaklar
  get durum() {
    const k = [...this.zemin.providers].map((p) => (p === 'eox' ? 'Sentinel-2 cloudless 2016, EOX' : 'USGS NAIP'));
    if (this.osm.credit()) k.push('© OpenStreetMap');
    if (this.hava) k.push('Open-Meteo');
    return { hava: this.hava, sicak: this.sicak, havaYok: !!this.havaYok, goz: this.goz, kaynaklar: k, zeminYok: this.zemin.done && !this.zemin.ready };
  }
  gizle() { this.grup.visible = this.pusKubbe.visible = false; this.an = 0; }
  birak() { this.bitti = true; for (const k of ['zemin', 'osm', 'doga', 'bulut']) if (this[k]) this[k].dispose(); this.scene.remove(this.grup, this.pusKubbe); this.pusKubbe.geometry.dispose(); this.pusKubbe.material.dispose(); }
}
