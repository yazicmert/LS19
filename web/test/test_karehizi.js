// Çizim hızı planı (karehizi.js), konum hesabı planı (temel3b/konumplani.js) ve duraklatılmış fizik saatinin seyrelmesi (worker.js) — cd web && node test/test_karehizi.js
import fs from 'fs';
import { KareHizi, sahneHali } from '../js/karehizi.js';
import { KonumPlani } from '../js/temel3b/konumplani.js';
import { register } from 'node:module';
import { appSrc } from './appsrc.js';
register('./importmap_loader.mjs', import.meta.url);
const { SceneLoad } = await import('../js/sceneload.js');

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const rd = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

// ekran: Hz; hal(sn): sahnenin hâli; dokun: [sn, …] · döner: çizilen karelerin anları (ms)
function kos({ hz, hal, sn = 4, dokun = [], h = new KareHizi(), t0 = 1000 }) {
  const cizilen = [], d = [...dokun];
  for (let k = 0; k < sn * hz; k++) { const t = t0 + k * 1000 / hz; while (d.length && t - t0 >= d[0] * 1000) { h.dokun(t); d.shift(); } if (h.ciz(t, typeof hal === 'function' ? hal((t - t0) / 1000) : hal)) cizilen.push(t - t0); }
  return cizilen;
}
const hiz = (c, a, b) => c.filter((t) => t >= a * 1000 && t < b * 1000).length / (b - a);
{
  const r = (hz, hal) => hiz(kos({ hz, hal }), 1, 4);
  check('60 Hz ekran: hareketli sahne 60, yavaş 30, durağan 15 kare/sn', Math.abs(r(60, 'tam') - 60) < 1 && Math.abs(r(60, 'sakin') - 30) < 1 && Math.abs(r(60, 'dingin') - 15) < 1, [r(60, 'tam'), r(60, 'sakin'), r(60, 'dingin')].join(' · '));
  check('120 Hz ekran: hareketli sahne 60, durağan 15', Math.abs(r(120, 'tam') - 60) < 1 && Math.abs(r(120, 'dingin') - 15) < 1.1, [r(120, 'tam'), r(120, 'dingin')].join(' · '));
  check('75, 90 ve 144 Hz: hareketli sahne 60\'ın altına inmez', [75, 90, 144].every((hz) => r(hz, 'tam') >= 60), [75, 90, 144].map((hz) => r(hz, 'tam').toFixed(0)).join(' · '));
  const ara = (hz, hal) => { const c = kos({ hz, hal }).filter((t) => t > 1000), d = c.slice(1).map((t, i) => t - c[i]); return Math.max(...d) - Math.min(...d); };
  check('seyreltme eşit aralıklıdır (titreme yok)', [60, 75, 120, 144].every((hz) => ara(hz, 'sakin') < 0.01 && ara(hz, 'dingin') < 0.01));
  const yavas = kos({ hz: 12, hal: 'dingin' });
  check('ekran kartı zaten yetişemiyorsa (12 kare/sn) hiçbir kare atlanmaz', yavas.length === 48, yavas.length + ' kare');
}
{
  const c = kos({ hz: 120, hal: 'dingin', sn: 6, dokun: [3] }), ilk = c.find((t) => t >= 3000);
  check('dokununca ilk ekran karesinde uyanır ve ekranın kendi hızında (120) çizer', ilk - 3000 < 9 && hiz(c, 3.05, 4.4) > 118, `${(ilk - 3000).toFixed(1)} ms, ${hiz(c, 3.05, 4.4).toFixed(0)} kare/sn`);
  check('bırakınca 1,5 sn sonra yeniden seyrelir', hiz(c, 4.8, 5.8) < 17, hiz(c, 4.8, 5.8) + ' kare/sn');
  const h = new KareHizi(); kos({ hz: 60, hal: 'dingin', h }); const s1 = h.seyrek; kos({ hz: 60, hal: 'tam', h, t0: 9000 }); check('seyrek kare uyarlanır çözünürlüğe yavaşlık diye verilmez', s1 === true && h.seyrek === false);
}
{
  const o = { akiyor: false, brifing: false, gorev: false, ucuyor: false, merkez: false, kamera: 'EARTH', uzaklik: 36000 }, H = (d) => sahneHali({ ...o, ...d });
  check('görev uçarken tam, inince yavaş, duraklatılınca durağan', H({ gorev: true, ucuyor: true }) === 'tam' && H({ gorev: true }) === 'dingin' && H({ gorev: true, ucuyor: true, bitti: true }) === 'sakin');
  check('gökyüzü: uzaktan durağan, yakından ya da uydu izlerken yavaş', H({}) === 'dingin' && H({ uzaklik: 7000 }) === 'sakin' && H({ kamera: 'FOCUS', uzaklik: 1 }) === 'sakin' && H({ kamera: 'OBS' }) === 'sakin');
  check('gözlemci: seçilen yer çizilirken geniş açıda durağan, geçişte tam', H({ kamera: 'OBS', yerde: true }) === 'dingin' && H({ kamera: 'OBS', yerde: true, akiyor: true }) === 'tam');
  check('ana sayfa durağan; geçiş, açılış, film ve kalkışta her durumda tam', H({ merkez: true }) === 'dingin' && H({ merkez: true, akiyor: true }) === 'tam' && H({ brifing: true, akiyor: true }) === 'tam');
  check('roket kartı açıkken arkadaki sahne durağan sayılır (geçişler dışında)', H({ gorev: true, ucuyor: true, kart: true }) === 'dingin' && H({ kart: true, akiyor: true }) === 'tam');
  check('brifing: ağır dönen kamera yavaş sayılır', H({ brifing: true, gorev: true }) === 'sakin');
}
{
  const app = appSrc();
  check('app.js: atlanan karede hiçbir şey çalışmaz; saat farkı çizilen kareler arasındadır', /function frame\(now\) \{\s*if \(!kareHizi\.ciz\(now, kareHali\(\)\)\) return;\s*const dtMs = now - lastFrame/.test(app));
  check('app.js: açılış örtüsü, dışa aktarım, film ve kalkış seyreltilmez', /akiyor: KARE_TAM \|\| !!revealAt \|\| !!\(exporter && exporter\.busy\) \|\| cinema\.on \|\| ascent\.active \|\| world\.akiyor/.test(app));
  check('app.js: pencere boyutu değişince kare hemen çizilir (tuval boş kalmasın)', /for \(const k of \[[^\]]*'resize'[^\]]*\]\) window\.addEventListener\(k, dokun/.test(app));
  const al = Object.getOwnPropertyDescriptor(SceneLoad.prototype, 'akiyor').get, akar = (d) => al.call({ earthU: { cloudOn: { value: 1 } }, texKat: { clouds: 1 }, ...d }), sol = { earthU: { cloudOn: { value: 0.5 } } };
  check('sahne: yüzey parçaları, kamera geçişi ve beliren bulutlar geçici hareket sayılır', !akar({}) && akar({ tilesBusy: true }) && akar({ camBlend: {} }) && akar(sol) && !akar({ ...sol, texKat: {} }) && !al.call({}));
}
// ---------------------------------------------------------------- konum hesabı planı
// rate: benzetim sn / gerçek sn; gecik: iş parçacığının yanıt süresi (ms) · döner: istek sayısı / sn ve en uzun ilerletme (benzetim sn)
function plan({ rate, yari = 2.5, araMs = 120, atla = 600, sn = 20, gecik = 40, hz = 60 }) {
  const P = new KonumPlani({ yari, araMs, atla }); let tH = null, yol = null, n = 0, enUzun = 0;
  for (let k = 0; k < sn * hz; k++) {
    const now = 1000 + k * 1000 / hz, t = 5e8 + rate * k / hz; if (yol && now >= yol.an) { tH = yol.t; yol = null; }
    const i = P.iste(t, now, tH, !!yol); if (i !== null) { n++; yol = { t: i, an: now + gecik }; }
    if (k > 2 * hz) enUzun = Math.max(enUzun, Math.abs(t - tH));
  }
  return { n: n / sn, enUzun };
}
{
  const a = plan({ rate: 1 }), b = plan({ rate: 1000 }), g = plan({ rate: -1000 }), d = plan({ rate: 0 }), y = plan({ rate: 1000, yari: 1800, araMs: 150, atla: 86400 });
  check('gerçek hız: uydular 5 sn\'de bir hesaplanır, en çok ~2,5 sn ilerletilir', a.n <= 0.25 && a.enUzun < 2.7, `${a.n.toFixed(2)}/sn, ${a.enUzun.toFixed(2)} sn`);
  check('×1000: hesap anı aralığın ortasında; en uzun ilerletme ~170 yerine ~90 sn', b.enUzun < 115 && b.n < 8.5, `${b.n.toFixed(1)}/sn, ${b.enUzun.toFixed(0)} sn`);
  check('geriye oynatmada da ortalanır', Math.abs(g.enUzun - b.enUzun) < 5);
  check('duraklatılmış saat: tek hesap, tam o an', d.n === 1 / 20 && d.enUzun === 0);
  check('asteroitler ×1000: saniyede 6 yerine ~0,3 hesap', y.n < 0.5 && y.enUzun < 2100, `${y.n.toFixed(2)}/sn`);
  const P = new KonumPlani({ yari: 2.5, araMs: 120, atla: 600 }); P.iste(0, 1000, null, false); P.iste(0.016, 1016, 0, false);
  check('tarih değişince beklemeden ve ileri tahmin yapmadan istenir; yanıt yoldayken istenmez', P.iste(1e6, 1032, 0, false) === 1e6 && P.iste(1e6, 1048, 0, true) === null);
  check('duraklatınca uzak kalan konum o an için yenilenir', (() => { const Q = new KonumPlani({ yari: 2.5, araMs: 120, atla: 600 }); Q.iste(0, 1000, null, false); return Q.iste(0, 1200, 60, false) === 0; })());
}
// ---------------------------------------------------------------- duraklatılmış fizik saati
{
  const wk = rd('../js/worker.js'), src = wk.slice(wk.indexOf('let timerMs = 0;'), wk.indexOf('function komutSonrasi')) + wk.match(/function komutSonrasi\(\)[^\n]*/)[0];
  const F = new Function('ortam', `let { M, paused, manualClock, setInterval, clearInterval, tick, TICK_MS, ARKA_MS, BEKLEME_MS } = ortam, arka = false, timer = null; ${src}; return { komutSonrasi, dur: (p) => { paused = p; }, arkada: (a) => { arka = a; }, elle: (m) => { manualClock = m; if (m) { clearInterval(timer); timer = null; } }, get timer() { return timer; } };`);
  let id = 0, n = 0; const acik = new Map(), w = F({ M: {}, paused: true, manualClock: false, TICK_MS: 1000 / 60, ARKA_MS: 66, BEKLEME_MS: 500, tick: () => n++, setInterval: (f, ms) => { acik.set(++id, ms); return id; }, clearInterval: (k) => acik.delete(k) });
  const saatler = () => [...acik.values()].map((x) => Math.round(x)).join();
  w.komutSonrasi(); check('duraklatılmış görev: komuttan sonra durum hemen bildirilir, saat 0,5 sn\'de birdir', n === 1 && saatler() === '500');
  w.dur(false); w.komutSonrasi(); check('oynayınca saniyede 60; tek zamanlayıcı kalır', n === 1 && saatler() === '17');
  w.arkada(true); w.komutSonrasi(); const ar = saatler(); w.arkada(false); w.komutSonrasi(); check('Canlı Gökyüzü açıkken uçan görev saniyede 15 kez hesaplanır, dönünce yine 60', ar === '66' && saatler() === '17');
  w.dur(true); w.komutSonrasi(); w.komutSonrasi(); check('yeniden duraklayınca seyrelir', saatler() === '500' && n === 3);
  w.elle(true); w.komutSonrasi(); check('dışa aktarımın elle saatinde zamanlayıcı kurulmaz', saatler() === '' && n === 3);
  w.elle(false); w.komutSonrasi(); check('elle saatten çıkınca saat geri gelir', saatler() === '500');
  check('worker.js: her komuttan sonra saat ayarlanır (dışa aktarım adımı dışında)', /d\.cmd !== 'step'\) komutSonrasi\(\);\s*\};\s*$/.test(wk) && /lastReal = performance\.now\(\); komutSonrasi\(\); \}\)/.test(wk));
  check('aymc.js: Monte Carlo çekirdeklerin en çok yarısını kullanır', /Math\.min\(4, \(navigator\.hardwareConcurrency \|\| 2\) >> 1, N\)/.test(rd('../js/aymc.js')));
}
console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti'); process.exit(fail ? 1 : 0);
