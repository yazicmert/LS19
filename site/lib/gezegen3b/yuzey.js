// Gezegen küresinin gölgelendiricisi (index.js kullanır). Ağ yoktur: her pikselin ışını elipsoitle ve halka düzlemiyle kesiştirilir; kenar her boyda düzgündür, karşılıklı
// gölgeler aynı hesaptan çıkar. Hesap eksen çerçevesinde: y dönme ekseni, halka y = 0 düzleminde, ortalama yarıçap 1. Yüzey tam mat (pürüzlülük 1, ametal, yansıma 0,04), tek Güneş ve
// düz dolgu, ton eğrisi yok; formüller three.js MeshStandardMaterial ile aynıdır (MIT; model3b/cizim.js). uYansit onun çizelgesidir.
export const KOSE = `
out vec2 vP; uniform vec2 uKutu;                                   // çizilen dikdörtgenin yarım boyu: küre yalnız kendi yerinde hesaplanır, kutunun boş yarısında değil
void main() { vP = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * uKutu; gl_Position = vec4(vP, 0.0, 1.0); }`;
export const PARCA = `
precision highp float;
in vec2 vP; out vec4 renk;
uniform sampler2D uRenkD, uHalkaD, uDikD, uYansit;                // yüzeyin rengi, halka şeridi (saydamlığı geçirgenliği), normal haritası
uniform mat3 uBakis; uniform vec3 uGoz, uGunes; uniform vec2 uYari, uHalka; uniform float uDonus; uniform bool uKabartma, uKure;       // uYari: ekvator, kutup; uHalka: iç, dış yarıçap (0: halkasız); uDonus: tur; uKure: küre de çizilsin mi
const float PI = 3.141592653589793, GUNES = 2.6, DOLGU = 0.22;
vec3 srgb(vec3 c) { return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
vec4 halka(vec2 p) {                                              // şeridin dışında doku okunmaz (türev dallanmadan önce alınır)
  if (uHalka.y == 0.0) return vec4(0.0); float u = (length(p) - uHalka.x) / (uHalka.y - uHalka.x); vec2 x = vec2(dFdx(u), 0.0), y = vec2(dFdy(u), 0.0);
  float pay = clamp((0.5 - abs(u - 0.5)) / clamp(abs(x.x) + abs(y.x), 1e-5, 0.1) + 0.5, 0.0, 1.0); return pay > 0.0 ? textureGrad(uHalkaD, vec2(u, 0.5), x, y) * pay : vec4(0.0);
}
void main() {
  vec3 k = uYari.xyx, d = uBakis * vec3(vP, -1.0), e = d / k, o = uGoz / k, L = uGunes;         // k'ye bölünen uzayda elipsoit birim küredir
  float t = 1e9, pay = 0.0; vec4 kure = vec4(0.0), g;
  if (uKure) {
    float a = dot(e, e), b = -dot(o, e) / a; vec3 y = o + b * e; float s = length(y); t = b - sqrt(max(0.0, 1.0 - s * s) / a);        // y: ışının merkeze en yakın noktası
    pay = clamp(0.5 + (1.0 - s) / fwidth(s), 0.0, 1.0);                      // kenardaki pikselin küreyle örtülen payı
    vec3 p = uGoz + t * d, n = normalize(p / (k * k)), v = normalize(-d);
    // harita: solda 180° batı, planetosentrik enlem. Boylam ±180°'de bir tur atlar: 2×2 piksellik öbekte atlama varsa öbeğin tamamı 0–1 aralığını kullanır, doku düzeyi bozulmaz
    float c = length(p.xz) / length(p), nl = dot(n, L), u = atan(p.z, -p.x) / (2.0 * PI), atla = step(0.5, fwidth(u)); if (atla + fwidth(atla) > 0.0) u = fract(u);
    vec2 q = vec2(u - uDonus, acos(clamp(p.y / length(p), -1.0, 1.0)) / PI); vec3 yuzey = texture(uRenkD, q).rgb;
    if (uKabartma) {                                                 // doğu ve kuzey eksenleri three'nin normal haritasındaki gibi büyük olanına göre ölçeklenir
      vec3 dogu = normalize(vec3(p.z, 0.0, -p.x)), m = texture(uDikD, q).xyz * 2.0 - 1.0;
      n = normalize(dogu * m.x * min(1.0, 0.5 / c) + cross(n, dogu) * m.y * min(1.0, 2.0 * c) + n * m.z); nl = dot(n, L);
    }
    nl = clamp(nl, 0.0, 1.0); g = halka(p.xz - L.xz * (p.y / L.y)); if (p.y * L.y < 0.0) nl *= 1.0 - g.a;                         // halkanın gölgesi
    float nv = clamp(dot(n, v), 0.0, 1.0), vh = clamp(dot(v, normalize(L + v)), 0.0, 1.0), f = 0.04 + 0.96 * exp2((-5.55473 * vh - 6.98316) * vh);
    vec2 ab = texture(uYansit, vec2(1.0, nv)).rg; float es = ab.x + ab.y, fe = 0.04 * ab.x + ab.y, fo = 0.0857142;
    vec3 isik = nl * GUNES * (f * 0.5 / max(nl + nv, 1e-6) * (1.0 + 0.04 * (1.0 / es - 1.0)) + yuzey * (1.0 - f)) + DOLGU * yuzey * (1.0 - fe - fe * fo / (1.0 - (1.0 - es) * fo) * (1.0 - es));
    kure = vec4(srgb(isik / PI) * pay, pay);
  }
  // halka: rengi ışık alan yüzünün görüntüsünden, yeniden ışıklandırılmaz (tanecikler Lambert düzlemi gibi davranmaz); yalnız gezegenin gölgesi düşer
  float th = -uGoz.y / d.y; vec3 h = uGoz + th * d, hk = h / k, z = L / k; g = halka(h.xz) * step(0.0, th);
  float za = dot(z, z), zb = dot(hk, z), zq = (zb * zb - za * (dot(hk, hk) - 1.0)) / za; if (zb < 0.0) g.rgb *= 1.0 - 0.97 * smoothstep(0.0, 0.02, zq);
  vec4 serit = vec4(srgb(g.rgb * 0.8) * g.a, g.a);
  renk = th < t ? serit + kure * (1.0 - g.a) : kure + serit * (1.0 - pay);
}`;
