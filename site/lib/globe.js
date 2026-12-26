// gezegen kürelerinin geometrisi (saf; three dışarıdan verilir): basık elipsoit, Satürn'ün halkaları ve gölgeleri, Güneş'in mevsimlik enlemi.
// Bütün dokular planetosentrik enlemli, eşdikdörtgen (tools/model/gezegen_doku.py).
const D2R = Math.PI / 180;
// ekvator ve kutup yarıçapı, km (IAU Çalışma Grubu 2015, Archinal ve diğerleri 2018; kutup basıklığı ölçülmemiş ya da ölçülemeyecek kadar küçük
// olanlar küre: Venüs, Ay, Plüton). Mars: kuzey ve güney ortalaması
export const SHAPE = {
  mercury: [2440.53, 2438.26], venus: [6051.8, 6051.8], earth: [6378.1366, 6356.7519], moon: [1737.4, 1737.4], mars: [3396.19, 3376.2],
  jupiter: [71492, 66854], saturn: [60268, 54364], uranus: [25559, 24973], neptune: [24764, 24341], pluto: [1188.3, 1188.3],
};
// halka şeridinin (saturn_ring.webp) iç ve dış kenarı, km: tools/model/gezegen_doku.py HALKA ile aynı
export const RING_KM = [74000, 141000];
// ortalama yarıçapı 1 olan ölçekte ekvator ve kutup yarıçapı (görev yolları da ortalama yarıçap biriminde)
export const shapeOf = (slug, rMean) => { const s = SHAPE[slug]; return s ? { eq: s[0] / rMean, pol: s[1] / rMean, flat: 1 - s[1] / s[0] } : { eq: 1, pol: 1, flat: 0 }; };
export const ringOf = (rMean) => RING_KM.map((x) => x / rMean);

// elipsoit: SphereGeometry'nin köşeleri aynı planetosentrik enlemde yüzeye çekilir (doku satırı enlemde kalır), normaller elipsoidin
export function ellipsoid(THREE, { eq = 1, pol = 1 } = {}, w = 128, h = 96) {
  const g = new THREE.SphereGeometry(1, w, h); if (eq === pol && eq === 1) return g;
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 / Math.hypot(Math.hypot(x, z) / eq, y / pol), k = Math.hypot(x / eq ** 2, y / pol ** 2, z / eq ** 2);
    p.setXYZ(i, x * r, y * r, z * r); n.setXYZ(i, x / eq ** 2 / k, y / pol ** 2 / k, z / eq ** 2 / k);
  }
  return g;
}
// halka düzlemi xz'de, u içten dışa doğrusal
export function ringGeometry(THREE, [r0, r1]) {
  const g = new THREE.RingGeometry(r0, r1, 180, 1), uv = g.attributes.uv, p = g.attributes.position;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (Math.hypot(p.getX(k), p.getY(k)) - r0) / (r1 - r0), 0.5);
  return g.rotateX(-Math.PI / 2);
}
// gölgeler geometriden (nesne uzayında; sun: Güneş yönü): halka gezegene geçirgenliği kadar, gezegen halkaya tam gölge düşürür
export const uniformsOf = (THREE, sun, ringMap, [r0, r1], { eq, pol }) => ({ uSun: { value: sun }, uRing: { value: ringMap }, uR: { value: new THREE.Vector2(r0, r1) }, uAx: { value: new THREE.Vector2(eq, pol) } });
const VERT = (s) => s.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
const HEAD = '#include <common>\nvarying vec3 vObj; uniform vec3 uSun; uniform sampler2D uRing; uniform vec2 uR, uAx;';
export function ringShadowOnGlobe(mat, U) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = VERT(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (vObj.y * uSun.y < 0.0) { float r = length(vObj.xz - uSun.xz * (vObj.y / uSun.y)), u = (r - uR.x) / (uR.y - uR.x);
        if (u > 0.0 && u < 1.0) reflectedLight.directDiffuse *= 1.0 - texture2D(uRing, vec2(u, 0.5)).a; }`);
  };
  return mat;
}
// halkanın rengi ışık alan yüzünün görüntüsünden: yeniden ışıklandırılmaz (tanecikler Lambert düzlemi gibi davranmaz), yalnız gölge düşer
export function globeShadowOnRing(mat, U) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = VERT(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD).replace('#include <opaque_fragment>', `
      { vec3 k = vec3(uAx.x, uAx.y, uAx.x), p = vObj / k, d = uSun / k; float a = dot(d, d), b = dot(p, d), c = dot(p, p) - 1.0, q = b * b - a * c;
        if (b < 0.0 && q > 0.0) outgoingLight *= 1.0 - 0.97 * smoothstep(0.0, 0.02, q / a); }
      #include <opaque_fragment>`);
  };
  return mat;
}

// Güneş'in gezegende dik geldiği enlem (derece): sun = [ms, x, y, z] örnekleri (data/yollar.json, JPL Horizons), arası doğrusal
export function sunLat(sun, t) {
  if (!sun || !sun.length) return null;
  let k = 0; while (k < sun.length - 2 && sun[k + 1][0] <= t) k++;
  const a = sun[k], b = sun[Math.min(k + 1, sun.length - 1)], u = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0, v = [1, 2, 3].map((i) => a[i] + u * (b[i] - a[i]));
  return Math.asin(v[2] / (Math.hypot(...v) || 1)) / D2R;
}
// Dünya: aynı açı Güneş'in ortalama öğelerinden (Astronomical Almanac düşük duyarlık formülü, ~0,01°)
export function earthSunLat(t) {
  const n = (t - Date.UTC(2000, 0, 1, 12)) / 86400000, g = (357.528 + 0.9856003 * n) * D2R, L = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
  return Math.asin(Math.sin(23.439 * D2R) * Math.sin(L)) / D2R;
}
// ışığın yönü: eksenle açısı enlemden (mevsim gerçek), eksen çevresindeki yönü sahne için seçilir (gezegenin önünü solundan aydınlatan)
export function sunDir(axis, lat, want) {
  const dot = axis.reduce((s, x, i) => s + x * want[i], 0), p = want.map((x, i) => x - dot * axis[i]), l = Math.hypot(...p) || 1, c = Math.cos(lat * D2R), s = Math.sin(lat * D2R);
  return p.map((x, i) => (x / l) * c + axis[i] * s);
}
// küçük ekranda (küre ~900 pikselden dar) 2048 genişlikli kopya: yarım kürede ~1024 piksel, ekrana yeter; indirme ve bellek dörtte bir
export const texFor = (name, px, hi) => (hi && px < 900 ? name.replace(/\.webp$/, '_2k.webp') : name);
