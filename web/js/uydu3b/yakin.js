// Gerçek 3B uydu modelleri (NASA 3D Resources ve NASA Eyes on the Earth; kaynaklar ve lisans: katalog.js).
// Binlerce uydunun hepsi nokta olarak çizilir; model yalnız kamera o uyduya yaklaştığında (uydunun boyuna göre birkaç km)
// yüklenir ve çizilir, aynı anda en fazla MAX_ON tane. Dosyalar meshopt ile sıkıştırıldı (tools: gltf-transform), dokular WebP.
import * as THREE from 'three';
import { modelBirak, modelIndir } from '../temel3b/index.js';
import { MODELS, showDist } from './katalog.js';
import { yonMatrisi } from './hesap.js';

// KEEP: elde tutulan şablon · BIRAK_MS: uydular bu kadar süre çizilmezse hepsi GPU'dan atılır (8 şablon ~90, en ağırları ~320 MB; dosyalar tarayıcı önbelleğinden döner)
const MAX_ON = 3, KEEP = 8, BIRAK_MS = 60e3, MERKEZ = [0, 0, 0];

// Modeller gzip'li saklanır ve sunulur (models/sats/<anahtar>.glb.gz; tools/varliklar.mjs): meshopt verisi gzip'le ~%60 küçülür (model3b/glb.js açar).
export class SatModels {
  // posFn(entry, t) -> ICRF konum (km) · entries: [{ uid, key, name, center(t): merkez cisim, yoksa Dünya }] (model eşleşen uydular)
  constructor(scene) {
    this.scene = scene; this.entries = []; this.cache = new Map(); this.on = new Map(); this.lastScan = 0; this.onLoad = null; this.gizliT = null; this.hideRadius = 0; this.M = new THREE.Matrix4();
    this.hata = new Map();                                            // inmeyen model: anahtar → { n: art arda hata, t: yeniden deneme anı (ms) }
    // kamera yönünden yumuşak dolgu ışığı: Güneş'in görmediği yüzler (ve Dünya'nın gölgesindeki uydular) kapkara kalmasın.
    // Yalnız model çizilirken açık; gölgedeyken daha güçlü (kartta ve bildirimde "gölgede" yazar).
    // Işık sahne kurulurken eklenir (scenebuild.js satFill): sonradan eklenirse ışıklı malzemeler yeniden derlenir. Yoksa (eski sahne) burada.
    this.fill = scene.getObjectByName('satFill');
    if (!this.fill) { this.fill = new THREE.DirectionalLight(0xbfd0ff, 0); scene.add(this.fill); scene.add(this.fill.target); }
  }
  setEntries(list) { this.entries = list; }
  // model şablonu: bir kez indirilir, her uydu için kopyalanır; boyut gerçek ölçeğe (km) getirilir. İnmezse kayıt silinir ve bekleme başlar (cooling)
  template(key) {
    let c = this.cache.get(key);
    if (!c) {
      this.cache.set(key, c = { obj: null }); this.trim();
      c.promise = modelIndir(`models/sats/${key}.glb.gz`, { metalTavan: 0.4, oncelik: 1 }).then(         // ortam haritası yok: tam metal yüzeyler kapkara görünmesin
        (g) => { c.obj = this.prepare(g, MODELS[key]); this.hata.delete(key); },
        () => {
          const n = (this.hata.get(key)?.n || 0) + 1; this.cache.delete(key);
          this.hata.set(key, { n, t: performance.now() + Math.min(300e3, 10e3 * 2 ** (n - 1)) });
        });
    }
    c.used = performance.now(); return c;
  }
  // inmeyen modelin bekleme süresi sürüyor mu (300 ms'lik tarama aynı dosyayı art arda istemesin)
  cooling(key, now) { const h = this.hata.get(key); return !!h && now < h.t; }
  prepare(root, md) {
    const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), cen = box.getCenter(new THREE.Vector3());
    root.traverse((o) => {
      if (!o.isMesh) return; o.frustumCulled = false;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.side = THREE.DoubleSide;
    });
    const pivot = new THREE.Group(), inner = new THREE.Group(); root.position.copy(cen).multiplyScalar(-1); inner.add(root); pivot.add(inner);
    pivot.scale.setScalar(md.size / 1000 / Math.max(size.x, size.y, size.z));
    if (md.rot) inner.rotation.set(...md.rot);
    return pivot;
  }
  trim(kalan = KEEP) {                                               // en eski kullanılan şablonları GPU'dan at
    if (this.cache.size <= kalan) return;
    const act = new Set([...this.on.values()].map((o) => o.key));
    const old = [...this.cache.entries()].filter(([k, c]) => !act.has(k) && c.obj).sort((a, b) => a[1].used - b[1].used);
    while (this.cache.size > kalan && old.length) { const [k, c] = old.shift(); this.cache.delete(k); modelBirak(c.obj); }
  }
  // en yakın modelli uyduları seç, uzaklaşanı kaldır, yaklaşanın modelini iste (saniyede ~3 kez; tüm liste birkaç düzine).
  // Modeli inmeyen uydu yakında kaldıkça bekleme dolunca yeniden denenir; uzaklaşıp yeniden yaklaşılınca beklenmez
  scan(t, eye, posFn, now) {
    const near = [];
    for (const e of this.entries) {
      const p = posFn(e, t); if (!p) continue;
      const d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      if (d < showDist(e.key)) near.push({ e, d });
    }
    near.sort((a, b) => a.d - b.d); const yakin = near.slice(0, MAX_ON).map((x) => x.e);
    const want = new Set(yakin.map((e) => e.uid)), keys = new Set(near.map((x) => x.e.key));
    for (const [uid, o] of this.on) if (!want.has(uid)) { if (o.obj) this.scene.remove(o.obj); this.on.delete(uid); }
    for (const key of this.hata.keys()) if (!keys.has(key)) this.hata.delete(key);
    for (const e of yakin) if (!this.on.has(e.uid) && !this.cooling(e.key, now)) this.request(e);
  }
  // onLoad bildirimi yalnız ilk denemede: ağ yokken her yeniden deneme yeni ileti çıkarmasın
  request(e) {
    const ilk = !this.hata.has(e.key), o = { key: e.key, obj: null, e }, c = this.template(e.key), bildir = (d) => { if (ilk && this.onLoad) this.onLoad(e, d); };
    this.on.set(e.uid, o);
    if (!c.obj) bildir('start');
    c.promise.then(() => {
      const gecerli = this.on.get(e.uid) === o;
      if (!c.obj) { if (gecerli) this.on.delete(e.uid); bildir('error'); return; }
      if (gecerli) { o.obj = c.obj.clone(); this.scene.add(o.obj); }
    });
  }
  // her kare: eye (ICRF, km), posFn(entry, t) konum
  update(t, eye, posFn, sunDir) {
    const now = performance.now(); this.gizliT = null;
    if (now - this.lastScan > 300) { this.lastScan = now; this.scan(t, eye, posFn, now); }
    let lead = null; this.hideRadius = 0;
    for (const o of this.on.values()) {
      if (!o.obj) continue;
      const p = posFn(o.e, t), p2 = posFn(o.e, t + 1); if (!p || !p2) { o.obj.visible = false; continue; }
      o.obj.visible = true;
      this.hideRadius = Math.max(this.hideRadius, Math.min(showDist(o.key), Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) + MODELS[o.key].size / 1000 * 3));
      const m = o.e.center, c = m ? m(t) : MERKEZ, c2 = m ? m(t + 1) : MERKEZ;   // başucu ve uçuş yönü merkez cisme göre (Ay uydusunda Ay'ın kendi hızı sayılmaz)
      const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
      yonMatrisi(this.M.elements, 0, x, y, z, p2[0] - c2[0] - x, p2[1] - c2[1] - y, p2[2] - c2[2] - z, 1, eye[0] - c[0], eye[1] - c[1], eye[2] - c[2]);
      o.obj.position.setFromMatrixPosition(this.M); o.obj.quaternion.setFromRotationMatrix(this.M);
      if (!lead) lead = { p, o };
    }
    let fillI = 0;
    if (lead) {                                                       // en yakın model: ışık kameradan ona doğru
      const q = lead.o.obj.position; this.fill.position.set(0, 0, 0); this.fill.target.position.copy(q);
      let lit = true;
      if (!lead.o.e.m && sunDir) { const a = lead.p[0] * sunDir[0] + lead.p[1] * sunDir[1] + lead.p[2] * sunDir[2];
        lit = !(a < 0 && Math.hypot(lead.p[0] - a * sunDir[0], lead.p[1] - a * sunDir[1], lead.p[2] - a * sunDir[2]) < 6378); }
      fillI = lit ? 0.35 : 1.1;
    }
    this.fill.intensity = fillI;
  }
  // dışarıdan: uid için model çizili mi
  active(uid) { const o = this.on.get(uid); return !!(o && o.obj && o.obj.visible); }
  hideAll() {
    this.hideRadius = 0; for (const o of this.on.values()) if (o.obj) this.scene.remove(o.obj); this.on.clear(); this.fill.intensity = 0;
    const now = performance.now(); this.gizliT ??= now; if (now - this.gizliT > BIRAK_MS) this.trim(0);
  }
}
