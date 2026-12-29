// Asteroidlerin 3B çizimi. Binlerce asteroit nokta olarak çizilir (NOKTA: temel3b/nokta.js'e verilen gölgelendirici kısmı); yaklaşılan tek asteroit burada gövdeye dönüşür:
//   const g = new AsteroitGovde(scene); g.dizinIste();
//   const sh = g.sekil('433', capKm, olculmus);                        // gerçek şekli biliniyorsa kaydı (kaynak, yöntem, req_km…), yoksa null
//   g.ciz({ sh, R, yer, gunes, et, donme }) → çizildi mi                // her kare; model yaklaşınca iner, inene dek temsili kaya görünür
//   g.birak('433')                                                     // bundan başkasının modelini bellekten at (null: hepsini)
// Şekiller önce NASA PDS'ten (uzay aracı, radar; models/ast/<anahtar>.glb), sonra DAMIT'ten (ışık eğrisi, ~5800 asteroit; gzip'li parçalar). Veri, seçim ve kart burada değildir
// (asteroids.js, astui.js). Sınama: test_asteroit3b.js, test_astveri.js, test_damit.js, test_astshapes.js.
import * as THREE from 'three';
import { modelBirak, modelIndir } from '../temel3b/index.js';
import { gzIndir, indir } from '../veriindir.js';
import { israrla } from '../israr.js';
import { normaller, sekilOku } from './sekil.js';
import { yuzey } from './yuzey.js';
export { NOKTA } from './yuzey.js';

const INDIR = 2000, GOSTER = 600;                                              // yarıçapın katı: bundan yakında indirilir, bundan yakında çizilir
const YENIDEN_MS = 60e3;                                                       // inmeyen şekil en erken bu süre sonra yeniden istenir
const RAD = Math.PI / 180, EGIKLIK = (84381.448 / 3600) * RAD;                 // ekliptiğin J2000 eğikliği

export class AsteroitGovde {
  constructor(scene) {
    this.scene = scene; this.gunes = { value: new THREE.Vector3(1, 0, 0) };
    this.temsili = temsiliKaya(); this.kaya = new THREE.Mesh(this.temsili, yuzey(this.gunes)); this.kaya.visible = false; scene.add(this.kaya);
    this.nesne = this.kaya; this.anahtar = null;                               // çizilen: kaya (geometrisi değişir) ya da dokulu modelin kendisi; anahtar: hangi şekil
    this.sekiller = new Map(); this.nasa = null; this.damit = null; this.istendi = false;
  }
  // şekil dizinleri (katalog.json: NASA PDS · damit.json, ~100 KB): bir kez istenir, inmezse artan aralıkla yeniden denenir
  dizinIste() {
    if (this.istendi) return; this.istendi = true;
    for (const [ad, yol] of [['nasa', 'models/ast/katalog.json'], ['damit', 'models/ast/damit/damit.json']]) israrla(async () => { this[ad] = await (await indir(yol)).json(); return true; });
  }
  // gerçek şeklin kaydı. req_km: birim modelin ölçeği (hacim eşdeğeri yarıçap); DAMIT'te ölçülmüş çap, yoksa modelin kendi kalibrasyonu, o da yoksa tahmini çap
  sekil(des, cap, olculmus) {
    if (this.nasa && this.nasa[des]) return this.nasa[des];
    const m = this.damit && this.damit.m[des]; if (!m) return null;
    const [parca, ofset, kose, ucgen, lam, bet, P, jd0, phi0, kendiCapi, kalibre, cukur] = m;
    return { key: 'damit:' + des, damit: true, parca, ofset, kose, ucgen, lam, bet, P, jd0, phi0, yontem: 'isik', req_km: (olculmus || !(kendiCapi && kalibre) ? cap || 0.1 : kendiCapi) / 2,
      kaynak: 'DAMIT (' + (cukur ? 'dışbükey olmayan' : 'dışbükey') + ' ışık eğrisi modeli) · CC BY 4.0 · damit.cuni.cz, Ďurech ve ark. 2010' };
  }
  inmedi(sh) { return !!this.sekiller.get(sh.key)?.hataT; }
  // şeklin modeli: { geo } düz kaya, { obj } dokulu; inmediyse ikisi de boş
  getir(sh) {
    let e = this.sekiller.get(sh.key);
    if (!e || (e.hataT && Date.now() - e.hataT > YENIDEN_MS)) { e = {}; this.sekiller.set(sh.key, e); (sh.damit ? this.damitIndir(sh, e) : this.nasaIndir(sh, e)).catch(() => { e.hataT = Date.now(); }); }
    return e;
  }
  async damitIndir(sh, e) {
    const { pos, index } = sekilOku(await gzIndir(`models/ast/damit/damit_${String(sh.parca).padStart(3, '0')}.bin.gz`), sh.ofset, sh.kose, sh.ucgen, this.damit.q); e.geo = geometri(pos, index);
  }
  async nasaIndir(sh, e) {
    const kok = await modelIndir(`models/ast/${sh.key}.glb`), L = []; kok.traverse((o) => { if (o.isMesh) L.push(o); });
    if (this.sekiller.get(sh.key) !== e) { modelBirak(kok); return; }          // inerken başka asteroit seçildi
    if (!sh.tex) { e.geo = L[0].geometry; return; }
    for (const o of L) { const { map, normalMap } = o.material; o.material.dispose(); o.material = yuzey(this.gunes, map, normalMap); o.frustumCulled = false; }
    kok.visible = false; this.scene.add(kok); e.obj = kok;
  }
  // des dışındaki asteroitlerin şekillerini bellekten at (dokulu model ~10–40 MB; dosya tarayıcı önbelleğinden döner)
  birak(des) {
    const tut = des && (this.nasa?.[des]?.key || 'damit:' + des);
    for (const [k, e] of this.sekiller) {
      if (k === tut) continue;
      this.sekiller.delete(k); if (k === this.anahtar) this.tak(null);
      if (e.obj) { this.scene.remove(e.obj); modelBirak(e.obj); } else if (e.geo) e.geo.dispose();
    }
  }
  tak(anahtar, e = {}) { this.gizle(); this.anahtar = anahtar; this.nesne = e.obj || this.kaya; this.kaya.geometry = e.geo || this.temsili; }
  gizle() { this.nesne.visible = false; }
  // R: yarıçap (km) · yer: kameraya göre yeri (km) · gunes: asteroitten Güneş'e · et: J2000'den saniye (TDB) · donme: dönme süresi (saat; ölçülmüş kutbu olmayanlar için)
  ciz({ sh, R, yer, gunes, et, donme }) {
    const d = Math.hypot(...yer), e = sh && d < INDIR * R ? this.getir(sh) : {}, anahtar = e.geo || e.obj ? sh.key : null; if (anahtar !== this.anahtar) this.tak(anahtar, e);
    const o = this.nesne; o.visible = d < GOSTER * R; if (!o.visible) return false;
    o.position.set(...yer); o.scale.setScalar(R); this.gunes.value.set(...gunes).normalize();
    if (anahtar && sh.damit) o.quaternion.setFromRotationMatrix(damitYonelim(sh, 2451545 + et / 86400));
    else o.rotation.set(0.4, (et / 3600 / donme) * 2 * Math.PI % (2 * Math.PI), 0.2, 'XZY');         // kutbu bilinmiyor: önce kendi ekseninde döner, sonra temsili eğilir
    return true;
  }
}
// DAMIT'in ölçülmüş kutbu ve fazı: gövde → ekliptik = Rz(λ) Ry(90° − β) Rz(φ), φ = φ0 + 360°·(JD − JD0)/P; sonra ekliptik → ICRF
function damitYonelim({ lam, bet, P, jd0, phi0 }, jd) {
  const M = (ad, a) => new THREE.Matrix4()['makeRotation' + ad](a);
  return M('X', EGIKLIK).multiply(M('Z', lam * RAD)).multiply(M('Y', Math.PI / 2 - bet * RAD)).multiply(M('Z', phi0 * RAD + 2 * Math.PI * (((jd - jd0) / (P / 24)) % 1)));
}
function geometri(pos, index) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normaller(pos, index), 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
}
// şekli bilinmeyen asteroidin temsili kayası: tümsekli ve çukurlu küre (hep aynı: tohum sabit). Küre üçgen üçgen gelir; aynı yerdeki köşeler birleştirilir ki yüzeyi düzgün görünsün
function temsiliKaya() {
  let tohum = 7; const rnd = () => ((tohum = (tohum * 16807) % 2147483647) / 2147483647);
  const tumsek = Array.from({ length: 28 }, () => { const u = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(); return [u, 0.25 + rnd() * 0.5, (rnd() - 0.45) * 0.28]; });
  const kure = new THREE.IcosahedronGeometry(1, 5).attributes.position, v = new THREE.Vector3(), sira = new Map(), pos = [], index = [];
  for (let i = 0; i < kure.count; i++) {
    v.fromBufferAttribute(kure, i).normalize(); const yer = v.toArray().map((x) => Math.round(x * 1e4) + 0).join();
    if (!sira.has(yer)) {
      let h = 1 - 0.03 * Math.max(0, Math.sin(v.x * 9.1) * Math.sin(v.y * 8.3) * Math.sin(v.z * 7.7)); for (const [u, en, boy] of tumsek) { const d = v.distanceTo(u); if (d < en) h += boy * 0.5 * (1 + Math.cos(Math.PI * d / en)); }
      sira.set(yer, sira.size); pos.push(v.x * h * 1.25, v.y * h * 0.95, v.z * h * 0.85);
    }
    index.push(sira.get(yer));
  }
  return geometri(Float32Array.from(pos), Uint16Array.from(index));
}
