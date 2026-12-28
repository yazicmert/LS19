// GLB dosyasını okur: gzip'i ve meshopt sıkıştırmasını açar, dokuları çözer. Model nesnesi { J, B, G }: J glTF'in kendi JSON'u, B açılmış bölümler
// (bufferView sırası → Uint8Array), G dokular (image sırası → ImageBitmap; çözülemeyen null: model dokusuz çizilir). İş parçacığında çalışır (isci.js).
// Yalnız modellerimizin kullandığı özellikler okunur: üçgen ağlar, WebP doku, meshopt, niceleme. Animasyon okunmaz. Sınama: test_model3b.js.
import { bolumCoz } from './cozucu.js';

export async function ac(buf) {                                              // sunucu .gz dosyasını kendisi açıp yollamış olabilir: ilk iki bayta bakılır
  const u = new Uint8Array(buf, 0, 2); if (u[0] !== 0x1f || u[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export function bolumleriAc(buf) {
  const V = new DataView(buf); if (buf.byteLength < 28 || V.getUint32(0, true) !== 0x46546c67 || V.getUint32(8, true) > buf.byteLength) throw new Error('GLB dosyası bozuk ya da yarım');
  const n = V.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bas = 28 + n, B = [];
  const al = (i) => {
    if (B[i]) return; const b = J.bufferViews[i], e = b.extensions && b.extensions.EXT_meshopt_compression, d = e || b, ofset = bas + (d.byteOffset || 0);
    B[i] = e ? bolumCoz(new Uint8Array(buf, ofset, e.byteLength), e) : new Uint8Array(buf.slice(ofset, ofset + b.byteLength));
  };
  const sayi = (i) => { if (i !== undefined && J.accessors[i].bufferView !== undefined) al(J.accessors[i].bufferView); };
  for (const m of J.meshes || []) for (const p of m.primitives) { sayi(p.indices); Object.values(p.attributes).forEach(sayi); }
  for (const s of J.skins || []) sayi(s.inverseBindMatrices);
  for (const d of J.nodes || []) Object.values(ornekler(d) || {}).forEach(sayi);
  return { J, B, resim: (J.images || []).map((r) => { const b = J.bufferViews[r.bufferView], o = bas + (b.byteOffset || 0); return new Uint8Array(buf, o, b.byteLength); }) };
}
export const ornekler = (d) => d.extensions && d.extensions.EXT_mesh_gpu_instancing && d.extensions.EXT_mesh_gpu_instancing.attributes;   // aynı ağın kopyalarının yerleri
export const dokuKaynagi = (J, t) => { const d = J.textures[t.index], w = d.extensions && d.extensions.EXT_texture_webp; return w ? w.source : d.source; };

// Üst üste binen (aynı düzlemdeki) yüzeylerde son çizilen görünür: dokulu malzeme düz renklinin üstüne çizilir (0: düz, 1: dokulu)
export const dokulu = (J, i) => +/"index"/.test(JSON.stringify((J.materials || [])[i] || 0));

// WebP başlığından boy: doku açılmadan GPU'da tutacağı yer bilinir (tanınmayan başlık: 1024)
export function webpBoy(u) {
  const V = new DataView(u.buffer, u.byteOffset, u.length), tur = V.getUint32(12, true);
  if (tur === 0x58385056) return [1 + (V.getUint32(24, true) & 0xffffff), 1 + (V.getUint32(26, true) >>> 8)];
  if (tur === 0x20385056) return [V.getUint16(26, true) & 0x3fff, V.getUint16(28, true) & 0x3fff];
  if (tur === 0x4c385056) { const b = V.getUint32(21, true); return [1 + (b & 0x3fff), 1 + ((b >>> 14) & 0x3fff)]; }
  return [1024, 1024];
}
export const dokuMB = (w, h) => w * h * 4 * 4 / 3 / 1048576;                 // RGBA, küçük kopyalarıyla
// en uzun kenar sınırı: bütün dokular bütçeye sığana dek yarıya iner (512'nin altına bütçe için inilmez). 0 bütçe: dokusuz
export function kenarSec(boylar, butceMB, azami = 4096) {
  if (!(butceMB > 0)) return 0;
  const tut = (k) => boylar.reduce((s, [w, h]) => { const o = Math.min(1, k / Math.max(w, h)); return s + dokuMB(w * o, h * o); }, 0);
  let k = azami; while (k > 512 && tut(k) > butceMB) k /= 2; return k;
}
async function dokuCoz(u, [w, h], kenar) {
  const o = kenar / Math.max(w, h), kucuk = o < 1 ? { resizeWidth: Math.max(1, Math.round(w * o)), resizeHeight: Math.max(1, Math.round(h * o)), resizeQuality: 'high' } : {};
  return createImageBitmap(new Blob([u], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...kucuk });
}
// secenek: { butceMB: bu modelin dokularına ayrılan yer, azami: en uzun kenar (GPU sınırı) }
export async function glbCoz(buf, { butceMB = Infinity, azami = 4096 } = {}) {
  const { J, B, resim } = bolumleriAc(await ac(buf)), boylar = resim.map(webpBoy), kenar = kenarSec(boylar, butceMB, azami), G = [];
  for (let i = 0; i < resim.length; i++) G.push(kenar ? await dokuCoz(resim[i], boylar[i], kenar).catch(() => null) : null);     // sırayla: hepsi birden açılırsa bellek şişer
  return { J, B, G };
}
export const tasinan = (m) => [...new Set(m.B.filter(Boolean).map((b) => b.buffer)), ...m.G.filter(Boolean)];
export const kapat = (m) => { for (const g of m.G) if (g) g.close(); };

const TUR = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const BOY = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, TAVAN = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
// sayı dizisi (accessor): dizi (bölümün tamamı), boyut, adim ve ofset (öğe sayısıyla), normal; oku(i, k): gerçek değer
export function dizi(m, i) {
  const a = m.J.accessors[i], T = TUR[a.componentType], b = m.B[a.bufferView], boyut = BOY[a.type], e = T.BYTES_PER_ELEMENT, bol = a.normalized ? TAVAN[a.componentType] : 1;
  const adim = (m.J.bufferViews[a.bufferView].byteStride || boyut * e) / e, ofset = (a.byteOffset || 0) / e, D = new T(b.buffer, b.byteOffset, Math.floor(b.byteLength / e));
  return { dizi: D, boyut, adim, ofset, adet: a.count, normal: !!a.normalized, tur: a.componentType, min: a.min, max: a.max, bol, oku: (n, k) => { const v = D[ofset + n * adim + k]; return bol > 1 ? Math.max(-1, v / bol) : v; } };
}
