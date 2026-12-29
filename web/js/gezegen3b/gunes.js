// Güneş: gerçek yerinde, gerçek yarıçapta tek dikdörtgen. Küre her pikselde ışın–küre kesişimiyle bulunur: kenarı her uzaklıkta düzgündür,
// ağ, doku ve ayrıntı düzeyi yoktur. Disk ile çevresindeki ışıma aynı çizimdedir; disk birkaç piksele inince ışıma onu kendiliğinden örter (geçişte sıçrama olmaz).
// Yüzeydeki taneler (granül) gürültüyle üretilir: gözlem görüntüsü değildir, leke ya da patlama gösterilmez. Dönüş IAU'nun Carrington dönmesidir (veri.js).
import * as THREE from 'three';
import { GLSL_NOISE } from '../temel3b/index.js';
import { PLANETS, PLANET_VIS, planetQuaternion } from './veri.js';

const R = PLANETS[0].R, KARSI = new THREE.Vector3(0, 0, -1);
const gecis = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// Görünüş ölçüleri. d: Güneş'e uzaklık (km), fov: dikey görüş açısı (derece), h: görüntünün yüksekliği (piksel), film: sinematik kip (ışıma küçük, bloom büyütür).
// Dönen açılar tanjanttır: kenar (disk), isima (ışımanın diskten dışarı genişliği), piksel; r: diskin yarıçapı (piksel); yakin: 0 parlak nokta … 1 yüzeyi seçilen disk
export function gunesOlcu(d, fov, h, film = false) {
  const yarim = Math.tan(fov * Math.PI / 360), piksel = 2 * yarim / h, kenar = R / Math.sqrt(Math.max(d * d - R * R, 1));
  const r = kenar / piksel, mercek = Math.min(1, yarim / Math.tan(25 * Math.PI / 180));                      // yakınlaştıran mercekte ışıma ekranda aynı boyda kalır
  return { kenar, isima: (film ? 0.005 : 0.045) * mercek + 0.9 * kenar, piksel, r, yakin: gecis(6, 60, r) };
}

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float kenar, isima; varying vec2 vQ;
void main() {
  vQ = position.xy * (kenar + isima);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;

const FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float kenar, isima, piksel, yakin, guc, parlak; uniform mat3 govde; varying vec2 vQ;
${GLSL_NOISE}
// taneler: parlak hücreler (her biri biraz ayrı parlaklıkta), aralarında koyu çizgi (en yakın iki çekirdeğin uzaklık farkı); ortalaması 0'a yakın
float tane(vec3 p) {
  p += 0.7 * vnoise(p * 1.7); vec3 i = floor(p - 0.5); float a = 9.0, b = 9.0, isik = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 c = i + vec3(k & 1, (k >> 1) & 1, k >> 2);
    float s = hash(c), u = length(c + 0.15 + 0.7 * fract(s * vec3(1.0, 37.7, 173.3)) - p);
    if (u < a) { b = a; a = u; isik = s; } else b = min(b, u);
  }
  return smoothstep(-0.1, 0.65, b - a) * (0.8 + 0.6 * isik) - 0.6;
}
void main() {
  #include <logdepthbuf_fragment>
  float t = length(vQ), disk = clamp(0.5 + (kenar - t) / piksel, 0.0, 1.0);
  vec3 renk = vec3(1.0);
  if (yakin > 0.0 && disk > 0.0) {
    // ışının küreye değdiği yerin normali (z göze doğru); h: ışının merkeze en kısa uzaklığı / R, mu: normal ile bakış arasındaki açının kosinüsü
    float k = 1.0 / sqrt(1.0 + t * t), h = min(1.0, t * k * sqrt(1.0 + kenar * kenar) / kenar), mu = sqrt(1.0 - h * h);
    vec3 n = govde * vec3(vQ / max(t, 1e-9) * (h * k - mu * t * k), h * t * k + mu * k);
    // yüzey: geniş dalgalanma, orta boy ve gerçek boyda (~1.500 km) taneler. px: bir pikselin yüzeydeki boyu / R; pikselden küçük taneler çizilmez (titreme olmaz)
    float px = length(fwidth(n)), g = smoothstep(0.7, 0.3, px * 460.0), o = smoothstep(0.7, 0.3, px * 90.0);
    float y = 0.12 * (fbm(n * 7.0) - 0.47) + 0.28 * (fbm(n * 60.0) - 0.47);
    if (o > 0.0) y += 0.07 * o * tane(n * 90.0);
    if (g > 0.0) y += 0.26 * g * tane(n * 460.0);
    // kenar kararması mu^α, α = 0,292/λ − 0,023 (Hestroffer ve Magnan 1998; 0,62 · 0,55 · 0,45 µm): mavi daha çok kararır, kenar kızarır; koyu yerler de daha
    // soğuk olduğundan kızıldır. Renk, süzgeçli teleskop fotoğraflarındaki gibi sarıya çekilmiştir (Güneş'in kendi rengi beyaza yakındır)
    renk = mix(renk, vec3(0.22, 0.03, 0.0) + vec3(1.0, 0.72, 0.21) * pow(vec3(max(mu, 0.02)), vec3(0.45, 0.51, 0.63)) * pow(vec3(1.0 + y), vec3(0.8, 1.5, 3.0)), yakin);
  }
  float u = clamp(1.0 - (t - kenar) / isima, 0.0, 1.0);
  gl_FragColor = vec4(renk * parlak, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * disk + mix(vec3(1.0, 0.957, 0.882), vec3(1.0, 0.62, 0.24), yakin) * (parlak * guc * pow(u, 2.0 + 1.5 * yakin) * (1.0 - disk)), disk);
  if (disk < 0.5) gl_FragDepth = 1.0;                                 // ışıma en arkada: öndeki cisimler ve çizgiler kesilmez
}`;

export class Gunes {
  constructor(scene) {
    const uniforms = { govde: { value: new THREE.Matrix3() }, guc: { value: 1 }, parlak: { value: 1 } };
    for (const k of ['kenar', 'isima', 'piksel', 'yakin']) uniforms[k] = { value: 0 };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: FS, transparent: true, toneMapped: false,
      premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.renderOrder = -9;                                       // yıldızlardan sonra, çizgi ve işaretlerden önce
    scene.add(this.mesh);
  }
  // her kare. yer: kameraya göre (km); acik: Güneş diskinin örtülmeyen payı (0–1); oran: piksel oranı; et: J2000'den saniye. Dönen: diskin ekrandaki yarıçapı (piksel)
  ciz({ yer, acik, fov, h, film, oran, et }) {
    const m = this.mesh, u = m.material.uniforms, p = m.position.set(...yer), d = p.length(), o = gunesOlcu(d, fov, h, film);
    for (const k of ['kenar', 'isima', 'piksel', 'yakin']) u[k].value = o[k];
    u.piksel.value /= oran; u.guc.value = (0.25 + 0.75 * acik) * (1 - 0.6 * o.yakin); u.parlak.value = film ? 3 : 1;             // örtülünce ışıma söner, yalnız sönük taç kalır
    m.quaternion.setFromUnitVectors(KARSI, p.clone().divideScalar(d)); m.scale.setScalar(d * (o.kenar + o.isima));
    const q = planetQuaternion(PLANETS[0], PLANET_VIS[0], et).invert().multiply(m.quaternion);
    u.govde.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
    return o.r;
  }
}
