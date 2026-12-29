// Gezegen görevlerinin uzay aracı modellerini ve küçük uyduların şekil modellerini LS19 biçimine çevirir (lookstar19 gezegen sayfaları).
// Liste: tools/model/arac_modelleri.txt (anahtar|kaynak|yol). Kaynaklar NASA'nın açık 3B varlıkları: NASA Eyes on the Solar System
// (NASA/JPL-Caltech), NASA 3D Resources ve science.nasa.gov 3B kaynakları (NASA medya kullanım kurallarıyla serbest).
// Dönüşüm (tools/uydu_modelleri.mjs ile aynı adımlar): Draco çöz, tekrarları birleştir, ≥ 80 bin üçgende sadeleştir, dokular ≤ 1024 px WebP,
// meshopt + nicemleme. KTX2 (Basis) dokular sharp'la açılamadığı için atılır; malzemenin kendi rengi kalır. Sınır 1,6 MB: aşarsa
// 40 bin üçgen / 512 px ile yeniden, yine aşarsa 20 bin / 256 px.
//
//   node tools/model/arac.mjs [anahtar …]     (tools/model içinde npm ci gerekir)
// Çıktı: web/models/craft/<anahtar>.glb, web/gok/sekil/<ad>.glb (anahtar "gok/<ad>"). İndirilenler .model-ara/arac-ham/ altında önbelleklenir (git dışı).
import fs from 'fs';
import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, weld, simplify, prune, textureCompress, quantize, flatten, join, reorder, instance } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { ROOT, ARA } from './ortak.mjs';
import { bagliYol } from './yol.mjs';

await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder });
const KAYNAK = {
  eyes: 'https://eyes.nasa.gov/assets/static/models/',
  nasa3d: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/11ebb4ee043715aefbba6aeec8a61746fad67fa7/3D%20Models/',   // sabit işleme: aynı baytlar
  nasa: 'https://assets.science.nasa.gov/content/dam/science/',
};
const SINIR = 1.6 * 1048576, HAM = path.join(ARA, 'arac-ham');
const liste = fs.readFileSync(path.join(ROOT, 'tools/model/arac_modelleri.txt'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('|'));
const only = process.argv.slice(2);

// NASA'nın sunucusu uzun süredir istenmemiş büyük dosyada bir süre 504 döner (dosyayı hazırlarken): denemeler arası 5, 10, 20, 40, 60 sn
async function getBuf(url) {
  for (let k = 1; ; k++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': 'ls19-model' }, signal: AbortSignal.timeout(180000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { if (k >= 6) throw new Error(`${url}: ${e.message}`); await new Promise((r) => setTimeout(r, Math.min(60e3, 5e3 * 2 ** (k - 1)))); }
  }
}
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
// ham dosyayı (glTF ise bağlı dosyalarıyla) önbelleğe indirir; okunacak yolu döndürür
async function indir(anahtar, kaynak, yol) {
  const dir = path.join(HAM, anahtar.replace('/', '_')); fs.mkdirSync(dir, { recursive: true });
  const ad = path.basename(yol), hedef = path.join(dir, ad);
  if (!fs.existsSync(hedef)) fs.writeFileSync(hedef, await getBuf(KAYNAK[kaynak] + enc(yol)));
  if (ad.endsWith('.gltf')) {
    const j = JSON.parse(fs.readFileSync(hedef, 'utf8')), taban = KAYNAK[kaynak] + enc(path.dirname(yol)) + '/';
    for (const u of [...(j.buffers || []), ...(j.images || [])].map((x) => x.uri).filter((u) => u && !u.startsWith('data:'))) {
      const p = bagliYol(dir, u); if (fs.existsSync(p)) continue;
      fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, await getBuf(taban + u));
    }
  }
  return hedef;
}
const ucgen = (doc) => { let t = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); t += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; } return Math.round(t); };

async function cevir(dosya, maxT, px) {
  const doc = dosya.endsWith('.gltf') ? await io.read(dosya) : await io.readBinary(fs.readFileSync(dosya));
  const root = doc.getRoot();
  for (const e of root.listExtensionsUsed()) if (['KHR_draco_mesh_compression', 'KHR_texture_basisu'].includes(e.extensionName)) e.dispose();
  for (const t of root.listTextures()) if (!/^image\/(png|jpeg|webp)$/.test(t.getMimeType() || '')) t.dispose();   // KTX2 vb.: atılır
  const t0 = ucgen(doc);
  await doc.transform(dedup(), instance({ min: 3 }), flatten(), join(), weld());
  const t1 = ucgen(doc);
  if (t1 > maxT) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: maxT / t1, error: 0.02, lockBorder: false }));
  await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px, px], quality: 78 }), reorder({ encoder: MeshoptEncoder }), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  return { buf: Buffer.from(await io.writeBinary(doc)), t0, t: ucgen(doc) };
}

for (const [anahtar, kaynak, yol] of liste) {
  if (only.length && !only.includes(anahtar)) continue;
  const cikti = anahtar.startsWith('gok/') ? path.join(ROOT, 'web/gok/sekil', anahtar.slice(4) + '.glb') : path.join(ROOT, 'web/models/craft', anahtar + '.glb');
  try {
    const ham = await indir(anahtar, kaynak, yol);
    let r = null;
    for (const [maxT, px] of [[80000, 1024], [40000, 512], [20000, 256]]) { r = await cevir(ham, maxT, px); if (r.buf.length <= SINIR) break; }
    if (r.buf.length > SINIR) { console.log(`${anahtar}: ${(r.buf.length / 1048576).toFixed(2)} MB, sınırı aşıyor — eklenmedi`); continue; }
    fs.mkdirSync(path.dirname(cikti), { recursive: true }); fs.writeFileSync(cikti, r.buf);
    console.log(`${anahtar.padEnd(18)} üçgen ${r.t0} → ${r.t}  ${(r.buf.length / 1024).toFixed(0)} kB`);
  } catch (e) { console.log(`${anahtar}: HATA ${e.message}`); }
}
