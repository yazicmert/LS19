// aletlerin yüzey kitaplığı (lib/alet3b): node site/test/test_alet3b.mjs
import fs from 'node:fs';
import { ADLAR, BOY, karo } from '../lib/alet3b/desen.js';
import { ALET, MALZEME, aletYuzeyi } from '../lib/alet3b/malzeme.js';
let hata = 0; const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ok || !ek ? '' : ` → ${ek}`}`); if (!ok) hata++; };
const D = new URL('../public/alet/', import.meta.url), oku = (f) => { const b = fs.readFileSync(new URL(f, D)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); };
const M = fs.readdirSync(D).filter((f) => f.endsWith('.glb')).map((f) => [f.slice(0, -4), oku(f)]), dokulu = ([, J]) => !!J.images?.length;

check('her alet modelinin yüzeyi tanımlı; kendi dokusu olan modele dokunulmaz', M.every((x) => dokulu(x) === !aletYuzeyi(x[0])) && Object.keys(ALET).every((a) => M.some(([b]) => a === b)), M.filter((x) => dokulu(x) === !!aletYuzeyi(x[0])).map(([a]) => a).join());
const eksik = M.filter((x) => !dokulu(x)).flatMap(([a, J]) => J.materials.filter((m) => !ADLAR.includes(aletYuzeyi(a).of(m.name)?.desen)).map((m) => `${a}:${m.name}`)); check('modeldeki her renk var olan bir desene düşer', !eksik.length, eksik.join());
const bos = Object.entries(ALET).flatMap(([a, R]) => { const J = M.find(([b]) => b === a)[1]; return Object.entries(R).filter(([r, m]) => !MALZEME[m] || !J.materials.some((x) => x.name === r)).map(([r]) => `${a}:${r}`); }); check('alete özel satırlar modelde olan rengi ve var olan malzemeyi gösterir', !bos.length, bos.join());
check('kullanılmayan desen yok', ADLAR.every((d) => Object.values(MALZEME).some((m) => m.desen === d)));
for (const ad of ADLAR) {
  const K = karo(ad), o = [0, 0, 0, 0], N = BOY; let ic = 0, dikis = 0; for (let i = 0; i < K.length; i++) o[i % 4] += K[i];
  for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const f = Math.abs(K[4 * (j * N + k) + 2] - K[4 * (j * N + (k + 1) % N) + 2]) + Math.abs(K[4 * (j * N + k) + 2] - K[4 * (((j + 1) % N) * N + k) + 2]); if (k === N - 1 || j === N - 1) dikis += f / (2 * N - 1); else ic += f / (N - 1) ** 2; }
  check(`${ad}: ortalaması nötr, düz değil, karolar dikişsiz eklenir`, K.length === 4 * N * N && o.every((v) => Math.abs(v / N / N - 128) < 3) && ic > 0.5 && dikis < 2.5 * ic + 2, `${o.map((v) => (v / N / N).toFixed(1))} ${ic.toFixed(2)} ${dikis.toFixed(2)}`);
}
console.log(hata ? `${hata} HATA` : 'hepsi tamam'); process.exit(hata ? 1 : 0);
