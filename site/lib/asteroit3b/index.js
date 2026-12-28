// lookstar19'da asteroidlerin 3B çizimi: model kutusuna (lib/model3b/izleyici.js) asteroide özgü olanı verir: ışık eğrisi şekillerinin dosyası ve çözülmesi, yüzeyin rengi.
//   shapeUrl('433') → şeklin dosyası · sekilCoz('433') → dosyayı model biçimine çeviren işlev · KAYA → kendi rengi olmayan yüzeyin görünüşü
// Işık eğrisi şekilleri (DAMIT, CC BY 4.0) LS19'un gzip'li parçalarından (web/models/ast/damit) derlemede küçük dosyalara bölünür: public/models/damit/<kova>.bin
// (scripts/modeller.mjs). Asteroidin kovası adından bulunur, sayfa yalnız onu indirir. Kova biçimi: uint32 (LE) başlık uzunluğu, JSON başlık
// { des: [ofset, köşe, üçgen] } (ofset veri bölümünden), sonra int16[3·köşe] (1/BOLEN yarıçap), uint16[3·üçgen]. Tarayıcıya gider: veri içe aktarmaz.
import { normaller, sekilOku } from './sekil.js';

export const KOVA = 1024, BOLEN = 8000;
export const KAYA = { renk: [0.32314, 0.30499, 0.27889, 1], puruz: 0.92, dokuPuruz: 0.95 };      // #9a9690 (doğrusal); dokulu yüzey mat ve ametal
export const bucketOf = (des) => { let h = 2166136261; for (const c of String(des)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return String(h % KOVA).padStart(4, '0'); };
export const shapeUrl = (des) => `/models/damit/${bucketOf(des)}.bin`;
export function encodeBucket(items) {                                         // items: [des, köşe+yüz baytları (Uint8Array), köşe, üçgen]
  const head = {}; let off = 0;
  for (const [des, b, nv, nf] of items) { head[des] = [off, nv, nf]; off += b.length; }
  const h = new TextEncoder().encode(JSON.stringify(head)), out = new Uint8Array(4 + h.length + off);
  new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 4);
  let p = 4 + h.length; for (const [, b] of items) { out.set(b, p); p += b.length; }
  return out;
}
// → { pos: Float32Array (yarıçap 1; +Y dönme ekseni), index: Uint16Array }. DAMIT'te dönme ekseni +Z: (x, y, z) → (x, z, −y)
export function decodeShape(buf, des) {
  const n = new DataView(buf).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))[des];
  if (!m) throw new Error(`şekil yok: ${des}`);
  const s = sekilOku(buf, 4 + n + m[0], m[1], m[2], BOLEN), { pos } = s;
  for (let k = 0; k < pos.length; k += 3) [pos[k + 1], pos[k + 2]] = [pos[k + 2], -pos[k + 1]];
  return s;
}
// konumlar ve üçgenler → glb.js'in çözdüğü model biçimi
export function sekilModel({ pos, index }) {
  const N = normaller(pos, index), min = [Infinity, Infinity, Infinity], max = min.map((v) => -v), nv = pos.length / 3, bayt = (d) => new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  pos.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
  const sayi = (bufferView, componentType, type, count, ek) => ({ bufferView, componentType, type, count, ...ek });
  return { B: [pos, N, index].map(bayt), G: [], J: { scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], bufferViews: [{}, {}, {}], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 }] }],
    accessors: [sayi(0, 5126, 'VEC3', nv, { min, max }), sayi(1, 5126, 'VEC3', nv), sayi(2, 5123, 'SCALAR', index.length)] } };
}
export const sekilCoz = (des) => async (buf) => sekilModel(decodeShape(buf, des));
