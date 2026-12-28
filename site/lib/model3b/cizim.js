// Model kutularının gölgelendiricisi: bütün malzemeler tek kaynaktan. TAM tanımlıysa dokular, normal haritası ve vernik hesaplanır (dokusu olmayan malzemeye
// 1×1 beyaz doku bağlanır); hiçbiri bulunmayan model bunlarsız derlenen programla çizilir: çizimi yaklaşık beşte bir ucuzdur. DESEN: uzay araçlarının aletleri,
// yüzey desenini lib/alet3b üretir; düz çizimin yaklaşık iki katı (yazılımla çizimde ölçüldü), gökyüzü yansıması yalnız burada. glTF'in metalik-pürüzlü
// yüzeyi: GGX parlama, Lambert yayılma, tek Güneş ve gökyüzü–zemin dolgusu, ortam yansıması yok, ACES ton eğrisi. Formüller three.js MeshStandardMaterial /
// MeshPhysicalMaterial ile aynıdır (MIT): modeller sitenin geri kalanındaki three sahneleriyle aynı görünür. Sınama: test_model3b.mjs, piksel karşılaştırması docs/modeller.md.
export const KOSE = `
layout(location=0) in vec3 aYer; layout(location=1) in vec3 aDik; layout(location=2) in vec2 aDoku; layout(location=3) in vec4 aRenk; layout(location=4) in vec4 aTeget;
uniform mat4 uMV, uP; uniform mat3 uN, uDoku;
out vec3 vYer, vDik; out vec4 vRenk;
#ifdef TAM
out vec3 vTeget, vYan; out vec2 vDoku;
#endif
void main() {
  vec4 q = uMV * vec4(aYer, 1.0); gl_Position = uP * q; vYer = -q.xyz; vDik = normalize(uN * aDik); vRenk = aRenk;
#ifdef TAM
  vTeget = mat3(uMV) * aTeget.xyz; vYan = cross(vDik, vTeget) * aTeget.w; vDoku = (uDoku * vec3(aDoku, 1.0)).xy;
#endif
}`;
export const PARCA = `
precision highp float;
in vec3 vYer, vDik; in vec4 vRenk; out vec4 renk;
#ifdef TAM
in vec3 vTeget, vYan; in vec2 vDoku;
#endif
#ifdef DESEN
precision highp sampler2DArray; uniform sampler2DArray uDesen; uniform mat4 uV; uniform vec4 uDesenO;                 // desen karoları (alet3b/desen.js); uDesenO: karo, birim uzunluktaki tekrar, kabartı, açıklık farkı
#endif
uniform sampler2D uRenkD, uYuzeyD, uDikD, uYansit;       // renk; pürüzlülük (G) ve metaliklik (B); normal; YANSIT çizelgesi
uniform vec4 uRenk; uniform vec3 uIsima, uF0; uniform vec2 uYuzey, uDikOlcek, uCila; uniform float uF90;   // uYuzey: pürüzlülük, metaliklik; uCila: vernik, pürüzlülüğü
uniform bool uCift, uTeget, uKabartma, uSaydam;
uniform vec3 uGunesYon, uGunes, uGok, uZemin;
const float PI = 3.141592653589793;
float kare(float x) { return x * x; }
vec3 fresnel(vec3 f0, float f90, float c) { float f = exp2((-5.55473 * c - 6.98316) * c); return f0 * (1.0 - f) + f90 * f; }
float ggx(float puruz, float nl, float nv, float nh) {
  float a2 = kare(kare(puruz)), v = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), 1e-6);
  return v * a2 / (PI * kare(nh * nh * (a2 - 1.0) + 1.0));
}
vec3 ton(vec3 c) {
  const mat3 G = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), C = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = G * (c * 1.05 / 0.6); c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081); c = clamp(C * c, 0.0, 1.0);
  return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
void main() {
  vec4 taban = uRenk * vRenk; vec2 y = uYuzey; float yon = uCift && !gl_FrontFacing ? -1.0 : 1.0; vec3 n0 = normalize(vDik) * yon, n = n0;
#ifdef TAM
  taban *= texture(uRenkD, vDoku); y *= texture(uYuzeyD, vDoku).gb;
  vec3 dx = dFdx(-vYer), dy = dFdy(-vYer); vec2 sx = dFdx(vDoku), sy = dFdy(vDoku);
  if (uKabartma) {
    vec3 t, b; if (uTeget) { t = normalize(vTeget); b = normalize(vYan); } else {
      vec3 q1 = cross(dy, n0), q0 = cross(n0, dx); t = q1 * sx.x + q0 * sy.x; b = q1 * sx.y + q0 * sy.y; float d = max(dot(t, t), dot(b, b)), s = d == 0.0 ? 0.0 : inversesqrt(d); t *= s; b *= s; }
    vec3 m = texture(uDikD, vDoku).xyz * 2.0 - 1.0; m.xy *= uDikOlcek * yon; n = normalize(mat3(t, b, n0) * m);
  }
#endif
#ifdef DESEN
  mat3 D = mat3(uV); vec3 q = (-vYer - uV[3].xyz) * D * uDesenO.y, w = pow(abs(n0 * D), vec3(5.0)); w /= w.x + w.y + w.z;       // model eksenlerinde üç yönden: UV gerekmez
  vec4 dX = texture(uDesen, vec3(q.zy, uDesenO.x)), dY = texture(uDesen, vec3(q.xz, uDesenO.x)), dZ = texture(uDesen, vec3(q.xy, uDesenO.x)), d4 = (dX * w.x + dY * w.y + dZ * w.z) * 255.0 / 128.0 - 1.0;
  vec3 e = D * ((vec3(0.0, dX.gr) * w.x + vec3(dY.r, 0.0, dY.g) * w.y + vec3(dZ.rg, 0.0) * w.z) * 255.0 / 128.0 - vec3(w.y + w.z, w.x + w.z, w.x + w.y)) * uDesenO.z;
  n = normalize(n0 - e + n0 * dot(e, n0)); taban.rgb *= 1.0 + d4.b * uDesenO.w; y.x = clamp(y.x * (1.0 + d4.a), 0.0, 1.0);
#endif
  float metal = y.y; vec3 egri = max(abs(dFdx(n0)), abs(dFdy(n0))); float ek = max(max(egri.x, egri.y), egri.z), puruz = min(max(y.x, 0.045) + ek, 1.0);     // keskin kırıklarda parlama titremesin
  vec3 v = normalize(vYer), h = normalize(uGunesYon + v), yayilan = taban.rgb * (1.0 - metal), f0 = mix(uF0, taban.rgb, metal); float f90 = mix(uF90, 1.0, metal);
  float nl = clamp(dot(n, uGunesYon), 0.0, 1.0), nv = clamp(dot(n, v), 0.0, 1.0), nh = clamp(dot(n, h), 0.0, 1.0), vh = clamp(dot(v, h), 0.0, 1.0);
  vec2 ab = texture(uYansit, vec2(puruz, nv)).rg; float es = ab.x + ab.y; vec3 fe = uF0 * ab.x + f90 * ab.y, fo = uF0 + (1.0 - uF0) * 0.047619, coklu = fe * fo / (1.0 - (1.0 - es) * fo) * (1.0 - es);
  vec3 dolgu = mix(uZemin, uGok, 0.5 * n.y + 0.5);
  vec3 c = nl * uGunes * (fresnel(f0, f90, vh) * ggx(puruz, nl, nv, nh) * (1.0 + f0 * (1.0 / es - 1.0)) + yayilan / PI * (1.0 - fresnel(uF0, f90, vh))) + dolgu * yayilan / PI * (1.0 - fe - coklu) + uIsima;
#ifdef DESEN
  float yukari = reflect(-v, n).y; c += mix(uZemin, uGok, smoothstep(-0.4, 0.7, yukari)) / PI * (f0 * ab.x + f90 * ab.y) * 1.6;            // metalde gökyüzü ile zeminin yansıması
#endif
#ifdef TAM
  if (uCila.x > 0.0) {
    float cl = clamp(dot(n0, uGunesYon), 0.0, 1.0), cv = clamp(dot(n0, v), 0.0, 1.0), cp = min(max(uCila.y, 0.045) + ek, 1.0);
    c = c * (1.0 - uCila.x * fresnel(vec3(0.04), 1.0, cv)) + uCila.x * cl * uGunes * fresnel(vec3(0.04), 1.0, vh) * ggx(cp, cl, cv, clamp(dot(n0, h), 0.0, 1.0));
  }
#endif
  float a = uSaydam ? taban.a : 1.0; renk = vec4(ton(c) * a, a);
}`;
// yüzeyde birden çok kez seken ışığın payı: pürüzlülük × bakış açısı, 16×16, iki yarım duyarlıklı sayı (three.js DFGLUTData, MIT)
export const YANSIT = 'tTDROkwxTTrSMxw57zUoOPM3pjbRODk1eTkQNPg5UjJTOvAwlDrJL786NS7aOgUt6DofLO064CrqOtEp4Tr/KDg25DhKNs44mTZeOE43LDc5OKQ13DhiNG45xDLeOTQxKzoDMFk6Oi5tOuEsbjq6K186MypJOgopLTomKAo66CaUONc2lzjJNqM4dTa8OKw17jicND45MjOXOYYx4jk4MBM6dS4pOvUsLTqsKyE6/ykEOrwo3DmQJ605GiZ4OfokrDmoNKw5ozSuOYA0rjkjNLE5DjPCOakx4DljMPw5tS4MOh0tFDrPKwc6/ynpOaMovjk8J4k5syVKOYgkBzlFI3c6IzJ2Oh8yczoEMmo6szFYOhQxRTo7MDQ6ti4mOjEtHjrvKws6DSrsOaEowDkbJ4c5gCVEOUkk+ji9Iqw4VSEHO8ovBjvKLwA7uC/0Onwv2zrqLrQ6AC6FOuwsXjrFKzY6ACoNOpko3DkHJ6A5YiVaOSQkCzloIrc4/SBfONEfaTu5LGg7uyxiO7ssVjuuLDs7eCwNOwoszzrjKpI6mClUOmcoFzrQJtM5PCWJOQIkNTkmItw4vSB9OFQfHTizHak7aymoO28pozt7KZg7hyl/O3YpTjsnKQ47lSjCOrcnczo7JiM65yTQOZsjdjnZIRc5fiCyOOceSzhTHcc3HhzSO8sl0TvTJc078CXCOx8mrTtFJn07LSY+O8Ql7DoPJZM6OiQyOs4i0DlbIWk5KiD+OG4ejzjxHB84mxtiN90Z6TurIek7tyHlO+Uh3TtBIsk7pyKgO+wiYjvNIg87RyKuOnUhRDqIINQ5SR9gOb4d6Th3HHA46BrxN1MZCDcbGPY76hz2O/sc8zs4Hew7vR3aO3wetzslH307eR8sO0wfxjqmHlU6ux3aOb0cWjmdG9g4ABpVOKwYqzc8F7c2mBX8OzYX/DtZF/k75xf0O5YY5DuXGcY7qBqRO4QbQzvSG946ihtlOs0a4jnTGVc5zRjKOLMXPjgTFm03vxRvNl4T/zsbEP87ORD8O8gQ+TsmEuo7KBTPO4QVnzvFFlQ7mhfwOs4XdjpxF+o5pBZWOacVvzinFCk4eRM1N+oRLTahEAA8GwYAPGoG/jscCPo7TArtOxYN1TuzD6k7TRFjO3wSATsvE4U6RBP0OdISVzkNErU4IhEXODwQAzfTDvA1bQ0APHoAADyJAP47HQH7O3wC8Dv6BNo7gQixO80KbzuXDBA7ew2TOvEN/jnvDVk5ig2vOOkMCDgxDNU28Aq5NaMJADwAAAA8AQD/OxUA+ztZAPI7/QDdO98BtzscA3k7fAQdO9QFoDrVBgg6WgddOV4Hqjj3BvQ3SAasNnYFhjWfBA==';
