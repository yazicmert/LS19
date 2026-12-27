// LS19 uydu modellerini NASA 3D Resources GLB'lerinden üretir (web/models/sats/*.glb).
// Kullanım (boş bir klasörde; önce tools/model içinde npm ci):
//   uydu_modelleri.txt'deki her satır için (anahtar|klasör/dosya):
//     curl -o raw_<anahtar>.glb "https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/<klasör/dosya (URL kodlu)>.glb"
//   NASA Eyes on the Earth modelleri (uydu_modelleri_eyes.txt, anahtar|yol): çok dosyalı glTF klasörü raw_<anahtar>/ olarak
//     https://eyes.nasa.gov/assets/static/models/<yol> (+ .gltf'nin buffers/images adresleri) raw_<anahtar>/ içine indirilir
//   node uydu_modelleri.mjs [anahtar …]   -> out/<anahtar>.glb
// Dönüşüm adımları: tools/model/cevir.mjs (≥ 80 bin üçgende sadeleştir, dokular en çok 1024 px WebP, meshopt).
import fs from 'fs';
import { io, oku, uyduCevir, getBounds } from './model/cevir.mjs';
fs.mkdirSync('out', { recursive: true });
const only = process.argv.slice(2);
const inputs = fs.readdirSync('.').filter((f) => f.startsWith('raw_') && (f.endsWith('.glb') || fs.statSync(f).isDirectory()));
for (const f of inputs) {
  const dir = !f.endsWith('.glb'), key = dir ? f.slice(4) : f.slice(4, -4); if (only.length && !only.includes(key)) continue;
  const gltf = dir ? fs.readdirSync(f).find((x) => x.endsWith('.gltf')) : null;
  const doc = dir ? await io.read(`${f}/${gltf}`) : await oku(fs.readFileSync(f));
  const inKB = dir ? fs.readdirSync(f).reduce((a, x) => a + fs.statSync(`${f}/${x}`).size, 0) / 1024 : fs.statSync(f).size / 1024;
  if (key === 'iss') for (const n of doc.getRoot().listNodes()) if (/^(bendedtru|pCylinder)/.test(n.getName())) n.dispose();   // modelden kopuk, istasyonun 40 m üstünde duran parça yığını
  const { ucgen0, ucgen } = await uyduCevir(doc, +(process.env.MAXT || 80000));
  const b = getBounds(doc.getRoot().listScenes()[0]);
  await io.write('out/' + key + '.glb', doc);
  console.log(key.padEnd(10), 'tris', ucgen0, '->', ucgen, 'kB', Math.round(inKB), '->', Math.round(fs.statSync('out/' + key + '.glb').size / 1024), 'bb', b.max.map((m, i) => +(m - b.min[i]).toFixed(2)).join('x'));
}
