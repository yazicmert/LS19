// Tüm Node testlerini (web/test/test_*.js) paralel koşturur: çekirdek sayısı kadar iş (LS19_TEST_JOBS ile değiştirilebilir; GitHub'ın
// ubuntu-latest makinesinde 4). Uzun sürenler önce başlar ki toplam süre en uzun teste yaklaşsın (sıralı ~5 dk → ~2 dk).
// Her test ayrı süreçte koşar (testler ortak dosya yazmaz; test_profiles yalnız kendi anahtarlı geçici dosyasını yazar). Başarısız testin
// çıktısının son 30 satırı yazılır; hepsi bitince başarısızlar sayılır ve çıkış kodu 1 olur. Kullanım: npm test  ya da  node tools/testler.mjs [süzgeç]
// En uzun üç test parçalara bölünür (PARCA; test/parca.js birimleri ölçülen sürelerine göre dengeler): tek süreçte twostage 136 sn, pdg 85 sn, ucuselle 100 sn
// idi ve toplam süreyi tek başlarına belirliyordu; parçalarla en uzun iş ~37 sn. Parçaların denetimleri birlikte tam testle aynıdır (test_parca.js).
// Sinyalle ölen iş (çıkış kodu yok) en çok iki kez yeniden koşar: Node 22'nin V8'i ağır sayısal testlerde ara sıra deoptimizer içinde çöküyor
// ("Fatal error … unreachable code", SIGTRAP; 22.22 ve 22.23'te, --no-maglev ile de). Denetim hatası (çıkış 1) yeniden denenmez;
// ağır testlerde koşu başına ~%5 ölçüldü, iki kez üst üste de görüldü; üçüncü koşu da çökerse başarısız sayılır. Yeniden denenenler sonda ayrıca yazılır.
// Geçti sayılmanın üç şartı var: çıkış 0, süre sınırı içinde bitmek (LS19_TEST_SURE sn; aşan iş durdurulur, adı yazılır, yeniden denenmez) ve
// sonda özet satırı (son dolu satır "TAMAM…" ya da "… geçti"): bekleyen bir söz çözülmeden biten süreç de çıkış 0 verir ama özetine varamaz.
// Özet yalnız standart çıktıda aranır: hata akışı (console.warn) ayrı borudan gelir, özetten önce yazılmış bir uyarı sonra ulaşıp son satır olabilir.
// Süzgeç hiçbir testle eşleşmezse çıkış 2.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const WEB = process.env.LS19_TEST_KOK || new URL('../web/', import.meta.url).pathname;          // LS19_TEST_KOK: koşturucunun kendi testi (test_araclar.js)
// Ağır varlıklar (dokular, efemeris, modeller, JPL çekirdekleri) git'te değil, GitHub Release'te: eksikse testler anlamsız hatalar verir
if (!process.env.LS19_TEST_KOK) try {
  const { spawnSync } = await import('child_process');
  const d = spawnSync(process.execPath, [new URL('./varliklar.mjs', import.meta.url).pathname, 'denetle', '--sessiz']);
  if (d.status !== 0) { console.error('Varlıklar eksik ya da eski: önce  npm run varliklar  (node tools/varliklar.mjs indir)'); process.exit(1); }
} catch (e) { /* denetlenemezse testler yine koşar */ }
// yerelde ölçülen en uzunlar (sn): landnav 90 (50 tohumlu Monte Carlo; en son başlayınca paketi tek başına uzatıyordu), twostage 136 (4 parça), pdg 85 (3 parça), impact 57, rockets 27, raise 26, dynamics6 22, profiles 18, attitude 12, pads 10, nominalby 7
const PARCA = { 'test_twostage.js': 4, 'test_pdg.js': 3, 'test_ucuselle.js': 4, 'test_profiles.js': 2 };
const SLOW = ['test_landnav.js', 'test_twostage.js', 'test_ucuselle.js', 'test_raise.js', 'test_pdg.js', 'test_rockets.js', 'test_impact.js', 'test_dynamics6.js', 'test_profiles.js', 'test_attitude.js', 'test_pads.js', 'test_nominalby.js', 'test_telemetry.js'];
const rank = (f) => { const i = SLOW.indexOf(f); return i < 0 ? SLOW.length : i; };
const only = process.argv[2] || '';
const tests = fs.readdirSync(path.join(WEB, 'test')).filter((f) => /^test_.*\.js$/.test(f) && f.includes(only)).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
// iş listesi: parçalı testler her parça için ayrı iş ([dosya, ek argümanlar, ad])
const files = tests.flatMap((f) => (PARCA[f] ? Array.from({ length: PARCA[f] }, (_, i) => [f, ['--parca', `${i + 1}/${PARCA[f]}`], `${f} [${i + 1}/${PARCA[f]}]`]) : [[f, [], f]]));
const jobs = Math.max(1, Number(process.env.LS19_TEST_JOBS) || (os.availableParallelism ? os.availableParallelism() : os.cpus().length));
const SURE = (Number(process.env.LS19_TEST_SURE) || 600) * 1000;              // en uzun iş yerelde ~40, GitHub'da ~90 sn
const COKME_DENEME = 2;
const OZET = /^(TAMAM\b|.*\b(geçti|başarılı)\b)/i;
const t0 = Date.now(), failed = [], retried = [];
if (!files.length) { console.error(`"${only}" süzgeciyle eşleşen test yok (web/test/test_*.js)`); process.exit(2); }

// işi bir kez koşar: { code, sig, asildi, out (iki akış birlikte), std (yalnız standart çıktı), s }
function kos(f, args) {
  return new Promise((res) => {
    const t = Date.now(), p = spawn(process.execPath, [path.join('test', f), ...args], { cwd: WEB, env: process.env });
    let out = '', std = '', asildi = false;
    const saat = setTimeout(() => { asildi = true; p.kill('SIGKILL'); }, SURE);
    p.stdout.on('data', (d) => { out += d; std += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code, sig) => { clearTimeout(saat); res({ code, sig, asildi, out, std, s: ((Date.now() - t) / 1000).toFixed(1) }); });
  });
}
const satirlar = (out) => out.split('\n').map((l) => l.trim()).filter(Boolean);
// başarısızlık nedeni; geçtiyse ''
function neden(r) {
  if (r.asildi) return `${SURE / 1000} sn'de bitmedi, durduruldu`;
  if (r.code !== 0) return r.code === null ? `çöktü, ${r.sig}` : `çıkış ${r.code}`;
  const son = satirlar(r.std).pop() || '';
  return OZET.test(son) ? '' : `özet satırı yok (son satır: ${son.slice(0, 80) || 'çıktı yok'})`;
}
async function run([f, args, name]) {
  let r = await kos(f, args), yeniden = 0;
  while (r.code === null && !r.asildi && yeniden < COKME_DENEME) {               // süreç çöktü (sinyal): yeniden
    yeniden++; retried.push(`${name} (${r.sig})`);
    console.log(`== test/${name} ÇÖKTÜ (${r.s} sn, ${r.sig}); yeniden koşuluyor\n` + r.out.split('\n').filter((l) => /Fatal error|unreachable|Deoptimizer/.test(l)).slice(0, 3).join('\n'));
    r = await kos(f, args);
  }
  const n = neden(r);
  if (!n) { console.log(`== test/${name} (${r.s} sn)${yeniden ? ' — yeniden koşuda geçti' : ''}`); return; }
  failed.push(name);
  console.log(`== test/${name} BAŞARISIZ (${r.s} sn, ${n})\n` + r.out.split('\n').filter((l) => !/^TAMAM/.test(l)).slice(-30).join('\n'));
}
let next = 0;
await Promise.all(Array.from({ length: Math.min(jobs, files.length) }, async () => { while (next < files.length) await run(files[next++]); }));
const total = ((Date.now() - t0) / 1000).toFixed(0);
if (retried.length) console.log(`\nÇöküp yeniden koşulan: ${retried.join(', ')}`);
if (failed.length) { console.log(`\n${failed.length} test başarısız: ${failed.join(', ')} (${tests.length} test, ${files.length} iş, ${jobs} paralel, ${total} sn)`); process.exit(1); }
console.log(`Tüm testler geçti (${tests.length} test, ${files.length} iş, ${jobs} paralel, ${total} sn)`);
