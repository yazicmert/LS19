// Asteroit saptırma paneli (deflectui.js) ve iş parçacığı istekleri (dfisci.js, deflectwork.js) (Node 20+): cd web && node test/test_deflectui.js
//  1) iş parçacığı: kapatılıp yeniden kurulunca hedefin durumu geri verilir ve sonuç aynıdır (gerçek motor, Apophis 2029)
//  2) istekler: eski yanıt yeni seçime yazılmaz; hata, iptal ve ölü iş parçacığı
//  3) panel: hesap sürerken yeniden hesap / başka geçiş / roket / tarama; hata sonrası; bağlantı
import fs from 'fs';
import { register } from 'node:module';
import { El, sahteSayfa } from './sahte_dom.js';
register('./importmap_loader.mjs', import.meta.url);

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const { $, liste, document } = sahteSayfa();
const { DfIsci } = await import('../js/dfisci.js');
const { DeflectUI } = await import('../js/deflectui.js');
const T = await import('../js/labtext.js'), { ngFromSbdb } = await import('../js/deflect.js');

// ---------------------------------------------------------------- 1) gerçek iş parçacığı
{
  globalThis.fetch = async (u) => { const b = fs.readFileSync(new URL(u)); return { ok: true, status: 200, json: async () => JSON.parse(b.toString('utf8')), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
  let n = 0;
  // her "Worker" modülün yeni bir kopyasıdır (kendi T ve motor durumu); ilk iletiler modül yüklenene dek bekler
  class Isci {
    constructor() { this.ad = '../js/deflectwork.js?k=' + n++; this.hazir = import(this.ad).then(() => { this.al = globalThis.onmessage; }); this.gelen = []; }
    postMessage(m) { this.gelen.push(m); const c = structuredClone(m); this.hazir.then(() => { globalThis.postMessage = (d) => { if (!this.olu) this.onmessage({ data: structuredClone(d) }); }; return this.al({ data: c }); }); }
    terminate() { this.olu = true; }
  }
  const isciler = [], I = new DfIsci(() => { const w = new Isci(); isciler.push(w); return w; });
  const bekle = (kind, veri) => new Promise((r, e) => I.iste(kind, veri, { bitti: r, hata: (m) => e(new Error(m)) }));
  // Apophis: depodaki JPL SBDB yanıtı (test/fixtures); 2029-04-13 geçişi
  const j = JSON.parse(fs.readFileSync(new URL('./fixtures/sbdb_99942.json', import.meta.url), 'utf8')), o = Object.fromEntries(j.orbit.elements.map((x) => [x.name, +x.value]));
  const el = { a: o.a, e: o.e, i: o.i, om: o.om, w: o.w, ma: o.ma, epoch: +j.orbit.epoch };
  const tara = await bekle('scan', { el, ng: ngFromSbdb(j.orbit.model_pars), cov: null, etStart: T.etFromISO('2027-01-01'), years: 6, name: 'sınama' });
  check('tarama gerçek motorla yakın geçiş bulur', tara.cas.length > 0, `${tara.cas.length} geçiş`);
  const p = { ca: 0, method: 'kinetic', M: 6.1e10, m: 600, U: 6, beta: 3, dir: 'along', hypo: true, etApply: tara.cas[0].et - 200 * 86400 };
  const r1 = await bekle('deflect', { p });
  // sayılar bağımsız formülle: momentum aktarımı, F·t/M, STM ↔ tam tümleme, gereken Δv'nin tanımı, süre eğrisinin birimi (km)
  { const r = r1.r, tam = Math.hypot(r.dXi, r.dZeta), stm = Math.hypot(r.lin.dXi, r.lin.dZeta), q = r.sweep.reduce((a, b) => (Math.abs(b.lead - 200) < Math.abs(a.lead - 200) ? b : a));
    const f = (await bekle('deflect', { p: { ...p, method: 'thrust', F: 1, days: 30 } })).r, yak = (a, b, e = 1e-9) => Math.abs(a / b - 1) < e;
    check('saptırma sayıları bağımsız formülle: Δv = β·m·U/(M+m) ve F·t/M', yak(r.dvMps, (3 * 600 * 6000) / (6.1e10 + 600)) && yak(f.dvMps, (30 * 86400) / 6.1e10), `${(r.dvMps * 1000).toFixed(4)} ve ${(f.dvMps * 1000).toFixed(4)} mm/s`);
    check('tam tümleme STM ile aynı kaymayı verir; gereken Δv kaymayı b_E yapar; süre eğrisi km', Math.abs(tam - stm) < 0.03 * stm + 0.5 && r.dXi * r.lin.dXi + r.dZeta * r.lin.dZeta > 0 && yak((r.dvReqMps * stm) / r.dvMps, r.b0.bE, 1e-6) && q.shift > 0.3 * stm && q.shift < 3 * stm, `${tam.toFixed(1)} / ${stm.toFixed(1)} km`); }
  // sürekli itki: en etkili yön yörünge boyu itkiden az olamaz; "gereken kuvvet" uygulanınca kayma gerçekten yakalama yarıçapıdır (yıl süren itkide de)
  { const t = { ...p, method: 'thrust', F: 1, days: 365, etApply: tara.cas[0].et - 500 * 86400 }, boy = (r) => Math.hypot(r.dXi, r.dZeta), kos = async (x) => (await bekle('deflect', { p: { ...t, ...x } })).r;
    const al = await kos({}), en = await kos({ dir: 'best' }), g = await kos({ F: al.FreqN }), rd = await kos({ dir: 'radial' }), g2 = await kos({ dir: 'radial', F: rd.FreqN });
    check('sürekli itkide "en etkili yön" yörünge boyu itkiden az kaydırmaz (yön yörüngeyle döner)', boy(en) >= 0.999 * boy(al), `${boy(en).toFixed(2)} / ${boy(al).toFixed(2)} km`);
    check('gereken kuvvet uygulanınca kayma = yakalama yarıçapı (%1)', Math.abs(boy(g) / g.b0.bE - 1) < 0.01 && Math.abs(boy(g2) / g2.b0.bE - 1) < 0.01, `${(boy(g) / g.b0.bE).toFixed(4)}, radyal ${(boy(g2) / g2.b0.bE).toFixed(4)}`);
    const v = (await bekle('deflect', { p: { ...p, dir: 'vec', dirVec: [0.3, -0.5, 0.81] } })).r, iz = v.sweep.map((q) => [Math.abs(Math.log(q.lead / v.leadDays)), q.shift]).sort((a, b) => a[0] - b[0]);
    check('önleme yönünde süre eğrisi hesaplanan noktadan geçer', Math.min(iz[0][1], iz[1][1]) * 0.9 < boy(v) && Math.max(iz[0][1], iz[1][1]) * 1.1 > boy(v), `${boy(v).toFixed(1)} km, eğri ${iz[0][1].toFixed(1)} … ${iz[1][1].toFixed(1)}`);
    const L = v.sweep.map((q) => q.lead).filter((x) => x > 100), ara = Math.max(...L.slice(1).map((x, k) => Math.abs(x - L[k])));
    check('süre eğrisi 100 günden uzakta en çok 30 günde bir örneklenir (yörünge salınımı kaybolmaz) ve hesaplanan anı içerir', ara <= 30.01 && iz[0][0] < 1e-9 && Math.abs(iz[0][1] / boy(v) - 1) < 0.02, `en uzun aralık ${ara.toFixed(1)} gün`);
    const yol = v.pathN, d = []; for (let k = 0; k < yol.length; k += 3) d.push(Math.hypot(yol[k], yol[k + 1], yol[k + 2])); let bos = 0; for (let k = 3; k < yol.length; k += 3) if (Math.min(d[k / 3], d[k / 3 - 1]) < 1e5) bos = Math.max(bos, Math.hypot(yol[k] - yol[k - 3], yol[k + 1] - yol[k - 2], yol[k + 2] - yol[k - 1]));
    check('3B yol: en yakın nokta sonuçtaki mesafe, Dünya yakınında (100.000 km) komşu noktalar sık', Math.abs(Math.min(...d) - v.ca.dist) < 0.1 && bos < 12000, `${Math.min(...d).toFixed(1)} / ${v.ca.dist.toFixed(1)} km, en uzun parça ${bos.toFixed(0)} km`);
    const pc = (await bekle('porkchop', { p: { ca: 0, rocket: 'FH', rockets: ['FH', 'SLS1'], beta: 3.6, M: 6e10 } })).r, b = pc.best, izgara = Math.max(...pc.shift.filter(Number.isFinite)), u = (await bekle('deflect', { p: { ...p, M: 6e10, beta: 3.6, m: b.m, U: b.U, dir: 'vec', dirVec: b.uDir, etApply: b.etA } })).r;
    check('fırlatma penceresi: güne dek sıklaştırılan çözüm örgüdekinden kötü değil, tam tümleme aynı kaymayı verir', b.shift >= izgara * 0.9999 && Math.abs(boy(u) / b.shift - 1) < 0.02 && Number.isInteger(Math.round((b.etA - pc.L0) / 86400 * 1e6) / 1e6) && pc.bests.SLS1.shift > b.shift, `örgü ${izgara.toFixed(1)}, çözüm ${b.shift.toFixed(1)}, tam ${boy(u).toFixed(1)} km`); }
  I.iste('deflect', { p: { ...p, m: 900 } }, {}); I.iptal();                                       // kullanıcı beklerken yeniden hesapladı
  const r2 = await bekle('deflect', { p });
  check('hesap iptal edilip iş parçacığı yeniden kurulunca aynı hesap aynı sonucu verir ("önce hedef seç" demez)', isciler.length === 2 && isciler[0].olu && isciler[1].gelen[0].iz && JSON.stringify(r1.r) === JSON.stringify(r2.r));
  await bekle('path', { p: { ca: 0 } });
  check('hedefin durumu iş parçacığına bir kez verilir', !isciler[1].gelen[1].iz);
}

// ---------------------------------------------------------------- 2) ve 3) sahte iş parçacığı
let W = [];
globalThis.Worker = class { constructor() { this.gelen = []; W.push(this); if (globalThis.Worker.bozuk) throw new Error('kurulamadı'); } postMessage(m) { this.gelen.push(m); } terminate() { this.olu = true; } son() { return this.gelen[this.gelen.length - 1]; } ver(d) { this.onmessage({ data: d }); } };
const sonW = () => W[W.length - 1];
for (const [ad, L] of [['dfMethod', ['kinetic', 'thrust', 'tractor']], ['dfScn', ['real', 'hypo']]]) {
  const R = L.map((v, k) => { const e = new El('input'); e.value = v; e.checked = k === 0; let c = e.checked; Object.defineProperty(e, 'checked', { get: () => c, set: (x) => { c = x; if (x) for (const q of R || []) if (q !== e) q.checked = false; } }); return e; });
  liste.set(`input[name=${ad}]`, R); const q = document.querySelector;
  document.querySelector = (s) => (s === `input[name=${ad}]:checked` ? R.find((e) => e.checked) : (R.find((e) => s === `input[name=${ad}][value=${e.value}]`)) || q(s));
}
liste.set('#dfSteps .step', [1, 2, 3, 4].map(() => new El('li')));
const DES = ['99942', '101955', '433'], asts = { n: 3, index: new Map(DES.map((d, i) => [d, i])), C: { des: DES, cls: ['ATE', 'APO', 'AMO'], pha: [1, 1, 0], gm: [0, 0, 0] }, info: {}, label: (i) => 'A' + DES[i], diam: () => 0.34, select() {}, search: () => [0, 1],
  fetchDetail: async () => null, details: (i) => ({ D: 0.34, H: 19, cls: 'ATE', rho: 2600 }), elementsOf: () => ({ a: 1, epoch: 2461000.5 }) };
globalThis.navigator ?? Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
let kopya = ''; Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText: async (t) => { kopya = t; } }, configurable: true });
const GUN = 86400, CA = ['2029-04-13', '2036-03-27'].map((d, k) => ({ et: T.etFromISO(d), dist: 38000 + k * 1e6, vrel: 7, bp: { vinf: 6, bE: 12000 } }));
const cevap = (p) => ({ ca: { et: CA[p.ca].et, dist: CA[p.ca].dist }, b0: { xi: 1e4, zeta: 3e4, bE: 12000, rp: 38000, vinf: 6 }, after: { rp: 38100, dist: 38100 }, dXi: 1, dZeta: 100, lin: { dXi: 1, dZeta: 99 }, dvMps: 1e-3, dir: [1, 0, 0], M: p.M, Fn: 0, dtCa: 1, sensKmPerMps: 1, dvReqMps: 0.1, orbit: { da: 1, dP: 1 }, sweep: [], pathN: [], pathD: [], leadDays: 1000, SB: null, later: null, enc: null });
const kur = async () => {
  W = []; for (const id of ['#dfRunning', '#dfResult', '#dfStale']) $(id).hidden = true;
  const V = { '#dfStart': '2027-01-01', '#dfYears': '50', '#dfMass': '600', '#dfU': '6', '#dfBeta': '3', '#dfF': '1', '#dfDays': '365', '#dfGtM': '20000', '#dfGtK': '1.5', '#dfGtDays': '365', '#dfDir': 'along', '#dfD': '', '#dfRho': '' };
  for (const [k, v] of Object.entries(V)) $(k).value = v;
  const D = new DeflectUI({ world: { scene: { add() {} } }, asts, getT: () => 0, setCam() {}, ui: {} }); D.olay = []; D.hook = (t, d) => { if (t !== 'progress') D.olay.push([t, d]); };
  D.setTargetDes('99942'); await new Promise((r) => setTimeout(r, 0));
  return D;
};
const tara = (D) => { const m = sonW().son(); sonW().ver({ type: 'target', id: m.id, cas: CA, et0: m.etStart, et1: m.etStart + 50 * 365.25 * GUN, ms: 1, iz: { T: 1 } }); D.prepareStep3(); };
const adim = (D, k) => D.steps[k - 1].querySelector('.ss').textContent;
{
  const D = await kur(); tara(D); D.compute(); const ilk = sonW(); $('#dfMass').value = '900'; D.inputsChanged(); D.compute();
  const m = sonW().son(); check('hesap sürerken yeniden "Hesapla": yeni iş parçacığı hedefi biliyor, yalnız son ayarlar hesaplanır', ilk.olu && sonW() !== ilk && m.cmd === 'deflect' && m.iz && m.p.m === 900);
  sonW().ver({ type: 'deflect', id: m.id, r: cevap(m.p) });
  check('sonuç gelince güncel görünür', D.result && !D.stale && $('#dfRunning').hidden && !$('#dfResult').hidden && $('#dfStale').hidden && !D.busy);
  const bag = D.resLink; $('#dfHistClear').olay('click'); await D.copyLink();
  check('geçmiş temizlense de ekrandaki sonucun bağlantısı kopyalanır', bag && kopya.includes('gecis=2029-04-13'), kopya);
  // sonuç varken: hata → önceki sonuç "eski" uyarısıyla döner
  $('#dfMass').value = '700'; D.inputsChanged(); D.compute(); const m2 = sonW().son(), araDurum = adim(D, 4); sonW().ver({ type: 'error', id: m2.id, msg: 'Efemeris parçası indirilemedi' });
  check('yeniden hesap hata verince "Hesaplanıyor…" kapanır, önceki sonuç kendi ayarlarıyla ve uyarıyla durur', araDurum === 'Hesaplanıyor…' && $('#dfRunning').hidden && !$('#dfResult').hidden && !$('#dfStale').hidden && D.stale && D.lastP.m === 900 && /yeniden hesapla/.test(adim(D, 4)) && /indirilemedi/.test($('#dfStatus').textContent));
  // beklerken ayar değişirse gelen sonuç "eski"dir
  D.compute(); const m3 = sonW().son(); $('#dfMass').value = '1200'; D.inputsChanged(); sonW().ver({ type: 'deflect', id: m3.id, r: cevap(m3.p) });
  check('beklerken ayar değişirse gelen sonuç "ayarlar değişti" uyarısı taşır', D.lastP.m === 700 && D.stale && !$('#dfStale').hidden);
  // taranan aralık bağlantıda
  $('#dfStart').value = '2035-01-01'; $('#dfYears').value = '10'; const L = D.linkState();
  check('bağlantı taranan aralığı yazar, alanlardaki taranmamış değerleri değil', L.start === '2027-01-01' && L.years === 50);
}
{
  const D = await kur(); tara(D); D.compute(); const w = sonW(), m = w.son(); D.selectCa(1);
  if (w.onmessage) w.ver({ type: 'deflect', id: m.id, r: cevap(m.p) });
  check('hesap sürerken başka geçiş seçilince eski geçişin sonucu gösterilmez', !D.result && $('#dfResult').hidden && $('#dfRunning').hidden && !D.busy && !D.olay.some(([t]) => t === 'deflect'));
  D.setStep(3); $('#dfRocket').value = 'FH'; D.porkchop(); { const q = sonW().son(); sonW().ver({ type: 'porkchop', id: q.id, r: { best: null, bE: 1, nL: 1, nT: 1, shift: [NaN], h: 1, j0: 0, L0: 0 } });
    const ilk = $('#dfIcMsg').textContent; $('#dfBeta').value = '4'; D.inputsChanged(); const eski = $('#dfIcMsg').textContent; $('#dfBeta').value = '3'; D.inputsChanged();
    check('kütle ya da β değişince fırlatma penceresinin eski olduğu söylenir, geri dönülünce uyarı kalkar', /bulunamadı/.test(ilk) && /eski değerlerle/.test(eski) && $('#dfIcMsg').textContent === ilk, eski); D.resetIc(); }
  D.porkchop(); const w2 = sonW(), m2 = w2.son(), kilitli = $('#dfIcRun').disabled;
  $('#dfRocket').value = 'VULCAN'; $('#dfRocket').olay('change');
  if (w2.onmessage) w2.ver({ type: 'porkchop', id: m2.id, r: { best: { m: 1, U: 1, etA: 0, uDir: [1, 0, 0], shift: 1 }, bE: 1, nL: 1, nT: 1, shift: [1], h: 1, j0: 0, L0: 0 } });
  check('pencere hesabı sürerken roket değişince eski yanıt yeni roketin adıyla gösterilmez, düğme açılır', kilitli && w2.olu && !D.pc && $('#dfIcOut').hidden && !$('#dfIcRun').disabled && $('#dfIcMsg').textContent === '');
  D.porkchop(); D.scan(); check('pencere hesabı sürerken yeniden taranınca düğme kilitli kalmaz', !$('#dfIcRun').disabled && D.mode === 'scan' && adim(D, 2) === 'Taranıyor…');
  const m3 = sonW().son(); sonW().ver({ type: 'error', id: m3.id, msg: 'başlangıç tarihi 6 Şubat 1851 – 26 Kasım 2148 aralığının dışında' });
  check('tarama hata verince adımın özeti "Taranıyor…"da kalmaz', adim(D, 2) === 'Tarama yapılamadı' && /1851/.test($('#dfScanStatus').textContent));
}
{
  const D = await kur(), w = sonW(); w.onerror({ message: 'ağ yok' });
  check('iş parçacığı yüklenemezse hata yazılır ve ölü iş parçacığı bırakılır', w.olu && D.scanSt === 'hata' && /ağ yok/.test($('#dfScanStatus').textContent) && D.olay.some(([t]) => t === 'error'));
  D.scan(); check('sonraki tarama yeni iş parçacığıyla çalışır', sonW() !== w && sonW().son().cmd === 'target' && D.busy); tara(D);
  D.porkchop(); sonW().onerror({}); check('pencere hesabında iş parçacığı çökerse düğme açılır', !$('#dfIcRun').disabled && /iş parçacığı yüklenemedi: bağlantını denetle/.test($('#dfIcMsg').textContent));
  D.requestPath(); D.requestPath(); const p = sonW().son(); sonW().ver({ type: 'path', id: p.id, ca: 0, path: [] }); check('geçiş yolu isteği iş parçacığını kapatmaz', !sonW().olu && D.olay.filter(([t]) => t === 'path').length === 1);
  D.intercepts(['FH']); D.compute(); check('hesap, süren pencere hesabının yerine geçince brifinge bildirilir', D.olay.some(([t, d]) => t === 'iptal' && d === 'intercepts'));
}
{
  // arama: liste açıkken katalog yenilenir (sıra numaraları kayar)
  const D = await kur(); let secilen = null; D.setTarget = (i) => { secilen = asts.C.des[i]; };
  $('#dfSearch').value = 'A'; $('#dfSearch').olay('input'); $('#dfSearch').olay('keydown', { key: 'ArrowDown' });
  const li = document.activeElement, yeni = ['YENİ', ...DES]; asts.C.des = yeni; asts.index = new Map(yeni.map((d, i) => [d, i])); li.olay('keydown', { key: 'Enter' });
  check('arama sonucu klavyeyle seçilir ve katalog yenilense de aynı asteroidi açar', secilen === '99942' && document.activeElement === $('#dfSearch'), String(secilen));
}
console.log(fail ? `\n${fail} HATA` : '\nTüm saptırma paneli testleri geçti'); process.exit(fail ? 1 : 0);
