// Kullanıcının uydusunun dönen önizlemesi (yapımcı masası, "Uydum"): kendi küçük çizicisi; en uzun kenar 2 birim. WebGL yoksa kurucu hata verir.
import * as THREE from 'three';
import { KareHizi } from '../karehizi.js';
import { modelBirak } from '../temel3b/index.js';
import { modelBoya, modelOlcekle } from './kullanici.js';

export class Onizleme {
  constructor(cv, model) {
    const ren = this.ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
    scene.add(new THREE.HemisphereLight(0xdfe6f2, 0x1a1c22, 0.9)); const sun = new THREE.DirectionalLight(0xfff4e2, 2.6); sun.position.set(3, 2, 4); scene.add(sun);
    this.model = model; const obj = this.obj = modelOlcekle(model, 2, 1); scene.add(obj);
    cam.position.set(0, 0.9, 4.2); cam.lookAt(0, 0, 0);
    let a = 0.6, once = 0; const hiz = new KareHizi(), oran = Math.min(devicePixelRatio, 2), az = matchMedia('(prefers-reduced-motion: reduce)'); ren.setPixelRatio(oran);
    const ciz = (t = performance.now()) => {
      this.raf = requestAnimationFrame(ciz); if (document.hidden || !hiz.ciz(t, 'sakin')) return;
      const dt = Math.min(0.1, (t - once) / 1000); once = t;
      const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.floor(w * oran) || cv.height !== Math.floor(h * oran)) { ren.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }
      if (!az.matches) a += 0.36 * dt; obj.rotation.y = a; ren.render(scene, cam);
    };
    ciz();
  }
  renk(c) { modelBoya(this.model, c); }
  stop() { cancelAnimationFrame(this.raf); modelBirak(this.obj); this.ren.dispose(); this.ren.forceContextLoss(); }
}
