// Kullanıcı girdisi ve çizim döngüsü (Node 20+): cd web && node test/test_girdi.js
//  1) kısayollar: Ctrl/⌘/Alt birleşimleri tarayıcınındır; yazı alanları ve klavyeyle odaklanmış düğmede Boşluk kısayol değildir (girdi.js)
//  2) adres parametreleri: geçersiz sayı ya da kamera yok sayılır (eskiden ?warp=abc saati NaN yapıyordu)
//  3) çizim döngüsü: tek karelik hata döngüyü durdurmaz (kare.js)   4) UTC metninde saniye "60.0" olmaz (engine.js utcString)   5) app.js bağlantıları
//  6) sayı alanları: ayraç arayüz dilinden, iki dilde index.html'deki her alan (sayialan.js)   7) kullanıcının iniş aracı iki kademeli uçurulunca itkisi ve Isp'si iniş kademesine geçer (girdi.js ikiKademe)
import fs from 'fs';
import { spawnSync } from 'child_process';
import { El } from './sahte_dom.js';
import { kisayolTusu, sayiParam, secenekParam, sayiOku, alanSayi, ikiKademe } from '../js/girdi.js';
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

// 6) sayı alanları
{
  const o = (s, d) => { const q = sayiOku(s, d); return q ? q.v + (q.belirsiz ? '?' : '') : 'yok'; }, tr = (s) => o(s, ','), en = (s) => o(s, '.');
  check('sayiOku: ondalık ve binlik ayraç arayüz diline göre; iki türlü okunabilen işaretlenir', tr('1.000') === '1000?' && en('1,000') === '1000?' && tr('1,000') === '1?' && en('1.125') === '1.125?'
    && [tr, en].every((f) => f('1.5') === '1.5' && f('1,5') === '1.5' && f('0.125') === '0.125' && f('1.234,5') === '1234.5' && f('1,234.5') === '1234.5' && f('1.000.000') === '1000000' && f('10 000') === '10000' && f('−2') === '-2')
    && ['', 'a', '1,2,3', '12.34.567', '1,23.456,7'].every((s) => tr(s) === 'yok' && en(s) === 'yok'));
}
// index.html'deki sayı alanlarının tümü, arayüz iki dildeyken (dil modül yüklenirken bir kez okunur: her dil ayrı süreç). Alanın aralığı ve adımı sayfadan gelir
if (process.env.SAYI_DIL) {
  const en = process.env.SAYI_DIL === 'en'; globalThis.document = { createElement: (x) => new El(x) };
  const { sayiAlani } = await import('../js/sayialan.js');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), P = {}, hata = [];
  for (const [tag, id] of html.matchAll(/<input id="(\w+)" type="number"[^>]*>/g)) {
    const e = new El('input'), satir = new El(); satir.after = (n) => { satir.p = n; }; e.closest = () => satir; e.satir = satir; e.dispatchEvent = (o) => e.olay(o.type); e.olaylar = 0;
    for (const [, k, v = ''] of tag.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) { e.setAttribute(k, v); if (k === 'value') e.value = v; if (k.startsWith('data-')) e.dataset[k.slice(5)] = v; }
    sayiAlani(e); P[id] = e; e.addEventListener('input', () => e.olaylar++);
    e.yazi = () => Object.getOwnPropertyDescriptor(El.prototype, 'value').get.call(e); e.not = () => (satir.p && !satir.p.hidden ? satir.p.textContent : '');
    e.yaz = (s) => { Object.getOwnPropertyDescriptor(El.prototype, 'value').set.call(e, s); e.olay('input'); const yazarken = e.value; e.olay('change'); return yazarken; };
  }
  const bekle = (id, yaz, deger, gor, notVar) => { const e = P[id]; if (yaz) e.value = '6.1'; const y = e.yaz(yaz); if (e.value !== deger || e.yazi() !== gor || !!e.not() !== notVar) hata.push(`${id} "${yaz}" → ${y}/${e.value} "${e.yazi()}" not: ${e.not()}`); };
  const B = en ? ',' : '.', O = en ? '.' : ',';                             // dilin binlik ve ondalık ayracı
  if (Object.keys(P).length !== 23) hata.push('alan sayısı ' + Object.keys(P).length);
  for (const id of ['dfMass', 'dfGtM', 'dfDays', 'dfGtDays', 'dfF', 'cfgRa']) { bekle(id, `20${B}000`, '20000', '20000', true); bekle(id, '20 000', '20000', '20000', false); bekle(id, '20000', '20000', '20000', false); bekle(id, `20${B}000${O}0`, '20000', '20000', false); }
  bekle('obsH', `1${B}250`, '1250', '1250', true); bekle('obsH', '-150', '-150', '-150', false); bekle('dfRho', `2${B}500`, '2500', '2500', true); bekle('cfgEh', `1${B}000`, '1000', '1000', true);
  bekle('cfgRa', `40${O}000`, '40000', '40000', true);                      // öteki dilin yazımı: 40 km aralık dışı, kırk bin içeride
  for (const [id, a, b] of [['dfU', '6.1', '6,1'], ['dfF', '0.05', '0,05'], ['dfD', '0.34', '0,34'], ['dfBeta', '3.6', '3,6'], ['dfGtK', '1.5', '1,5'], ['cfgEi', '51.6', '51,6'], ['cfgEr', '1.5', '1,5'], ['cfgEh', '185.2', '185,2'], ['mcTli', '0.5', '0,5'], ['obsLat', '41.0151', '41,0151'], ['obsLon', '-74.25', '-74,25'], ['dfMass', '612.5', '612,5'], ['cfgLh', '100.5', '100,5']])
    for (const s of [a, b]) bekle(id, s, a, en ? a : b, false);
  for (const [id, v] of [['dfD', '1.735'], ['dfF', '1.735'], ['dfBeta', '1.735'], ['dfGtK', '1.735'], ['dfU', '6.125'], ['obsLat', '41.015'], ['obsLon', '28.979'], ['mcTli', '1.735']]) for (const s of [v, v.replace('.', ',')]) if (id !== 'dfF' || s.includes('.') || !en) bekle(id, s, v, v.replace('.', O), true);
  // sınır: çekilen değer alanda ve notta; okunamayan metin son geçerli değere döner; kendi denetimi olan alan kırpılmaz
  bekle('cfgRa', '250000', '100000', '100000', true); bekle('cfgEh', '20', '160', '160', true); bekle('dfRho', '2', '300', '300', true); bekle('dfYears', '50,4', '50', '50', true); bekle('cfgRn', '7', '4', '4', true); bekle('cfgLr', '2.6', '3', '3', true); bekle('cfgHr', '0', '1', '1', true);
  bekle('dfU', '6.1', '6.1', `6${O}1`, false); bekle('dfU', 'abc', '6.1', `6${O}1`, true); bekle('dfU', '', '6.1', `6${O}1`, false); bekle('obsLat', '95', '95', '95', false); bekle('obsLat', 'abc', '', 'abc', true); bekle('mcTli', '25', '25', '25', false);
  // ön ayar, bağlantı, kayıtlı değer: düz JS sayısı, okuyucudan geçmez; yeniden okununca da aynı
  for (const v of [1.125, 1.735, 20.5, 580, 1e-7, '3.250', '']) { P.dfD.value = v; const y = P.dfD.yazi(); P.dfD.olay('change'); if (P.dfD.value !== String(v) || P.dfD.yazi() !== y || y !== String(v).replace('.', O)) hata.push(`kod ${v} → ${P.dfD.value} "${y}"`); }
  // tarayıcının sayfa yenilenince geri koyduğu metin (oturmuş yazım) aynı değeri verir
  for (const [id, s] of [['dfMass', `20${B}000`], ['dfD', '1.735'], ['dfU', '6.1'], ['obsLon', '28.979'], ['cfgRa', `40${B}000`]]) { P[id].yaz(s); const v = P[id].value, y = P[id].yazi(); P[id].value = '1'; P[id].yaz(y); if (P[id].value !== v) hata.push(`yenileme ${id} ${y} → ${P[id].value}`); }
  P.dfMass.value = 580; P.dfMass.olay('keydown', { key: 'ArrowUp' }); const ok1 = P.dfMass.value; P.dfGtM.value = 20000; P.dfGtM.olay('keydown', { key: 'ArrowUp' }); P.dfU.value = 6.1; P.dfU.olay('keydown', { key: 'ArrowUp' });
  if (ok1 !== '590' || P.dfGtM.value !== '20100' || P.dfU.value !== '6.2') hata.push(`ok tuşu ${ok1} ${P.dfGtM.value} ${P.dfU.value}`);
  { const e = P.dfRho, n = (e.yaz('3000'), e.olaylar); e.yaz('9000'); if (e.olaylar !== n + 2) hata.push('kırpma dinleyene duyurulmadı ' + (e.olaylar - n)); }
  console.log('ALAN ' + hata.join('\n')); process.exit(hata.length ? 1 : 0);
}
for (const d of ['tr', 'en']) { const r = spawnSync(process.execPath, ['--import', `data:text/javascript,globalThis.window=globalThis;globalThis.LS19_LANG='${d}'`, process.argv[1]], { env: { ...process.env, SAYI_DIL: d }, encoding: 'utf8' }); check(`sayı alanları (${d}): "20.000"/"20,000", küsurat, sınır, okunamayan metin, koddan yazılan değer, yenileme, ok tuşları`, r.status === 0, (r.stdout.split('ALAN ')[1] || r.stderr).trim().slice(0, 900)); }
check('alanSayi: aralık ayırt etmezse tam sayı adımlı alanda binlik; küsuratlı alanda dilin ondalığı ondalık, sondaki 0 binlik', alanSayi('1,500', { tam: true }).v === 1500 && alanSayi('1,500').v === 1.5 && alanSayi('1.500').v === 1500 && alanSayi('1.735').v === 1.735 && alanSayi('1.735', { max: 5000, min: 100 }).v === 1735 && alanSayi('x') === null);
{ const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'), brf = fs.readFileSync(new URL('../js/brifing.js', import.meta.url), 'utf8');
  check('bağlantı: alanlar arayüz kurulmadan çevrilir, brifingin araç alanları da', app.indexOf('sayiAlanlari(document)') > 0 && app.indexOf('sayiAlanlari(document)') < app.indexOf('new UI(') && /sayiAlani\(row\.querySelector\('input'\)\)/.test(brf)); }

// 7) kullanıcının iniş aracı, iki kademeli
{ const DV = { LOI: 826.6, DOI: 22.1 }, kur = (L) => { const S = [STAGES[0], { name: 'İniş aracı', dry: L.dry, prop: L.tank, T: L.T, isp: L.isp, thr_min: 0.1 }]; return twoStageDesign({ DV, STAGES: S }, ikiKademe(L)).STAGES; };
  const agir = kur({ dry: 5000, tank: 14000, T: 60, isp: 310 }), hafif = kur({ dry: 300, tank: 900, T: 8, isp: 320 }), top = (S) => S.slice(1).reduce((q, x) => q + x.dry + x.prop, 0);
  check('kendi iniş aracı, iki kademe: iniş kademesi kullanıcının itkisi ve Isp\'si ile, kuru kütleler artı, toplam kütle aynı', agir.length === 3 && agir[2].T === 60 && agir[2].isp === 310 && hafif[2].T === 8 && hafif[2].dry > 0 && hafif[1].dry > 0
    && Math.abs(top(agir) - 19000) < 1e-9 && Math.abs(top(hafif) - 1200) < 1e-9, `${agir[2].T} kN, ${agir[2].dry} kg · ${hafif[2].T} kN, ${hafif[2].dry} kg`);
  const a = twoStageDesign({ DV, STAGES }, ikiKademe(null)), b = twoStageDesign({ DV, STAGES });
  check('varsayılan araç değişmedi; app.js bağlı', JSON.stringify(a) === JSON.stringify(b) && /twoStageDesign\(msg\.design, ikiKademe\(cfg\.lander\)\)/.test(src)); }

console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
