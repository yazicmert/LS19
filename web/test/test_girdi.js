// Kullanıcı girdisi ve çizim döngüsü (Node 20+): cd web && node test/test_girdi.js
//  1) kısayollar: Ctrl/⌘/Alt birleşimleri tarayıcınındır; yazı alanları ve klavyeyle odaklanmış düğmede Boşluk kısayol değildir (girdi.js)
//  2) adres parametreleri: geçersiz sayı ya da kamera yok sayılır (eskiden ?warp=abc saati NaN yapıyordu)
//  3) çizim döngüsü: tek karelik hata döngüyü durdurmaz (kare.js)   4) UTC metninde saniye "60.0" olmaz (engine.js utcString)   5) app.js bağlantıları
//  6) sayı alanında ondalık virgül   7) kullanıcının iniş aracı iki kademeli uçurulunca itkisi ve Isp'si iniş kademesine geçer (girdi.js ikiKademe)
import fs from 'fs';
import { kisayolTusu, sayiParam, secenekParam, virgulYutulur, virgulMetni, ondalikVirgul, sayiOku, ikiKademe } from '../js/girdi.js';
import { kareDongusu } from '../js/kare.js';
import * as E from '../js/engine.js';
import { twoStageDesign, STAGES } from '../js/mission.js';
import { loadEarthOrientation, ttMinusUtc } from '../js/earth.js';
loadEarthOrientation(JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url), 'utf8')));                  // TT − UTC
E.setProvider({ ttMinusUtc });

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const el = (tagName, x = {}) => ({ tagName, matches: (s) => s === ':focus-visible' && !!x.klavye, ...x });
const tus = (key, target = el('BODY'), m = {}) => kisayolTusu({ key, target, ...m });

// 1) kısayollar
check('düz tuşlar kısayoldur (küçük harfe çevrilir)', tus('p') === 'p' && tus('G') === 'g' && tus(' ') === ' ' && tus('Escape') === 'escape' && tus('1') === '1');
check('Ctrl/⌘/Alt birleşimleri kısayol değildir (Ctrl+C, Ctrl+P, ⌘+G, Alt+1)', tus('c', undefined, { ctrlKey: true }) === null && tus('p', undefined, { ctrlKey: true }) === null
  && tus('g', undefined, { metaKey: true }) === null && tus('1', undefined, { altKey: true }) === null);
check('elle uçuşta itki tuşları (Shift, Ctrl tuşunun kendisi) ve Shift ile yazılan harf çalışır', tus('Shift', undefined, { shiftKey: true }) === 'shift' && tus('Control', undefined, { ctrlKey: true }) === 'control' && tus('W', undefined, { shiftKey: true }) === 'w');
check('yazı alanı, açılır liste, çok satırlı alan: harf alana gider; kaydırıcıda kısayol çalışır', tus('p', el('INPUT', { type: 'text' })) === null && tus('p', el('SELECT')) === null && tus('p', el('TEXTAREA')) === null
  && tus('p', el('DIV', { isContentEditable: true })) === null && tus('Escape', el('SELECT')) === 'escape' && tus('p', el('INPUT', { type: 'range' })) === 'p');
check('Boşluk: klavyeyle odaklanmış düğmeye basar, fareyle tıklanmış düğmede duraklatır', tus(' ', el('BUTTON', { klavye: true })) === null && tus(' ', el('SUMMARY', { klavye: true })) === null && tus(' ', el('BUTTON')) === ' ' && tus('p', el('BUTTON', { klavye: true })) === 'p');
check('key alanı olmayan olay (otomatik doldurma) hata vermez', kisayolTusu({ target: el('INPUT') }) === null && kisayolTusu({}) === null);

// 2) adres parametreleri
const q = new URLSearchParams('warp=abc&seek=&cam=xyz&w2=60&s2=3600.5&c2=moon&neg=-5&inf=Infinity');
check('geçersiz, boş, sonsuz ya da sınır altı sayı yok sayılır; geçerli olan okunur', sayiParam(q, 'warp') === null && sayiParam(q, 'seek') === null && sayiParam(q, 'yok') === null && sayiParam(q, 'inf') === null && sayiParam(q, 'neg', 0) === null
  && sayiParam(q, 'w2', 0) === 60 && sayiParam(q, 's2') === 3600.5);
check('bilinmeyen kamera yok sayılır, bilinen büyük harfe çevrilir', secenekParam(q, 'cam', ['MOON']) === null && secenekParam(q, 'c2', ['MOON']) === 'MOON' && secenekParam(q, 'yok', ['MOON']) === null);

// 3) çizim döngüsü
{ let sira = null, n = 0; const bildirim = [];
  const kare = kareDongusu(() => { n++; if (n === 3 || n > 10) throw new Error(n === 3 ? 'tek' : 'surekli'); }, { raf: (f) => { sira = f; }, bildir: (e, k) => { bildirim.push(e.message + k); throw new Error('bildirim de bozuk'); } });
  sira = kare; for (let i = 0; i < 1300; i++) { const f = sira; sira = null; if (!f) break; f(i * 16); }
  check('hatalı kareden sonra döngü sürer; süren hata seyrek bildirilir', n === 1300 && sira === kare && bildirim.join() === 'tek1,surekli1,surekli601,surekli1201', `${n} kare, bildirim ${bildirim.join()}`); }

// 4) UTC metni: yuvarlanan saniye sonraki dakikaya geçer, sıra korunur
{ const t0 = E.tFromUtcMs(Date.UTC(2026, 11, 31, 23, 59, 59, 970)), a = E.utcString(t0), b = E.utcString(E.tFromUtcMs(Date.UTC(2026, 11, 31, 23, 59, 59, 900)));
  let kotu = 0; for (let i = 0; i < 20000; i++) if (/:60/.test(E.utcString(i * 137.531))) kotu++;
  check('utcString: 59,97 s → sonraki dakika (yıl dönümünde de), 59,9 s aynı kalır, 20.000 örnekte "60.0" yok', a === '2027-01-01 00:00:00.0 UTC' && b === '2026-12-31 23:59:59.9 UTC' && kotu === 0, `${a} · ${b} · ${kotu}`); }

// 5) bağlantılar
const src = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
check('app.js: kısayol süzgeci, dayanıklı döngü ve denetimli parametreler kullanılıyor', /const k = kisayolTusu\(e\); if \(!k\) return;/.test(src) && /requestAnimationFrame\(kareDongusu\(frame\)\)/.test(src) && !/requestAnimationFrame\(frame\)/.test(src)
  && /sayiParam\(q, 'seek'\)/.test(src) && /sayiParam\(q, 'warp', 0\)/.test(src) && !/parseFloat\(q\.get\('(seek|warp)'\)\)/.test(src));

// 6) sayı alanında ondalık virgül (İngilizce tarayıcı yutar: "0,5" 5 olurdu)
check('virgül yalnız dili virgül kullanmayan tarayıcıda çevrilir (en: evet; tr, de: hayır)', virgulYutulur(new Intl.NumberFormat('en-US')) && !virgulYutulur(new Intl.NumberFormat('tr')) && !virgulYutulur(new Intl.NumberFormat('de')));
{
  const o = (s, d) => { const q = sayiOku(s, d); return q ? q.v + (q.belirsiz ? '?' : '') : 'yok'; }, tr = (s) => o(s, ','), en = (s) => o(s, '.');
  check('sayiOku: ondalık ve binlik ayraç arayüz diline göre; iki türlü okunabilen işaretlenir', tr('1.000') === '1000?' && en('1,000') === '1000?' && tr('1,000') === '1?' && en('1.125') === '1.125?'
    && [tr, en].every((f) => f('1.5') === '1.5' && f('1,5') === '1.5' && f('0.125') === '0.125' && f('1.234,5') === '1234.5' && f('1,234.5') === '1234.5' && f('1.000.000') === '1000000' && f('10 000') === '10000' && f('−2') === '-2')
    && ['', 'a', '1,2,3', '12.34.567', '1,23.456,7'].every((s) => tr(s) === 'yok' && en(s) === 'yok'));
}
check('tek virgül ve yapıştırılan ondalık çevrilir; binlik ayraçlı metin ve rakam olduğu gibi', virgulMetni(',') === '.' && virgulMetni('6,1') === '6.1' && virgulMetni('-2,75') === '-2.75' && virgulMetni(' 0,5 ') === '0.5'
  && virgulMetni('1,250,000') === null && virgulMetni('1,250.5') === null && virgulMetni('7') === null && virgulMetni(null) === null);
{ const yaz = []; let f = null; const doc = { addEventListener: (ad, g) => { f = g; }, execCommand: (k, u, v) => yaz.push(v) }, kos = (t, data) => { let d = 0; f({ target: t, data, preventDefault: () => { d++; } }); return d; };
  if (virgulYutulur()) { ondalikVirgul(doc); check('yalnız sayı alanı: metin alanına yazılan virgül korunur', kos({ tagName: 'INPUT', type: 'number' }, ',') === 1 && kos({ tagName: 'INPUT', type: 'text' }, ',') === 0 && yaz.join('|') === '.'); } }
check('app.js sayı alanı virgülünü bağlar', /ondalikVirgul\(document\)/.test(fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8')));

// 7) kullanıcının iniş aracı, iki kademeli
{ const DV = { LOI: 826.6, DOI: 22.1 }, kur = (L) => { const S = [STAGES[0], { name: 'İniş aracı', dry: L.dry, prop: L.tank, T: L.T, isp: L.isp, thr_min: 0.1 }]; return twoStageDesign({ DV, STAGES: S }, ikiKademe(L)).STAGES; };
  const agir = kur({ dry: 5000, tank: 14000, T: 60, isp: 310 }), hafif = kur({ dry: 300, tank: 900, T: 8, isp: 320 }), top = (S) => S.slice(1).reduce((q, x) => q + x.dry + x.prop, 0);
  check('kendi iniş aracı, iki kademe: iniş kademesi kullanıcının itkisi ve Isp\'si ile, kuru kütleler artı, toplam kütle aynı', agir.length === 3 && agir[2].T === 60 && agir[2].isp === 310 && hafif[2].T === 8 && hafif[2].dry > 0 && hafif[1].dry > 0
    && Math.abs(top(agir) - 19000) < 1e-9 && Math.abs(top(hafif) - 1200) < 1e-9, `${agir[2].T} kN, ${agir[2].dry} kg · ${hafif[2].T} kN, ${hafif[2].dry} kg`);
  const a = twoStageDesign({ DV, STAGES }, ikiKademe(null)), b = twoStageDesign({ DV, STAGES });
  check('varsayılan araç değişmedi; app.js bağlı', JSON.stringify(a) === JSON.stringify(b) && /twoStageDesign\(msg\.design, ikiKademe\(cfg\.lander\)\)/.test(src)); }

console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
