// Satürn'ün beş orta boy uydusunun ortalama yansıma spektrumu: Filacchione ve ark. 2022 (Icarus 375, 114803), Cassini VIMS. Makalenin arXiv sürümü
// CC BY 4.0; değerler oradaki LaTeX tablolarından okunur ("… photometric parameters": dalga boyu, a0 ± hata, …). a0, evre açısı 0°'ye uzatılmış
// normal albedodur (karşı konum parlaması dışında). 0,4–2,5 µm arası alınır (grafiğin aralığı) ve 0,549 µm'deki değere bölünür; hata payı da aynı sayıya.
// Çıktı: site/data/moon-spectra.json (depoya girer; site derlemesi ağa bağımlı değil). arXiv sürümü ve tablo dosyasının SHA-256 özeti sabittir.
// Kullanım (depo kökünden): node site/scripts/uydu_tayflari.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'site/data/moon-spectra.json');
const SRC = { url: 'https://arxiv.org/e-print/2111.15541v1', tex: 'Filacchione_Icarus_5_arxiv.tex', sha256: 'd0706d5d08efba85f368cdeb66f1720e3ef5678b1891eeec507f20f5fd23104e' };
const MOONS = ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea'], NORM = 549, r3 = (x) => Math.round(x * 1000) / 1000;

export function build(tex) {
  const objects = {}; let w = null;
  for (const name of MOONS) {
    const tablo = tex.split(`\\caption{${name} photometric parameters.}`)[1]; if (!tablo) throw new Error(`${name}: tablo yok`);
    const all = [...tablo.split('\\end{table}')[0].matchAll(/^\s*(\d{3,4})\s*&\s*([\d.eE+-]+)\s*\$\\pm\$\s*([\d.eE+-]+)/gm)].map((m) => m.slice(1, 4).map(Number));
    if (all.length !== 65 || all.some(([, a, s]) => !(a > 0 && a < 1.5 && s > 0))) throw new Error(`${name}: beklenmeyen tablo (${all.length} satır)`);
    const rows = all.filter(([l]) => l >= 400 && l <= 2500), a = (rows.find(([l]) => l === NORM) || [])[1], l = rows.map(([x]) => x / 1000);
    if (!a || (w && String(w) !== String(l))) throw new Error(`${name}: dalga boyları tutmuyor`);
    w = l; objects[name.toLowerCase()] = { albedo: r3(a), r: rows.map((q) => r3(q[1] / a)), s: rows.map((q) => r3(q[2] / a)) };
  }
  return { norm: NORM / 1000, w, objects };
}

async function main() {
  const r = await fetch(SRC.url, { headers: { 'User-Agent': 'lookstar19-build' }, signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`arXiv: HTTP ${r.status}`);
  const x = spawnSync('tar', ['-xzOf', '-', SRC.tex], { input: Buffer.from(await r.arrayBuffer()), maxBuffer: 64 * 1024 * 1024 });
  if (x.status !== 0) throw new Error(`tar: ${x.stderr}`);
  const sha = crypto.createHash('sha256').update(x.stdout).digest('hex');
  if (sha !== SRC.sha256) throw new Error(`tablo dosyasının özeti tutmuyor: ${sha}`);
  const source = { citation: 'Filacchione, G. et al. 2022, Icarus 375, 114803', doi: '10.1016/j.icarus.2021.114803', arxiv: '2111.15541v1', licence: 'CC BY 4.0', sha256: SRC.sha256 };
  fs.writeFileSync(OUT, JSON.stringify({ source, ...build(x.stdout.toString('utf8')) }) + '\n');
  console.log(`uydu tayfları: ${MOONS.length} uydu, ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB → ${path.relative(ROOT, OUT)}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(`uydu tayfları: ${e.message}`); process.exit(1); });
