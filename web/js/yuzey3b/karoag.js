// Yüzey parçalarının geometrisi (yuzey3b/karo.js'ten ayrıldı): ızgara şemaları, harita enlemi, iç içe kabuklar, kuadağaç düğümü ve parçanın küre dilimi.
// Yer: harita enlemi jeodeziktir, küredeki yön ise yer merkezli. e2 verilirse parça köşeleri gerçek yönlerine konur (merkezEnlem): uydu alt noktaları,
// rampalar ve istasyonlar (hepsi ITRS yönüyle çizilir) haritadaki yerlerine düşer; yoksa 45° enlemde 21 km kayarlardı.
import * as THREE from 'three';

const D2R = Math.PI / 180;
const NSEG = 14;

// jeodezik enlem → yer merkezli enlem (derece): tan φ′ = (1 − e²) tan φ
export const merkezEnlem = (lat, e2 = 0) => (e2 ? Math.atan((1 - e2) * Math.tan(lat * D2R)) / D2R : lat);

// ızgara şemaları: parça açısal genişliği (derece), sütun/satır sayısı
const gibsSpan = (z) => 288 / 2 ** z;
export const SCHEMES = {
  gibs: { span: gibsSpan, cols: (z) => Math.ceil(360 / gibsSpan(z) - 1e-9), rows: (z) => Math.ceil(180 / gibsSpan(z) - 1e-9) },     // EPSG:4326, 512 px
  eq: { span: (z) => 180 / 2 ** z, cols: (z) => 2 ** (z + 1), rows: (z) => 2 ** z },                                             // Trek eşdikdörtgen, 256 px
};

// Kabartmasız kürede (Dünya) iç içe kabuklar: düz üçgenlerin ortası kürenin içine göçer (z4'te 14 dilimle 0,8 km) ve taban küre (1024 × 512 ağ) parçanın
// önüne geçerdi: ayrıntı yalnız köşelerin çevresinde görünür, ortası bulanık kalırdı. Her seviye bir öncekinin tamamen üstünde: göçme payı + 5 m.
const segs = (span) => Math.max(NSEG, Math.min(56, Math.ceil(span / 0.33)));
const sag = (R, span) => R * (1 - Math.cos(Math.SQRT2 * span * D2R / segs(span) / 2));
// z seviyesindeki kabuğun küreden yüksekliği (km)
export function shellLift(R, S, z) {
  let h = 0;
  for (let k = 3; k <= z; k++) h += sag(R, S.span(k)) + 0.005;
  return h;
}

// çocuk parçanın uvT'sini atanın uvT'sine taşıyan doğrusal dönüşüm [ölçek u, ölçek v, kayma u, kayma v] (uvT: u = (boylam − lon0)/span, v = 1 − (lat1 − enlem)/span)
export function parentXf(n, p) {
  const s = n.span / p.span;
  return [s, s, (n.lon0 - p.lon0) / p.span, 1 - s - (p.lat1 - n.lat1) / p.span];
}

// kuadağaç düğümü: kapsadığı enlem/boylam (derece), merkez yönü c, sınır yarıçapı (rad: radyan, radKm) ve bir dokusal pikselin boyu (texelKm). L: katman (yuzey3b/karo.js TileLayer)
export function parcaDugumu(L, key, z, x, y) {
  const span = L.S.span(z), e2 = L.e2 || 0;
  const lon0 = -180 + x * span, lat1 = 90 - y * span, lon1 = Math.min(180, lon0 + span), lat0 = Math.max(-90, lat1 - span);
  const latc = merkezEnlem((lat0 + lat1) / 2, e2), lonc = (lon0 + lon1) / 2;
  const cl = Math.cos(latc * D2R), sl = Math.sin(latc * D2R);
  // sınır yarıçapı: merkezden en uzak kenar noktası (köşe ya da ekvatora yakın kenar). Kutba yakın parçada geniş kenar ekvator yanındadır
  let cmin = 1;
  for (const la of [lat0, lat1, Math.min(lat1, Math.max(lat0, 0))]) {
    const p = merkezEnlem(la, e2) * D2R;
    cmin = Math.min(cmin, sl * Math.sin(p) + cl * Math.cos(p) * Math.cos((lon1 - lonc) * D2R));
  }
  const n = { key, z, x, y, lat0, lat1, lon0, lon1, span, uMax: (lon1 - lon0) / span, vMin: 1 - (lat1 - lat0) / span,
    c: new THREE.Vector3(cl * Math.cos(lonc * D2R), cl * Math.sin(lonc * D2R), sl),
    rad: Math.acos(Math.max(-1, cmin)),
    texelKm: span * D2R * L.R / L.tileSize };
  n.radKm = Math.max(2 * Math.sin(n.rad / 2) * L.R, 1e-3);
  return n;
}

// (seg + 1)² köşeli ızgaranın üçgenleri
function izgaraDizini(seg) {
  const idx = [];
  for (let i = 0; i < seg; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return idx;
}
// n düğümünün küre dilimi: uv bütün haritada, uvT parçanın kendi dokusunda. L: katman; kabuklu katmanda (L.shells) seviyesinin kabuğunda ve daha ince
export function tileGeometry(L, n) {
  const r = L.R + (L.shells ? shellLift(L.R, L.S, n.z) : 0), seg = L.shells ? segs(n.span) : NSEG, e2 = L.e2 || 0;
  const { lat0, lat1, lon0, lon1, uMax, vMin } = n, pos = [], uvg = [], uvt = [];
  for (let i = 0; i <= seg; i++) {
    const a = merkezEnlem(lat1 + (lat0 - lat1) * (i / seg), e2), ca = Math.cos(a * D2R), sa = Math.sin(a * D2R);
    for (let j = 0; j <= seg; j++) {
      const l = lon0 + (lon1 - lon0) * (j / seg), cl = Math.cos(l * D2R), sl = Math.sin(l * D2R);
      pos.push(r * ca * cl, r * ca * sl, r * sa);
      uvg.push((l + 180) / 360, (a + 90) / 180);
      uvt.push(uMax * (j / seg), 1 - (1 - vMin) * (i / seg));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvg, 2));
  g.setAttribute('uvT', new THREE.Float32BufferAttribute(uvt, 2));
  g.setIndex(izgaraDizini(seg));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r * 1.01);
  return g;
}
