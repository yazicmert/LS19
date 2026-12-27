// ispat/ betikleri (sitede koşmayan ağır doğrulamalar): hızlı kipte koşar ve biter; README'ler her betiği anlatır, site oraya bağlanır.
import fs from 'fs';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

let ok = true;
const check = (c, m, info = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + m + (info ? ' — ' + info : '')); ok = ok && !!c; };
const D = new URL('../../ispat/', import.meta.url), oku = (f) => fs.readFileSync(new URL(f, D), 'utf8'), betik = fs.readdirSync(D).filter((f) => /^\d.*\.mjs$/.test(f));
for (const f of betik) {
  const t = performance.now(), r = spawnSync(process.execPath, [fileURLToPath(new URL(f, D)), '--hizli'], { encoding: 'utf8', env: { ...process.env, LS19_CEKIRDEK: '2' } });
  const gecti = r.status === 0 && /^TAMAM/m.test(r.stdout);
  check(gecti, `${f} --hizli`, `${((performance.now() - t) / 1000).toFixed(1)} sn`); if (!gecti) console.log(r.stdout + r.stderr);
}
const paket = JSON.parse(oku('../package.json')).scripts.ispat;
check(betik.length === 5 && betik.every((f) => oku('README.md').includes(`node ispat/${f}`) && oku('README.en.md').includes(`node ispat/${f}`) && paket.includes(`ispat/${f}`)), 'iki README ve "npm run ispat" her betiği içerir');
check((oku('../web/index.html').match(/href="https:\/\/github\.com\/yazicmert\/LS19\/tree\/main\/ispat" target="_blank" rel="noopener"/g) || []).length === 3, 'sitede üç bağlantı');
console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
