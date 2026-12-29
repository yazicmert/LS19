// parçacıklar: Ay tozu (iniş motoru) ve ayrılma pufları
// Tek bir THREE.Points; konumlar bir grubun yerel çerçevesinde METRE (grup ölçeği 1e-3): toz için iniş yerine bağlı yerel çerçeve (Ay'la döner, yalnız dışa püskürme hızı + Ay çekimi),
// puflar için aracı izleyen eylemsiz çerçeve. Parçacık başına boyut (m), ömür, başlangıç opaklığı; CPU'da balistik güncelleme (vakumda sürtünme yok).
import * as THREE from 'three';

const KM = 0.001;
const VS_PART = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aSize; attribute float aAlpha;
uniform float scalePx, maxPx;
varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(1e-7, -mv.z);
  float px = aSize * 0.001 / d * scalePx;
  gl_PointSize = clamp(px, 0.0, maxPx);
  vA = px < 0.8 ? 0.0 : aAlpha;
  #include <logdepthbuf_vertex>
}`;
const FS_PART = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor; uniform float uLit;
varying float vA;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = 1.0 - smoothstep(0.0, 1.0, r); a *= a * vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * uLit, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Particles {
  constructor(max, { additive = false, color = [1, 1, 1] } = {}) {
    this.max = max; this.n = 0; this.grow = additive ? 0.35 : 0.12;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.age = new Float32Array(max); this.life = new Float32Array(max); this.a0 = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS_PART, fragmentShader: FS_PART, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { scalePx: { value: 800 }, maxPx: { value: 192 }, uColor: { value: new THREE.Color(...color) }, uLit: { value: 1 } } });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    this.group = new THREE.Group(); this.group.scale.setScalar(KM); this.group.add(this.points);
  }
  // p, v: metre, m/s (yerel çerçeve)
  spawn(px, py, pz, vx, vy, vz, size, life, alpha) {
    if (this.n >= this.max) return;
    const i = this.n++, a = i * 3;
    this.pos[a] = px; this.pos[a + 1] = py; this.pos[a + 2] = pz; this.vel[a] = vx; this.vel[a + 1] = vy; this.vel[a + 2] = vz;
    this.size[i] = size; this.life[i] = life; this.age[i] = 0; this.a0[i] = alpha; this.alpha[i] = 0;
  }
  // g: yerel çerçevede yerçekimi ivmesi [gx, gy, gz]; killZ: bu yerel z'nin altına inen parçacık ölür (toz yere düşünce); null = yok
  update(dt, g = [0, 0, 0], killZ = null) {
    let n = this.n;
    for (let i = 0; i < n;) {
      const a = i * 3; let age = this.age[i] += dt;
      const life = this.life[i];
      this.vel[a] += g[0] * dt; this.vel[a + 1] += g[1] * dt; this.vel[a + 2] += g[2] * dt;
      this.pos[a] += this.vel[a] * dt; this.pos[a + 1] += this.vel[a + 1] * dt; this.pos[a + 2] += this.vel[a + 2] * dt;
      if (age >= life || (killZ !== null && this.pos[a + 2] < killZ)) {                    // sondaki parçacığı bu yuvaya taşı
        n--; if (i !== n) { const b = n * 3; this.pos[a] = this.pos[b]; this.pos[a + 1] = this.pos[b + 1]; this.pos[a + 2] = this.pos[b + 2]; this.vel[a] = this.vel[b]; this.vel[a + 1] = this.vel[b + 1]; this.vel[a + 2] = this.vel[b + 2];
          this.size[i] = this.size[n]; this.life[i] = this.life[n]; this.age[i] = this.age[n]; this.a0[i] = this.a0[n]; this.alpha[i] = this.alpha[n]; }
        continue;
      }
      const k = age / life; this.alpha[i] = this.a0[i] * Math.min(1, age / 0.12) * (1 - k) * (1 - k);          // hızlı doğuş, yavaş sönme
      this.size[i] *= 1 + dt * this.grow;                                                      // hafif genleşme
      i++;
    }
    this.n = n;
    const geo = this.points.geometry; geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = geo.attributes.aSize.needsUpdate = geo.attributes.aAlpha.needsUpdate = true;
    this.group.visible = n > 0;
  }
  setView(heightPx, fovDeg, oran = 1) { this.mat.uniforms.scalePx.value = (heightPx / 2) / Math.tan(fovDeg * Math.PI / 360); this.mat.uniforms.maxPx.value = 192 * oran; }
}
