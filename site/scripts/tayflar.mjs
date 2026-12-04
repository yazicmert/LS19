// lookstar19 asteroit yansıma spektrumları: Mahlke, Carry & Mattei 2022 (A&A 665, A26) veri kümesi. Makale açık erişim, CC BY 4.0; veri
// kümesi (2.983 spektrum, 0,45–2,45 µm arası 53 noktalık ortak ızgara) yazarların MIT lisanslı `classy` paketinin içinde gelir
// (classy/data/classy/classy_data.csv). Değerler ortalaması çıkarılmış doğal logaritmik yansıtırlıktır: exp() alınıp 0,55 µm'de 1'e
// (yalnız yakın kızılötesi spektrumlarda 1,25 µm'de 1'e) bölünür.
// Her cisim için tek spektrum seçilir: en çok ızgara noktası olan; eşitlikte 0,55 µm'yi içeren; yine eşitlikte dosyadaki ilk sıra.
// Özgün gözlemin kaynağı (path_file) kısa bir künyeye çevrilir. Gaia ve ham MITHNEOS/SMASS dosyaları kullanılmaz (lisans durumları açık değil);
// yalnız makalenin yayımladığı, işlenmiş spektrumlar.
// Çıktı: site/data/spectra.json (depoya girer; site derlemesi ağa bağımlı değil). Paket sürümü ve SHA-256 özeti sabittir.
// Kullanım (depo kökünden): node site/scripts/tayflar.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'site/data/spectra.json');
const PKG = {
  name: 'space-classy', version: '0.8.11',
  url: 'https://files.pythonhosted.org/packages/3c/52/6def4146e8f9b0df52282cf0592981601bc6756253b958f8dd1da058c49f/space_classy-0.8.11.tar.gz',
  sha256: 'c7258480568d099d770ba2cb6f215a9588c08f1b398720673e2b7340bdaea7e6',
};
const MEMBER = `space_classy-${PKG.version}/classy/data/classy/classy_data.csv`;

// özgün gözlem dosyasının yolundan kısa künye (birden çok eşleşme: birleştirilmiş spektrum)
const SURVEYS = [
  [/smass/i, 'SMASS/MITHNEOS'], [/bus-demeo/i, 'DeMeo et al. 2009'], [/REDDY/, 'Reddy et al., NASA PDS'], [/IRTFSPEC/, 'IRTF, NASA PDS'],
  [/HARDERSEN/i, 'Hardersen et al. 2011, NASA PDS'], [/neeley/i, 'Neeley et al.'], [/deLeon/, 'de León et al.'], [/popescu/i, 'Popescu et al.'],
  [/Birlan/, 'Birlan et al.'], [/m4ast/i, 'M4AST'], [/vernazza/i, 'Vernazza et al.'], [/PRIMASS/i, 'PRIMASS'], [/sineos/i, 'SINEOS'],
  [/NEOShield/i, 'NEOShield-2'],
];
export const surveyOf = (p) => [...new Set(SURVEYS.filter(([re]) => re.test(p)).map(([, s]) => s))].join('; ') || null;

// tırnaklı alanları da okuyan küçük CSV ayrıştırıcı
function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

export function build(csvText) {
  const [head, ...rows] = parseCsv(csvText).filter((r) => r.length > 1);
  const ix = Object.fromEntries(head.map((h, k) => [h, k]));
  const grid = head.filter((h) => /^\d+(\.\d+)?$/.test(h));
  if (grid.length !== 53 || grid[0] !== '0.45' || grid[52] !== '2.45') throw new Error(`beklenmeyen dalga boyu ızgarası: ${grid.length} nokta`);
  for (const k of ['number', 'name', 'path_file', 'class_']) if (ix[k] == null) throw new Error(`sütun yok: ${k}`);
  const best = new Map();
  for (const r of rows) {
    const num = r[ix.number].trim(), key = /^\d+$/.test(num) ? num : r[ix.name].trim();
    if (!key) continue;
    const v = grid.map((g) => (r[ix[g]] === '' || r[ix[g]] == null ? null : Number(r[ix[g]])));
    if (v.some((x) => x != null && !Number.isFinite(x))) throw new Error(`${key}: sayı olmayan yansıtırlık`);
    const n = v.filter((x) => x != null).length, has055 = v[4] != null, cur = best.get(key);
    if (n < 20) continue;
    if (!cur || n > cur.n || (n === cur.n && has055 && !cur.has055)) best.set(key, { n, has055, v, r });
  }
  const objects = {};
  for (const [key, { v, r, has055 }] of best) {
    const at = has055 ? 4 : grid.indexOf('1.25');
    if (v[at] == null) continue;
    const lin = v.map((x) => (x == null ? null : Math.exp(x - v[at])));
    if (lin.some((x) => x != null && (x < 0.2 || x > 5))) throw new Error(`${key}: olağandışı yansıtırlık oranı`);
    // baştaki ve sondaki boş noktalar atılır: i0 ilk noktanın ızgaradaki sırası (aradaki boşluklar null kalır)
    const i0 = lin.findIndex((x) => x != null), i1 = lin.findLastIndex((x) => x != null);
    objects[key] = {
      name: r[ix.name].trim(), cls: r[ix.class_].trim() || null, norm: Number(grid[at]), i0,
      r: lin.slice(i0, i1 + 1).map((x) => (x == null ? null : Math.round(x * 1000) / 1000)),
      survey: surveyOf(r[ix.path_file]),
    };
  }
  return { grid: grid.map(Number), objects };
}

async function main() {
  const r = await fetch(PKG.url, { headers: { 'User-Agent': 'lookstar19-build' }, signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`PyPI: HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer()), sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (sha !== PKG.sha256) throw new Error(`classy paketinin özeti tutmuyor: ${sha}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tayf-')), tgz = path.join(tmp, 'classy.tar.gz');
  try {
    fs.writeFileSync(tgz, buf);
    const x = spawnSync('tar', ['-xzOf', tgz, MEMBER], { maxBuffer: 256 * 1024 * 1024 });
    if (x.status !== 0) throw new Error(`tar: ${x.stderr}`);
    const { grid, objects } = build(x.stdout.toString('utf8'));
    const n = Object.keys(objects).length;
    if (n < 1500) throw new Error(`yalnız ${n} cisim: veri kümesi beklenenden küçük`);
    const out = {
      source: {
        citation: 'Mahlke, M., Carry, B., Mattei, P.-A. 2022, A&A 665, A26', doi: '10.1051/0004-6361/202243587',
        licence: 'CC BY 4.0', package: `${PKG.name} ${PKG.version} (MIT)`, sha256: PKG.sha256,
      },
      grid, objects,
    };
    fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
    console.log(`tayflar: ${n} cisim, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB → ${path.relative(ROOT, OUT)}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(`tayflar: ${e.message}`); process.exit(1); });
