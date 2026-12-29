// Asteroid yüzeyinin gölgelendiricileri: uzaktan nokta (temel3b/nokta.js'in asteroide özgü kısmı), yakından düz kaya ya da uzay aracı görüntülerinden dokulu yüzey.
import * as THREE from 'three';

// çapa göre boy (sz); sunGeo: Güneş'in Dünya'ya göre yeri, nearLim: bundan (km) uzaktakiler gizli, gizle: yakından çizilen asteroidin sırası
export const NOKTA = { ek: 'attribute float sz; uniform vec3 sunGeo; uniform float nearLim; uniform int gizle;', kenar: '0.12', parlak: ['1.2', '1.4'],
  boy: 's * sz * px * clamp(pow(3.0e7 / max(d, 1.0), 0.45), 1.0, 6.0)', gorunur: 'gl_VertexID != gizle && length(sunGeo + p) < nearLim' };

const KOSE = `#include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vN, vP; varying vec2 vUv;
  void main() {
    vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
  }`;
// Işık tek: Güneş (asteroitten Güneş'e gunes). KABARTMA: teğet uzayı normal haritası; teğet çerçevesi türevlerden (three.js getTangentFrame ile aynı),
// glTF haritası türev teğetlerle y'si ters (GLTFLoader de normalScale.y'yi çevirir)
const FS_ASTEROIT = `#include <common>
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D map, nmap; uniform vec3 renk, gunes; varying vec3 vN, vP; varying vec2 vUv;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 N = normalize(vN), c = renk;
    #ifdef KABARTMA
      vec3 q0 = dFdx(vP), q1 = dFdy(vP); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
      vec3 q1p = cross(q1, N), q0p = cross(N, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
      float d = max(dot(T, T), dot(B, B)); vec3 m = texture2D(nmap, vUv).xyz * 2.0 - 1.0; m.y = -m.y;
      if (d > 0.0) N = normalize(mat3(T * inversesqrt(d), B * inversesqrt(d), N) * m);
    #endif
    float l = max(dot(N, gunes), 0.0);
    #ifdef DOKU
      c *= texture2D(map, vUv).rgb; l *= smoothstep(-0.05, 0.1, dot(normalize(vN), gunes));          // kabartma gece yarısını aydınlatmasın
    #endif
    gl_FragColor = vec4(c * (0.03 + ISIK * pow(l, 0.9)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// gunes: bütün asteroitlerin ortak { value }'su. map yoksa düz kaya grisi; nmap: normal haritası (olmayabilir)
export const yuzey = (gunes, map = null, nmap = null) => new THREE.ShaderMaterial({ vertexShader: KOSE, fragmentShader: FS_ASTEROIT,
  defines: { ISIK: map ? '1.6' : '1.1', ...(map && { DOKU: '' }), ...(nmap && { KABARTMA: '' }) },
  uniforms: { renk: { value: new THREE.Color(map ? 0xffffff : 0x8d8478) }, gunes, map: { value: map }, nmap: { value: nmap } } });
