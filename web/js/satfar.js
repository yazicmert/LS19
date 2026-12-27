// Uydu ailesinin uzak sürümü (satinstancer.js'ten ayrıldı). Aile modeli kutu (12 üçgen), silindir/çanak ve ince şeritlerden oluşur
// (tools/uydu_aileleri.py). Bağlı parçalar ayrılır ve türüne göre çizilir:
//   küçük (her boyutu modelin %4'ünden küçük: küçük kutu, kısa çubuk) atılır · ince uzun kutu (panel kaburgası) oturduğu panelin yüzüne renk olarak karışır
//   kutu (≤ 12 üçgen) olduğu gibi kalır · dolu (daha çok üçgen: silindir, çanak) kendi eksen hizalı kutusuyla, ortalama rengiyle değişir
import * as THREE from 'three';

const KUCUK = 0.04, PAY = 0.02;                            // modelin boyuna oranla: küçük/ince parça eşiği, kaburganın panele oturma payı
const KAZANC = 0.6;                                        // uzak sürüm üçgenlerin bu oranından çoğunu tutuyorsa (cubesat: 6 kutu) asıl model kalır
const KUTU_UCGEN = 12;
const EKSENLER = [0, 1, 2];
// birim kutunun yüzleri: dört köşe (dıştan bakınca saat yönünün tersine) ve dış normal
const YUZLER = [
  [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [-1, 0, 0]], [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0], [1, 0, 0]],
  [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1]],
];
const oku = (A, v) => [A.getX(v), A.getY(v), A.getZ(v)];
const renkOku = (C, v) => [C.getX(v), C.getY(v), C.getZ(v), C.itemSize > 3 ? C.getW(v) : 1];
const bosKutu = () => ({ mn: [Infinity, Infinity, Infinity], mx: [-Infinity, -Infinity, -Infinity] });
function kutuyaKat(k, p) {
  for (const a of EKSENLER) { k.mn[a] = Math.min(k.mn[a], p[a]); k.mx[a] = Math.max(k.mx[a], p[a]); }
}

// köşe → bağlı parça numarası: aynı üçgendeki ve aynı yerdeki (0,1 mm) köşeler aynı parçadadır (birleşik küme)
function parcaBulucu(P, I) {
  const nv = P.count, ust = new Int32Array(nv).map((_, i) => i), yer = new Map();
  const bul = (x) => { while (ust[x] !== x) x = ust[x] = ust[ust[x]]; return x; };
  const birlestir = (a, b) => { a = bul(a); b = bul(b); if (a !== b) ust[a] = b; };
  for (let i = 0; i < nv; i++) {
    const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`;
    if (yer.has(k)) birlestir(i, yer.get(k)); else yer.set(k, i);
  }
  for (let t = 0; t < I.length; t += 3) { birlestir(I[t], I[t + 1]); birlestir(I[t], I[t + 2]); }
  return bul;
}
function parcaTuru(d, ucgen, S) {
  if (d[0] < KUCUK * S) return 'kucuk';
  if (d[1] < KUCUK * S) return 'ince';
  return ucgen <= KUTU_UCGEN ? 'kutu' : 'dolu';
}
// { L: parçalar, S: modelin en büyük boyu }. Parça: tris (üçgenlerin I'daki başlangıcı), mn, mx, d (boyutları, büyükten küçüğe), merkez, renk (ortalama), tur
function parcalaraAyir({ P, C, I }) {
  const bul = parcaBulucu(P, I), kume = new Map(), tum = bosKutu();
  for (let t = 0; t < I.length; t += 3) {
    const no = bul(I[t]);
    let c = kume.get(no);
    if (!c) kume.set(no, c = { tris: [], ...bosKutu(), col: [0, 0, 0, 0] });
    c.tris.push(t);
    for (let k = 0; k < 3; k++) {
      const v = I[t + k], p = oku(P, v);
      kutuyaKat(c, p); kutuyaKat(tum, p);
      if (C) renkOku(C, v).forEach((x, j) => { c.col[j] += x; });
    }
  }
  const S = Math.max(...EKSENLER.map((a) => tum.mx[a] - tum.mn[a])), L = [...kume.values()];
  for (const c of L) {
    c.d = EKSENLER.map((a) => c.mx[a] - c.mn[a]).sort((x, y) => y - x);
    c.merkez = new THREE.Vector3(...EKSENLER.map((a) => (c.mn[a] + c.mx[a]) / 2));
    c.renk = c.col.map((x) => x / (3 * c.tris.length));
    c.tur = parcaTuru(c.d, c.tris.length, S);
  }
  return { L, S };
}

// I'nın t'den başlayan üçgeni: bir köşesi a, birim normali n, alanı ar
function ucgen({ P, I }, t) {
  const kose = (k) => new THREE.Vector3().fromBufferAttribute(P, I[t + k]), a = kose(0), n = kose(1).sub(a).cross(kose(2).sub(a)), ar = n.length() / 2;
  return { a, n: n.normalize(), ar };
}
// kaburganın oturduğu kutu: merkezini (e payıyla) içeren en küçük kutu; yoksa null
function dayanak(c, L, e) {
  let en = null;
  for (const h of L) {
    const icinde = h.tur === 'kutu' && EKSENLER.every((a) => { const x = c.merkez.getComponent(a); return !(x < h.mn[a] - e || x > h.mx[a] + e); });
    if (icinde && (!en || h.d[0] < en.d[0])) en = h;
  }
  return en;
}
// kutunun c'ye en yakın yüzünün iki üçgeni; c'nin arkasında kaldığı yüzler (−e'den içeride) sayılmaz
function enYakinYuz(M, c, h, e) {
  const uzaklik = h.tris.map((t) => {
    const T = ucgen(M, t), dd = c.merkez.clone().sub(T.a).dot(T.n);
    return [dd < -e ? Infinity : Math.abs(dd), t];
  }).sort((x, y) => x[0] - y[0]);
  return [uzaklik[0][1], uzaklik[1][1]];
}
// ince uzun kutu (panel kaburgası): oturduğu kutunun (panelin) en yakın yüzüne rengi alan oranında karışır. Açık renkli kaburgalar
// uzaktan panele çizgili, açık bir ton verir: atılsalar panel koyulaşır, ayrı çizilseler üçgen kazancı yarıya iner.
// Dönen: üçgen → { col: alan ağırlıklı renk toplamı, ar: kaburgaların alanı, face: yüzün alanı }
function kaburgalariBoya(M, L, e) {
  const boya = new Map();
  for (const c of L) {
    if (c.tur !== 'ince') continue;
    const h = dayanak(c, L, e);
    if (!h) { if (c.tris.length === KUTU_UCGEN) c.tur = 'kutu'; continue; }                // dayanaksız ince kutu: olduğu gibi kalır
    const yuz = enYakinYuz(M, c, h, e), face = yuz.reduce((s, t) => s + ucgen(M, t).ar, 0), ar = c.d[0] * c.d[1];
    for (const t of yuz) {
      const B = boya.get(t) || { col: [0, 0, 0, 0], ar: 0, face };
      c.renk.forEach((x, k) => { B.col[k] += x * ar; }); B.ar += ar;
      boya.set(t, B);
    }
  }
  return boya;
}

// kutu parça olduğu gibi (döndürülmüş paneller yönünü korur); B: yüzüne karışan kaburgalar
function kutuyuYaz(M, c, boya, vert) {
  const { P, N, C, I } = M;
  for (const t of c.tris) {
    const B = boya.get(t), f = B ? Math.min(1, B.ar / B.face) : 0;
    for (let v = t; v < t + 3; v++) {
      const kendi = C ? renkOku(C, I[v]) : null;
      vert(oku(P, I[v]), N ? oku(N, I[v]) : [0, 1, 0], kendi && B ? kendi.map((x, j) => x * (1 - f) + B.col[j] / B.ar * f) : kendi);
    }
  }
}
// silindir/çanak → kendi kutusu (dış yüzler)
function doluyuYaz(c, vert) {
  const kose = (u) => EKSENLER.map((a) => (u[a] ? c.mx[a] : c.mn[a]));
  for (const [k0, k1, k2, k3, n] of YUZLER) for (const u of [k0, k1, k2, k0, k2, k3]) vert(kose(u), n, c.renk);
}
// Çıktı indekssiz; öznitelikler kaynakla aynı (konum, normal, renk; renk öğe boyu korunur: iki sürüm aynı gölgelendirici programını paylaşır).
// Üçgenler %40'tan az azalacaksa kaynağın kendisi döner.
export function farGeometry(geo) {
  const P = geo.attributes.position, C = geo.attributes.color, I = geo.index ? geo.index.array : Array.from({ length: P.count }, (_, i) => i);
  const M = { P, N: geo.attributes.normal, C, I }, { L, S } = parcalaraAyir(M), boya = kaburgalariBoya(M, L, PAY * S), oge = C ? C.itemSize : 0;
  const pos = [], nrm = [], col = [];
  const vert = (p, n, c) => { pos.push(...p); nrm.push(...n); if (oge) col.push(...c.slice(0, oge)); };
  for (const c of L) {                                      // küçük parça uzaktan görünmez; kaburga panele karıştı
    if (c.tur === 'kutu') kutuyuYaz(M, c, boya, vert); else if (c.tur === 'dolu') doluyuYaz(c, vert);
  }
  if (!pos.length || pos.length / 9 > KAZANC * I.length / 3) return geo;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  if (oge) g.setAttribute('color', new THREE.Float32BufferAttribute(col, oge));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
