// LS19 uydu modellerini NASA 3D Resources GLB'lerinden üretir (web/models/sats/*.glb).
// Kullanım (boş bir klasörde):
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions draco3dgltf meshoptimizer sharp
//   uydu_modelleri.txt'deki her satır için (anahtar|klasör/dosya):
//     curl -o raw_<anahtar>.glb "https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/<klasör/dosya (URL kodlu)>.glb"
//   NASA Eyes on the Earth modelleri (uydu_modelleri_eyes.txt, anahtar|yol): çok dosyalı glTF klasörü raw_<anahtar>/ olarak
//     https://eyes.nasa.gov/assets/static/models/<yol> (+ .gltf'nin buffers/images adresleri) raw_<anahtar>/ içine indirilir
//   node uydu_modelleri.mjs [anahtar …]   -> out/<anahtar>.glb
// Adımlar: Draco çöz, tekrarları birleştir, ≥80 bin üçgende sadeleştir, dokular en çok 1024 px WebP, meshopt sıkıştırma + nicemleme.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, weld, prune, textureCompress, simplifyPrimitive, quantize, flatten, join, getBounds, reorder, instance } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder });
// dış (eksik) dokulu malzemeler dokusuz bırakılır, renk çarpanı olduğu gibi kalır (yerine konan gri doku Terra'nın güneş panellerini 2,5–6 kat karartıyordu)
const eksikDoku = (json, t) => { const im = (json.images || [])[((json.textures || [])[t.index] || {}).source]; return !!(im && im.uri === PX); };
const PX = 'data:image/png;base64,' + (await sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 255, g: 255, b: 255 } } }).png().toBuffer()).toString('base64');
function patchGlb(buf) {
  const jl = buf.readUInt32LE(12), json = JSON.parse(buf.slice(20, 20 + jl).toString());
  let ch = false; for (const im of json.images || []) if (im.uri && !im.uri.startsWith('data:')) { im.uri = PX; ch = true; }
  if (!ch) return buf;
  for (const m of json.materials || []) for (const o of [m, m.pbrMetallicRoughness || {}]) for (const [k, t] of Object.entries(o)) if (/Texture$/.test(k) && eksikDoku(json, t)) delete o[k];
  let s = Buffer.from(JSON.stringify(json)); const pad = (4 - s.length % 4) % 4; s = Buffer.concat([s, Buffer.alloc(pad, 0x20)]);
  const rest = buf.slice(20 + jl), out = Buffer.alloc(12 + 8 + s.length + rest.length);
  buf.copy(out, 0, 0, 12); out.writeUInt32LE(s.length, 12); out.writeUInt32LE(0x4E4F534A, 16); s.copy(out, 20); rest.copy(out, 20 + s.length); out.writeUInt32LE(out.length, 8);
  return out;
}
const MAXT = +(process.env.MAXT || 80000);
// Güneş hücreleri çoğu modelde doku değil, panelin üstünde ayrı renkte küçük dörtgenlerdir: birbirine bağlı olmayan 1–4 üçgenlik parçalar.
// Sadeleştirici bunları şekli bozmadan "silebildiği" için ağın geri kalanına dokunmadan önce hücreleri atıyordu (Fermi, GPM, ICESat-2, SSL-1300, TDRS-3:
// hücre alanının %50–70'i gitmişti). Ortalama parçası bu kadar küçük olan ağlar sadeleştirilmez; üçgen payı öteki ağlardan alınır.
function parcali(p) {
  const ix = p.getIndices(), a = p.getAttribute('POSITION'), N = ix ? ix.getCount() : a.getCount(); if (N < 60) return false;
  const kim = new Map(), ust = [], v = [], bul = (x) => { while (ust[x] !== x) x = ust[x] = ust[ust[x]]; return x; };      // aynı konumdaki köşe tek düğüm
  const kose = (i) => { const k = a.getElement(ix ? ix.getScalar(i) : i, v).join(); let n = kim.get(k); if (n === undefined) { n = ust.length; ust.push(n); kim.set(k, n); } return n; };
  for (let i = 0; i < N; i += 3) { const x = bul(kose(i)); ust[bul(kose(i + 1))] = x; ust[bul(kose(i + 2))] = bul(x); }
  let parca = 0; for (let i = 0; i < ust.length; i++) if (ust[i] === i) parca++;
  return N / 3 / parca <= 4;
}
// alfa kanalı yalnız saydam ya da kesmeli malzemenin renk dokusunda işe yarar; ötekilerde küçültme ve kayıplı WebP, alfası 0 olan yerin rengini karartır
// (normal haritasında uzaktan görünen koyu dikiş): kanal atılır
async function alfaAt(doc) {
  for (const t of doc.getRoot().listTextures()) {
    const gerek = doc.getRoot().listMaterials().some((m) => m.getAlphaMode() !== 'OPAQUE' && m.getBaseColorTexture() === t);
    if (gerek || !(await sharp(t.getImage()).metadata()).hasAlpha) continue;
    t.setImage(await sharp(t.getImage()).removeAlpha().png().toBuffer()).setMimeType('image/png'); if (t.getURI()) t.setURI(t.getURI().replace(/\.\w+$/, '.png'));
  }
}
fs.mkdirSync('out', { recursive: true });
const only = process.argv.slice(2);
const inputs = fs.readdirSync('.').filter((f) => f.startsWith('raw_') && (f.endsWith('.glb') || fs.statSync(f).isDirectory()));
for (const f of inputs) {
  const dir = !f.endsWith('.glb'), key = dir ? f.slice(4) : f.slice(4, -4); if (only.length && !only.includes(key)) continue;
  const gltf = dir ? fs.readdirSync(f).find((x) => x.endsWith('.gltf')) : null;
  const doc = dir ? await io.read(`${f}/${gltf}`) : await io.readBinary(patchGlb(fs.readFileSync(f)));
  const inKB = dir ? fs.readdirSync(f).reduce((a, x) => a + fs.statSync(`${f}/${x}`).size, 0) / 1024 : fs.statSync(f).size / 1024;
  if (key === 'iss') for (const n of doc.getRoot().listNodes()) if (/^(bendedtru|pCylinder)/.test(n.getName())) n.dispose();   // modelden kopuk, istasyonun 40 m üstünde duran parça yığını
  doc.getRoot().listExtensionsUsed().filter((e) => e.extensionName === 'KHR_draco_mesh_compression').forEach((e) => e.dispose());
  let tris = 0; const count = () => { tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; } return tris; };
  const t0 = count();
  await doc.transform(dedup(), instance({ min: 3 }), flatten(), join(), weld());
  if (count() > MAXT) {
    let sabit = 0; const sade = [];
    for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const n = (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3; if (parcali(p)) sabit += n; else sade.push(p); }
    const oran = Math.max(0.2, (MAXT - sabit) / Math.max(1, tris - sabit));
    if (oran < 1) for (const p of sade) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: oran, error: 0.02, lockBorder: false });
  }
  for (const m of doc.getRoot().listMaterials()) m.setExtension('KHR_materials_transmission', null);          // dışa aktarıcı artığı (RADARSAT-1 kaynağı: bütün gövde cam)
  await alfaAt(doc);
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80 }), reorder({ encoder: MeshoptEncoder }), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const b = getBounds(doc.getRoot().listScenes()[0]);
  await io.write('out/' + key + '.glb', doc);
  console.log(key.padEnd(10), 'tris', Math.round(t0), '->', Math.round(count()), 'kB', Math.round(inKB), '->', Math.round(fs.statSync('out/' + key + '.glb').size / 1024), 'bb', b.max.map((m, i) => +(m - b.min[i]).toFixed(2)).join('x'));
}
