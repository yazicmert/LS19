// İniş arazisinin gerçek görüntüsü (yuzey3b/arazi.js): yamanın üstüne, çevresindeki Ay yüzeyiyle aynı Kaguya TC mozaiği serilir. İç içe üç kare: dışta kaba
// (≈84 m/piksel), ortada ince (≈21 m). Parlaklık ve ton yuzey3b/katmanlar.js'teki sürekli düzeltme haritasından (gezegen3b/bodyshaders.js FS_MOON ile aynı bağıntı) gelir.
// Görüntü inene dek (ya da inmezse) taban doku görünür.
import * as THREE from 'three';
import { israrla } from '../israr.js';

// parça düzeyi · iniş yerinden en az bu kadar uzağa dek (km)
export const DUZEYLER = [[8, 62], [9, 30], [10, 12]];
const KARO = 256, AYNI_ANDA = 6, BELIRME_MS = 600, KM_DERECE = Math.PI / 180 * 1737.4;

// düzeyin kapsadığı parçalar: x0, y0 ilk sütun ve satır; nx, ny sayıları; xf: küre uv'si → görüntü uv'si (ölçek, kayma)
export function kapsam([z, km], latDeg, lonDeg) {
  const d = 180 / 2 ** z, dLat = km / KM_DERECE, dLon = dLat / Math.cos(latDeg * Math.PI / 180);
  const x0 = Math.floor((lonDeg - dLon + 180) / d), x1 = Math.floor((lonDeg + dLon + 180) / d);
  const y0 = Math.floor((90 - latDeg - dLat) / d), y1 = Math.floor((90 - latDeg + dLat) / d);
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1, sx = 360 / (nx * d), sy = 180 / (ny * d);
  return { z, x0, y0, nx, ny, xf: [sx, sy, -x0 / nx, 1 - sy + y0 / ny] };
}
// iniş yerine yakın parçalar önce
function parcalar(k) {
  const L = [];
  for (let j = 0; j < k.ny; j++) for (let i = 0; i < k.nx; i++) L.push([i, j]);
  const uzak = ([i, j]) => Math.hypot(i - (k.nx - 1) / 2, j - (k.ny - 1) / 2);
  return L.sort((a, b) => uzak(a) - uzak(b));
}

export class SiteImage {
  // katman: Kaguya parça katmanı (adresleri ve tarayıcı önbelleği ortak) · mu: Ay gölgelendiricisinin değişkenleri
  constructor(katman, mu, lowMem) {
    this.katman = katman; this.duzeyler = lowMem ? DUZEYLER.filter(([z]) => z !== 9) : DUZEYLER;
    const bos = this.bos = new THREE.DataTexture(new Uint8Array(4), 1, 1); bos.needsUpdate = true;
    this.uniforms = { kazancMap: mu.kazancMap, moonSunDir: mu.sunDir, siteYukari: { value: new THREE.Vector3(0, 0, 1) },
      siteImg0: { value: bos }, siteImg1: { value: bos }, siteImg2: { value: bos },
      siteXf: { value: DUZEYLER.map(() => new THREE.Vector4(1, 1, 0, 0)) }, siteVar: { value: new THREE.Vector3() } };
    this.sira = 0; this.site = null; this.geldi = [];
  }
  // iniş yeri değişti: eski görüntüler ve sürmekteki indirme bırakılır
  birak() {
    this.sira++; this.site = null; this.geldi = [];
    if (this.ctl) this.ctl.abort();
    DUZEYLER.forEach((_, i) => {
      const u = this.uniforms['siteImg' + i];
      if (u.value !== this.bos) u.value.dispose();
      u.value = this.bos; this.uniforms.siteVar.value.setComponent(i, 0);
    });
  }
  // yama yakında çizilirken her karede: ilk çağrıda indirme başlar, gelen düzey yumuşakça belirir
  update(site, now = performance.now()) {
    if (this.site !== site) this.baslat(site);
    this.geldi.forEach((t0, i) => this.uniforms.siteVar.value.setComponent(i, Math.min(1, (now - t0) / BELIRME_MS)));
  }
  baslat(site) {
    this.birak(); this.site = site; this.ctl = new AbortController();
    const sira = this.sira, gecerli = () => sira === this.sira;
    // kaba düzey önce; biri inmezse ötekiler sürer
    this.is = this.duzeyler.reduce((once, d, i) => once.then(() => israrla(async () => !gecerli() || this.getir(d, i, site, gecerli)).ilk), Promise.resolve());
  }
  async getir(duzey, i, site, gecerli) {
    const k = kapsam(duzey, site.latDeg, site.lonDeg), t = this.doku(await this.diz(k, this.ctl.signal));
    if (!gecerli()) { t.dispose(); return true; }
    this.uniforms['siteImg' + i].value = t; this.uniforms.siteXf.value[i].fromArray(k.xf);
    this.geldi[i] = performance.now();
    return true;
  }
  // bütün parçalar tek tuvalde; biri inmezse hata (israrla yeniden dener, inenler önbellektedir)
  async diz(k, signal) {
    const c = document.createElement('canvas'); c.width = k.nx * KARO; c.height = k.ny * KARO;
    const g = c.getContext('2d'), L = parcalar(k);
    const isci = async () => {
      for (let p = L.shift(); p; p = L.shift()) {
        const [i, j] = p, bm = await createImageBitmap(await this.katman.getBlob(this.katman.url(k.z, k.x0 + i, k.y0 + j), { signal }));
        // mozaikteki bir iki piksellik saydam şeritler parçanın kendi komşu pikselleriyle dolar
        for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [0, 0]]) g.drawImage(bm, Math.max(0, -dx), Math.max(0, -dy), KARO - Math.abs(dx), KARO - Math.abs(dy), i * KARO + Math.max(0, dx), j * KARO + Math.max(0, dy), KARO - Math.abs(dx), KARO - Math.abs(dy));
        bm.close();
      }
    };
    await Promise.all(Array.from({ length: AYNI_ANDA }, isci));
    return c;
  }
  // tek kanallı (gri) doku: 4 kat az bellek; sRGB çözümü gölgelendiricide
  doku(c) {
    const t = new THREE.CanvasTexture(c); t.format = THREE.RedFormat; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
    t.onUpdate = () => { t.onUpdate = null; c.width = c.height = 0; };              // GPU'ya yüklenince tuval belleği bırakılır
    return t;
  }
  // arazi malzemesine görüntüyü ve Ay küresinin yansıtma yasasını ekler
  bagla(mat) {
    mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.uniforms); s.fragmentShader = araziGolgelendirici(s.fragmentShader); };
    mat.customProgramCacheKey = () => 'ay-arazisi';
  }
}

const TANIM = /* glsl */`
uniform sampler2D kazancMap, siteImg0, siteImg1, siteImg2; uniform vec4 siteXf[3]; uniform vec3 siteVar, moonSunDir, siteYukari;
// düzeyin görüntüsü eldeki parlaklığın üstüne biner; karesinin kenarında bir alttakine karışır
float araziKat(float alt, sampler2D g, vec4 xf, float var, float k, float isik) {
  vec2 p = vMapUv * xf.xy + xf.zw, e = min(p, 1.0 - p);
  float v = texture2D(g, p).r, w = var * smoothstep(0.0, 0.08, min(e.x, e.y));
  v = v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4);
  return mix(alt, clamp(v * k, 0.3 * isik, 3.0 * isik), w);
}
void main() {`;
// albedo: FS_MOON ile aynı ton ve düzeltme bağıntısı (Kaguya kanalı)
const ALBEDO = /* glsl */`
  vec3 aTaban = texture2D(map, vMapUv).rgb; vec4 aKz = texture2D(kazancMap, vMapUv);
  float aIsik = dot(aTaban, vec3(1.0 / 3.0)), aKm = exp2(aKz.b * 0.5 - 0.1), aK = exp2(aKz.g * 5.0 - 0.5);
  vec3 aTon = mix(aTaban / max(aIsik, 0.001), vec3(1.99 * aKm, 1.01 * (1.0 + aKm), 1.99) / (1.0 + aKm), aKz.a);
  float aL = araziKat(aIsik, siteImg0, siteXf[0], siteVar.x, aK, aIsik);
  aL = araziKat(aL, siteImg1, siteXf[1], siteVar.y, aK, aIsik);
  aL = araziKat(aL, siteImg2, siteXf[2], siteVar.z, aK, aIsik);
  diffuseColor.rgb *= aTon * aL;`;
// Güneş ışığı: uzakta kürenin yansıtma yasası (ay kenarı ve dolunay parlaması), yama çevresinden ayrılmasın; yakında (araç ve gölgesi) düz Lambert
const YANSITMA = /* glsl */`
  { vec3 aS = normalize((viewMatrix * vec4(moonSunDir, 0.0)).xyz), aV = normalize(vViewPosition), aU = normalize((viewMatrix * vec4(siteYukari, 0.0)).xyz);
    float m0 = max(dot(normal, aS), 0.0), m = max(dot(aU, aV), 0.05), cg = clamp(dot(aS, aV), -1.0, 1.0), tg = sqrt(max(1.0 - cg, 0.0) / max(1.0 + cg, 1e-4));
    float y = mix(1.0, 2.0 / (m0 + m + 1e-4), 0.45) * (1.0 + 1.0 / (1.0 + tg / 0.06)) / (1.0 + 1.0 / (1.0 + 1.0 / 0.06));
    reflectedLight.directDiffuse *= mix(1.0, y, smoothstep(3.0, 30.0, length(vViewPosition))); reflectedLight.directSpecular = vec3(0.0); }`;
export const araziGolgelendirici = (fs) => fs.replace('void main() {', TANIM).replace('#include <map_fragment>', ALBEDO)
  .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + YANSITMA);
