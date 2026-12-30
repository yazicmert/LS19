// 3B model kitaplığı (js/model3b): node web/test/test_model3b.js
//  1) meshopt çözücümüz meshoptimizer'ın kendi çözücüsüyle (lib/) bayt bayt aynı  2) three ağacı GLTFLoader'ın kurduğuyla aynı (yerel bütün modeller)
//  3) yükleyici: yeniden deneme, susan sunucu, iptal, sıra; bozuk dosya  4) doku bütçesi  5) site/lib/model3b ile ortak dosyalar aynı
import { register } from 'node:module';
import fs from 'fs';
import zlib from 'zlib';
register('./importmap_loader.mjs', import.meta.url);
globalThis.self ??= globalThis; globalThis.Image = class { set src(v) { this.height = 1; queueMicrotask(() => this.onload()); } };
const resimler = []; globalThis.createImageBitmap = async (b, s) => { resimler.push(s); return { width: s.resizeWidth || b.size, height: s.resizeHeight || 1, close() {} }; };
const THREE = await import('three'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { bolumCoz } = await import('../js/model3b/cozucu.js'), { bolumleriAc, glbCoz, dizi, kenarSec, webpBoy, dokuMB } = await import('../js/model3b/glb.js'), { normalOnar } = await import('../js/model3b/onar.js'), { ucAgaci } = await import('../js/model3b/uc.js'), { AYAR, coz, modelYukle } = await import('../js/model3b/yukle.js');
let fail = 0; const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek ? ' — ' + ek : ''}`); if (!ok) fail++; };
const KOK = new URL('../models/', import.meta.url), oku = (f) => { const b = fs.readFileSync(new URL(f, KOK)), c = f.endsWith('.gz') ? zlib.gunzipSync(b) : b; return c.buffer.slice(c.byteOffset, c.byteOffset + c.length); };
const L = ['', 'ksc/', 'rockets/', 'fam/', 'sats/', 'ast/'].flatMap((d) => (fs.existsSync(new URL(d, KOK)) ? fs.readdirSync(new URL(d, KOK)).filter((f) => /\.glb(\.gz)?$/.test(f)).map((f) => d + f) : []));

{
  await MeshoptDecoder.ready; let n = 0; const fark = [];
  for (const f of L) {
    const buf = oku(f), { J } = bolumleriAc(buf), bas = 28 + new DataView(buf).getUint32(12, true), kul = new Set(J.meshes.flatMap((m) => m.primitives.flatMap((p) => [p.indices, ...Object.values(p.attributes)])).filter((i) => i !== undefined).map((i) => J.accessors[i].bufferView));
    for (const i of kul) { const e = (J.bufferViews[i].extensions || {}).EXT_meshopt_compression; if (!e) continue; const K = new Uint8Array(buf, bas + (e.byteOffset || 0), e.byteLength), R = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(R, e.count, e.byteStride, K, e.mode, e.filter); n++; if (Buffer.compare(R, bolumCoz(K, e))) fark.push(`${f}:${i}`); }
  }
  check('meshopt: bütün bölümler meshoptimizer ile bayt bayt aynı', n > 50 && !fark.length, `${L.length} dosya, ${n} bölüm${fark.length ? ', farklı: ' + fark.slice(0, 5) : ''}`);
}
{
  // iki ağacı düğüm düğüm karşılaştırır; ilk farkın yolunu döndürür
  const deger = (v) => (v && v.isTexture ? ['doku', v.image.width, v.colorSpace, v.wrapS, v.wrapT, v.minFilter, v.magFilter, v.flipY, ...v.offset, ...v.repeat] : v && v.toArray ? v.toArray() : v);
  const ALAN = ['type', 'name', 'color', 'emissive', 'metalness', 'roughness', 'map', 'normalMap', 'metalnessMap', 'roughnessMap', 'normalScale', 'side', 'transparent', 'depthWrite', 'opacity', 'vertexColors', 'flatShading', 'alphaTest', 'ior', 'specularIntensity', 'specularColor', 'clearcoat', 'clearcoatRoughness', 'userData'];
  // GRACE'te aynı görsel hem renk hem normal: GLTFLoader ikisini de sRGB okuyor, bizimki normali (belirtimdeki gibi) doğrusal
  const eskisi = (m, k) => (k === 'normalMap' ? JSON.stringify(deger(m[k])).replace('"srgb"', '""') : JSON.stringify(deger(m[k])));
  const ayni = (a, b, yol = '') => {
    const s = (x) => JSON.stringify(x), Y = `${yol}/${a.name || a.type}`; if (a.type !== b.type || a.name !== b.name || s(a.userData) !== s(b.userData) || a.children.length !== b.children.length) return `${Y} düğüm: ${a.type} ${a.name} ${s(a.userData)} ${a.children.length} | ${b.type} ${b.name} ${s(b.userData)} ${b.children.length}`;
    if (a.matrixWorld.elements.some((v, i) => v !== b.matrixWorld.elements[i])) return `${Y} yer`;
    if (a.isMesh) {
      for (const k of ALAN) if ((k !== 'normalScale' || a.material.normalMap) && eskisi(a.material, k) !== s(deger(b.material[k]))) return `${Y} malzeme ${k}: ${s(deger(a.material[k]))} ${s(deger(b.material[k]))}`;
      const A = a.geometry, B = b.geometry; for (const k of ['position', 'normal', 'uv', 'color', 'tangent']) { const p = A.attributes[k], q = B.attributes[k]; if (!p !== !q) return `${Y} ${k} yok`; if (p) { if (p.count !== q.count || p.normalized !== q.normalized) return `${Y} ${k}`; for (let i = 0; i < p.count; i++) for (let e = 0; e < p.itemSize; e++) if (p.getComponent(i, e) !== q.getComponent(i, e)) return `${Y} ${k}[${i}]`; } }
      if (!A.index !== !B.index || (A.index && (A.index.count !== B.index.count || A.index.array.some((v, i) => v !== B.index.array[i])))) return `${Y} dizin`;
    }
    for (let i = 0; i < a.children.length; i++) { const h = ayni(a.children[i], b.children[i], Y); if (h) return h; } return null;
  };
  const fark = []; for (const f of L) { const buf = oku(f), e = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.slice(0), '')).scene, y = ucAgaci(THREE, await glbCoz(buf)); e.updateMatrixWorld(true); const h = ayni(e, y); if (h) fark.push(`${f}: ${h}`); }
  check('three ağacı GLTFLoader ile aynı: düğüm, yer, ağ, malzeme, doku ayarı', !fark.length, fark.length ? `${fark.length} dosya; ${fark.slice(0, 4).join(' | ')}` : `${L.length} dosya`);
}
{
  Object.assign(AYAR, { susma: 60, aralik: [5, 5] }); const eski = globalThis.fetch, dosya = oku('stage.glb'); let n = 0, plan = [], acik = 0, enCok = 0;
  const yanit = (s) => (s === 200 ? new Response(dosya.slice(0)) : new Response('x', { status: s }));
  globalThis.fetch = async (u, { signal }) => {
    n++; const p = plan.shift() ?? 200; acik++; enCok = Math.max(enCok, acik);
    try { if (p === 'kop') throw new TypeError('ağ'); if (p === 'sus') await new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason))); if (p === 'yari') return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(100)); signal.addEventListener('abort', () => c.error(signal.reason)); } })); await new Promise((r) => setTimeout(r, 2)); return yanit(p); } finally { acik--; }
  };
  const dene = async (p, s) => { plan = p; n = 0; return [await modelYukle('a.glb', s).then((m) => (m.J.meshes ? 'tamam' : '?'), (e) => e.message), n]; }, S = async (p) => (await dene(p)).join();
  check('yükleyici: kopma, 503 ve yanıtsız sunucu yeniden denenir', await S(['kop', 503]) === 'tamam,3' && await S(['sus']) === 'tamam,2' && await S(['yari']) === 'tamam,2');
  check('yükleyici: üç denemeden sonra hata verir, 404 denenmez', await S([503, 503, 503]) === 'HTTP 503,3' && await S([404]) === 'HTTP 404,1' && await S(['sus', 'sus', 'sus']) === 'sunucu yanıt vermiyor,3');
  const K = new AbortController(); setTimeout(() => K.abort(new Error('kapandı')), 10); check('yükleyici: iptal inen işi hemen bırakır, yeniden denemez', (await dene(['sus', 200], { iptal: K.signal })).join() === 'kapandı,1');
  plan = []; enCok = 0; const sira = []; await Promise.all(Array.from({ length: 9 }, (_, i) => modelYukle('b.glb', { oncelik: i === 8 ? 5 : 0 }).then(() => sira.push(i)))); check('yükleyici: aynı anda en çok dört dosya, öncelikli öne geçer', enCok === 4 && sira.indexOf(8) <= 5, `${enCok}; ${sira}`);
  globalThis.fetch = async () => new Response('<html>'.repeat(20)); check('yükleyici: GLB olmayan ve yarım dosya hata verir', /bozuk/.test(await modelYukle('c').catch((e) => e.message)) && /bozuk/.test(await coz(dosya.slice(0, 3000)).catch((e) => e.message)));
  globalThis.fetch = async () => new Response(zlib.gzipSync(Buffer.from(dosya))); check('yükleyici: gzip dosyayı açar', !!(await modelYukle('d.glb.gz')).J.meshes); globalThis.fetch = eski;
}
{
  const B = Array(20).fill([1024, 1024]); check('doku bütçesi: sığana dek yarıya iner, 512 altına inmez, 0 bütçe dokusuz', kenarSec(B, 200) === 4096 && kenarSec(B, 32) === 512 && kenarSec(B, 1) === 512 && kenarSec(B, 0) === 0 && kenarSec(B, 200, 256) === 256 && Math.round(dokuMB(1024, 1024) * 3) === 16);
  const L16 = (s) => { const u = new Uint8Array(34), V = new DataView(u.buffer); s(V); return webpBoy(u).join(); };
  check('WebP boyu başlıktan: VP8X, VP8, VP8L', L16((V) => { V.setUint32(12, 0x58385056, true); V.setUint16(24, 1023, true); V.setUint16(27, 511, true); }) === '1024,512' && L16((V) => { V.setUint32(12, 0x20385056, true); V.setUint16(26, 300, true); V.setUint16(28, 200, true); }) === '300,200' && L16((V) => { V.setUint32(12, 0x4c385056, true); V.setUint32(21, 99 | 49 << 14, true); }) === '100,50');
  resimler.length = 0; const m = await glbCoz(oku('lander.glb'), { butceMB: 1 }), d = dizi(m, m.J.meshes[0].primitives[0].attributes.POSITION); check('doku: bütçe aşılınca tarayıcıdan küçük boy istenir; normalli dizi gerçek değere döner', resimler.length === m.J.images.length && resimler.some((s) => s.resizeWidth === 512) && Math.abs(d.oku(0, 0)) <= 1);
}
{
  // her üçgenin köşeleri: yer (sırasıyla) ve köşe normalinin yüzle yaptığı açı 45°'yi geçen alan payı
  const bak = (m) => {
    const yer = []; let A = 0, K = 0; for (const g of m.J.meshes) for (const p of g.primitives) {
      const P = dizi(m, p.attributes.POSITION), N = dizi(m, p.attributes.NORMAL), I = dizi(m, p.indices);
      for (let i = 0; i < I.adet; i += 3) {
        const k = [0, 1, 2].map((j) => I.dizi[I.ofset + i + j]), [a, b, c] = k.map((n) => [0, 1, 2].map((e) => P.oku(n, e))), u = b.map((v, e) => v - a[e]), w = c.map((v, e) => v - a[e]); yer.push(...a, ...b, ...c);
        const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const n of k) { const l = Math.hypot(...f); A += l; if (Math.abs(f[0] * N.oku(n, 0) + f[1] * N.oku(n, 1) + f[2] * N.oku(n, 2)) < 0.69 * l) K += l; }
      }
    }
    return { yer, pay: K / A };
  };
  const m = bolumleriAc(oku('sats/iss.glb.gz')), once = bak(m), sonra = bak(normalOnar(m));
  check('normal onarımı: UUİ yüzeyinin yarısından çoğunda 45°\'yi aşan köşe normali kalmaz, üçgenler yerinde', once.pay > 0.5 && sonra.pay < 0.001 && once.yer.length === sonra.yer.length && once.yer.every((v, i) => v === sonra.yer[i]), `${once.pay.toFixed(3)} → ${sonra.pay.toFixed(5)}`);
  const s = bolumleriAc(oku('lander.glb')), n0 = s.J.accessors.length, y = bolumleriAc(oku(L.find((f) => f.startsWith('ast/')))), n1 = y.J.accessors.length; normalOnar(s); normalOnar(y);
  check('normal onarımı: bozuk olmayan ağ (asteroit) olduğu gibi kalır', s.J.accessors.length > n0 && y.J.accessors.length === n1);
}
{
  const S = new URL('../../site/lib/model3b/', import.meta.url), W = new URL('../js/model3b/', import.meta.url), farkli = !fs.existsSync(S) ? [] : fs.readdirSync(W).filter((f) => !fs.existsSync(new URL(f, S)) || fs.readFileSync(new URL(f, W), 'utf8') !== fs.readFileSync(new URL(f, S), 'utf8'));
  check('ortak dosyalar site/lib/model3b ile aynı (site kopyası varsa)', !farkli.length, farkli.join(', '));
}
console.log(fail ? `\n${fail} HATA` : '\nTümü geçti'); process.exit(fail ? 1 : 0);
