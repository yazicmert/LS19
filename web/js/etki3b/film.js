// LS19 sinematik son işlem hattı (yalnız sinematik kipte kurulur ve çalışır): HDR sahne (MSAA) → bloom → anamorfik çizgi parlama → Güneş mercek parlaması → ton eşleme (OutputPass) → film (vinyet, tane, renk, kromatik sapma).
// three r170 eklentileri (lib/addons/postprocessing) ilk kullanımda içe aktarılır: normal görünümün yüklenmesini yavaşlatmaz.
// Kare süresine göre kalite düşer (yüksek → orta → düşük): MSAA/çizgi parlama kapanır, piksel oranı iner, sonunda son işlem tamamen bırakılır.
import * as THREE from 'three';

const FILM = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, aspect: { value: 1 }, vignette: { value: 0.5 }, grain: { value: 0.045 }, chroma: { value: 0.0016 }, contrast: { value: 0.22 }, fade: { value: 0 },
    sat: { value: 1 }, tint: { value: new THREE.Vector3(1, 1, 1) }, sepia: { value: 0 }, split: { value: 0.6 } },        // renk düzeni (Yapımcı masası, producer.js GRADE)
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 res; uniform float time, aspect, vignette, grain, chroma, contrast, fade, sat, sepia, split; uniform vec3 tint; varying vec2 vUv;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main() {
      vec2 c = vUv - 0.5, ca = c * vec2(aspect, 1.0); float r2 = dot(ca, ca);
      vec2 off = c * chroma * (0.35 + 2.2 * r2);                                    // kromatik sapma: kenara doğru artar
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * col), contrast);                      // hafif S eğrisi (gösterim uzayında)
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(vec3(1.0), vec3(1.035, 1.0, 0.95), smoothstep(0.45, 1.0, l) * split); // sıcak parlak alanlar
      col *= mix(vec3(1.0), vec3(0.93, 0.985, 1.07), (1.0 - smoothstep(0.0, 0.4, l)) * split);   // soğuk gölgeler
      col = max(mix(vec3(l), col, sat), 0.0) * tint;                                // doygunluk (0: siyah-beyaz) ve renk süzgeci
      col = mix(col, l * vec3(1.07, 0.95, 0.76), sepia);                           // sepya
      float kose = 4.0 * r2 / (1.0 + aspect * aspect); col *= 1.0 - vignette * kose * kose;   // vinyet: köşede (1) tam; kadraj içinde doyarsa gökte düz gri bant ve halka kalır
      col += (h21(vUv * res + fract(time * 7.13) * 97.0) - 0.5) * grain * (0.4 + 0.6 * (1.0 - l));     // film tanesi: karanlıkta belirgin
      gl_FragColor = vec4(col * (1.0 - fade), 1.0);
    }`,
};

// Güneş mercek parlaması (HDR, ton eşlemeden önce): Güneş'ten ekran merkezinden geçen doğru boyunca yansıma "hayaletleri" (yumuşak, kenarı parlak diskler; renkli
// kaplama yansımaları), merkez çevresinde kromatik bir hâle yayı (yalnız Güneş tarafında) ve Güneş'in çevresinde ışınsal dikenler (diyafram kanatları, 6 kollu).
// vis: Güneş diskinin görünen payı × kadrajda olma (scene.js; Dünya/Ay örtünce söner). Güneş kadraj dışına çıkınca yavaşça söner (yansıma ışığı hâlâ girer)
export const FLARE = {
  uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector2(0.5, 0.5) }, vis: { value: 0 }, aspect: { value: 1 }, gain: { value: 1 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 sun; uniform float vis, aspect, gain; varying vec2 vUv;
    vec3 ghost(vec2 p, vec2 g, float r, vec3 c) { float d = length((p - g) * vec2(aspect, 1.0)); return c * smoothstep(r, r * 0.8, d) * (0.55 + 0.45 * smoothstep(r * 0.3, r * 0.95, d)); }
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (vis > 0.001) {
        vec2 ax = vec2(0.5) - sun, p = vUv; vec3 f = vec3(0.0);
        f += ghost(p, sun + ax * 0.55, 0.030, vec3(0.30, 0.55, 1.00) * 0.060);
        f += ghost(p, sun + ax * 0.80, 0.060, vec3(0.45, 1.00, 0.55) * 0.030);
        f += ghost(p, sun + ax * 1.15, 0.020, vec3(1.00, 0.65, 0.30) * 0.090);
        f += ghost(p, sun + ax * 1.45, 0.110, vec3(0.60, 0.45, 1.00) * 0.022);
        f += ghost(p, sun + ax * 1.80, 0.045, vec3(1.00, 0.50, 0.70) * 0.045);
        f += ghost(p, sun + ax * 2.10, 0.150, vec3(0.40, 0.80, 1.00) * 0.016);
        vec2 q = (p - 0.5) * vec2(aspect, 1.0), sq = (sun - 0.5) * vec2(aspect, 1.0); float rq = length(q);      // hâle: merkezde 0,42 yarıçaplı ince renkli halka, Güneş yarısında
        float arc = pow(max(dot(q / max(rq, 1e-4), sq / max(length(sq), 1e-4)), 0.0), 3.0) * smoothstep(0.02, 0.15, length(sq));
        f += vec3(smoothstep(0.018, 0.0, abs(rq - 0.43)), smoothstep(0.018, 0.0, abs(rq - 0.42)), smoothstep(0.018, 0.0, abs(rq - 0.41))) * arc * 0.018;
        vec2 ds = (p - sun) * vec2(aspect, 1.0); float dl = length(ds), th = atan(ds.y, ds.x);              // dikenler: 6 kol, uzaklıkla sönen
        f += vec3(1.0, 0.95, 0.88) * pow(abs(cos(th * 3.0)), 120.0) * 0.3 * exp(-dl * 16.0) * step(0.004, dl);
        col += f * vis * gain;
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// Kalite kademeleri (yüksekten düşüğe): 'ultra' (4K iç çözünürlük) → 'high' → 'medium' → 'low' (son işlem yok)
export const LEVELS = ['ultra', 'high', 'medium', 'low'];
export const UHD = [3840, 2160];
// kademenin piksel oranı: ultra'da çizim tamponu 4K UHD'ye (3840 × 2160) sığan en büyük boyuta çıkar — pencere 4K'dan küçükse üst örnekleme (süper örnekleme),
// 4K ekranda birebir; oran en az öbür kademelerinki kadar, en çok 4 ve doku sınırı kadar. high/medium: min(cihaz oranı, 1,5). low: cihaz oranı.
export function targetPixelRatio(level, cssW, cssH, dpr = 1, maxTex = 16384) {
  const base = Math.min(dpr || 1, 1.5);
  if (level === 'low') return dpr || 1;
  if (level !== 'ultra' || !(cssW > 0 && cssH > 0)) return base;
  return Math.max(base, Math.min(UHD[0] / cssW, UHD[1] / cssH, 4, maxTex / cssW, maxTex / cssH));
}
// 4K ile başlanır mı: dokunmatik (telefon/tablet) ve az bellekli cihazlarda hayır (kare süresi ölçümü zaten düşürür, ama açılışta takılma olmasın)
export function wantsUltra({ touch = false, memGB = 8, maxTex = 16384 } = {}) { return !touch && memGB >= 8 && maxTex >= 8192; }

export class Post {
  static async create(renderer, scene, camera, opts = {}) {
    const [EC, SP, UB, OP, PS, CS] = await Promise.all([import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/ShaderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js'), import('three/addons/postprocessing/Pass.js'), import('three/addons/shaders/CopyShader.js')]);
    return new Post({ EffectComposer: EC.EffectComposer, ShaderPass: SP.ShaderPass, UnrealBloomPass: UB.UnrealBloomPass, OutputPass: OP.OutputPass, Pass: PS.Pass, FullScreenQuad: PS.FullScreenQuad, CopyShader: CS.CopyShader }, renderer, scene, camera, opts);
  }

  constructor(M, renderer, scene, camera, opts) {
    this.M = M; this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.level = opts.level || 'high'; this.prMax = opts.pixelRatio || Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = 1; this.h = 1; this.t = 0; this.ema = 16; this.slow = 0; this.fast = 0; this.onLevel = opts.onLevel || null; this.applyPr = opts.applyPixelRatio || null;
    if (this.applyPr) this.applyPr(this.level);
    this.build();
  }

  build() {
    const M = this.M, r = this.renderer, size = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio();
    const W = Math.max(2, Math.round(size.x * pr)), H = Math.max(2, Math.round(size.y * pr));
    this.dispose(true);
    const composer = this.composer = new M.EffectComposer(r, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }));
    composer.setPixelRatio(1); composer.setSize(W, H);
    // sahne: MSAA'lı ayrı HDR hedef (ortadaki hedefler MSAA'sız: bellek ve süre); sonuç kompozitörün okuma hedefine kopyalanır
    const self = this, ultra = this.level === 'ultra', high = this.level === 'high' || ultra;
    class ScenePass extends M.Pass {
      constructor() { super(); this.needsSwap = true; this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: high ? (ultra ? 2 : 4) : 0 }); this.quad = new M.FullScreenQuad(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(M.CopyShader.uniforms), vertexShader: M.CopyShader.vertexShader, fragmentShader: M.CopyShader.fragmentShader, depthTest: false, depthWrite: false })); }
      setSize(w, h) { this.rt.setSize(w, h); }
      render(renderer, writeBuffer) {
        renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(self.scene, self.camera);
        this.quad.material.uniforms.tDiffuse.value = this.rt.texture; renderer.setRenderTarget(writeBuffer); this.quad.render(renderer);
      }
      dispose() { this.rt.dispose(); this.quad.dispose(); }
    }
    this.scenePass = new ScenePass(); composer.addPass(this.scenePass);
    this.bloom = new M.UnrealBloomPass(new THREE.Vector2(W, H), 0.6, 0.7, 2.0); composer.addPass(this.bloom);
    if (high) {                                                      // anamorfik çizgi parlama: yatay çok geniş, dikey dar; yalnız çok parlak noktalar (Güneş, plüm çekirdeği, ışıltı)
      const sb = new M.UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.92, 4.5);
      const stretch = (rx, ry) => { for (let i = 0; i < sb.nMips; i++) { const v = sb.separableBlurMaterials[i].uniforms.invSize.value; v.set(v.x * 3.4, v.y * 0.4); } };
      stretch(); const ss = sb.setSize.bind(sb); sb.setSize = (w, h) => { ss(w, h); stretch(); };
      composer.addPass(sb);
    }
    this.flare = new M.ShaderPass(FLARE); this.flare.uniforms.aspect.value = W / H; composer.addPass(this.flare);
    composer.addPass(new M.OutputPass());
    this.film = new M.ShaderPass(FILM); composer.addPass(this.film);
    this.applyLook();
    this.film.uniforms.res.value.set(W, H); this.film.uniforms.aspect.value = W / H;
    this.w = W; this.h = H;
  }

  // film dokusu ve renk düzeni (Yapımcı masası, producer.js filmLook): { vignette, grain, chroma, sat, tint, sepia, split, contrast }; null: özgün değerler.
  // Kademe değişince (build) yeniden uygulanır
  setLook(look) { this.look = look || null; this.applyLook(); }
  applyLook() {
    if (!this.film) return; const u = this.film.uniforms, L = this.look || {}, F = FILM.uniforms;
    for (const k of ['vignette', 'grain', 'chroma', 'sat', 'sepia', 'split', 'contrast']) u[k].value = L[k] ?? F[k].value;
    const t = L.tint || [1, 1, 1]; u.tint.value.set(t[0], t[1], t[2]);
  }

  dispose(keepRenderer) {
    if (!this.composer) return;
    for (const p of this.composer.passes) if (p.dispose) p.dispose();
    this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.composer = null;
  }

  // dış boyut (CSS piksel); piksel oranı renderer'da
  setSize(w, h) {
    const pr = this.renderer.getPixelRatio(), W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr));
    if (W === this.w && H === this.h) return;
    this.composer.setSize(W, H); this.film.uniforms.res.value.set(W, H); this.film.uniforms.aspect.value = W / H; this.flare.uniforms.aspect.value = W / H; this.w = W; this.h = H;
  }

  // kalite: 'ultra' (4K iç çözünürlük, 2× MSAA + çizgi parlama) | 'high' (4× MSAA + çizgi parlama) | 'medium' (MSAA yok, çizgi parlama yok) | 'low' (son işlem yok: çağıran düz çizim yapar)
  setLevel(level) {
    if (level === this.level) return;
    this.level = level;
    if (this.applyPr) this.applyPr(level);                              // piksel oranı hedefler kurulmadan önce
    if (level !== 'low') { const sz = this.renderer.getSize(new THREE.Vector2()); this.build(); this.setSize(sz.x, sz.y); }
    if (this.onLevel) this.onLevel(level);
  }
  get active() { return this.level !== 'low'; }
  // Güneş mercek parlaması: ekran konumu (uv, 0…1) ve görünürlük (scene.js her kare)
  setFlare(x, y, vis) { if (!this.flare) return; const u = this.flare.uniforms; u.sun.value.set(x, y); u.vis.value = vis; }

  // ölçüm: kare süresi üssel ortalaması; 2 sn boyunca 30 fps altında kalırsa bir kademe düşer
  render(dt, raw = dt) {
    if (!this.active) return;
    this.t += dt; this.film.uniforms.time.value = this.t;
    this.composer.render(dt);
    const ms = Math.max(1, Math.min(2000, raw * 1000)); this.ema += (ms - this.ema) * 0.1;                 // gerçek kare süresi (kısıtlanmamış)
    const olc = Math.min(raw, 0.25);                                                       // tek uzun kare (gizli sekme, yükleme) kademe düşürmez
    if (this.ema > 34 && !this.locked) this.slow += olc; else this.slow = Math.max(0, this.slow - olc * 0.5);
    if (this.slow > 2.5) { this.slow = 0; this.ema = 16; this.setLevel(LEVELS[Math.min(LEVELS.length - 1, LEVELS.indexOf(this.level) + 1)]); }
  }
}
