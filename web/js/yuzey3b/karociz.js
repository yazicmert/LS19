// Seçilen yüzey parçalarının çizime açılması (yuzey3b/karo.js'ten ayrıldı; TileLayer'a karıştırılır): hazır dokuların GPU'ya yüklenmesi, kaba görüntüden
// yumuşak geçiş ve görünürlük.
import * as THREE from 'three';
import { parentXf } from './karoag.js';

export const FADE_MS = 450;
const MAX_PROMOTE = 4;
const smooth = (x) => { const s = Math.min(1, Math.max(0, x)); return s * s * (3 - 2 * s); };
const kardes = (a, b) => a.z === b.z && a.x >> 1 === b.x >> 1 && a.y >> 1 === b.y >> 1;

export class TileDraw {
  // bekleyen hazır doku varsa bu karede aç; dt: önceki kareden beri geçen süre (ms)
  dokulariAc(leaves, dt, now) {
    if (this.nReady <= 0) return;
    const W = this.wantSet || (this.wantSet = new Set());                                 // istenen yapraklar: açılınca bu karede kendileri çizilir
    W.clear(); for (const n of leaves) W.add(n.key);
    // yavaş karede daha çok (kare başına sabit sınır yavaş cihazda beklemeye yol açmasın)
    if (this.promote(Math.min(24, Math.max(MAX_PROMOTE, Math.round(dt / 6))))) this.lastPromote = now;
  }
  // hazır dokulardan kare başına en çok MAX_PROMOTE tanesini (en yakınlar önce) çizime aç: GPU yüklemesi takılma yapmasın.
  // Kardeşler (aynı ata) birlikte açılır: dörtlünün biri net, biri bulanık yamalı görüntü kalmasın (sınır en çok 3 aşılır). Dönen: açılan sayısı.
  promote(max = MAX_PROMOTE) {
    const list = [];
    for (const e of this.cache.values()) if (e.ready && !e.tex) list.push(e);
    list.sort((a, b) => (a.prio || 0) - (b.prio || 0));
    let k = 0;
    for (const e of list) {
      if (k >= max) break;
      if (e.tex) continue;
      this.dokuAc(e); k++;
      if (e.n.z <= this.minZ) continue;
      for (const s of list) if (!s.tex && kardes(s.n, e.n) && k < max + 3) { this.dokuAc(s); k++; }
    }
    return k;
  }
  // bu karede çizilecek parçanın dokusu açılırken hemen yüklenir: çizim sırasında tembel yüklenseydi her biri o karenin önceki çizimlerini bekleyerek
  // arka arkaya dizilirdi (yazılım çiziminde kare başına saniyeler, docs/performans.md §16). Öne bakan / ata parçalar çizilirlerse tembel yüklenir (bellek).
  dokuAc(e) {
    const R = this.renderer, D = this.wantSet;
    e.tex = e.ready; this.nReady--;
    if (R && D && D.has(e.n.key)) R.initTexture(e.tex);
  }

  meshKur(n, e) {
    const m = new THREE.Mesh(this.geometry(n), this.material(e.tex, n));
    m.frustumCulled = false; m.renderOrder = 1; this.group.add(m); this.meshes.set(n.key, m);
    const u = m.material.uniforms;                                                         // parçaya özgü geçiş değişkenleri (taban malzemeyle paylaşılmaz)
    u.tileFade = { value: 1 }; u.pHas = { value: 0 }; u.parentMap = { value: e.tex }; u.pXf = { value: new THREE.Vector4(1, 1, 0, 0) };
    return m;
  }
  // ilk görünüş: o ana dek yerinde çizilen kaba görüntüden geçiş
  gecisBasla(n, e, m, now) {
    const p = this.hazirAta(this.up(n)), u = m.material.uniforms;
    e.fade0 = now; e.par = p ? this.cache.get(p.key) : null;
    u.pHas.value = p ? 1 : 0;
    if (p) { u.parentMap.value = e.par.tex; u.pXf.value.fromArray(parentXf(n, p)); }
  }
  // geçişin bu karedeki adımı; sürüyorsa true
  gecisSur(e, m, now) {
    const f = smooth((now - e.fade0) / FADE_MS), u = m.material.uniforms;
    const ataDuruyor = !e.par || this.cache.get(e.par.n.key) === e.par;
    if (f >= 1 || !ataDuruyor) { this.gecisBitir(e, m); return false; }
    u.tileFade.value = f;
    if (e.par) e.par.last = this.frame;                                                    // ata geçiş bitene dek bellekte kalsın
    const tr = !!this.blend || (!!this.overlay && !e.par);
    if (m.material.transparent !== tr) { m.material.transparent = tr; m.renderOrder = tr ? -1 : 1; }        // saydamken atmosfer kabuğundan (0) önce çizilir: pusu silmesin
    return true;
  }
  gecisBitir(e, m) {
    const u = m.material.uniforms;
    u.tileFade.value = 1; u.pHas.value = 0; u.parentMap.value = e.tex;
    if (m.material.transparent && !this.blend) { m.material.transparent = false; m.renderOrder = 1; }
    e.par = null; e.fade0 = -1e9;
  }
  // çizilecek parçaları göster, ötekileri gizle: yalnız değişenlere yazılır (yüzlerce mesh üzerinde her karede döngü yok). Dönen: geçişi süren parça sayısı
  goster(draw, now) {
    const vis = this.visSet || (this.visSet = new Set()), next = new Set();
    let fading = 0;
    for (const n of draw.values()) {
      const e = this.cache.get(n.key), m = this.meshes.get(n.key) || this.meshKur(n, e);
      e.last = this.frame; e.t = now;
      if (e.fade0 === undefined) this.gecisBasla(n, e, m, now);
      if (e.fade0 > -1e9 && this.gecisSur(e, m, now)) fading++;
      if (!vis.has(n.key)) m.visible = true;
      next.add(n.key);
    }
    for (const k of vis) {
      const m = next.has(k) ? null : this.meshes.get(k);
      if (m) m.visible = false;
    }
    this.visSet = next;
    return fading;
  }
}
