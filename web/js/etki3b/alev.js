// motor plümü
// Yanma ekseni −z (yerel, metre): çıkıştan uca s = 0…1; yarıçap hızla açılır (vakum plümü) ve söner. Çıkışa yakın parlak çekirdek, kenarda turuncu→mavi geçişi,
// eksen boyunca akan gürültü, çok hafif şok elmasları ve kameraya çok yaklaşınca solma (kamera plümün içindeyken sert kesit olmasın).
import * as THREE from 'three';
import { GLSL_NOISE } from '../temel3b/index.js';

const VS_PLUME = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying float vS; varying vec3 vN; varying vec3 vPos; varying vec3 vLoc;
void main() {
  vS = uv.y; vLoc = position; vec4 wp = modelMatrix * vec4(position, 1.0); vPos = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
const FS_PLUME = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float throttle, gain, time, diamonds, seed, kS, yer;
uniform vec3 hot, cool;
varying float vS; varying vec3 vN; varying vec3 vPos; varying vec3 vLoc;
${GLSL_NOISE}
void main() {
  #include <logdepthbuf_fragment>
  vec3 V = normalize(-vPos), N = normalize(vN);
  float ndv = abs(dot(N, V)), s = vS;
  float along = exp(-kS * s);                                         // eksen boyunca üstel sönme
  float rad = pow(ndv, 1.5);                                          // kenara doğru solma (hacim izlenimi)
  float n = fbm(vec3(vLoc.xy * 0.8, vLoc.z * 0.28 + time * 7.0 + seed));
  float a = along * rad * (0.55 + 0.9 * n);
  a *= smoothstep(0.0, 0.03, s) * (1.0 - smoothstep(0.62, 1.0, s));  // çıkışta sert disk yok, uç yumuşak biter
  a += pow(max(0.0, sin(s * 30.0 + 0.6)), 8.0) * pow(ndv, 5.0) * along * diamonds;     // zayıf şok elmasları
  a *= 1.0 - smoothstep(0.8 * yer, yer, s);                           // kalkış: alev zeminin altına geçmez (yer: zeminin alev boyundaki yeri)
  a *= smoothstep(1.5, 12.0, length(vPos) * 1000.0);                  // kameraya <12 m: solar
  vec3 c = mix(cool, hot, smoothstep(0.04, 0.6, along * rad));        // sıcak çekirdek → soğuk kenar
  gl_FragColor = vec4(c * a * gain * throttle, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
let _plumeClock = 0;
export const plumeTick = (dt) => { _plumeClock += dt; };
// r0: çan çıkış yarıçapı (m), len: tam gazdaki uzunluk (m); hot/cool: çekirdek/kenar rengi (HDR); gain: parlaklık çarpanı; widen: açılma
export function plumeGeometry(r0, len, widen = 2.4) {
  const nS = 36, nA = 32, pos = new Float32Array((nS + 1) * (nA + 1) * 3), uv = new Float32Array((nS + 1) * (nA + 1) * 2), nor = new Float32Array((nS + 1) * (nA + 1) * 3), idx = [];
  const rad = (s) => r0 * (1 + widen * Math.sqrt(s)) * (1 - 0.55 * s * s);
  let i = 0;
  for (let j = 0; j <= nS; j++) {
    const s = j / nS, z = -s * len, r = rad(s), dr = (rad(Math.min(1, s + 1e-3)) - rad(Math.max(0, s - 1e-3))) / (2e-3 * len);       // dr/d(uzunluk)
    for (let k = 0; k <= nA; k++) {
      const a = k / nA * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), nl = Math.hypot(1, dr);                  // yüzey normali: (ca, sa, dr/dz) normalleştirilmiş; z azaldıkça s artar
      pos.set([r * ca, r * sa, z], i * 3); nor.set([ca / nl, sa / nl, dr / nl], i * 3); uv.set([k / nA, s], i * 2); i++;
    }
  }
  for (let j = 0; j < nS; j++) for (let k = 0; k < nA; k++) { const a = j * (nA + 1) + k, b = a + 1, c = a + nA + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
function plumeMaterial(hot, cool, gain = 1.0, opts = {}) {
  const mat = new THREE.ShaderMaterial({ vertexShader: VS_PLUME, fragmentShader: FS_PLUME, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { throttle: { value: 0 }, gain: { value: gain }, time: { value: 0 }, diamonds: { value: opts.diamonds ?? 0.25 }, seed: { value: Math.random() * 50 }, kS: { value: opts.kS ?? 2.0 }, yer: { value: 1e3 }, hot: { value: hot }, cool: { value: cool } } });
  return mat;
}
export function makePlume(r0, len, hot, cool, gain = 1.0, opts = {}, geometry = null) {
  const mat = plumeMaterial(hot, cool, gain, opts), m = new THREE.Mesh(geometry || plumeGeometry(r0, len, opts.widen ?? 2.4), mat); m.frustumCulled = false;
  m.userData.len = len;
  m.onBeforeRender = () => { mat.uniforms.time.value = _plumeClock; };
  return m;
}
// plümü gaza göre ölçekle (uzunluk ve yarıçap) ve ışımasını ayarla
export function setPlume(m, thr) {
  const u = m.material.uniforms; u.throttle.value = thr;
  m.visible = thr > 0.004;
  const l = 0.35 + 0.65 * Math.min(1, thr); m.scale.set(0.55 + 0.45 * Math.min(1, thr), 0.55 + 0.45 * Math.min(1, thr), l);
}

// yumuşak ışıma sprite'ı (HDR): motor çıkışı, ayrılma parlaması
let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace; return _glowTex;
}
// dünya uzayında boyutlu (sizeAttenuation) parlama; renk HDR (>1) olabilir
export function makeGlow(color, sizeM) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  s.scale.set(sizeM, sizeM, 1); s.frustumCulled = false; return s;
}

// motor alevi: çan çıkışına (ex: { exitZ, exitR }, m) yerleşen plüm ve bloom'u besleyen ışıma sprite'ı. alevAyarla ikisini birlikte yakar (v: 0–1 gaz)
export function motorAlevi(parent, ex, len, hot, cool, gain, opts, glowC, glowK) {
  const f = makePlume(ex.exitR, len, hot, cool, gain, opts);
  f.position.set(0, 0, ex.exitZ); parent.add(f);
  const g = makeGlow(new THREE.Color(1, 1, 1), ex.exitR * glowK);
  g.position.set(0, 0, -0.15); g.userData.col = glowC; f.add(g); f.userData.glow = g;
  return f;
}
export function alevAyarla(f, v) {
  setPlume(f, v);
  const g = f.userData.glow, c = g.userData.col;
  g.visible = v > 0.004; g.material.color.setRGB(c.r * v, c.g * v, c.b * v);
}
