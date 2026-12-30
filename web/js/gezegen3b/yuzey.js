// Gezegen yüzeyleri: gerçek dokular (Solar System Scope CC BY 4.0, Plüton için NASA Eyes'taki New Horizons haritası), kabartma (dokunun parlaklığından), zoom'da ince
// ayrıntı, terminatör, kenar kararması, atmosfer ışıması ve Satürn halkasının gerçek dokusu / gölgesi. Dokular gezegene yaklaşılınca indirilir.
import * as THREE from 'three';
import { GLSL_NOISE } from '../temel3b/index.js';

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN; varying vec3 vPos; varying vec3 vL; varying vec2 vUv;
void main() {
  vUv = uv; vL = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0); vPos = wp.xyz; vN = normalize(mat3(modelMatrix) * vL);
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;

const FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map, ringMap;
uniform float hasMap, bump, detail, limb, term, gain, atmK, atmP, ringOn, ringIn, ringOut, uR, bands;
uniform vec3 color, sunDir, pole, atmC, ringN;
varying vec3 vN; varying vec3 vPos; varying vec3 vL; varying vec2 vUv;
${GLSL_NOISE}
void main() {
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vN), L = normalize(sunDir), V = normalize(-vPos);
  vec3 alb;
  if (hasMap > 0.5) alb = texture2D(map, vUv).rgb;
  else { float lat = asin(clamp(dot(N, pole), -1.0, 1.0)); alb = color * (1.0 + bands * (0.16 * sin(lat * 17.0) + 0.09 * sin(lat * 43.0 + 1.3) + 0.05 * sin(lat * 97.0))); }
  float h = dot(alb, vec3(0.299, 0.587, 0.114));
  // dokunun çözünürlüğünü aşan yakınlıkta: kum/krater benzeri ince ayrıntı (doku piksel başına ne kadar texel)
  float tpp = length(fwidth(vUv * vec2(4096.0, 2048.)));
  float mag = smoothstep(0.9, 0.12, tpp) * detail * hasMap;
  if (mag > 0.001) {
    float dn = (fbm(vL * 260.0) - 0.5) * 0.55 + (fbm(vL * 1100.0) - 0.5) * 0.45;
    alb *= 1.0 + dn * 0.5 * mag; h += dn * 0.12 * mag;
  }
  vec3 Np = N;
  if (bump > 0.0 && hasMap > 0.5) {                                  // parlaklıktan türetilen kabartma (Mikkelsen); bump km cinsinden yükseklik
    vec3 dpx = dFdx(vPos), dpy = dFdy(vPos); float dhx = dFdx(h), dhy = dFdy(h);
    vec3 r1 = cross(dpy, N), r2 = cross(N, dpx); float det = dot(dpx, r1);
    Np = normalize(abs(det) * N - bump * sign(det) * (dhx * r1 + dhy * r2));
  }
  float ndl = dot(N, L), ndlp = dot(Np, L);
  float lit = clamp((ndlp + term) / (1.0 + term), 0.0, 1.0);
  lit *= smoothstep(-0.02 - term * 0.5, 0.12 + term * 0.4, ndl);
  vec3 sunCol = mix(vec3(1.0, 0.78, 0.6), vec3(1.0), smoothstep(0.0, 0.35, ndl));
  vec3 col = alb * lit * mix(vec3(1.0), sunCol, step(0.001, atmK));
  float mu = max(dot(N, V), 0.0);
  col *= mix(1.0, 0.3 + 0.7 * pow(mu, 0.6), limb);                    // kenar kararması (gaz devleri)
  if (ringOn > 0.5) {                                                // halkanın gezegen üzerindeki gölgesi
    vec3 P = N * uR; float dn2 = dot(L, ringN);
    if (abs(dn2) > 1e-3) { float t = -dot(P, ringN) / dn2;
      if (t > 0.0) { float rr = length(P + t * L);
        if (rr > ringIn && rr < ringOut) { float a = texture2D(ringMap, vec2((rr - ringIn) / (ringOut - ringIn), 0.5)).a; col *= 1.0 - 0.92 * a; } } }
  }
  col = mix(col, atmC * smoothstep(-0.25, 0.3, ndl), atmK * pow(1.0 - mu, atmP));   // kenarda pus yüzeyin önüne geçer (üstüne eklenirse kenar beyaza taşar)
  gl_FragColor = vec4(col * gain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// kabuğun gezegenin dışında kalan kenarı: görüş ışınının küreye en yakın noktasında yüzeydeki pusla aynı parlaklıkta başlar, kabuğun ucunda söner
const FS_ATM = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 sunDir, atmC; uniform float k, kalin;
varying vec3 vN; varying vec3 vPos; varying vec3 vL; varying vec2 vUv;
void main() {
  #include <logdepthbuf_fragment>
  vec3 N = normalize(vN), V = normalize(-vPos), T = N - V * dot(N, V); float b = length(T), ndl = dot(T / b, normalize(sunDir));
  float h = clamp((b * (1.0 + kalin) - 1.0) / kalin, 0.0, 1.0);       // yükseklik: 0 yüzey, 1 kabuğun ucu
  vec3 c = mix(atmC * vec3(1.0, 0.55, 0.4), atmC, smoothstep(-0.05, 0.35, ndl));
  gl_FragColor = vec4(c * k * (1.0 - h) * (1.0 - h) * smoothstep(-0.35, 0.25, ndl), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const FS_RING = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D ringMap; uniform vec3 sunDir, ringN, pc; uniform float ringIn, ringOut, uR;
varying vec3 vN; varying vec3 vPos; varying vec3 vL; varying vec2 vUv;
void main() {
  #include <logdepthbuf_fragment>
  vec3 P = vPos - pc, L = normalize(sunDir), V = normalize(-vPos);
  float rr = length(P), u = clamp((rr - ringIn) / (ringOut - ringIn), 0.0, 1.0);
  vec4 t = texture2D(ringMap, vec2(u, 0.5));
  float cs = dot(ringN, L), side = sign(dot(ringN, V)) * sign(cs);
  float lit = 0.3 + 0.7 * smoothstep(0.0, 0.3, abs(cs));            // alçak Güneş açısında halka sönükleşir
  float a = t.a;
  if (side < 0.0) { lit *= 0.3; a *= 0.85; }                        // aydınlanmayan yüzü: yalnız ileri saçılan ışık
  float along = dot(P, L), shadow = 1.0;                             // gezegenin halka üzerindeki gölgesi
  if (along < 0.0) shadow = mix(0.03, 1.0, smoothstep(uR * 0.985, uR * 1.015, length(P - along * L)));
  gl_FragColor = vec4(t.rgb * lit * shadow * 2.1, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const white = (() => { const d = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); d.needsUpdate = true; return d; })();

export function planetMaterial(info, vis, kutup) {
  const a = vis.atm;
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: {
    map: { value: white }, ringMap: { value: white }, hasMap: { value: 0 }, bump: { value: vis.bump || 0 }, detail: { value: vis.detail || 0 }, limb: { value: vis.limb || 0 },
    term: { value: vis.term || 0 }, gain: { value: vis.gain || 1.5 }, atmK: { value: a ? a[1] : 0 }, atmP: { value: a ? a[2] : 3 }, atmC: { value: new THREE.Color(...(a ? a[0] : [0, 0, 0])) },
    ringOn: { value: 0 }, ringIn: { value: info.ring ? info.ring[0] : 0 }, ringOut: { value: info.ring ? info.ring[1] : 1 }, uR: { value: info.R },
    ringN: { value: kutup }, bands: { value: info.bands || 0 }, color: { value: new THREE.Color(info.c) }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, pole: { value: kutup } } });
}

// atmosferin kenar ışıması (toplamalı, kürenin arkasında: gezegen örter); gunes: gezegenin sunDir değişkeni, ortak
export const atmosphereMaterial = ({ atm: [renk, guc, , kalin], gain }, gunes) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS_ATM, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  uniforms: { sunDir: gunes, atmC: { value: new THREE.Color(...renk) }, k: { value: guc * gain }, kalin: { value: kalin } } });

// halka; gezegenin değişkenleri (u) ortaktır: doku, Güneş yönü, kutup, sınırlar
export const ringMaterial = (u, yer) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS_RING, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  uniforms: { ringMap: u.ringMap, sunDir: u.sunDir, ringN: u.ringN, pc: { value: yer }, ringIn: u.ringIn, ringOut: u.ringOut, uR: u.uR } });

// doku indirme (dosya başına bir kez): { map, ring, tam } -> Promise. İnmeyen dosya önbellekte kalmaz: tam false ise çağıran yeniden dener
// (gezegen.js, israrla). Eskiden tek ağ hatası gezegeni oturum boyunca düz renkli bırakıyordu.
const cache = new Map();
export function loadPlanetTextures(base, vis) {
  const load = (f) => {
    if (!f) return null;
    if (!cache.has(f)) cache.set(f, new Promise((res) => new THREE.TextureLoader().load(base + (f.includes('/') ? f : 'textures/planets/' + f), (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; res(t);
    }, undefined, () => { cache.delete(f); res(null); })));
    return cache.get(f);
  };
  return Promise.all([load(vis.tex), load(vis.ringTex)]).then(([map, ring]) => ({ map, ring, tam: !!map && (!!ring || !vis.ringTex) }));
}
