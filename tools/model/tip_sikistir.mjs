// tools/uydu_tipleri.py çıktısını (Blender GLB) web için küçültür: tekrarlar birleşir, dokular WebP, meshopt + nicemleme.
// Kullanım (depo kökünden): npm ci --prefix tools/model && node tools/model/tip_sikistir.mjs <girdi klasörü> web/models/tip
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, weld, prune, textureCompress, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [IN, OUT] = process.argv.slice(2); if (!IN || !OUT) { console.error('kullanım: tip_sikistir.mjs <girdi> <çıktı>'); process.exit(2); }
await MeshoptEncoder.ready; fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
let sum = 0, n = 0;
for (const f of fs.readdirSync(IN).filter((x) => x.endsWith('.glb')).sort()) {
  const doc = await io.read(path.join(IN, f));
  // doku kullanmayan malzemede UV gereksiz
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const k = p.getMaterial(); if (k && !k.getBaseColorTexture() && !k.getNormalTexture()) p.setAttribute('TEXCOORD_0', null); }
  await doc.transform(dedup(), weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }), reorder({ encoder: MeshoptEncoder }), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(path.join(OUT, f), doc); const s = fs.statSync(path.join(OUT, f)).size; sum += s; n++;
}
console.log(`${n} model, toplam ${Math.round(sum / 1024)} kB → ${OUT}`);
