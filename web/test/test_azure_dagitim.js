// Azure dağıtım betikleri (deploy/azure): gerçek deploy.sh, rollback.sh ve setsecret.sh; systemd, GitHub API'si ve uygulama sahte, her şey geçici
// klasörde. Denetlenen: yarıda kesilen dağıtımın sonraki turda tamamlanması, çökme döngüsünden sonra geri dönüş, bozuk derlemenin bir kez indirilmesi.
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import { execFileSync, spawn } from 'child_process';
const D = new URL('../../deploy/azure/', import.meta.url).pathname;
const eksik = process.platform !== 'linux' ? 'linux değil' : ['jq', 'zstd', 'zip', 'unzip', 'flock', 'curl', 'tar'].filter((c) => { try { execFileSync('sh', ['-c', 'command -v ' + c]); return false; } catch (e) { return true; } }).join(', ');
if (eksik) { console.log('ATLANDI: gereken araçlar yok (' + eksik + ')'); process.exit(process.env.CI ? 1 : 0); }
let fail = 0; const J = JSON.stringify, esit = (ad, a, b) => { const ok = J(a) === J(b); console.log((ok ? 'TAMAM ' : 'HATA  ') + ad + (ok ? '' : ' — ' + J(a))); if (!ok) fail++; };
const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40), KOK = fs.mkdtempSync(path.join(os.tmpdir(), 'ls19az-')), temizle = [];

// boz: 'catal' (çalışma başka depodan) · 'digest' (indirilen paket kayıttaki özete uymuyor) · 'ozet' (arşivin .sha256'sı yanlış) · 'baglanti' (arşivde dışarı çıkan bağlantı)
async function kur(ad, { saglam = true, bozuk = false, boz = '' } = {}) {
  const w = path.join(KOK, ad), p = (...x) => path.join(w, ...x), yaz = (f, s, m) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); if (m) fs.chmodSync(f, m); };
  for (const k of ['etc', 'b/releases', 'b/shared/state', 'b/tmp', 'zip', 'bin']) fs.mkdirSync(p(k), { recursive: true });
  const agac = (r, sha, iyi) => {
    for (const k of ['.next/server/app', '.next/static', 'public/models/sat', 'public/models/craft', 'public/tex']) fs.mkdirSync(path.join(r, k), { recursive: true });
    for (const f of ['server.js', 'package.json', '.next/BUILD_ID', '.next/required-server-files.json', '.next/prerender-manifest.json', '.next/routes-manifest.json', 'node_modules/next/package.json', 'node_modules/react/package.json', 'public/models/ast/x.glb']) yaz(path.join(r, f), 'x');
    if (iyi) yaz(path.join(r, 'SAGLAM'), '1');
    yaz(path.join(r, 'RELEASE.json'), J({ app: 'lookstar19-site', sha, repository: 'yazicmert/LS19', run_id: '7' }));
  };
  agac(p('b/releases', A), A, true); fs.symlinkSync(p('b/releases', A), p('b/current')); agac(p('src'), B, saglam); let H = B;
  if (bozuk) fs.rmSync(p('src/public/tex'), { recursive: true });
  if (boz === 'baglanti') fs.symlinkSync('/etc/passwd', p('src/public/tex/gizli'));
  const paketle = () => { const ars = `lookstar19-site-${H}.tar.zst`;
    execFileSync('bash', ['-c', `cd "$1/zip" && rm -f * && tar -C "$1/src" -cf - . | zstd -q -o ${ars} && sha256sum ${ars} ${boz === 'ozet' ? "| tr '0-9a-f' '1-9a-f0'" : ''} > ${ars}.sha256 && cp "$1/src/RELEASE.json" . && zip -q a.zip RELEASE.json ${ars} ${ars}.sha256`, '-', w]); return fs.readFileSync(p('zip/a.zip')); };
  let z = paketle(); const say = { zip: 0 };
  const yenile = () => { H = C; agac(p('src'), C, true); z = paketle(); };                                                                       // main'e düzeltilmiş bir derleme gelir
  const srv = http.createServer((q, r) => {
    const yanit = (b, s = 200) => { r.writeHead(s, { 'content-length': Buffer.byteLength(b) }); r.end(b); }, depo = { full_name: 'yazicmert/LS19' };
    if (q.url.includes('/workflows/')) return yanit(J({ workflow_runs: [{ id: 7, run_number: H === B ? 12 : 13, conclusion: 'success', head_branch: 'main', event: 'push', head_sha: H, path: '.github/workflows/azure-launch.yml', head_repository: boz === 'catal' ? { full_name: 'baska/LS19' } : depo, repository: depo }] }));
    if (q.url.endsWith('/zip')) { say.zip++; return yanit(z); }
    if (q.url.includes('/artifacts')) return yanit(J({ artifacts: [{ id: 1, name: 'lookstar19-site-' + H, expired: false, size_in_bytes: z.length, digest: 'sha256:' + crypto.createHash('sha256').update(boz === 'digest' ? 'baska' : z).digest('hex') }] }));
    let iyi = false; try { iyi = fs.existsSync(`/proc/${fs.readFileSync(p('pid'), 'utf8').trim()}/cwd/SAGLAM`); } catch (e) { iyi = false; }          // sahte uygulama: çalışan sürecin sürümüne göre
    return iyi ? yanit('lang="en" lang="tr" "rows"') : yanit('x', 500);
  });
  await new Promise((c) => srv.listen(0, '127.0.0.1', c)); temizle.push(() => srv.close());
  // sahte systemd: süreç sürüm klasöründe başlar; "limit" dosyası varken (StartLimitBurst dolu) reset-failed gelmeden başlatmaz
  yaz(p('svc'), `#!/bin/bash
W='${w}'; echo "$1" >> "$W/svc.log"
case $1 in
  mainpid) cat "$W/pid" 2>/dev/null || echo 0 ;;
  reset-failed) rm -f "$W/limit" ;;
  restart) [ -f "$W/pid" ] && kill "$(cat "$W/pid")" 2>/dev/null
    [ -f "$W/limit" ] && { echo "Start request repeated too quickly" >&2; rm -f "$W/pid"; exit 1; }
    cd "$(readlink -f "$W/b/current")" && { sleep 120 >/dev/null 2>&1 & echo $! > "$W/pid"; }
    [ -f SAGLAM ] || touch "$W/limit" ;;
esac
exit 0
`, 0o755);
  for (const c of ['chown', 'chgrp']) yaz(p('bin', c), '#!/bin/sh\nexit 0\n', 0o755);                                                             // kök yetkisi gerekmesin
  yaz(p('bin/install'), '#!/bin/sh\nfor k; do case "$k" in /*) mkdir -p "$k";; esac; done\n', 0o755);
  yaz(p('etc/github-token'), 'tok\n'); execFileSync(p('svc'), ['restart']);
  temizle.push(() => { try { process.kill(+fs.readFileSync(p('pid'), 'utf8')); } catch (e) { /* bitmiş */ } });
  const u = `http://127.0.0.1:${srv.address().port}`;
  const env = (sn) => ({ PATH: p('bin') + ':' + process.env.PATH, HOME: w, LS19_BASE: p('b'), LS19_ETC: p('etc'), LS19_API: u, LS19_APP_URL: u, LS19_SVC_CTL: p('svc'), LS19_APP_USER: 'nobody', LS19_ALLOW_NONROOT: '1', LS19_HEALTH_TIMEOUT: String(sn) });
  const calis = (arg = [], { sn = 3, oldur = null, betik = 'deploy.sh' } = {}) => new Promise((c) => {
    const pr = spawn('bash', [D + betik, ...arg], { env: env(sn), detached: true }); let t = ''; for (const s of [pr.stdout, pr.stderr]) s.on('data', (x) => { t += x; });
    const iv = oldur ? setInterval(() => { if (oldur()) { clearInterval(iv); try { process.kill(-pr.pid, 'SIGKILL'); } catch (e) { /* bitmiş */ } } }, 50) : null;
    pr.on('exit', (kod) => { clearInterval(iv); c({ kod, t }); });
  });
  const dur = () => { const l = (f) => { try { return path.basename(fs.readlinkSync(p('b', f)))[0]; } catch (e) { return null; } }, st = (f) => fs.existsSync(p('b/shared/state', f));
    let cal = null; try { cal = path.basename(fs.readlinkSync(`/proc/${fs.readFileSync(p('pid'), 'utf8').trim()}/cwd`))[0]; } catch (e) { cal = null; }
    return { current: l('current'), previous: l('previous'), calisan: cal, bekleyen: st('pending.json'), kotu: st('failed/' + B), kayit: st('deployed.json') }; };
  return { calis, dur, say, p, yenile, basladi: () => { try { return fs.readFileSync(p('svc.log'), 'utf8').split('restart').length > 2; } catch (e) { return false; } } };
}
try {
  const isler = [
    async () => { const k = await kur('iyi'), r = await k.calis(); esit('sağlam derleme yayına girer, kayıtlar tam', [r.kod, k.dur()], [0, { current: 'b', previous: 'a', calisan: 'b', bekleyen: false, kotu: false, kayit: true }]);
      const g = await k.calis(['--no-hold'], { betik: 'rollback.sh' }); esit('rollback.sh: önceki sürüme döner', [g.kod, k.dur().current, k.dur().calisan], [0, 'a', 'a']); },
    async () => { const k = await kur('cokme', { saglam: false }), r = await k.calis(); esit('çökme döngüsü başlatma sınırını doldursa da eski sürüm geri gelir', [r.kod, k.dur()], [1, { current: 'a', previous: null, calisan: 'a', bekleyen: false, kotu: true, kayit: false }]);
      await k.calis(); esit('başarısız derleme yeniden indirilmez', k.say.zip, 1); },
    async () => { const k = await kur('kesik', { saglam: false }); await k.calis([], { sn: 30, oldur: k.basladi }); esit('sağlık denetimi sürerken öldürülen dağıtım: kötü sürüm yayında, kayıt bekliyor', [k.dur().current, k.dur().bekleyen], ['b', true]);
      const r = await k.calis(); esit('… sonraki tur denetimi bitirir ve geri alır', [r.kod, k.dur()], [1, { current: 'a', previous: null, calisan: 'a', bekleyen: false, kotu: true, kayit: false }]); },
    async () => { const k = await kur('kritik', { saglam: false }); fs.rmSync(k.p('b/releases', A, 'SAGLAM'));                 // yeni de eski de sağlıksız
      const r = [(await k.calis()).kod, k.dur().bekleyen]; fs.writeFileSync(k.p('b/releases', A, 'SAGLAM'), '1');
      const g = await k.calis(); esit('geri dönülen sürüm de sağlıksızsa kayıt kalır; yeni derleme yokken geri dönüş yeniden denenir', [...r, g.kod, k.dur().current, k.dur().bekleyen], [2, true, 1, 'a', false]); },
    async () => { const k = await kur('onarim', { saglam: false }); fs.rmSync(k.p('b/releases', A, 'SAGLAM')); const r = [(await k.calis()).kod];
      k.yenile(); const g = await k.calis(); esit('… düzeltilmiş yeni derleme bekleyen kayda takılmadan yayına girer', [...r, g.kod, k.dur().current, k.dur().calisan, k.dur().bekleyen], [2, 0, 'c', 'c', false]); },
    async () => { const k = await kur('kesikiyi'); await k.calis([], { sn: 30, oldur: () => fs.existsSync(k.p('b/shared/state/pending.json')) }); const r = await k.calis(); const d = k.dur();
      esit('sağlam sürümde öldürülen dağıtım sonraki turda tamamlanır', [r.kod, d.current, d.calisan, d.bekleyen, d.kayit], [0, 'b', 'b', false, true]); },
    async () => { const k = await kur('bozuk', { bozuk: true }), r = []; for (let i = 0; i < 3; i++) r.push((await k.calis()).kod); esit('yapısı bozuk derleme bir kez indirilir, sonra atlanır; yayındaki sürüme dokunulmaz', [r, k.say.zip, k.dur().current, k.dur().kotu], [[1, 0, 0], 1, 'a', true]); },
    ...['catal', 'digest', 'ozet', 'baglanti'].map((boz) => async () => { const k = await kur('boz-' + boz, { boz }), r = await k.calis(), d = k.dur();
      esit(`güvenlik: ${{ catal: 'başka depodan gelen çalışma', digest: 'özeti kayda uymayan paket', ozet: 'sağlaması yanlış arşiv', baglanti: 'içinde sembolik bağlantı olan arşiv' }[boz]} yayına girmez, yayındaki sürüme dokunulmaz`,
        [boz === 'catal' ? k.say.zip : r.kod !== 0, d.current, d.calisan, d.kayit], [boz === 'catal' ? 0 : true, 'a', 'a', false]); }),
  ];
  await Promise.all(isler.map((f) => f()));
  // setsecret.sh: sonunda satır sonu olmayan belirteç sessizce yutulmaz (yanlış biçimli belirteç ağ isteğinden önce, iletiyle reddedilir)
  const ss = (girdi) => { const b = path.join(KOK, 'ss'); fs.mkdirSync(b, { recursive: true }); fs.writeFileSync(path.join(b, 'id'), '#!/bin/sh\necho 0\n', { mode: 0o755 });
    try { execFileSync('bash', [D + 'setsecret.sh', 'github-token'], { input: girdi, env: { PATH: b + ':' + process.env.PATH, LS19_ETC: b }, stdio: 'pipe' }); return 'oldu'; } catch (e) { return String(e.stderr).trim(); } };
  esit('setsecret.sh: satır sonu olmayan girdi okunur, boş girdi söylenir', [ss('yanlis'), ss('')], ['that does not look like a GitHub token', 'no token was given on standard input']);
} finally { for (const f of temizle) f(); fs.rmSync(KOK, { recursive: true, force: true }); }
console.log(fail ? `\n${fail} HATA` : '\nTAMAM'); process.exit(fail ? 1 : 0);
