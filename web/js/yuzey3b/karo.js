// Yakınlaştıkça yüksek çözünürlüklü yüzey: küre üzerinde kuadağaç (quadtree) parça (tile) yükleyici.
// Dünya: NASA GIBS (Blue Marble + kabartma + deniz tabanı, ≈490 m/piksel) · Ay: NASA Trek (LRO WAC mozaiği, ≈83 m/piksel). Her ikisi de kamu malı,
// tarayıcıdan doğrudan (CORS açık). Taban küre (8K doku) uzaktan yeter; kamera yaklaştıkça yalnız görünen bölgenin daha ince parçaları iner.
// Her parça, taban küreyle aynı gölgelendiriciyi kullanan küçük bir küre dilimidir (aynı ışık, bulut, gece ışıkları, gölge, kabartma).
// Katmanın kendisi ve belleği burada; ızgara ve geometri yuzey3b/karoag.js, gereken parçaların seçimi yuzey3b/karosec.js, çizime açma ve geçiş yuzey3b/karociz.js,
// indirme (öncelik, yeniden deneme) yuzey3b/karoindir.js.
//
// Hız: parçalar Cache API'de saklanır (ikinci ziyarette ağ yok) · indirme + çözme ana iş parçacığı dışında (fetch + createImageBitmap) ·
// yakından uzağa öncelik; her parça için iki seviye üst ata da hemen istenir (önce bulanık, sonra net, boşluk yok) ·
// kamera yaklaşırken bir sonraki seviye önceden istenir (boşta bant genişliğiyle) · gerekmeyen istekler iptal edilir ·
// kare başına en çok MAX_PROMOTE yeni parça GPU'ya yüklenir (takılma olmasın).
// Bellek: en çok maxTextures doku; katman RELEASE_MS boyunca kapalı kalırsa (Dünya görünmüyor, öbür kaplama seçili) hepsi bırakılır (geri dönüşte Cache API'den).
// Akıcılık ("parça parça / piksel piksel" görünmesin): yeni parça yerini aldığı kaba görüntüden (en yakın hazır ata ya da taban doku) FADE_MS içinde
// yumuşak geçişle gelir (gölgelendiricide iki örnek karışır; kaplama katmanı atası yoksa saydamlıkla belirir) · aynı atanın kardeş parçaları aynı karede
// açılır (yamalı bohça görünmesin) · öncelik ekran merkezine yakınlıkla da ağırlıklanır (bakılan yer önce netleşir) · busy: GPU'ya yükleme/geçiş sürüyor
// (uyarlanır çözünürlük bu karelerdeki kısa takılmaları "yavaş sahne" sanıp çözünürlüğü düşürmesin: app.js → perfgov.js).
import * as THREE from 'three';
import { mixin } from '../mixin.js';
import { SCHEMES, parcaDugumu, tileGeometry } from './karoag.js';
import { TileSelect, LOOKAHEAD } from './karosec.js';
import { TileDraw } from './karociz.js';
import { TileFetch, closeBitmap } from './karoindir.js';

export { merkezEnlem, parentXf, shellLift } from './karoag.js';
export { FADE_MS } from './karociz.js';
export { RETRY, TIMEOUT_MS, DOWN_N } from './karoindir.js';
export const RELEASE_MS = 30000;

const onceliksiz = (n) => n.dist * 4 + 1e4;               // önceden istenen parça: en düşük öncelik
// hemen gereken istek sayısı (önceden istenenler dışında)
function gereken(istekler) {
  let k = 0;
  for (const e of istekler) if (!e.ahead) k++;
  return k;
}

export class TileLayer {
  // cfg: { parent, R (km), scheme: 'gibs'|'eq', tileSize, baseTexelKm, material(tex, node) -> THREE.Material,
  //   url(z, x, y) ya da urls(z, x, y) -> [adres…] (sırayla denenir; ör. HLS için son günler), minBytes (bundan küçük yanıt = veri yok),
  //   rootZ (taramanın başladığı seviye, varsayılan minZ), minZ (çizilen en kaba seviye), maxZ, latLimit (derece; bu enlemin ötesinde katman yok),
  //   e2 (dışmerkezliğin karesi; harita jeodezik enlemliyse), shells (kabartmasız küre: iç içe kabuklar),
  //   overlay (alttaki katmanın üstüne biner), blend (hep saydam: gölgelendirici alttakine yumuşatır), noBoost, maxTextures, concurrency, lodBias }
  constructor(cfg) {
    Object.assign(this, cfg);
    this.rootZ = cfg.rootZ == null ? cfg.minZ : cfg.rootZ; this.S = SCHEMES[cfg.scheme];
    this.maxTextures = cfg.maxTextures || 150; this.concurrency = cfg.concurrency || 6; this.lodBias = cfg.lodBias || 1.15;
    this.nodes = new Map(); this.cache = new Map(); this.meshes = new Map(); this.queue = []; this.loading = new Set(); this.frame = 0;
    this.group = new THREE.Group(); this.group.frustumCulled = false; cfg.parent.add(this.group);
    this.enabled = true;
    this.fails = 0; this.failRun = 0; this.downUntil = 0; this.downK = 0; this.okCount = 0;
    this.nReady = 0;                                      // GPU'ya açılmayı bekleyen hazır doku sayısı
    this.stats = { drawn: 0, pending: 0, cached: 0, maxZ: 0, failed: 0, loaded: 0 };
  }
  node(z, x, y) {
    const key = (z * 4096 + x) * 4096 + y;                // sayısal anahtar (metin birleştirme her karede yüzlerce kez çalışırdı)
    let n = this.nodes.get(key);
    if (!n) { n = parcaDugumu(this, key, z, x, y); this.nodes.set(key, n); }
    return n;
  }
  geometry(n) { return tileGeometry(this, n); }
  up(n) { return n.z > this.minZ ? this.node(n.z - 1, n.x >> 1, n.y >> 1) : null; }
  // bindirme katmanının saydam geçiş malzemesi (yuzey3b/karociz.js gecisSur: ata parçası yokken transparent = true): World.precompile açılışta derlesin diye.
  // Saydamlık program anahtarını değiştirir (three: opaque); yoksa ilk parça solarken büyük gövde gölgelendiricisi çizim karesinde derlenirdi.
  warmMaterial() {
    const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true;
    const m = this.material(t, this.node(this.rootZ, 0, 0)); m.transparent = true; return m;
  }

  // cam: kamera konumu (cisim sabit çerçevede, km) · fwd: bakış yönü (birim) · fov: dikey (rad) · aspect · viewH: piksel
  update(cam, fwd, fov, aspect, viewH) {
    this.frame++;
    const now = performance.now(), B = this.bakisKur(cam, fwd, fov, aspect, viewH);
    if (this.uzakta(B)) { this.lastD = B.d; this.setEnabled(false); return; }              // parçalar gizlenir, kalıcıysa bellekleri geri verilir
    this.setEnabled(true); this.allHidden = false;
    const ustte = this.yuzeyUstunde(B), leaves = ustte ? this.tara(1, B) : [];
    const ahead = ustte && this.onceden(leaves, B, now) ? this.tara(LOOKAHEAD, B) : [];
    this.lastD = B.d;
    const draw = this.cizilecekler(leaves, B.halfDiag);
    for (const n of ahead) if (!this.cache.has(n.key)) this.request(n, onceliksiz(n), true);
    const dt = this.lastT ? now - this.lastT : 16; this.lastT = now;
    this.dokulariAc(leaves, dt, now);
    this.pump(now);
    const fading = this.goster(draw, now);
    this.evict();
    this.durumYaz(draw, fading, leaves.length);
    this.busy = fading > 0 || now - (this.lastPromote || -1e9) < 400;                      // GPU'ya yükleme / geçiş sürüyor (bkz. perfgov busy)
  }
  // want: bu bakışta katmanın kapsadığı parça sayısı (0: henüz uzakta)
  durumYaz(draw, fading, want) {
    let maxZ = 0;
    for (const n of draw.values()) maxZ = Math.max(maxZ, n.z);
    // erişilemeyen sunucuda bekleyen istek "iniyor" sayılmaz (kullanıcıya "alınamadı" denir: surfacebadge.js)
    const pending = this.downK ? 0 : gereken(this.queue) + gereken(this.loading);
    this.stats = { drawn: draw.size, pending, cached: this.cache.size, maxZ, failed: this.fails, loaded: this.okCount, fading, want };
  }

  // ---------------------------------------------------------------- bellek
  drop(k, e) {
    this.cache.delete(k);
    if (e.loading) { e.ctl.abort(); this.loading.delete(e); }
    const m = this.meshes.get(k);
    if (m) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); this.meshes.delete(k); }
    if (e.tex) { e.tex.dispose(); closeBitmap(e.tex); }
    else if (e.ready) { e.ready.dispose(); closeBitmap(e.ready); this.nReady--; }
  }
  evict() {
    if (this.nodes.size > 20000) this.nodes.clear();                                       // gezilen düğümler yeniden hesaplanır (uzun yörünge gezintisinde birikmesin)
    if (this.cache.size <= this.maxTextures) return;
    const old = [...this.cache.entries()].filter(([, e]) => e.last < this.frame - 2 && !e.loading).sort((a, b) => a[1].last - b[1].last);
    while (this.cache.size > this.maxTextures && old.length) this.drop(...old.shift());
  }
  setEnabled(on) {
    this.enabled = on;
    if (on) { this.offAt = 0; return; }
    const now = performance.now();
    if (!this.allHidden) this.gizle();                                                     // kapalıyken her karede yinelenmesin
    if (!this.offAt) this.offAt = now;
    else if (this.cache.size && now - this.offAt > RELEASE_MS) this.bosalt();
  }
  gizle() {
    for (const m of this.meshes.values()) m.visible = false;
    this.visSet = new Set(); this.allHidden = true; this.busy = false;
    this.stats = { ...this.stats, drawn: 0, pending: 0, failed: 0, want: 0 };
  }
  bosalt() {
    for (const [k, e] of [...this.cache]) this.drop(k, e);
    this.queue = []; this.stats.cached = 0;
  }
}
mixin(TileLayer, TileSelect, TileDraw, TileFetch);
