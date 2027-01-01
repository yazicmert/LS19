// Uyduların yansıma spektrumları, üç yayımlanmış kaynaktan (hepsi CC BY 4.0; sürüm ve SHA-256 özeti sabit). 0,4–2,5 µm arası alınır (grafiğin aralığı)
// ve 0,55 µm yakınındaki değere bölünür. Çıktı: site/data/moon-spectra.json (depoya girer; site derlemesi ağa bağımlı değil).
//   vims     Mimas, Enceladus, Tethys, Dione, Rhea: Filacchione ve ark. 2022, arXiv sürümündeki LaTeX tabloları ("… photometric parameters": dalga boyu,
//            a0 ± hata, …). a0, evre açısı 0°'ye uzatılmış normal albedodur (karşı konum parlaması dışında).
//   katalog  Io, Europa, Ganymede, Callisto: Madden & Kaltenegger 2018 kataloğu (Zenodo); özgün gözlem Fanale ve ark. 1974, Spencer 1987. Hata payı verilmemiş.
//            Europa ile Ganymede'de birebir aynı olan noktalar (1,44–1,57 µm) iki ayrı ölçüm olamaz: ikisinde de boş bırakılır. Kataloğun Ay dosyası
//            kullanılmaz: Ay'ın kızılötesine doğru artan yansıtmasını göstermiyor (2,2 µm / 0,55 µm ≈ 0,9; LIME'da 2,5).
//   lime     Ay: ESA LIME projesinin ASD ölçümleri (Zenodo), 10° evre açısı, 25 nm'de bir. Veri kümesi atmosferin soğurduğu ve gürültülü aralıkları Apollo
//            örneklerinin tayfıyla doldurur; o aralıklar burada boştur. NetCDF dosyası sıkıştırılmamış, dizilerin yeri sabit özetle birlikte sabittir.
// Kullanım (depo kökünden; unzip ve tar gerekir): node site/scripts/uydu_tayflari.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'site/data/moon-spectra.json');
const SRC = {
  vims: { url: 'https://arxiv.org/e-print/2111.15541v1', sha256: 'd0706d5d08efba85f368cdeb66f1720e3ef5678b1891eeec507f20f5fd23104e', tex: 'Filacchione_Icarus_5_arxiv.tex',
    citation: 'Filacchione, G. et al. 2022, Icarus 375, 114803', links: [['Icarus 375, 114803', 'https://doi.org/10.1016/j.icarus.2021.114803'], ['arXiv:2111.15541', 'https://arxiv.org/abs/2111.15541']] },
  katalog: { url: 'https://zenodo.org/records/3930987/files/CatalogofSolarSystemObjects.zip?download=1', sha256: '1687b2b50f34354bb9103658b233112f546f4b7d9e30f9fc6015134f2b9a368b',
    citation: 'Madden, J., Kaltenegger, L. 2018, Astrobiology, doi:10.1089/ast.2017.1763', links: [['Zenodo 3930987', 'https://doi.org/10.5281/zenodo.3930987'], ['Astrobiology', 'https://doi.org/10.1089/ast.2017.1763']] },
  lime: { url: 'https://zenodo.org/records/17332582/files/LIME_ASD.nc?download=1', sha256: '360044078e42d31ff5e9dffb085f5b3bd455db30a7b46a82c4f68c96fc4b522d',
    citation: 'De Vis, P. et al. 2025, LIME ASD spectral lunar reflectance dataset, v2.0.0', links: [['Zenodo 17332582', 'https://doi.org/10.5281/zenodo.17332582']] },
};
const SATURN = ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea'], JUPITER = { io: 'Io_Fanale1974', europa: 'Europa_Spencer1999trailing', ganymede: 'Ganymede_Spencer1999leading', callisto: 'Callisto_Spencer1999leading' };
const r3 = (x) => (x == null ? null : Math.round(x * 1000) / 1000), icinde = (l) => l >= 0.4 && l <= 2.5;

export function vims(tex) {
  return Object.fromEntries(SATURN.map((name) => {
    const tablo = tex.split(`\\caption{${name} photometric parameters.}`)[1]; if (!tablo) throw new Error(`${name}: tablo yok`);
    const all = [...tablo.split('\\end{table}')[0].matchAll(/^\s*(\d{3,4})\s*&\s*([\d.eE+-]+)\s*\$\\pm\$\s*([\d.eE+-]+)/gm)].map((m) => [m[1] / 1000, +m[2], +m[3]]);
    if (all.length !== 65 || all.some(([, a, s]) => !(a > 0 && a < 1.5 && s > 0))) throw new Error(`${name}: beklenmeyen tablo (${all.length} satır)`);
    const q = all.filter(([l]) => icinde(l)), a = (q.find(([l]) => l === 0.549) || [])[1]; if (!a) throw new Error(`${name}: 549 nm yok`);
    return [name.toLowerCase(), { src: 'vims', norm: 0.549, albedo: r3(a), w: q.map(([l]) => l), r: q.map((x) => r3(x[1] / a)), s: q.map((x) => r3(x[2] / a)) }];
  }));
}
// dosyalar: { io, europa, ganymede, callisto } → metin (satırda dalga boyu µm ve albedo; kimi satır sıra dışı)
export function katalog(dosyalar) {
  const oku = (k) => dosyalar[k].trim().split(/\r?\n/).map((l) => l.trim().split(/\s+/).map(Number)).sort((p, q) => p[0] - q[0]);
  const T = Object.fromEntries(Object.keys(JUPITER).map((k) => [k, oku(k)])), ortak = new Set(T.europa.filter(([l, a]) => T.ganymede.some((q) => q[0] === l && q[1] === a)).map(([l]) => l));
  return Object.fromEntries(Object.entries(T).map(([k, all]) => {
    if (all.length < 25 || all.some((q) => q.length !== 2 || !(q[0] > 0 && q[1] > 0 && q[1] < 1))) throw new Error(`${k}: beklenmeyen dosya`);
    const j = all.findIndex(([l]) => l >= 0.55), [p, q] = [all[j - 1], all[j]], a = p[1] + ((q[1] - p[1]) * (0.55 - p[0])) / (q[0] - p[0]);          // 0,55 µm iki nokta arasında
    const s = all.filter(([l]) => icinde(l)), bos = (l) => (k === 'europa' || k === 'ganymede') && ortak.has(l);
    return [k, { src: 'katalog', norm: 0.55, w: s.map(([l]) => r3(l)), r: s.map(([l, v]) => (bos(l) ? null : r3(v / a))) }];
  }));
}
// veri kümesinin belgesindeki maskelenmiş aralıklar (nm)
const MASKE = [[300, 400], [680, 690], [713, 740], [757, 769], [809, 840], [890, 1000], [1080, 1230], [1295, 1540], [1700, 2080], [2345, 2500]];
export function lime(buf, { r = 8192, u = 3107680, g = 43487332, n = 180, evre = 10 } = {}) {
  const j = Array.from({ length: n }, (_, k) => buf.readInt32LE(g + 4 * k)).indexOf(evre); if (j < 0) throw new Error(`Ay: ${evre}° evre açısı yok`);
  const al = (o, l) => buf.readDoubleLE(o + 8 * ((l - 350) * n + j)), a = al(r, 550), w = Array.from({ length: 78 }, (_, k) => 400 + 25 * k), bos = (l) => l !== 400 && MASKE.some(([p, q]) => l >= p && l <= q);
  if (!(a > 0.05 && a < 0.2)) throw new Error(`Ay: beklenmeyen yansıtırlık ${a}`);
  return { moon: { src: 'lime', norm: 0.55, w: w.map((l) => l / 1000), r: w.map((l) => (bos(l) ? null : r3(al(r, l) / a))), s: w.map((l) => (bos(l) ? null : r3((al(r, l) / a) * al(u, l) / 100))) } };
}

const ozet = (b) => crypto.createHash('sha256').update(b).digest('hex');
async function al({ url }) {
  const r = await fetch(url, { headers: { 'User-Agent': 'lookstar19-build' }, signal: AbortSignal.timeout(180_000) }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
const kos = (ad, args, o = {}) => { const x = spawnSync(ad, args, { maxBuffer: 64 * 1024 * 1024, ...o }); if (x.status !== 0) throw new Error(`${ad}: ${x.stderr}`); return x.stdout; };
async function main() {
  const tut = (k, b) => { if (ozet(b) !== SRC[k].sha256) throw new Error(`${k}: dosyanın özeti tutmuyor: ${ozet(b)}`); return b; };
  const tex = tut('vims', kos('tar', ['-xzOf', '-', SRC.vims.tex], { input: await al(SRC.vims) })), zip = tut('katalog', await al(SRC.katalog)), nc = tut('lime', await al(SRC.lime));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tayf-')), f = path.join(tmp, 'k.zip');
  try {
    fs.writeFileSync(f, zip);
    const D = Object.fromEntries(Object.entries(JUPITER).map(([k, ad]) => [k, kos('unzip', ['-p', f, `CatalogofSolarSystemObjects/Albedos/${ad}_Albedo.txt`]).toString('utf8')]));
    const sources = Object.fromEntries(Object.entries(SRC).map(([k, { citation, links, sha256 }]) => [k, { citation, links, licence: 'CC BY 4.0', sha256 }]));
    const objects = { ...lime(nc), ...katalog(D), ...vims(tex.toString('utf8')) };
    fs.writeFileSync(OUT, JSON.stringify({ sources, objects }) + '\n');
    console.log(`uydu tayfları: ${Object.keys(objects).length} uydu, ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB → ${path.relative(ROOT, OUT)}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(`uydu tayfları: ${e.message}`); process.exit(1); });
