// uzay ortamı: gezegen/Ay ışıması (earthshine/moonshine) için ön filtrelenmiş küp harita
// Ortam haritası yalnız bir "ışık lekesi" taşır (+z ekseni): sahne her karede haritayı o cisme doğru döndürür ve şiddetini
// cismin görünür açısal alanı ve Güneş'in aydınlattığı kesiriyle ölçekler (scenelight.js: updateEnv). Güneş doğrudan ışıktır (DirectionalLight), haritada yoktur.
import * as THREE from 'three';

const VS_ENV = /* glsl */`varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS_ENV = /* glsl */`
uniform vec3 col, base; uniform float cosA, cosB; varying vec3 vDir;
void main() {
  float c = vDir.z;                                          // leke ekseni +z
  float k = smoothstep(cosA, cosB, c);                       // kenarı yumuşak kapak
  float limb = 0.7 + 0.3 * smoothstep(cosA, 1.0, c);         // merkeze doğru hafif parlama (gerçek diskte kenar kararması az)
  gl_FragColor = vec4(base + col * k * limb, 1.0);
}`;
export const ENV_HALF_DEG = 70;                              // haritadaki leke yarı açısı: şiddet ölçeklemesi buna göre (sin² oranı)
export function makeSpaceEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), out = {};
  const half = ENV_HALF_DEG * Math.PI / 180, soft = 14 * Math.PI / 180;
  for (const [name, col, base] of [['earth', [0.62, 0.78, 1.0], [0.0015, 0.002, 0.003]], ['moon', [1.0, 0.96, 0.9], [0.001, 0.001, 0.0012]]]) {
    const s = new THREE.Scene();
    const m = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ vertexShader: VS_ENV, fragmentShader: FS_ENV, side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { col: { value: new THREE.Vector3(...col) }, base: { value: new THREE.Vector3(...base) }, cosA: { value: Math.cos(half + soft) }, cosB: { value: Math.cos(half - soft) } } }));
    m.frustumCulled = false; s.add(m);
    out[name] = pm.fromScene(s, 0.02).texture;
    m.geometry.dispose(); m.material.dispose();
  }
  pm.dispose();
  return out;
}
