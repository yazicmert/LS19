// Ay iniş yerinin arazisi (scene.js'ten ayrıldı; World'e karıştırılır): yer tutucu ağ, iniş yerine göre yükseklik verisi ve ayrı iş parçacığında
// kurulan yama (terrain.js). Her karedeki yerleşimi ve Ay küresindeki deliği surfaceview.js placeTerrain ayarlar.
import * as THREE from 'three';
import * as E from './engine.js';
import { loadTerrain, terrainBasis, HOLE_R } from './terrain.js';
import { israrla } from './israr.js';
import { SiteImage } from './siteimage.js';
import { VIEW, DEFAULT_SITE } from './moonsite.js';

export class SiteTerrain {
  // iniş arazisi: üretimi Web Worker'da (~0,9 sn, ana iş parçacığını tutmaz). Gelene dek aynı öznitelik/malzeme kümesiyle yer tutucu ağ durur:
  // gölgelendirici derlemesi (precompile) hazır olur, Ay küresinde delik açılmaz (holeCos 2.0); hazır olunca geometri ve ayrıntı dokusu yerine geçer
  buildTerrain0(dem, mcol) {
    this.dem11 = dem; this.terrainSeq = 0; this.terrainJob = 0; this.moonSite = VIEW.site;
    const ph = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); ph.channel = 1; ph.needsUpdate = true;          // yer tutucu normal haritası (aynı uv kanalı: aynı program)
    const mat = new THREE.MeshStandardMaterial({ map: mcol, vertexColors: true, roughness: 1.0, metalness: 0.0, color: new THREE.Color(0.8, 0.8, 0.8),
      normalMap: ph, normalScale: new THREE.Vector2(0.9, 0.9) });
    this.siteImage = new SiteImage(this.moonTiles2, this.moonU, this.lowMem); this.siteImage.bagla(mat);
    const g0 = new THREE.BufferGeometry();
    for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 3]]) g0.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
    const t = this.terrain = new THREE.Mesh(g0, mat);
    t.receiveShadow = true; t.visible = false; t.frustumCulled = false;
    this.terrainSite = this.sitePos(this.moonSite); this.terrainReady = false;
    this.scene.add(t);
    this.buildSiteTerrain();                                                       // hazır olunca placeTerrain görünürlüğü ve deliği ayarlar
  }
  sitePos(site) { return terrainBasis(site.latDeg, site.lonDeg, E.R_M, site.r - E.R_M).sitePos; }
  // Ay iniş yeri değişince (app.js, görev hazır): küredeki delik yönü, arazi yaması ve işaretçi birlikte taşınır. Apollo 11: ölçülmüş LOLA 16 ppd yaması
  // (site_dem.json); öteki yerler: küresel dokudan türetilmiş yama (site_dems.json, yalnız gerekince indirilir). Eski yükleme sıra numarasıyla atılır.
  setMoonSite(site) {
    if (!this.terrain) return Promise.resolve();
    if (!this.moonSite || this.moonSite.id !== site.id) {
      this.moonSite = site; this.terrainJob = 0; this.siteImage.birak();
      if (this.labels.site) this.labels.site.textContent = `${site.name.split(' · ')[0]} iniş yeri`;
      this.moonU.siteDir.value.set(site.me[0], site.me[1], site.me[2]);            // yüzey parçaları da aynı uniform nesnesini paylaşır
      this.terrainReady = false; this.terrain.visible = false; this.holeCos0 = 2.0; this.moonU.holeCos.value = 2.0;
    }
    return this.terrainReady || this.terrainJob ? Promise.resolve() : this.buildSiteTerrain();          // aynı yer: hazırsa ya da kuruluyorsa iş yok; önceki deneme başarısızsa yeniden
  }
  // iniş yerinin yükseklik verisi; dosya inmezse null (sonraki çağrı yeniden indirir)
  async siteDem(id) {
    const al = (f) => fetch((this.base || '') + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
    try {
      if (id === DEFAULT_SITE) return this.dem11 || (this.dem11 = await al('data/site_dem.json'));
      this.demsP ||= al('data/site_dems.json');
      return (await this.demsP).sites[id] || null;
    } catch (e) { if (id !== DEFAULT_SITE) this.demsP = null; return null; }
  }
  // geçerli iniş yerinin arazisini kur; veri inmezse ya da kurulum düşerse artan aralıkla yeniden dener. Eski iş sıra numarasıyla geçersizleşir.
  // terrainJob: o an süren denemenin numarası (bekleme sırasında 0: setMoonSite beklemeden yeniden başlatabilir)
  buildSiteTerrain() {
    const site = this.moonSite, seq = ++this.terrainSeq, eskidi = () => seq !== this.terrainSeq;
    return israrla(async () => {
      if (eskidi()) return true;
      this.terrainJob = seq;
      try {
        const dem = await this.siteDem(site.id); if (eskidi()) return true;
        if (!dem) return false;
        const yama = await loadTerrain(dem, site.latDeg, site.lonDeg, E.R_M, site.r - E.R_M);
        if (eskidi()) { yama.geometry.dispose(); yama.detail.dispose(); return true; }        // bu arada başka iniş yeri seçildi
        this.useTerrain(yama, site);
        return true;
      } finally { if (this.terrainJob === seq) this.terrainJob = 0; }
    }).ilk;
  }
  // hazır yama yer tutucunun (ya da önceki yerin) yerine geçer; küredeki delik açılabilir
  useTerrain({ geometry, detail }, site) {
    const t = this.terrain, old = t.geometry, oldMap = t.material.normalMap;
    t.geometry = geometry; t.material.normalMap = detail; t.frustumCulled = true;
    old.dispose(); if (oldMap) oldMap.dispose();
    this.terrainSite = this.sitePos(site);
    this.holeCos0 = Math.cos(HOLE_R / E.R_M); this.terrainReady = true;
  }
}
