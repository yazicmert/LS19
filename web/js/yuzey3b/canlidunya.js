// Dünya'nın görev gününe göre görünümü: mevsimsel yüzey rengi (mevsim.js) ve o günün gerçek bulutları (bulutlar.js). İkisi de isteğe bağlı:
// ağ yoksa taban dokular olduğu gibi kalır.
import * as THREE from 'three';

// satır sırasını ters çevirir (RGBA, W × H): WebGL'de satır 0 güney, mozaiklerde kuzeydir
function dikeyCevir(px, W, H) {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) d.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  return d;
}
// tabanın okunduğu geçiş: gündüz dokusu (doğrusal → sRGB) + özyansıma (A)
const tabanMalzemesi = (eu) => new THREE.ShaderMaterial({ uniforms: { dayMap: eu.dayMap, specMap: eu.specMap }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D dayMap, specMap; varying vec2 vUv;
        void main() { vec3 c = clamp(texture2D(dayMap, vUv).rgb, 0.0, 1.0);
          gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), texture2D(specMap, vUv).r); }` });

// setRealClouds ve setSeason'ın dönüşü: bitti mi. false: ağdan gelmedi, çağıran yeniden dener (appmotor.js goruntuGunu); kapalıysa, eskidiyse ya da o günün mozaiği yoksa true
export class CanliDunya {
  // eu: Dünya küresinin gölgelendirici değişkenleri (küre kurulunca verilir); lowMem: telefon
  constructor(renderer) { this.renderer = renderer; this.eu = null; this.lowMem = false; }
  // mevsimsel Dünya (yuzey3b/mevsim.js): görev tarihine göre 4 art arda 8 günlük VIIRS yüzey mozaiği → taban dokuya oran dokusu. Taban, sahnedeki gündüz dokusunun
  // 1280 × 640'a indirgenmiş hâli (mip ortalaması; ayrı indirme yok). Oran iş parçacığında hesaplanır. ?mevsim=0 kapatır; ağ yoksa taban doku olduğu gibi kalır
  async setSeason(ms) {
    if (/[?&]mevsim=0\b/.test(location.search)) return true;
    const n = this.mevsimIstek = (this.mevsimIstek || 0) + 1, M = await import('./mevsim.js');
    const gunler = M.mevsimDonemleri(ms), anahtar = gunler[0];
    if (n !== this.mevsimIstek) return true;
    if (anahtar === this.seasonKey) return true;
    this.seasonKey = anahtar;
    if (this.seasonAbort) this.seasonAbort.abort();
    const ac = this.seasonAbort = new AbortController();
    const oldu = await this.loadSeason(M, gunler, ac.signal).catch(() => false);          // ağ ya da iş parçacığı hatası: taban doku kalır
    if (!oldu && this.seasonKey === anahtar) this.seasonKey = null;            // başarısız dönem "yüklü" sayılmaz: sonraki görev kurulumu yeniden dener
    return oldu;
  }
  // dönemin mozaiklerini indir, oranı hesapla ve uygula → uygulandı mı (bu arada başka dönem istendiyse hayır)
  async loadSeason(M, gunler, signal) {
    const gecerli = () => !signal.aborted && this.seasonKey === gunler[0];
    const kareler = (await Promise.all(gunler.map((g) => M.mevsimKaresi(g, { signal })))).filter(Boolean);
    const taban = gecerli() && kareler.length >= 2 ? this.seasonBase(M.MW, M.MH) : null;
    const r = taban ? await this.seasonRatio(kareler, taban) : null;
    if (!r || !gecerli()) return false;
    this.applySeason(r.data, M.MW, M.MH); this.mevsimAralik = [gunler[3], gunler[0]];
    return true;
  }
  // oran dokusu ayrı iş parçacığında; iş parçacığı sonuç, hata ve ileti hatasında kapatılır
  async seasonRatio(kareler, taban) {
    const w = new Worker(new URL('./mevsimwork.js', import.meta.url), { type: 'module' });
    try {
      return await new Promise((ok, no) => {
        w.onmessage = (e) => ok(e.data);
        w.onerror = w.onmessageerror = () => no(new Error('mevsim'));
        w.postMessage({ kareler, taban }, [taban.buffer, ...kareler.map((k) => k.buffer)]);
      });
    } finally { w.terminate(); }
  }
  applySeason(oran, W, H) {
    const t = new THREE.DataTexture(dikeyCevir(oran, W, H), W, H, THREE.RGBAFormat);            // satır 0 = v 0 = güney (oran kuzeyden başlar)
    t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    const eu = this.eu, old = eu.seasonMap.value;
    eu.seasonMap.value = t; eu.useSeason.value = 1;
    if (old && old.isDataTexture && old.image.width > 1) old.dispose();
  }
  // taban: gündüz dokusu (sRGB) + özyansıma (A), W × H, satır 0 = kuzey. Doku henüz yoksa null
  seasonBase(W, H) {
    const eu = this.eu, day = eu.dayMap.value;
    if (!day || (day.isDataTexture && day.image.width <= 1)) return null;
    const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), sc = new THREE.Scene(), cam = new THREE.Camera();
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), tabanMalzemesi(eu)); q.frustumCulled = false; sc.add(q);
    const R = this.renderer, prev = R.getRenderTarget(), px = new Uint8Array(W * H * 4);
    try {
      R.setRenderTarget(rt); R.render(sc, cam);
      R.readRenderTargetPixels(rt, 0, 0, W, H, px);
    } finally { R.setRenderTarget(prev); rt.dispose(); q.material.dispose(); q.geometry.dispose(); }
    return dikeyCevir(px, W, H);                                           // okunan satır 0 = alt (güney) → kuzeyden başlat
  }

  // görev gününün gerçek bulutları (yuzey3b/bulutlar.js, NASA GIBS VIIRS): ms = kalkış anı (UTC). Aynı gün yeniden indirilmez; inmezse durağan bulut dokusu kalır.
  // Düşük bellekte 2560 × 1280, değilse 5120 × 2560. ?bulut=0 kapatır.
  // sonuç (söz) realP'de: doku yükseltmesi statik bulutu indirip indirmeyeceğine buna bakarak karar verir (upgradeTextures)
  setRealClouds(ms) { const p = this.loadRealClouds(ms); this.realP = p; return p; }
  async loadRealClouds(ms) {
    if (/[?&]bulut=0\b/.test(location.search)) return true;
    const n = this.bulutIstek = (this.bulutIstek || 0) + 1, B = await import('./bulutlar.js'), gun = B.bulutGunu(ms);
    if (n !== this.bulutIstek) return true;                                // modül inerken daha yeni gün istendi (eşzamanlı import'ların sırası belli değil)
    if (gun === this.realGun) return true;
    this.realGun = gun;
    if (this.realAbort) this.realAbort.abort();
    const ac = this.realAbort = new AbortController();
    // sürmekte olan indirme: aynı gün yeniden istenirse beklenecek olan
    const job = this.realBusy = B.bulutMozaigi(gun, this.lowMem ? 2 : 3, { signal: ac.signal });
    let cv = null;
    try { cv = await job; } catch (e) { /* inmedi: aşağıda */ } finally { if (this.realBusy === job) this.realBusy = null; }
    if (ac.signal.aborted || this.realGun !== gun) return true;
    if (cv) { this.applyRealClouds(cv); return true; }
    this.realGun = null;
    if (gun < B.ILK_GUN) { this.eu.useReal.value = 0; this.bulutGun = null; return true; }          // mozaik öncesi tarih (Apollo 11): bugünün bulutları kalmaz
    return false;
  }
  applyRealClouds(cv) {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.onUpdate = () => { t.onUpdate = null; cv.width = cv.height = 0; };        // ekran kartına yüklenince tuvalin belleği (52 MB) bırakılır
    const eu = this.eu, old = eu.realMap.value;
    eu.realMap.value = t; eu.useReal.value = 1;
    this.bulutGun = cv.gun;                                                // çizilen mozaiğin günü (istenen gün yayımlanmadıysa bir öncesi): kaynak düğmesinde yazar
    if (old && old.isCanvasTexture) old.dispose();
  }
}
