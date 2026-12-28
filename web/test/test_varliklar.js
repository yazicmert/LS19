// Ağır varlıklar GitHub Release'te (varliklar.json, tools/varliklar.mjs, docs/varliklar.md): bildirim tutarlı, git'e girmiyorlar, herkes indiriyor
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { GRUPLAR, paketAc } from '../../tools/varliklar.mjs';
const rd = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
let fail = 0; const check = (name, ok, extra = '') => { console.log((ok ? 'TAMAM ' : 'HATA  ') + name + (extra ? ' — ' + extra : '')); if (!ok) fail++; };
const b = JSON.parse(rd('../../varliklar.json')), pk = b.paketler, gi = rd('../../.gitignore');
check('bildirim: her grup için bir paket, adlar içerik özetli (<grup>-<12 hane>.tar), cekirdek siteye gitmez',
  GRUPLAR.every((g) => pk[g.ad] && new RegExp(`^${g.ad}-[0-9a-f]{12}\\.tar$`).test(pk[g.ad].ad) && pk[g.ad].site === g.site) && pk.cekirdek.site === false);
const all = Object.values(pk).flatMap((p) => Object.entries(p.dosyalar));
check('her dosya web/ altında, 64 haneli SHA-256 özetiyle; yol kaçışı yok', all.length > 400 && all.every(([p, h]) => p.startsWith('web/') && !p.split('/').includes('..') && /^[0-9a-f]{64}$/.test(h)), `${all.length} dosya`);
check('her dosya kendi grubunun klasöründe ve deseninde', GRUPLAR.every((g) => Object.keys(pk[g.ad].dosyalar).every((p) => p.startsWith(g.kok + '/') && g.desen.test(p.split('/').pop()))));
check('.gitignore varlıkları dışarıda tutar', ['/web/textures/', '/web/data/eph/v1/*.bin', '/web/models/sats/*.glb.gz', '/web/models/ast/*.glb', '/web/models/ast/damit/*.bin.gz', '/web/data/de440s.bsp', '/web/data/gecmis.json', '.varliklar/'].every((x) => gi.includes(x)));
check('indirenler: Cloudflare denetimi (--site), CI (denetim, gecmis), npm run varliklar, sunucu.py ve Docker',
  /varliklar\.mjs indir --site/.test(rd('../../.github/workflows/cf-dogrula.yml')) && /varliklar\.mjs indir/.test(rd('../../.github/workflows/denetim.yml')) && /varliklar\.mjs indir/.test(rd('../../.github/workflows/gecmis.yml'))
  && /"varliklar": "node tools\/varliklar\.mjs indir"/.test(rd('../../package.json')) && /def varliklari_hazirla/.test(rd('../sunucu.py')) && /sunucu\.py --varliklar/.test(rd('../../Dockerfile')));
check('uydu modelleri .glb.gz: tarayıcı gzip imzasına bakıp DecompressionStream ile açar',
  /modelIndir\(`models\/sats\/\$\{key\}\.glb\.gz`,/.test(rd('../js/uydu3b/yakin.js')) && /0x1f[\s\S]*0x8b[\s\S]*DecompressionStream\('gzip'\)/.test(rd('../js/model3b/glb.js')));
{ const { gzIndir, indir } = await import('../js/veriindir.js'), zlib = await import('node:zlib'), gf = globalThis.fetch, veri = Buffer.from('glTF ağ'); let g, durum = 200;
  globalThis.fetch = async () => new Response(g, { status: durum }); const al = async (b) => { g = b; return Buffer.from(await gzIndir('x')).equals(veri); };
  check('gzip\'li dosya açılır; sunucunun kendisinin açtığı gövde olduğu gibi kalır', await al(zlib.gzipSync(veri)) && await al(veri));
  durum = 502; g = '{"hata":"yoğun","ayrinti":"JPL"}'; const m = [await indir('x').catch((e) => e.message)]; g = '<html>'; m.push(await indir('x').catch((e) => e.message), await gzIndir('x').catch((e) => e.message)); globalThis.fetch = gf;
  check('inmeyen dosya: vekilin hata metni, yoksa HTTP kodu', m.join('|') === 'yoğun: JPL|HTTP 502|x: 502', m.join('|')); }
// paket açma: yalnız bildirimdeki dosyalar, özeti tutarsa; fazladan dosya (ör. web/js/app.js) kodun üzerine yazılamaz, sorunlu paketten hiçbir şey yazılmaz
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ls19t-')), kay = path.join(tmp, 'kay'), ozet = (s) => crypto.createHash('sha256').update(s).digest('hex');
  for (const [p, s] of [['web/textures/a.jpg', 'A'], ['web/js/app.js', 'KOTU'], ['tools/x.mjs', 'KOTU']]) { fs.mkdirSync(path.dirname(path.join(kay, p)), { recursive: true }); fs.writeFileSync(path.join(kay, p), s); }
  const tar = path.join(tmp, 'p.tar'); execFileSync('tar', ['-cf', tar, '-C', kay, 'web', 'tools']);
  const dene = (ad, h) => { const kok = path.join(tmp, ad); fs.mkdirSync(path.join(kok, 'web/js'), { recursive: true }); fs.writeFileSync(path.join(kok, 'web/js/app.js'), 'IYI');
    let hata = false; try { paketAc(tar, { dosyalar: { 'web/textures/a.jpg': h } }, kok); } catch (e) { hata = true; }
    return [hata, fs.readFileSync(path.join(kok, 'web/js/app.js'), 'utf8'), fs.existsSync(path.join(kok, 'web/textures/a.jpg')), fs.existsSync(path.join(kok, 'tools'))]; };
  const iyi = dene('iyi', ozet('A')), kotu = dene('kotu', ozet('B'));
  check('varliklar.mjs: paketten yalnız bildirimdeki dosya, özeti tutarsa yazılır', JSON.stringify([iyi, kotu]) === JSON.stringify([[false, 'IYI', true, false], [true, 'IYI', false, false]]), JSON.stringify([iyi, kotu]));
  const py = (ad, h) => { const kok = path.join(tmp, ad); fs.mkdirSync(path.join(kok, 'web/js'), { recursive: true }); fs.writeFileSync(path.join(kok, 'web/js/app.js'), 'IYI');
    fs.writeFileSync(path.join(kok, 'varliklar.json'), JSON.stringify({ depo: 'a/b', etiket: 'v', paketler: { doku: { ad: 'p.tar', site: true, bayt: 1, dosyalar: { 'web/textures/a.jpg': h } } } }));
    execFileSync('python3', ['-c', `import sys; sys.dont_write_bytecode = True; sys.path.insert(0, '.'); import sunucu as S
S.ROOT = ${JSON.stringify(path.join(kok, 'web'))}; S.urllib.request.urlopen = lambda r, timeout=0: open(${JSON.stringify(tar)}, 'rb')
S.varliklari_hazirla()`], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
    return [fs.readFileSync(path.join(kok, 'web/js/app.js'), 'utf8'), fs.existsSync(path.join(kok, 'web/textures/a.jpg')), fs.existsSync(path.join(kok, 'tools'))]; };
  const pi = py('pyiyi', ozet('A')), pk2 = py('pykotu', ozet('B'));
  check('sunucu.py: paketten yalnız bildirimdeki dosya, özeti tutarsa yazılır', JSON.stringify([pi, pk2]) === JSON.stringify([['IYI', true, false], ['IYI', false, false]]), JSON.stringify([pi, pk2]));
  fs.rmSync(tmp, { recursive: true, force: true }); }
// model başına boyut sınırı (yeni modeller de uymalı; otomasyon bu sınırı aşan modeli eklemez): uydu .glb.gz ≤ 1,2 MB, asteroit .glb ≤ 600 KB
const SINIR = { 'web/models/sats/': 1.2 * 1048576, 'web/models/ast/': 600 * 1024 };
const asan = Object.entries(SINIR).flatMap(([k, n]) => Object.keys(pk[k.includes('sats') ? 'uydu' : 'asteroit'].dosyalar)
  .filter((p) => p.startsWith(k) && /\.glb(\.gz)?$/.test(p) && fs.existsSync(new URL('../../' + p, import.meta.url)) && fs.statSync(new URL('../../' + p, import.meta.url)).size > n));
check('model boyut sınırı: uydu ≤ 1,2 MB (gzip\'li), asteroit ≤ 600 KB', asan.length === 0, asan.join(', '));
console.log(fail ? `\n${fail} HATA` : '\nTAMAM'); process.exit(fail ? 1 : 0);
