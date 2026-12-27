// Uydu modeli dönüşümü (tools/uydu_modelleri.mjs ve tools/model/uydu.mjs ortak kullanır): Draco çöz, tekrarları birleştir, üçgen sınırını aşarsa
// sadeleştir (güneş hücreleri korunur), gereksiz alfa kanalını at, dokular WebP, meshopt sıkıştırma + nicemleme.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, weld, prune, textureCompress, simplifyPrimitive, quantize, flatten, join, getBounds, reorder, instance } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder });
// dış (eksik) dokulu malzemeler dokusuz bırakılır, renk çarpanı olduğu gibi kalır (yerine konan gri doku Terra'nın güneş panellerini 2,5–6 kat karartıyordu)
const eksikDoku = (json, t) => { const im = (json.images || [])[((json.textures || [])[t.index] || {}).source]; return !!(im && im.uri === PX); };
const PX = 'data:image/png;base64,' + (await sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 255, g: 255, b: 255 } } }).png().toBuffer()).toString('base64');
function yamaGlb(buf) {
  const jl = buf.readUInt32LE(12), json = JSON.parse(buf.slice(20, 20 + jl).toString());
  let ch = false; for (const im of json.images || []) if (im.uri && !im.uri.startsWith('data:')) { im.uri = PX; ch = true; }
  if (!ch) return buf;
  for (const m of json.materials || []) for (const o of [m, m.pbrMetallicRoughness || {}]) for (const [k, t] of Object.entries(o)) if (/Texture$/.test(k) && eksikDoku(json, t)) delete o[k];
  let s = Buffer.from(JSON.stringify(json)); const pad = (4 - s.length % 4) % 4; s = Buffer.concat([s, Buffer.alloc(pad, 0x20)]);
  const rest = buf.slice(20 + jl), out = Buffer.alloc(12 + 8 + s.length + rest.length);
  buf.copy(out, 0, 0, 12); out.writeUInt32LE(s.length, 12); out.writeUInt32LE(0x4E4F534A, 16); s.copy(out, 20); rest.copy(out, 20 + s.length); out.writeUInt32LE(out.length, 8);
  return out;
}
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
const kose = (p) => (p.getIndices() || p.getAttribute('POSITION')).getCount(), aglar = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
const ucgen = (doc) => aglar(doc).reduce((t, p) => t + kose(p) / 3, 0);
export { getBounds };
export const oku = (buf) => io.readBinary(yamaGlb(buf));
// belgeyi yerinde dönüştürür → { ucgen0, ucgen }
export async function uyduCevir(doc, maxt = 80000, px = 1024) {
  const root = doc.getRoot();
  for (const e of root.listExtensionsUsed()) if (e.extensionName === 'KHR_draco_mesh_compression') e.dispose();
  const ucgen0 = Math.round(ucgen(doc));
  await doc.transform(dedup(), instance({ min: 3 }), flatten(), join(), weld());
  const n = ucgen(doc);
  if (n > maxt) {
    let sabit = 0; const sade = []; for (const p of aglar(doc)) if (parcali(p)) sabit += kose(p) / 3; else sade.push(p);
    const oran = Math.max(0.2, (maxt - sabit) / Math.max(1, n - sabit));
    if (oran < 1) for (const p of sade) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: oran, error: 0.02, lockBorder: false });
  }
  for (const m of root.listMaterials()) m.setExtension('KHR_materials_transmission', null);          // dışa aktarıcı artığı (RADARSAT-1 kaynağı: bütün gövde cam)
  await alfaAt(doc);
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px, px], quality: 80 }), reorder({ encoder: MeshoptEncoder }), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  return { ucgen0, ucgen: Math.round(ucgen(doc)) };
}
