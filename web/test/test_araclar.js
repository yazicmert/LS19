// Veri ve test araçları (tools/): bozuk ya da yarım girdide eski veri korunur, sonuç indirme sırasından bağımsızdır, koşturucu yalnız gerçekten
// denetleyen testi geçti sayar. Ağa çıkılmaz: kaynaklar bu dosyada üretilir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { check, bitir } from './denetim.js';
import * as G from '../../tools/gecmis_derle.mjs';
import * as U from '../../tools/uzay_havasi.mjs';
import { tarUret, tarTam, varlikTam, yuklePaket } from '../../tools/varliklar.mjs';
import { kumeYaz, firlatmaSorunlari } from '../../tools/dosya_yaz.mjs';
import { bagliYol } from '../../tools/model/yol.mjs';
import { setSolarTable, solarF107, solarAp } from '../js/impact.js';

const KOK = new URL('../../', import.meta.url).pathname, TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ls19ar-')), GUN = 864e5;
const hata = async (f) => { try { await f(); return ''; } catch (e) { return e.message; } };
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));

// ---------------------------------------------------------------- gecmis_derle: anlık görüntüler
{
  const T0 = Date.UTC(2026, 0, 5), top = (l) => { let s = 0; for (const c of l) s += c >= '0' && c <= '9' ? +c : c === '-' ? 1 : 0; return l + (s % 10); };
  const alfa = (id) => (id < 100000 ? String(id).padStart(5, '0') : 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(id / 10000) - 10] + String(id % 10000).padStart(4, '0'));
  const tle = (id, t, n) => { const d = new Date(t), doy = (t - Date.UTC(d.getUTCFullYear(), 0, 1)) / GUN + 1;
    return `UYDU ${id}\r\n` + top(`1 ${alfa(id)}U 20001A   ${String(d.getUTCFullYear() % 100).padStart(2, '0')}${doy.toFixed(8).padStart(12, '0')}  .00000000  00000+0  10000-3 0  999`) + '\r\n' + top(`2 ${alfa(id)}  51.6000 100.0000 0001000  90.0000 270.0000 ${n.toFixed(8).padStart(11)}    1`) + '\r\n'; };
  const metin = (k, sayi = 1200) => Array.from({ length: sayi }, (_, i) => tle(i % 2 ? 100000 + i : 5000 + i, T0 + k * 7 * GUN + i * 1000, 15.5 + k * 1e-3)).join('');
  const m = G.parse(metin(0)), s1 = m.get(5000), s2 = m.get(100001);
  check('TLE: Alpha-5 numara, çağ ve yarı büyük eksen (15,5 tur/gün → 6.795 km); sağlaması bozuk satır alınmaz',
    m.size === 1200 && s1.t === T0 && Math.abs(s1.a - 6794.9) < 1 && !!s2 && Math.abs(s1.bstar - 1e-4) < 1e-12 && G.parse(metin(0).replace('15.50000000', '15.90000000')).size === 1199);

  const all = Array.from({ length: 120 }, (_, i) => ({ sha: String(i).padStart(40, 'a'), t: T0 + i * GUN / 2 })), sec = G.sec(all, 7);
  check(`örnekleme: haftada bir + son altı görüntü, zaman sırasında, yinelenmesiz (${sec.length})`, sec.length === new Set(sec).size && sec.every((c, i) => !i || c.t > sec[i - 1].t) && all.slice(-6).every((c) => sec.includes(c)) && sec[0] === all[0] && sec.length === 15);

  const picks = Array.from({ length: 12 }, (_, i) => ({ sha: String(i).padStart(40, 'b'), t: T0 + i * 7 * GUN }));
  const metinler = picks.map((_, i) => metin(i)), bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  const getir = (gecikme) => async (c) => { const i = picks.indexOf(c); await bekle(gecikme(i)); return G.parse(metinler[i]); };
  const duz = G.seriler(await G.oku(picks, getir(() => 0))), ters = G.seriler(await G.oku(picks, getir((i) => (i % 4 === 0 ? 40 : 1))));
  check('sonuç indirmelerin bitme sırasından bağımsız: geç biten eski görüntü de seriye girer (12 örnek, artan zaman)',
    [...ters.values()].every((S) => S.length === 12 && S.every((s, i) => !i || s.t > S[i - 1].t)) && JSON.stringify([...duz].sort()) === JSON.stringify([...ters].sort()));
  const ayni = G.seriler([G.parse(metinler[0]), G.parse(metinler[0]), G.parse(metinler[1])]);
  check('yenilenmemiş öğe (aynı çağ) bir kez sayılır', [...ayni.values()].every((S) => S.length === 2));

  // önbellek: geçersiz gövde "atlandı"dır ve saklanmaz; bozuk eski önbellek yeniden indirilir
  const ob = path.join(TMP, 'ob'); fs.mkdirSync(ob);
  const ag = (govde) => ({ fetchImpl: async () => new Response(govde) }), c0 = picks[0], dosya = path.join(ob, c0.sha.slice(0, 12) + '.txt');
  const h1 = await hata(() => G.goruntu(ob, ag('<html>Rate limited</html>'))(c0)), h2 = await hata(() => G.goruntu(ob, ag(metinler[0].slice(0, 90000)))(c0)), yok = !fs.existsSync(dosya);
  fs.writeFileSync(dosya, 'yarım'); const iyi = await G.goruntu(ob, ag(metinler[0]))(c0);
  check('200 ile gelen HTML ya da kesik gövde hatadır, önbelleğe girmez; bozuk önbellek kaydı yenilenir', /geçerli kayıt/.test(h1) && /geçerli kayıt/.test(h2) && yok && iyi.size === 1200 && G.parse(fs.readFileSync(dosya, 'utf8')).size === 1200);
  const yari = await G.oku(picks, async (c) => { const i = picks.indexOf(c); return G.parse(i === 5 ? metin(i, 400) : metinler[i]); });
  check('komşularının yarısından az kaydı olan görüntü kullanılmaz', yari[5] === null && yari.filter(Boolean).length === 11);

  const sonuc = G.ozetle(picks, duz, 7), sorun = (o) => G.sorunlar({ picks, snaps: picks.map(() => 1), series: { size: 9000 }, sonuc, onceki: null, ...o });
  const eski = { meta: { son: sonuc.meta.son }, sats: Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [i, 1])), seri: {} };
  check('yazma denetimi: iyi veri geçer; %20\'den çok atlanan, az uydu, öncekine göre küçülen ve daha eski sonuç durdurulur',
    !sorun({}).length && sorun({ snaps: picks.map((_, i) => (i < 3 ? null : 1)) }).length === 1 && sorun({ series: { size: 4000 } }).length === 1 && /4000 → 1200/.test(sorun({ onceki: eski })[0]) && /eski/.test(sorun({ onceki: { ...eski, sats: {}, meta: { son: '2030-01-01T00:00:00Z' } } })[0]));
  const alan = sonuc.meta.alanlar;
  check('çıktı biçimi aynı: meta alanları, 10 sütunlu satır, ortak eksen', ['kaynak', 'ornek', 'ilk', 'son', 'adimGun', 'eksen', 't0Gun', 'alanlar', 'uretim'].every((k) => k in sonuc.meta) && alan.length === 10 && Object.values(sonuc.sats).every((r) => r.length === 10) && sonuc.meta.eksen.length === 12 && sonuc.meta.eksen[1] === 7);
}

// ---------------------------------------------------------------- uzay_havasi: takvimle yürüyen diziler
{
  const bugun = Math.floor(Date.now() / GUN), ad = (n) => new Date(n * GUN).toISOString().slice(0, 10), f = (n) => 100 + (n % 50), ap = (n) => 5 + (n % 7);
  const satir = (n, F = f(n)) => `${ad(n).replace(/-/g, ' ')} 2600 10 ${'20 '.repeat(8)}160 ${`${ap(n)} `.repeat(8)}${ap(n)} 0.5 2 80 120.0 0 118.0 119.0 ${F === 0 ? '0.0' : F.toFixed(1)} ${(f(n) + 0.5).toFixed(1)} 121.0`;
  const dosya = ({ eksik = [], sifir = [], tahmin = 200, bas = bugun - 25500 } = {}) => {
    const g = []; for (let n = bas; n < bugun; n++) if (!eksik.includes(n)) g.push(satir(n, sifir.includes(n) ? 0 : f(n)));
    const ay = Array.from({ length: tahmin }, (_, i) => { const d = new Date(Date.UTC(new Date(bugun * GUN).getUTCFullYear(), new Date(bugun * GUN).getUTCMonth() - 1 + i, 1)); return `${d.getUTCFullYear()} ${String(d.getUTCMonth() + 1).padStart(2, '0')} 01 130.0 0 130 130 ${(130 + i / 10).toFixed(1)} 130 130`; });
    return ['DATATYPE CssiSpaceWeather', 'UPDATED 2026 Jan 01 00:00:00 UTC', 'BEGIN OBSERVED', ...g, 'END OBSERVED', 'BEGIN MONTHLY_PREDICTED', ...ay, 'END MONTHLY_PREDICTED', ''].join('\n');
  };
  const bos = [bugun - 500, bugun - 499, bugun - 498], T = U.tablo(U.ayristir(dosya({ eksik: bos, sifir: [bugun - 300] }))), T0 = U.tablo(U.ayristir(dosya()));
  const i0 = Date.parse(T.gunluk.ilkGun) / GUN, kayma = T.gunluk.ap.findIndex((x, i) => x !== null && x !== ap(i0 + i)), kaymaF = T.gunluk.f81.findIndex((x, i) => x !== null && x !== f(i0 + i) + 0.5);
  check('ölçümsüz günler null kalır, sonraki günler kaymaz; dizi son gözlem gününde biter', kayma < 0 && kaymaF < 0 && T.gunluk.f81.length === U.GUN_SAYISI && i0 + U.GUN_SAYISI - 1 === bugun - 1 && bos.every((n) => T.gunluk.f81[n - i0] === null && T.gunluk.ap[n - i0] === null));
  check('F10.7 ölçümü olmayan günde Ap ve 81 günlük ortalama yine kullanılır', T.gunluk.ap[bugun - 300 - i0] === ap(bugun - 300) && T.gunluk.f81[bugun - 300 - i0] === f(bugun - 300) + 0.5);
  setSolarTable(T); const gunF = (n) => [solarF107(n * GUN + 1000), solarAp(n * GUN + 1000)], son = gunF(bugun - 1), bosluk = gunF(bos[1]); setSolarTable(null);
  check('okuyan taraf (impact.js): son gün doğru günün değerini, boş gün aylık değeri alır', son[0] === f(bugun - 1) + 0.5 && son[1] === ap(bugun - 1) && bosluk[0] > 90 && bosluk[0] < 160 && bosluk[1] > 4 && bosluk[1] < 12);
  check('bozuk tablo (null ya da sıfır aylık değer) kurulmaz', setSolarTable({ ilkAy: '2020-01', f: [100, null, 120] }) === false && setSolarTable({ ilkAy: '2020-01', f: [100, 0] }) === false);
  // bir ay hiç ölçülmemişse ay dizileri kaymaz
  const ayBas = Date.UTC(2015, 2, 1) / GUN, A = U.tablo(U.ayristir(dosya({ eksik: Array.from({ length: 31 }, (_, i) => ayBas + i) }))), k = (2015 - +A.ilkAy.slice(0, 4)) * 12 + 2 - (+A.ilkAy.slice(5) - 1);
  check('ölçümsüz ay: Ap null, F10.7 komşu aylardan; sonraki aylar yerinde', A.ap[k] === null && Math.abs(A.f[k] - (A.f[k - 1] + A.f[k + 1]) / 2) < 0.11 && A.ap[k + 1] === T0.ap[k + 1] && A.f[k + 1] === T0.f[k + 1] && A.ap.length === A.gozlenenAy);
  check('sınır denetimi: iyi dosya geçer; tahminsiz, kısa, eski ve boş kaynak durdurulur', !U.sorunlar(T0).length && /tahmin/.test(U.sorunlar(U.tablo(U.ayristir(dosya({ tahmin: 0 }))))[0]) && /gözlem \d+ ay/.test(U.sorunlar(U.tablo(U.ayristir(dosya({ bas: bugun - 2000 }))))[0])
    && /günden eski/.test(U.sorunlar(T0, Date.now() + 40 * GUN)[0]) && U.sorunlar(U.tablo(U.ayristir('<html>503</html>'))).length === 1);
  const cik = path.join(TMP, 'f107.json'), gir = path.join(TMP, 'sw.txt'); fs.writeFileSync(cik, 'ESKI');
  const kos = (t) => { fs.writeFileSync(gir, t); return spawnSync(process.execPath, [KOK + 'tools/uzay_havasi.mjs', '--girdi', gir, '--cikti', cik], { encoding: 'utf8' }).status; };
  const c1 = kos('<html>503</html>'), kaldi = fs.readFileSync(cik, 'utf8'), c2 = kos(dosya());
  check('komut: bozuk kaynakta çıkış 3 ve eski dosya olduğu gibi; iyi kaynakta 0', c1 === 3 && kaldi === 'ESKI' && c2 === 0 && JSON.parse(fs.readFileSync(cik, 'utf8')).gunluk.f81.length === U.GUN_SAYISI);
  check('haftalık iş akışı bu çıkışta durmaz', /uzay_havasi\.mjs [^\n]*\|\| echo "::warning::/.test(fs.readFileSync(KOK + '.github/workflows/gecmis.yml', 'utf8')));
}

// ---------------------------------------------------------------- CelesTrak kopyası (yerel, yalın bir git deposuna)
{
  const uzak = path.join(TMP, 'uzak.git'); execFileSync('git', ['init', '-q', '--bare', uzak]);
  const kos = (plan, adres = uzak) => { const kl = fs.mkdtempSync(path.join(TMP, 'kl-'));
    const r = spawnSync('python3', ['-c', `
import sys, json; sys.dont_write_bytecode = True; sys.path.insert(0, ${JSON.stringify(KOK + 'tools/veri_deposu')})
import celestrak_kopya as K
plan = json.loads(sys.argv[1]); K.ARA_SN = 0; saat = [plan['t']]
def indir(url):
    ad = 'gp_active.json' if 'GROUP=active' in url else 'sup_%s.json' % url.split('FILE=')[1].split('&')[0]
    n = plan['n'].get(ad, plan['n']['*'])
    if n is None: raise K.Hata('403')
    if n == 'html': return b'<html>'
    return json.dumps([{'OBJECT_NAME': 'X', 'EPOCH': 'e', 'MEAN_MOTION': plan['t']}] * n).encode()
eski = K.yenile; K.yenile = lambda k: eski(k, getir=indir, simdi=lambda: plan['t'], bekle=lambda s: print('bekle %g' % s))
try: K.ana(['--klasor', ${JSON.stringify(kl)} + '/out'])
except K.Hata as e: print('HATA', e); sys.exit(1)`, JSON.stringify(plan)], { encoding: 'utf8', env: { ...process.env, LS19_UZAK: adres } });
    return { kod: r.status, cikti: r.stdout + r.stderr }; };
  const dal = () => { const s = spawnSync('git', ['--git-dir', uzak, 'rev-parse', 'data'], { encoding: 'utf8' }); return s.status ? null : s.stdout.trim(); };
  const oku = (f) => JSON.parse(execFileSync('git', ['--git-dir', uzak, 'show', 'data:' + f], { maxBuffer: 64e6 }));
  const S2 = 2 * 3600e3;                                                                 // CelesTrak kuralı: aynı dosya en sık 2 saatte bir
  const a = kos({ t: 1000, n: { '*': 2000, 'gp_active.json': 6000 } }), m1 = a.kod === 0 ? oku('meta.json') : {};
  check('kopya: ilk kurulum (dal yok) bütün dosyaları ve indirme anlarını yazar', a.kod === 0 && m1.t === 1000 && Object.keys(m1.indirme).length === 12 && m1.dosyalar['gp_active.json'] > 1e5 && oku('vercel.json').git.deploymentEnabled === false);
  const a2 = kos({ t: 1000 + S2 - 600e3, n: { '*': 3000, 'gp_active.json': 7000 } });
  check('kopya: 2 saat dolmadan koşan iş CelesTrak\'a hiç sormaz, başarılı biter, dal değişmez', a2.kod === 0 && /süresi gelen dosya yok/.test(a2.cikti) && !/ok gp_active/.test(a2.cikti) && oku('meta.json').t === 1000 && oku('gp_active.json').length === 6000, a2.cikti);
  const b = kos({ t: 1000 + S2, n: { '*': 2000, 'gp_active.json': 1, 'sup_iss.json': null } }), m2 = oku('meta.json');
  check('kopya: tek kayıtlık yanıt büyük listenin yerine geçmez; t eski dosyanın gerçek anında kalır', b.kod === 0 && oku('gp_active.json').length === 6000 && m2.t === 1000 && m2.indirme['sup_iss.json'] === 1000 && m2.indirme['sup_starlink.json'] === 1000 + S2);
  const b2 = kos({ t: 2000 + S2, n: { '*': 2000, 'gp_active.json': 6500, 'sup_iss.json': 1500 } }), m3 = oku('meta.json');
  check('kopya: sonraki saat yalnız inmeyenler yeniden sorulur', b2.kod === 0 && /2\/2 dosya/.test(b2.cikti) && m3.indirme['gp_active.json'] === 2000 + S2 && m3.indirme['sup_starlink.json'] === 1000 + S2, b2.cikti);
  const b3 = kos({ t: 1000 + 2 * S2 - 30e3, n: { '*': 2000, 'gp_active.json': 6500 } });
  check('kopya: sürenin dolmasına 30 saniye kala başlayan iş o kadar bekleyip indirir, bir saat kaybetmez', b3.kod === 0 && /bekle 30\n/.test(b3.cikti) && /12\/12 dosya|10\/10 dosya/.test(b3.cikti), b3.cikti);
  const m4 = oku('meta.json'), once = dal(), c = kos({ t: 3000 + 4 * S2, n: { '*': 'html' } });
  check('kopya: hiçbir dosya yenilenmediyse dal değişmez, iş başarısız', c.kod === 1 && dal() === once && oku('meta.json').t === m4.t);
  const d = kos({ t: 4000, n: { '*': 2000, 'gp_active.json': 6000 } }, path.join(TMP, 'olmayan.git'));
  check('kopya: depo okunamıyorsa durur (boş kopyayla üzerine yazılmaz)', d.kod === 1 && /okunamadı/.test(d.cikti) && dal() === once);
  const yml = fs.readFileSync(KOK + 'tools/veri_deposu/celestrak-data.yml', 'utf8');
  check('kopya iş akışı betiği çağırır; saatte bir denenir (2 saat kuralını betik tutar), tek seferde bir koşu', /python3 celestrak_kopya\.py/.test(yml) && /'17 \* \* \* \*'/.test(yml) && /cancel-in-progress: false/.test(yml) && !/\|\| mkdir/.test(yml));
}

// ---------------------------------------------------------------- varlık paketleri
{
  const kok = path.join(TMP, 'vk'), ara = path.join(TMP, 'va'), oz = (s) => crypto.createHash('sha256').update(s).digest('hex'), ic = { 'web/a/1.bin': 'x'.repeat(30000), 'web/a/2.bin': 'y'.repeat(30000) };
  for (const [p, s] of Object.entries(ic)) { fs.mkdirSync(path.dirname(path.join(kok, p)), { recursive: true }); fs.writeFileSync(path.join(kok, p), s); }
  const pk = { ad: 'a-0123456789ab.tar', bayt: 60000, dosyalar: Object.fromEntries(Object.entries(ic).map(([p, s]) => [p, oz(s)])) };
  const t = tarUret('a', pk, { ara, kok }), tam = fs.readFileSync(t); fs.writeFileSync(t, tam.subarray(0, 40000));
  const yarim = tarTam(t, pk), log = console.log; console.log = () => {}; tarUret('a', pk, { ara, kok }); console.log = log;
  check('paket: yarım yerel tar geçerli sayılmaz, yeniden üretilir; geçici dosya kalmaz', !yarim && tarTam(t, pk) && fs.readdirSync(ara).join() === pk.ad);
  check('Release varlığı: yarıda kalan ("starter") ya da içerikten küçük olan yok sayılır', varlikTam({ state: 'uploaded', size: 71680 }, pk) && !varlikTam({ state: 'starter', size: 71680 }, pk) && !varlikTam({ state: 'uploaded', size: 1000 }, pk) && !varlikTam(undefined, pk));
  const istekler = [], istek = (boy) => async (u, o) => { istekler.push(`${o.method} ${u}`); return o.method === 'DELETE' ? new Response(null, { status: 204 }) : new Response(JSON.stringify({ state: 'uploaded', size: boy }), { status: 201 }); };
  const rr = { upload_url: 'https://yukle/x{?name,label}', assets: [{ name: pk.ad, state: 'starter', size: 0, url: 'https://api/varlik/9' }] };
  await yuklePaket(rr, pk, tam, { istek: istek(tam.length) }); const eksik = await hata(() => yuklePaket({ ...rr, assets: [] }, pk, tam, { istek: istek(5) }));
  check('yükleme: yarım varlık silinip yeniden yüklenir; eksik yükleme hatadır', istekler[0] === 'DELETE https://api/varlik/9' && istekler[1] === `POST https://yukle/x?name=${pk.ad}` && /eksik yüklendi/.test(eksik));
}

// ---------------------------------------------------------------- fırlatma veritabanı yazımı ve model yolları
{
  const v = path.join(TMP, 'veri'); fs.mkdirSync(path.join(v, 'payloads'), { recursive: true });
  for (const f of ['payloads/1957.json', 'payloads/1899.json', 'payloads/not.txt', 'launchdb.json', 'baska.json']) fs.writeFileSync(path.join(v, f), 'eski');
  const dolu = () => execFileSync('find', ['.', '-type', 'f'], { cwd: v, encoding: 'utf8' }).split('\n').filter(Boolean).sort().join(' ');
  const h = await hata(() => kumeYaz(v, { 'launchdb.json': 'yeni', 'payloads/1957.json': { bozuk: 1 } })), eskisi = fs.readFileSync(path.join(v, 'launchdb.json'), 'utf8');
  kumeYaz(v, { 'launchdb.json': 'yeni', 'payloads/1957.json': 'yeni' }, { eskisi: /^payloads\/\d{4}\.json$/ });
  check('küme yazımı: yarıda kalan yazma eski dosyalara dokunmaz; tamamlanınca yalnız kümede olmayan yıl dosyası silinir', !!h && eskisi === 'eski' && dolu() === './baska.json ./launchdb.json ./payloads/1957.json ./payloads/not.txt' && fs.readFileSync(path.join(v, 'payloads/1957.json'), 'utf8') === 'yeni');
  check('fırlatma veritabanı denetimi: bugünkü sayılar geçer; boş, küçülen ve yüksüz tablo durdurulur', !firlatmaSorunlari({ firlatma: 7430, yuk: 32100, yuksuz: 0 }, { firlatma: 7419, yuk: 31991 }).length && firlatmaSorunlari({ firlatma: 0, yuk: 0, yuksuz: 0 }, null).length === 2
    && firlatmaSorunlari({ firlatma: 7430, yuk: 20000, yuksuz: 0 }, { firlatma: 7419, yuk: 31991 }).length === 1 && firlatmaSorunlari({ firlatma: 7430, yuk: 32100, yuksuz: 5000 }, null).length === 1);
  const src = fs.readFileSync(KOK + 'tools/firlatma_db.mjs', 'utf8'), parcalar = ['gcat', 'liste', 'yuk', 'durum', 'wiki', 'aile'].map((ad) => fs.readFileSync(KOK + `tools/firlatma_${ad}.mjs`, 'utf8')).join('\n');
  check('firlatma_db.mjs denetimden önce hiçbir şey yazmaz', src.indexOf('firlatmaSorunlari({') < src.indexOf('kumeYaz(VERI') && !/writeFileSync|unlinkSync/.test(src + parcalar));
  const d = path.join(TMP, 'model'), kotu = ['../x.bin', '%2e%2e/%2e%2e/tools/x.mjs', '/etc/x', 'https://a/b.bin', 'a/../../x', '..%5cx', '%', 'file:x', '.'], red = await Promise.all(kotu.map((u) => hata(() => bagliYol(d, u))));
  check('glTF bağlı dosyası model klasöründen çıkamaz; olağan yollar çözülür', red.every(Boolean) && bagliYol(d, 'doku/kap%C4%B1.png') === path.join(d, 'doku/kapı.png') && bagliYol(d, 'a.bin') === path.join(d, 'a.bin') && /bagliYol\(dir, u\)/.test(fs.readFileSync(KOK + 'tools/model/arac.mjs', 'utf8')), red.join());
}

// ---------------------------------------------------------------- test koşturucusu
{
  const k = path.join(TMP, 'kos'); fs.mkdirSync(path.join(k, 'test'), { recursive: true });
  const dosya = { test_gecen: "console.log('TAMAM: iyi')", test_kalan: "console.log('HATA'); process.exit(1)", test_sessiz: "await new Promise(() => {}); console.log('TAMAM')", test_asili: "setInterval(() => {}, 1000)", test_cokuk: "process.kill(process.pid, 'SIGSEGV')" };
  for (const [n, s] of Object.entries(dosya)) fs.writeFileSync(path.join(k, 'test', n + '.js'), s);
  fs.writeFileSync(path.join(k, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(k, 'test', 'test_dalgin.js'), "setTimeout(() => {}, 5); console.log('ölçüm 12 ms')");
  fs.writeFileSync(path.join(k, 'test', 'test_uyarili.js'), "console.log('TAMAM'); setTimeout(() => console.error('LL2: HTTP 429'), 50)");
  const kos = (s) => { const r = spawnSync(process.execPath, [KOK + 'tools/testler.mjs', s], { encoding: 'utf8', env: { ...process.env, LS19_TEST_KOK: k, LS19_TEST_SURE: '3' } }); return { kod: r.status, m: r.stdout + r.stderr }; };
  const [iyi, yok, hepsi] = [kos('gecen'), kos('boyle_bir_test_yok'), kos('')];
  check('koşturucu: geçen test 0, eşleşmeyen süzgeç 2', iyi.kod === 0 && /Tüm testler geçti \(1 test/.test(iyi.m) && yok.kod === 2);
  const uy = kos('uyarili'); check('koşturucu: özetten sonra gelen uyarı satırı (hata akışı) testi başarısız saydırmaz', uy.kod === 0 && /Tüm testler geçti \(1 test/.test(uy.m), uy.m);
  check('koşturucu: kalan, özetsiz biten, asılan ve çöken testler adıyla başarısız', hepsi.kod === 1 && /5 test başarısız/.test(hepsi.m) && /test_kalan\.js BAŞARISIZ [^\n]*çıkış 1/.test(hepsi.m) && /test_dalgin\.js BAŞARISIZ [^\n]*özet satırı yok/.test(hepsi.m)
    && /test_sessiz\.js BAŞARISIZ/.test(hepsi.m) && /test_asili\.js BAŞARISIZ [^\n]*3 sn'de bitmedi/.test(hepsi.m) && /test_cokuk\.js ÇÖKTÜ/.test(hepsi.m) && /test_cokuk\.js BAŞARISIZ/.test(hepsi.m), hepsi.m);
}
bitir('test_araclar', 34);
