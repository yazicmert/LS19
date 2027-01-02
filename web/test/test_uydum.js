// Kendi uydum: model okuma, ölçek, düşmanca dosyalar, saklama ve ayrılma (Node 20+): cd web && node test/test_uydum.js
//  1) arac3b/agcoz.js: STL (ikili, renkli, metin) ve OBJ ağı three.js'in kendi yükleyicileriyle aynı; bozuk ve dev dosyalar bellek ayrılmadan reddedilir
//  2) arac3b/kullanici.js: dönük parçada gerçek boy; GLB'nin ışığı sahneye girmez; döngülü/derin düğüm, çok parça, dev doku reddedilir; indirme sınırı
//  3) stepwork.js: gerçek STEP dosyaları gerçek dönüştürücüyle; renk başına tek ağ, alan ve renkler korunur
//  4) usersat.js: üst üste gelen değişiklikler birbirini ezmez, silinen model geri gelmez, ad kod noktasıyla kesilir, bozuk zip
//  5) ayrılma: konum ayrılma anına bağlı (kare aralığından bağımsız); Clohessy–Wiltshire doğrusal olmayan iki cisim tümleviyle uyumlu
import fs from 'node:fs';
import vm from 'node:vm';
import { register, createRequire } from 'node:module';
register('./importmap_loader.mjs', import.meta.url);
globalThis.self = globalThis; if (!globalThis.ProgressEvent) globalThis.ProgressEvent = class {};

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const hata = (f) => Promise.resolve().then(f).then(() => 'yok', (e) => e.message);
const uyari = console.warn; console.warn = () => {};

// sahte IndexedDB: işlemler sırayla, istekler ayrı görevlerde (gerçekteki gibi eşzamansız)
{
  const depo = new Map(); globalThis.kotaDolu = false; let kuyruk = Promise.resolve();
  const tx = () => {
    const T = { oncomplete: null }, is = []; let acik = true;
    const istek = (f) => { const q = {}; is.push(() => { q.result = f(); if (q.onsuccess) q.onsuccess(); }); return q; };
    T.objectStore = () => ({ get: (k) => istek(() => { const r = depo.get(k); return r && { ...r }; }), put: (v, k) => istek(() => { if (globalThis.kotaDolu) { T.error = new Error('QuotaExceededError'); is.length = 0; T.oncomplete = T.onabort; return; } depo.set(k, { ...v }); }), delete: (k) => istek(() => { depo.delete(k); }) });
    kuyruk = kuyruk.then(async () => { while (acik) { await new Promise((r) => setTimeout(r, 1)); const f = is.shift(); if (f) f(); else acik = false; } if (T.oncomplete) T.oncomplete(); });
    return T;
  };
  globalThis.indexedDB = { open: () => { const r = {}; setTimeout(() => { r.result = { transaction: tx, close() {} }; r.onsuccess(); }, 1); return r; } };
}
const THREE = await import('../lib/three.module.js'), M = await import('../js/arac3b/kullanici.js'), U = await import('../js/usersat.js'), A = await import('../js/arac3b/agcoz.js');
const { STLLoader } = await import('../lib/addons/loaders/STLLoader.js'), { OBJLoader } = await import('../lib/addons/loaders/OBJLoader.js');
const metin = (s) => new TextEncoder().encode(s).buffer;
const fark = (a, b) => { if (a.length !== b.length) return Infinity; let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };

// ---------------------------------------------------------------- 1) STL / OBJ
const simit = new THREE.TorusKnotGeometry(3, 0.8, 90, 12), dz = simit.toNonIndexed().attributes.position.array;
const stl = (P, n = P.length / 9, ust = '', renk = null) => { const k = P.length / 9, b = new ArrayBuffer(84 + 50 * k), v = new DataView(b); new Uint8Array(b).set(new TextEncoder().encode(ust)); v.setUint32(80, n, true); for (let f = 0; f < k; f++) { for (let i = 0; i < 9; i++) v.setFloat32(84 + 50 * f + 12 + 4 * i, P[9 * f + i], true); if (renk) v.setUint16(84 + 50 * f + 48, renk(f), true); } return b; };
{
  const b = stl(dz), a = A.stlCoz(b), t = new STLLoader().parse(b); t.computeVertexNormals();
  const r = stl(dz, dz.length / 9, 'COLOR=@ `\x7f', (f) => (f % 3 ? (f * 37) & 0x7fff : 0x8000)), ar = A.stlCoz(r), tr = new STLLoader().parse(r);
  let s = 'solid parca\n'; for (let f = 0; f < 200; f++) { s += 'facet normal 0 0 0\n outer loop\n'; for (let k = 0; k < 3; k++) s += `  vertex ${dz[9 * f + 3 * k].toExponential(6)} ${dz[9 * f + 3 * k + 1]} ${dz[9 * f + 3 * k + 2]}\n`; s += ' endloop\nendfacet\n'; } s += 'endsolid parca\n';
  const am = A.stlCoz(metin(s)), tm = new STLLoader().parse(metin(s));
  const d = [fark(a.konum, t.attributes.position.array), fark(a.normal, t.attributes.normal.array), fark(ar.renk, tr.attributes.color.array), fark(am.konum, tm.attributes.position.array)];
  t.computeBoundingBox(); const kutu = Math.max(fark(a.kutu[0], t.boundingBox.min.toArray()), fark(a.kutu[1], t.boundingBox.max.toArray()));
  check('STL: ikili, yüz renkli (Magics) ve metin dosyada köşe, normal, renk ve sınır kutusu three.js STLLoader ile aynı', d[0] === 0 && d[1] < 2e-6 && d[2] < 1e-6 && d[3] < 1e-6 && kutu === 0, `en büyük fark ${d.map((x) => x.toExponential(1)).join(' ')}`);
}
{
  const P = simit.attributes.position, N = simit.attributes.normal, ix = simit.index.array; let s = '# deneme\no dugum\n';
  for (let i = 0; i < P.count; i++) s += `v ${P.getX(i)} ${P.getY(i)} ${P.getZ(i)}\nvn ${N.getX(i)} ${N.getY(i)} ${N.getZ(i)}\n`;
  for (let i = 0; i < ix.length; i += 3) s += `f ${ix[i] + 1}//${ix[i] + 1} ${ix[i + 1] + 1}//${ix[i + 1] + 1} ${ix[i + 2] - P.count}//${ix[i + 2] - P.count}\n`;
  const a = A.objCoz(metin(s)), t = new OBJLoader().parse(s).children[0].geometry; t.center();
  const c = a.kutu[0].map((x, i) => (x + a.kutu[1][i]) / 2);
  check('OBJ: eksi dizinli ve normalli ağ three.js OBJLoader ile aynı (merkeze taşınmış)', fark(a.konum, t.attributes.position.array) < 2e-6 && fark(a.normal, t.attributes.normal.array) < 1e-5 && Math.hypot(...c) < 1e-6, `konum ${fark(a.konum, t.attributes.position.array).toExponential(1)}`);
  const k = A.objCoz(metin('v 1000000 0 0\nv 1000000.01 0 0\nv 1000000.01 0.01 0\nv 1000000 \\\n 0.01 0\nv 9e9 0 0\nf 1 2 3 4\nl 1 5\nf 1 2 77\nf 1 1 2\n'));
  check('OBJ: çokgen yelpazeyle üçgenlenir, "\\" ile bölünmüş satır okunur; çizginin uzak ucu ölçeği bozmaz; olmayan köşeli ve alansız üçgen atılır; uzak başlangıçta 1 cm\'lik kenar 1e-6 bağıl doğrulukla',
    k.konum.length === 18 && Math.abs(k.kutu[1][0] - k.kutu[0][0] - 0.01) < 1e-8, `${k.konum.length / 9} üçgen, kenar ${k.kutu[1][0] - k.kutu[0][0]}`);
}
{
  const t0 = performance.now(), h = [await hata(() => A.stlCoz(stl(dz.slice(0, 18), 4e9))), await hata(() => A.stlCoz(stl(dz.slice(0, 18), 9e5))), await hata(() => A.stlCoz(new ArrayBuffer(10))), await hata(() => A.stlCoz(stl(new Float32Array(18).fill(1)))), await hata(() => A.objCoz(metin('v 0 0 0\nv 1 0 0\nl 1 2\n')))], ms = performance.now() - t0;
  const P = dz.slice(0, 27); P[4] = NaN; P[13] = Infinity; const a = A.stlCoz(stl(P));
  check('bozuk dosyalar: üstbilgide 4 milyar üçgen ve yarım dosya bellek ayrılmadan "bozuk"; yüzeysiz "bos"; sonlu olmayan köşeli üçgen atılır, ölçek sonlu kalır', h.join() === 'bozuk,bozuk,bozuk,bos,bos' && ms < 500 && a.konum.length === 9 && [...a.kutu[0], ...a.kutu[1]].every(Number.isFinite), h.join());
  let s = 'v 0 0 0\nv 1 0 0\nv 0 1 0\n' + ('f' + ' 1 2 3'.repeat(5000) + '\n').repeat(120);
  check('OBJ: 1,5 milyon üçgen sınırı okurken uygulanır', (await hata(() => A.objCoz(metin(s)))) === 'ucgen');
}

// ---------------------------------------------------------------- 2) GLB ve ölçek
const glb = (j, bin = new Uint8Array(0)) => { const t = new TextEncoder().encode(JSON.stringify(j)), a = (t.length + 3) & ~3, b = (bin.length + 3) & ~3, o = new Uint8Array(20 + a + (b ? 8 + b : 0)), v = new DataView(o.buffer); v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, o.length, true); v.setUint32(12, a, true); v.setUint32(16, 0x4e4f534a, true); o.fill(32, 20, 20 + a); o.set(t, 20); if (b) { v.setUint32(20 + a, b, true); v.setUint32(24 + a, 0x004e4942, true); o.set(bin, 28 + a); } return o.buffer; };
const kure = new Float32Array(new THREE.SphereGeometry(1, 48, 32).toNonIndexed().attributes.position.array), kb = new Uint8Array(kure.buffer), S = Math.SQRT1_2 * Math.SQRT1_2;
const T = (o = {}) => ({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, rotation: [Math.sin(Math.PI / 8), 0, 0, Math.cos(Math.PI / 8)] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: kure.length / 3, type: 'VEC3', min: [-1, -1, -1], max: [1, 1, 1] }], bufferViews: [{ buffer: 0, byteLength: kb.length }], buffers: [{ byteLength: kb.length }], ...o });
const enUzun = (kap) => { kap.updateMatrixWorld(true); const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], v = new THREE.Vector3(); kap.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); v.toArray().forEach((x, k) => { b[k] = Math.min(b[k], x); b[k + 3] = Math.max(b[k + 3], x); }); } }); return Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * 1000; };
{
  const cift = T(); cift.nodes = [{ children: [1], rotation: [0.5, 0.5, 0, S * Math.SQRT2] }, { mesh: 0, scale: [1, 1, 3], rotation: [0, 0.38268343, 0, 0.92387953] }];
  const b1 = enUzun(M.modelOlcekle((await M.modelAl(glb(T(), kb), 'glb')).g, 5)), b2 = enUzun(M.modelOlcekle((await M.modelAl(glb(cift, kb), 'glb')).g, 5));
  const eski = new THREE.Box3().setFromObject((await M.modelAl(glb(T(), kb), 'glb')).g).getSize(new THREE.Vector3());
  check('gerçek boy: düğümü dönük küre ve iç içe dönük elipsoit tam 5 m çizilir', Math.abs(b1 - 5) < 1e-5 && Math.abs(b2 - 5) < 1e-5, `${b1.toFixed(6)} m, ${b2.toFixed(6)} m; köşe kutusuyla ${(10 / Math.max(eski.x, eski.y, eski.z)).toFixed(2)} m olurdu`);
}
{
  const isik = T({ extensionsUsed: ['KHR_lights_punctual'], extensions: { KHR_lights_punctual: { lights: [{ type: 'directional', intensity: 1e5 }] } }, cameras: [{ type: 'perspective', perspective: { yfov: 1, znear: 0.1 } }] });
  isik.nodes = [{ extensions: { KHR_lights_punctual: { light: 0 } }, translation: [4, 0, 0], children: [1, 2] }, { mesh: 0 }, { camera: 0 }];
  const { g, ucgen } = await M.modelAl(glb(isik, kb), 'glb'); let yasak = 0, x = NaN; g.updateMatrixWorld(true); g.traverse((o) => { if (o.isLight || o.isCamera) yasak++; if (o.isMesh) x = o.matrixWorld.elements[12]; });
  check('GLB ışığı ve kamerası sahneye girmez; ışık düğümünün altındaki parça yerinde kalır', yasak === 0 && ucgen === kure.length / 9 && x === 4, JSON.stringify({ yasak, ucgen, x }));
}
{
  const dongu = T(); dongu.nodes = [{ mesh: 0, children: [1] }, { children: [0] }];
  const derin = T(); derin.nodes = Array.from({ length: 3000 }, (_, i) => (i < 2999 ? { children: [i + 1] } : { mesh: 0 }));
  const bomba = T({ accessors: [{ ...T().accessors[0], count: 3 }] }); bomba.nodes = Array.from({ length: 30000 }, () => ({ mesh: 0 })); bomba.scenes = [{ nodes: bomba.nodes.map((_, i) => i) }];
  const png = new Uint8Array(33), pv = new DataView(png.buffer); pv.setUint32(0, 0x89504e47); pv.setUint32(16, 40000); pv.setUint32(20, 40000);
  const jpg = new Uint8Array(60); jpg.set([255, 216, 255, 225, 0, 10], 0); jpg.set([255, 194, 0, 17, 8, 0x20, 0x01, 0x10, 0], 14);
  const doku = T({ images: [{ uri: 'data:image/png;base64,' + Buffer.from(png).toString('base64') }] }), doku2 = T({ images: [{ bufferView: 1, mimeType: 'image/jpeg' }] }); doku2.bufferViews.push({ buffer: 0, byteOffset: kb.length, byteLength: jpg.length }); const iki = new Uint8Array(kb.length + jpg.length); iki.set(kb); iki.set(jpg, kb.length);
  const h = []; for (const [j, b] of [[dongu, kb], [derin, kb], [bomba, kb], [doku, kb], [doku2, iki]]) h.push(await hata(() => M.modelAl(glb(j, b), 'glb')));
  check('düşmanca GLB: döngülü ve 3000 kat derin düğüm "GLB bozuk", 30 000 çizim çağrısı "parca", 40 000 piksellik PNG ve 8193 piksellik JPEG "doku"', h.join() === 'GLB bozuk,GLB bozuk,parca,doku,doku', h.join());
  const webp = await import('node:fs').then((f) => f.readFileSync(new URL('../textures/stars_lo.webp', import.meta.url))).catch(() => null), b = webp && M.gorselBoyu(new Uint8Array(webp));
  check('WebP boyutu üstbilgiden okunur', !webp || (b && b[0] >= 512 && b[0] === 2 * b[1]), String(b));
}
{
  const f0 = globalThis.fetch; let okunan = 0; const akis = (n) => new ReadableStream({ pull(c) { if (n-- > 0) { okunan++; c.enqueue(new Uint8Array(1e6)); } else c.close(); } });
  globalThis.fetch = async (u, o) => ({ ok: true, headers: new Headers(), body: akis(u === 'dev' ? 500 : 3), sinyal: o.signal });
  const h = await hata(() => M.modelIndir('dev')), dur = okunan, iyi = await M.modelIndir('iyi'); globalThis.fetch = f0;
  check('paylaşılan model: uzunluk bildirilmese de 40 MB\'ı geçince indirme kesilir', h === 'boyut' && dur < 45 && iyi.byteLength === 3e6, `${dur} MB okundu`);
}

// ---------------------------------------------------------------- 3) STEP
const occtK = new URL('../lib/occt/occt-import-js.js', import.meta.url), ornek = new URL('../../node_modules/occt-import-js/test/testfiles/', import.meta.url);
if (fs.existsSync(occtK) && fs.existsSync(ornek)) {
  const kaynak = fs.readFileSync(new URL('../js/arac3b/stepwork.js', import.meta.url), 'utf8');
  const wasm = fs.readFileSync(new URL('../lib/occt/occt-import-js.wasm', import.meta.url)), fabrika = vm.runInThisContext(`(function (module, exports, require, __dirname, __filename) { ${fs.readFileSync(occtK, 'utf8')}; return occtimportjs; })`)({}, {}, createRequire(import.meta.url), '', '');
  let ham = null, gelen = null; const cev = await fabrika({ wasmBinary: wasm });
  const is = { location: { href: 'http://yerel/js/arac3b/stepwork.js' }, importScripts() {}, occtimportjs: async () => ({ ReadFile: (...a) => (ham = cev.ReadFile(...a)) }), postMessage: (m) => { gelen = m; } };
  vm.runInThisContext(`(function (self) { ${kaynak} })`)(is);
  const oku = async (f, bicim = 'step') => { const b = f instanceof Uint8Array ? f : fs.readFileSync(new URL(f, ornek)); await is.onmessage({ data: { bicim, buf: b.buffer.slice(b.byteOffset, b.byteOffset + b.length) } }); return gelen; };
  const alan = (P, ix, a = 0, b = ix.length / 3) => { let t = 0; for (let i = 3 * a; i < 3 * b; i += 3) { const p = [0, 1, 2].map((k) => [0, 1, 2].map((e) => P[3 * ix[i + k] + e])), u = p[1].map((x, e) => x - p[0][e]), w = p[2].map((x, e) => x - p[0][e]); t += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } return t; };
  const as1 = await oku('cax-if/as1_pe_203.stp'), parca = as1.parca, yuz = ham.meshes.reduce((s, m) => s + Math.max(1, m.brep_faces.length), 0);
  const a0 = ham.meshes.reduce((s, m) => s + alan(m.attributes.position.array, m.index.array), 0), a1 = parca.reduce((s, p) => s + alan(p.konum, p.indis), 0), n0 = ham.meshes.reduce((s, m) => s + m.index.array.length, 0), n1 = parca.reduce((s, p) => s + p.indis.length, 0);
  check('STEP montajı (as1): bütün üçgenler ve yüzey alanı korunur, renk başına tek ağ', as1.ok && n0 === n1 && Math.abs(a1 / a0 - 1) < 1e-6 && new Set(parca.map((p) => String(p.renk))).size === parca.length, `${ham.meshes.length} parça, ${yuz} yüz → ${parca.length} ağ; ${n1 / 3} üçgen, alan farkı ${(a1 / a0 - 1).toExponential(1)}`);
  // yüz rengi: yapay montaj — 2 parça, birinin iki yüzü ayrı renkte
  const kup = new THREE.BoxGeometry(1, 2, 3), m0 = (renk, yuzler) => ({ color: renk, attributes: { position: { array: [...kup.attributes.position.array] } }, index: { array: [...kup.index.array] }, brep_faces: yuzler });
  is.occtimportjs = null; const eskiOku = cev.ReadFile; cev.ReadFile = () => ({ success: true, meshes: [m0([1, 0, 0], [{ first: 4, last: 5, color: [0, 0, 1] }, { first: 0, last: 1, color: [0, 1, 0] }, { first: 2, last: 3, color: null }]), m0([0, 0, 1], []), m0(null, [])] });
  const y = (await oku(new Uint8Array(1))).parca; cev.ReadFile = eskiOku; const R = Object.fromEntries(y.map((p) => [String(p.renk), p]));
  const nk = R['0,1,0'], nOk = y.every((p) => { for (let i = 0; i < p.normal.length; i += 3) if (Math.abs(Math.hypot(p.normal[i], p.normal[i + 1], p.normal[i + 2]) - 1) > 1e-6) return false; return true; });
  check('yüz renkleri: kendi rengi olan yüzler ayrı ağda, aynı renkli parça ve yüz birleşir, kalan yüzler parça renginde; normaller birim', y.length === 4 && R['1,0,0'].indis.length === 24 && nk.indis.length === 6 && nk.konum.length === 12 && R['0,0,1'].indis.length === 6 + 36 && R.null.indis.length === 36 && nOk && [...nk.konum].filter((_, i) => i % 3 === 0).every((x) => x === 0.5), y.map((p) => `${p.renk}: ${p.indis.length / 3}`).join(' | '));
  const g = M.cadGrup(y), kap = M.modelOlcekle(M.cadGrup((await oku('cube-units/cube-in.step')).parca), 0.3);
  check('CAD ağı sahneye: renk başına bir çizim çağrısı; inç birimli küp de girilen boya ölçeklenir', g.children.length === 4 && !g.userData.boyanir && Math.abs(enUzun(kap) - 0.3) < 1e-6, `${enUzun(kap).toFixed(6)} m`);
  check('STEP olmayan dosya: "cad"', (await oku(new TextEncoder().encode('ISO-10303-21; bozuk'))).hata === 'cad');
} else console.log('ATLANDI STEP (web/lib/occt ya da node_modules yok)');

// ---------------------------------------------------------------- 4) saklama
{
  const dosya = { name: 'uydu.stl', size: 1000, arrayBuffer: async () => stl(dz) };
  globalThis.kotaDolu = true; const dolu = await hata(() => U.uydumYukle(dosya, { onay: true })); globalThis.kotaDolu = false;
  check('yer yokken sağlam dosyaya "bozuk" denmez: "depo"', dolu === 'depo' && U.uydum() === null, dolu);
  await U.uydumYukle(dosya, { onay: true, boy: 3 });
  await Promise.all([U.uydumGuncelle({ ad: 'Yeni ad' }), U.uydumGuncelle({ boy: 12 }), U.uydumUretildi(111, 'k'), U.uydumUretildi(222), U.uydumGuncelle({ renk: U.RENKLER[2] })]);
  const r = await U.uydumKayit();
  check('üst üste gelen ad, boy, renk ve üretim kayıtlarının hiçbiri kaybolmaz', r.ad === 'Yeni ad' && r.boy === 12 && r.renk === U.RENKLER[2] && r.uretim.join() === '111,222' && r.kurgu === 'k' && U.uydum().boy === 12, JSON.stringify({ ad: r.ad, boy: r.boy, uretim: r.uretim }));
  const cad = { ...r, bicim: 'step', ozet: 'x1' }, ag = [{ renk: null, konum: new Float32Array(dz.slice(0, 9)), normal: new Float32Array(9).fill(1), indis: new Uint32Array([0, 1, 2]) }];
  await U.uydumAgYaz('x1', ag); const { g, ucgen } = await M.uydumModel(cad);
  check('STEP\'in üçgen ağı saklanır: sonraki fragmanda dönüştürücü çalışmaz; başka modelin ağı kullanılmaz', ucgen === 1 && g.children.length === 1 && (await U.uydumAg('x2')) === null);
  const gec = U.uydumGuncelle({ boy: 5 }); const sil = U.uydumSil(), sonra = U.uydumGuncelle({ boy: 7 }); await Promise.all([gec, sil, sonra]);
  check('kaldırılan model bekleyen bir yazmayla geri gelmez, ağı da silinir', (await U.uydumKayit()) === undefined && U.uydum() === null && (await sonra) === null && (await U.uydumAg('x1')) === null);
  const ad = U.ayarSuz({ ad: 'a'.repeat(39) + '\u{1F6F0}b' }).ad, yarim = U.ayarSuz({ ad: 'a\ud83db\uffff' }).ad;
  check('ad kod noktasıyla kesilir: yarım emoji kalmaz (video dışa aktarımında adres kodlaması düşerdi)', [...ad].length === 40 && ad.endsWith('\u{1F6F0}') && encodeURIComponent(ad).length > 0 && yarim === 'ab');
}
{
  const ham = new Uint8Array(400).fill(0xff), n = Buffer.from('L4\\montaj.stp'), h = Buffer.alloc(30), m = Buffer.alloc(46), e = Buffer.alloc(22);
  const zip = (yontem, veri, usz) => { h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(yontem, 8); h.writeUInt32LE(veri.length, 18); h.writeUInt16LE(n.length, 26); m.writeUInt32LE(0x02014b50, 0); m.writeUInt16LE(yontem, 10); m.writeUInt32LE(veri.length, 20); m.writeUInt32LE(usz, 24); m.writeUInt16LE(n.length, 28); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + n.length, 12); e.writeUInt32LE(30 + n.length + veri.length, 16); const b = Buffer.concat([h, n, veri, m, n, e]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  check('zip: bozuk sıkıştırma "zip" hatası verir; ters bölülü yoldan yalnız dosya adı kalır', (await hata(() => U.zipAc(zip(8, Buffer.from(ham), 400)))) === 'zip' && (await U.zipAc(zip(0, Buffer.from(ham), 400))).ad === 'montaj.stp');
}

// ---------------------------------------------------------------- 5) ayrılma
{
  const mu = 398600.435507, a = 6563, n = Math.sqrt(mu / a ** 3), kn = (t) => ({ t, r: [a * Math.cos(n * t), a * Math.sin(n * t), 0], v: [-a * n * Math.sin(n * t), a * n * Math.cos(n * t), 0] });
  // araç yönelimi yörünge çerçevesine bağlı döner; uydu +x (gövde) yanında
  const q = (t) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), n * t), tD = 1000;
  const yol = (adim, bas) => { const S1 = new M.UydumSahne(new THREE.Scene(), { boy: 3, ad: 'a', renk: U.RENKLER[0] }, new THREE.Group()); let k = null, x = null; for (let t = bas; t <= 1300 + 1e-6; t += adim) { x = kn(t); k = S1.konum(x, { vehPos: x.r }, q(t), tD, 9e9); } return k.p.map((c, i) => (c - x.r[i]) * 1000); };
  const f = [yol(0.5, 990), yol(20, 980), yol(1, 1300), yol(150, 1000)], d = Math.max(...f.slice(1).map((p) => Math.hypot(...p.map((c, i) => c - f[0][i]))));
  check('ayrılan uydunun yeri kare aralığından ve başlangıçtan bağımsız (sarma, önizleme ve seyrek kare): 300 s sonra aynı nokta', d < 1e-3 && Math.hypot(...f[0]) > 60, `en büyük fark ${(d * 1000).toFixed(3)} mm, uzaklık ${Math.hypot(...f[0]).toFixed(1)} m`);
  // doğrusal olmayan iki cisim (RK4, 0,5 s) ile
  const r0 = [(M.AYRILMA.yan + 1.5) / 1000, 0, 0], v0 = [M.AYRILMA.hiz + M.AYRILMA.radyal, 0, 0], F = (s) => { const R = Math.hypot(s[0], s[1], s[2]), k = -mu / R ** 3; return [s[3], s[4], s[5], k * s[0], k * s[1], k * s[2]]; };
  let s = [a + r0[0], 0, 0, v0[0], a * n + n * r0[0], 0]; const h = 0.5, art = (x, k, c) => x.map((y, i) => y + c * k[i]);
  for (let i = 0; i < 770; i++) { const k1 = F(s), k2 = F(art(s, k1, h / 2)), k3 = F(art(s, k2, h / 2)), k4 = F(art(s, k3, h)); s = s.map((y, j) => y + h / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])); }
  const x = kn(385), L = U.lvlh(x.r, x.v), dd = [0, 1, 2].map((i) => s[i] - x.r[i]), yerel = [L.R, L.S, L.W].map((e) => e[0] * dd[0] + e[1] * dd[1] + e[2] * dd[2]), c = U.cw(n, 385, r0, v0), hataM = Math.hypot(...c.map((y, i) => y - yerel[i])) * 1000;
  check('Clohessy–Wiltshire: çekim boyunca (385 s) doğrusal olmayan iki cisim tümlevinden sapma < 1 cm', hataM < 0.01, `${(hataM * 1000).toFixed(2)} mm, uzaklık ${(Math.hypot(...yerel) * 1000).toFixed(0)} m`);
}
console.warn = uyari;
console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
