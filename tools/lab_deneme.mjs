// Laboratuvar arayüzü tarayıcı denemesi (başsız Chromium): iki dallı gezinme (Canlı Gökyüzü · Laboratuvar), deney → motor eşlemesi (Ay görevi: görev motoru),
// Ay görevinin dört adımı (Görev → Araç ve güdüm → Uçuş → Sonuç; inişe atlayıp sonuç kartı), Saptırma deneyinin 4 adımı (hedef → yakın geçiş → itki → sonuç),
// "yakın geçiş yok" boş durumu, "çarpacak olsaydı" senaryosu, 3B yollar, çapraz bağlantılar ve telefon düzeni.
// İnternet gerekmez: api/* istekleri, bulut işlevleriyle (api/*.js) web/test/fixtures içindeki kaynak yanıtlarından karşılanır.
//   node tools/lab_deneme.mjs [adres] [--out=klasör] [--gpu] [--bolum=1,3]       (--bolum: yalnız bu bölümler, paralel koşmak için; varsayılan adres http://127.0.0.1:8765/; web/ klasörü sunulmalı)
// Playwright + Chromium gerekir (bkz. perf_olcum.mjs): CHROME=/yol/chrome node tools/lab_deneme.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
const arg = process.argv.slice(2), gpu = arg.includes('--gpu');
const secili = ((arg.find((a) => a.startsWith('--bolum=')) || '').slice(8).match(/\d+/g) || []).map(Number), bolum = (k) => !secili.length || secili.includes(k);
const outDir = (arg.find((a) => a.startsWith('--out=')) || '').slice(6) || path.join(os.tmpdir(), 'ls19-lab');
const base = (arg.find((a) => /^https?:/.test(a)) || 'http://127.0.0.1:8765/').replace(/\/?$/, '/');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let chromium; try { ({ chromium } = await import('playwright-core')); } catch (e) { console.error('playwright-core yok: npm i -g playwright-core (bkz. tools/perf_olcum.mjs)'); process.exit(2); }
fs.mkdirSync(outDir, { recursive: true });

// ---- api/* taklidi: kaynak (JPL, CelesTrak) yanıtları yerel dosyalardan; işlevler gerçek
const fx = path.join(root, 'web/test/fixtures/') , file = (f) => fs.readFileSync(fx + f, 'utf8');
const upstream = async (url) => {
  const u = String(url); let body;
  if (u.includes('sbdb_query') && u.includes('sb-group=neo')) body = file('sb_neo.json');
  else if (u.includes('sbdb_query')) body = file('sb_mb.json');
  else if (u.includes('sentry.api')) body = file('sentry.json');
  else if (u.includes('sbdb.api')) {                                           // cov=mat istenirse kovaryans bloğu gerçek JPL yanıtından (çözüm 220) eklenir
    const j = JSON.parse(file('sbdb_99942.json'));
    if (u.includes('cov=mat')) j.orbit.covariance = JSON.parse(file('sbdb_99942_cov.json')).orbit.covariance;
    body = JSON.stringify(j);
  }
  else return new Response('yok', { status: 404 });
  return new Response(body, { status: 200 });
};
const apiCache = new Map();
async function api(route) {
  const u = new URL(route.request().url()), name = u.pathname.replace(/^.*\/api\//, '').replace(/\/$/, '');
  if (name === 'sbdb' && u.searchParams.get('des') !== '99942') return route.fulfill({ status: 404, contentType: 'application/json', body: '{"hata":"çevrimdışı deneme: yalnız 99942 (Apophis) ayrıntısı var"}' });
  if (!['asteroids', 'sentry', 'sbdb', 'surum'].includes(name)) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"hata":"çevrimdışı deneme"}' });
  const key = name + u.search; let r = apiCache.get(key);
  if (!r) {
    const real = globalThis.fetch; globalThis.fetch = upstream;
    try {
      const m = await import(pathToFileURL(path.join(root, 'api', name + '.js')).href), res = await m.GET(new Request('https://ls19.example/api/' + name + u.search));
      const headers = Object.fromEntries(res.headers.entries()); let body = Buffer.from(await res.arrayBuffer());
      if (headers['content-encoding'] === 'gzip') { body = gunzipSync(body); delete headers['content-encoding']; }           // CDP yanıt taklidinde içerik kodlaması çözülmez: düz gönderilir
      r = { status: res.status, headers, body }; apiCache.set(key, r);
    } finally { globalThis.fetch = real; }
  }
  return route.fulfill({ status: r.status, headers: r.headers, body: r.body });
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', ...(gpu ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'])], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
const res = []; const check = (name, ok, d = '') => { res.push(ok); console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${d ? ' — ' + d : ''}`); };

async function open(ctxOpt, query) {
  const ctx = await browser.newContext(ctxOpt), page = await ctx.newPage(), errors = [];
  page.setDefaultNavigationTimeout(240000); page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/ERR_CERT|ERR_TUNNEL|Failed to load resource|net::ERR|blocked by CORS policy/.test(t)) errors.push('console: ' + t.slice(0, 200)); });
  await page.route('**/api/**', api);
  // açık bölüm görünen adreste değil geçmiş kaydındadır (web/js/adres.js): ikisinin birleşimi
  await page.addInitScript(() => { window.__adres = () => { const y = (history.state && history.state.yer) || ''; return location.search + (y ? (location.search ? '&' : '?') + y : ''); }; });
  await page.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('ls19.lang', 'tr'); localStorage.setItem('ls19.vehicle', 'two'); localStorage.setItem('ls19.landing', 'opt'); } catch (e) { /* */ } });
  // deneylere girince açılan brifing kapatılır ("Paneli kendim kullanayım"): burada panellerin kendisi sınanır (brifing: web/test)
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => {
    if (document.body.classList.contains('briefing')) queueMicrotask(() => { for (const b of Object.values(window.LS19.briefs)) if (b.active) b.close(); }); }).observe(document.body, { attributes: true, attributeFilter: ['class'] })));
  await page.goto(base + 'index.html' + query, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => { const l = document.querySelector('#loading'); return l && getComputedStyle(l).display === 'none'; }, null, { timeout: 280000 });
  return { ctx, page, errors };
}
const shot = (page, name) => page.screenshot({ path: path.join(outDir, name + '.png'), timeout: 200000, animations: 'disabled' });          // yazılım çiziminde kareler yavaş: geçişler yarıda kalmasın
const vis = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const txt = (page, sel) => page.evaluate((s) => (document.querySelector(s) || {}).textContent || '', sel);
const stepOpen = (page) => page.evaluate(() => { const o = [...document.querySelectorAll('#dfSteps .step')].findIndex((li) => li.classList.contains('open')); return o + 1; });
const waitCas = (page) => page.waitForFunction(() => window.LS19.deflect && window.LS19.deflect.scanned, null, { timeout: 280000 });

// ================================================================= masaüstü
if (bolum(1)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&mode=lab');
  await page.waitForTimeout(9000);                                                                    // eski boşta kurulumun (requestIdleCallback, en geç 8 sn) süresinden uzun
  check('Laboratuvar merkezi / Ay görevi açıkken gökyüzü katmanları kurulmaz (gökyüzü motoru ilk açılınca kurulur)', await page.evaluate(() => !window.LS19.asts && !window.LS19.sats && !window.LS19.updater && !window.LS19.deflect));
  check('iki dallı üst çubuk: Canlı Gökyüzü · Laboratuvar (Laboratuvar etkin)', await page.evaluate(() => { const b = [...document.querySelectorAll('#modebar [data-workspace]')]; return b.map((x) => x.dataset.workspace).join() === 'sky,lab' && b[1].classList.contains('on') && document.body.dataset.mode === 'lab'; }));
  check('Laboratuvar paneli görünür; Canlı Gökyüzü paneli ve saati gizli', (await vis(page, '#labPanel')) && !(await vis(page, '#skyPanel')) && !(await vis(page, '#skyHud')));
  check('ana sayfa gökyüzü motorunda (Canlı Gökyüzü\'nün Dünya\'sı); deney seçilmeden görev çubuğu ve zaman/kamera çubuğu gizli', await page.evaluate(() => window.LS19.mode === 'sky' && document.body.dataset.engine === 'sky') && !(await vis(page, '#controls')) && !(await vis(page, '#skyControls')));
  check('deney merkezi ağacı: 4 dal (Ay görevi, Asteroit saptırma, Çarpma riski, Lagrange noktaları)', await page.evaluate(() => [...document.querySelectorAll('#lab-home .exp')].map((b) => b.querySelector('b').textContent).join('|') === 'Ay görevi|Asteroit saptırma|Çarpma riski|Lagrange noktaları'));
  check('Saptırma ve Çarpma artık Canlı Gökyüzü sekmelerinde değil (sekmeler: Takip, Uydular, Asteroitler, Fırlatmalar)', await page.evaluate(() => [...document.querySelectorAll('#skyPanel .tab')].map((b) => b.dataset.tab).join() === 'takip,uydular,asteroit,firlatma'));
  await shot(page, '1-merkez');

  await page.click('#lab-home [data-exp=saptirma]');
  {
    const t0 = Date.now(), st = await page.evaluate(() => ({ n: window.LS19.asts ? window.LS19.asts.n : -1, msg: document.querySelector('#dfCatalog').textContent, dis: [...document.querySelectorAll('#dfQuick .chip')].every((b) => b.disabled) }));
    check('saptırma ilk açılışta gökyüzü katmanlarını kurar; katalog gelene dek durum yazılır (güncelleyici: "bekleniyor" / "Katalog yükleniyor…") ve çipler kapalıdır', st.n > 0 || (st.n === 0 && st.msg.trim().length > 0 && st.dis), JSON.stringify(st));
    await page.waitForFunction(() => window.LS19.asts && window.LS19.asts.n > 0, null, { timeout: 120000 });
    console.log(`    (saptırma ilk açılış → katalog hazır: ${Date.now() - t0} ms)`);
  }
  check('deneye girince geri düğmesi ve başlık: Laboratuvar › Asteroit saptırma', (await vis(page, '#labBack')) && (await txt(page, '#labTitle')) === 'Asteroit saptırma' && (await stepOpen(page)) === 1);
  check('saptırma gökyüzü motoruna geçirir: zaman/kamera çubuğu görünür; uçuş göstergesi ve görev çubuğu gizli; adres exp=saptirma', await page.evaluate(() => window.LS19.mode === 'sky' && document.body.dataset.engine === 'sky' && /exp=saptirma/.test(window.__adres())) && (await vis(page, '#skyControls')) && !(await vis(page, '#hud')) && !(await vis(page, '#controls')));
  check('2–4. adımlar kilitli (önce hedef seçilmeli)', await page.evaluate(() => [2, 3, 4].every((n) => document.querySelector(`#dfSteps .step[data-step="${n}"] .sh`).disabled)));
  check('hızlı seçim çipleri katalog gelince etkin (Apophis, Bennu, Didymos)', await page.evaluate(() => ['99942', '101955', '65803'].every((d) => !document.querySelector(`#dfQuick [data-des="${d}"]`).disabled)));
  await page.fill('#dfSearch', 'Betulia'); await page.waitForSelector('#dfResults li');
  check('arama sonucu: 1580 Betulia', (await txt(page, '#dfResults')).includes('Betulia'));
  await shot(page, '2-hedef');

  // ---- Betulia: yakın geçiş yok → boş durum
  await page.click('#dfResults li');
  await waitCas(page);
  check('Betulia: 0 yakın geçiş → açıklayıcı boş durum, "120 yıla uzat" ve "başka hedef" eylemleri', (await stepOpen(page)) === 2 && (await vis(page, '#dfCasEmpty')) && (await vis(page, '#dfLonger')) && (await vis(page, '#dfOther')) && (await page.evaluate(() => document.querySelector('#dfNext2').disabled)), (await txt(page, '#dfEmptyTxt')).trim());
  check('hedef kartında "yakın geçiş bulunamayabilir" uyarısı (MOID > 0,05 AB)', (await txt(page, '#dfTarget')).includes('bulunamayabilir'));
  await shot(page, '3-bos-durum');
  await page.click('#dfLonger'); await waitCas(page);
  check('"120 yıla uzat" yeniden tarar (bu hedefte hâlâ yakın geçiş yok; uzat düğmesi gizlenir)', (await page.evaluate(() => +document.querySelector('#dfYears').value)) === 120 && !(await vis(page, '#dfLonger')));

  // ---- Apophis: tam akış
  await page.click('#dfOther'); check('"Başka hedef seç" 1. adıma döner', (await stepOpen(page)) === 1);
  await page.click('#dfQuick [data-des="99942"]'); await waitCas(page);
  const cas = await page.evaluate(() => [...document.querySelectorAll('#dfCas .cacard')].map((b) => ({ d: b.querySelector('.cd').textContent, m: b.querySelector('.cm').textContent, on: b.getAttribute('aria-checked') })));
  check('Apophis: yakın geçiş kartları, en yakını (13 Nisan 2029) seçili', cas.length >= 1 && cas.some((c) => /13 Nisan 2029/.test(c.d) && c.on === 'true'), JSON.stringify(cas.slice(0, 3)));
  check('1. adım özeti hedefi, 2. adım özeti geçişi gösterir', (await page.evaluate(() => [...document.querySelectorAll('#dfSteps .ss')].slice(0, 2).map((e) => e.textContent).join(' || '))).includes('Apophis') && (await txt(page, '#dfSteps [data-step="2"] .ss')).includes('13 Nisan 2029'));
  await shot(page, '4-gecis');
  await page.click('#dfNext2');
  check('"Bu geçişle devam" 3. adımı açar; itki zamanı çipleri (2 yıl önce varsayılan) ve itki tarihi', (await stepOpen(page)) === 3 && (await page.evaluate(() => document.querySelector('#dfLeads .chip.on') && document.querySelector('#dfLeads .chip.on').textContent)) === '2 yıl önce' && /^2027-04-1[2-4]$/.test(await page.evaluate(() => document.querySelector('#dfApply').value)));
  check('uygun olmayan itki zamanları (5 ve 10 yıl önce: tarama başlangıcından önce) çip olarak sunulmaz', await page.evaluate(() => [...document.querySelectorAll('#dfLeads .chip')].map((c) => c.textContent).join() === '2 yıl önce,1 yıl önce,3 ay önce'));
  await shot(page, '5-itki');
  // yanlış girdi: kuvvet/süre geçişten sonra biter
  await page.check('input[name=dfMethod][value=thrust]'); await page.fill('#dfDays', '2000'); await page.click('#dfRun');
  check('geçersiz itki (süre yakın geçişi aşar) hesaplamadan önce düz dille reddedilir', (await stepOpen(page)) === 3 && /bitmeli/.test(await txt(page, '#dfStatus')), (await txt(page, '#dfStatus')).trim());
  await page.check('input[name=dfMethod][value=kinetic]');
  await page.click('#dfRun');
  await page.waitForFunction(() => !document.querySelector('#dfResult').hidden, null, { timeout: 280000 });
  const v1 = await page.evaluate(() => ({ cls: document.querySelector('#dfVerdict').className, t: document.querySelector('#dfVT').textContent, d: document.querySelector('#dfVD').textContent, need: document.querySelector('#dfNeed').textContent, step: [...document.querySelectorAll('#dfSteps .step')].findIndex((li) => li.classList.contains('open')) + 1,
    cv: (() => { const c = document.querySelector('#dfBplane'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })() }));
  check('Sonuç (4. adım açık): karar kartı, "ne kadar gerekir" cümlesi ve B-düzlemi grafiği çizildi', v1.step === 4 && v1.t.length > 3 && /kg/.test(v1.need) && v1.cv > 500, `${v1.t} — ${v1.d.slice(0, 110)}`);
  check('gerçek yörünge senaryosunda yargı "ıskalamaya devam eder" (kinetik, 2 yıl önce)', v1.cls.includes('info') || v1.cls.includes('good'), v1.cls);
  const un1 = await page.evaluate(() => ({ h: document.querySelector('#dfUnc').hidden, t: document.querySelector('#dfUT').textContent, d: document.querySelector('#dfUD').textContent, sb: !!window.LS19.deflect.result.SB, card: /Yörünge kovaryansı: JPL/.test(document.querySelector('#dfTarget').textContent) }));
  check('belirsizlik kutusu: gerçek yörüngede itkisiz → itkili çarpma olasılığı, JPL kovaryansıyla geçiş noktası belirsizliği (~1 km, A1/A2 dahil) ve kayma aralığı', !un1.h && /Çarpma olasılığı: itkisiz %0 → itkili %0/.test(un1.t) && /yörünge belirsizliği \(1σ\) ≈ [\d,]+ km \(JPL kovaryansı\)/.test(un1.d) && +(un1.d.match(/≈ ([\d,]+) km/) || [0, '99'])[1].replace(',', '.') < 3 && /%90 olasılıkla/.test(un1.d) && un1.sb && un1.card, `${un1.t} — ${un1.d.slice(0, 120)}`);
  const lt1 = await page.evaluate(() => ({ vis: !document.querySelector('#dfLaterBox').hidden, rows: [...document.querySelectorAll('#dfLater tbody tr')].map((r) => r.textContent), enc: !!window.LS19.deflect.result.enc }));
  check('sonraki yakın geçişler: nominal ve saptırılmış yörünge 2029 sonrası tümlenir (2051 geçişi listede); rezonans geometrisi var', lt1.vis && lt1.enc && lt1.rows.some((t) => /2051/.test(t)), lt1.rows.slice(0, 3).join(' | '));
  const u1 = await page.evaluate(() => Object.fromEntries(new URLSearchParams(window.__adres())));
  check('sonuç adrese yazılır (hedef, geçiş günü, itki günü, yöntem) ve "Denemelerim" tablosuna eklenir', u1.hedef === '99942' && u1.gecis === '2029-04-13' && /^2027-04-1[2-4]$/.test(u1.itki) && u1.yontem === 'kin' && u1.exp === 'saptirma'
    && (await vis(page, '#dfHist')) && (await page.evaluate(() => document.querySelectorAll('#dfHistTbl tbody tr').length)) === 1, JSON.stringify(u1));
  await shot(page, '6-sonuc');
  // ayrıntılar katlanır ve açılınca grafik çizilir
  await page.click('#dfResult .adv > summary'); await page.waitForTimeout(600);
  const sw = await page.evaluate(() => { const c = document.querySelector('#dfSweep'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return { n, rows: document.querySelectorAll('#dfOut tr').length }; });
  check('"Tüm ayrıntılar" açılınca tablo ve önceden uyarı eğrisi görünür', sw.n > 500 && sw.rows >= 8, JSON.stringify(sw));
  await page.evaluate(() => document.querySelector('#dfResult .adv').scrollIntoView());
  await shot(page, '7-ayrintilar');

  // ---- "çarpacak olsaydı" senaryosu, stale işareti ve yeniden hesap
  await page.click('#dfAgain'); check('"İtkiyi değiştir" 3. adıma döner, seçimler korunur (2 yıl önce)', (await stepOpen(page)) === 3 && (await page.evaluate(() => document.querySelector('#dfLeads .chip.on').textContent)) === '2 yıl önce');
  await page.check('input[name=dfScn][value=hypo]'); await page.fill('#dfMass', '5000');
  check('ayar değişince eski sonuç "eski" olarak işaretlenir (4. adım özeti)', (await txt(page, '#dfSteps [data-step="4"] .ss')).includes('yeniden hesapla'));
  await page.click('#dfRun');
  await page.waitForFunction(() => !document.querySelector('#dfResult').hidden && document.querySelector('#dfStale').hidden && /çarpma noktası|Dünya|yetmez/i.test(document.querySelector('#dfVD').textContent), null, { timeout: 280000 });
  const v2 = await page.evaluate(() => ({ cls: document.querySelector('#dfVerdict').className, t: document.querySelector('#dfVT').textContent, g: !document.querySelector('#dfGauge').hidden, gt: document.querySelector('#dfGaugeTxt').textContent }));
  check('"Çarpacak olsaydı": karar kurtarır/yetmez ve ölçek çubuğu görünür', /good|bad/.test(v2.cls) && v2.g && /gereken/.test(v2.gt), `${v2.t} — ${v2.gt}`);
  const un2 = await page.evaluate(() => ({ t: document.querySelector('#dfUT').textContent, d: document.querySelector('#dfUD').textContent, c: document.querySelector('#dfUnc').className }));
  check('belirsizlik kutusu: çarpacak olsaydı → ıskalama olasılığı ve %95 güven için gereken çarpıcı', /Belirsizlikle: (%[\d,]+ olasılıkla ıskalar|%99,9'un üstünde|ıskalama olasılığı %0,1'in altında)/.test(un2.t) && /%95 güvenle/.test(un2.d) && /good|bad|warn/.test(un2.c), `${un2.t} — ${un2.d.slice(0, 140)}`);
  const link2 = await page.evaluate(() => window.__adres()), hist2 = await page.evaluate(() => [...document.querySelectorAll('#dfHistTbl tbody tr')].map((r) => r.textContent));
  check('ikinci deneme geçmişin başında; adres yeni ayarları taşır (m=5000, senaryo=varsayim)', hist2.length === 2 && /çarpacak olsaydı/.test(hist2[0]) && /m=5000/.test(link2) && /senaryo=varsayim/.test(link2), hist2[0]);
  await shot(page, '8-carpacak-olsaydi');

  // ---- önleme görevi: fırlatma penceresi (Lambert) → çözümü uygula → hesapla
  await page.click('#dfAgain'); await page.click('#dfIc > summary'); await page.click('#dfIcRun');
  const icOk = await page.waitForFunction(() => !document.querySelector('#dfIcOut').hidden && window.LS19.deflect.pc, null, { timeout: 280000 }).then(() => true, () => false);
  const ic = await page.evaluate(() => ({ best: !!window.LS19.deflect.pc.best, rows: document.querySelectorAll('#dfIcBest tr').length, msg: document.querySelector('#dfIcMsg').textContent,
    cv: (() => { const c = document.querySelector('#dfPork'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })() }));
  check('önleme görevi: Falcon Heavy ile fırlatma penceresi (Lambert örgüsü) çizilir, en iyi çözüm 7 satırla özetlenir', icOk && ic.best && ic.rows === 7 && ic.cv > 2000 && /yörünge denendi/.test(ic.msg), JSON.stringify(ic));
  await shot(page, '8b-onleme'); await page.locator('#dfIcOut').screenshot({ path: path.join(outDir, '8c-firlatma-penceresi.png'), timeout: 200000 });
  await page.click('#dfIcUse');
  const used = await page.evaluate(() => ({ dir: document.querySelector('#dfDir').value, m: +document.querySelector('#dfMass').value, kin: document.querySelector('input[name=dfMethod][value=kinetic]').checked, b: window.LS19.deflect.pc.best }));
  check('"Bu çözümü kullan": yöntem kinetik, kütle roketin kapasitesi, yön önleme yörüngesinden', used.dir === 'vec' && used.kin && used.m === Math.floor(used.b.m) && used.m > 100, JSON.stringify({ dir: used.dir, m: used.m }));
  await page.click('#dfRun');
  await page.waitForFunction(() => !document.querySelector('#dfResult').hidden && document.querySelector('#dfStale').hidden && /yv=/.test(window.__adres()), null, { timeout: 280000 });
  const vi = await page.evaluate(() => ({ t: document.querySelector('#dfVT').textContent, dir: [...document.querySelectorAll('#dfOut td')].map((x) => x.textContent).join(' | '), sh: window.LS19.deflect.result && Math.hypot(window.LS19.deflect.result.dXi, window.LS19.deflect.result.dZeta), pred: window.LS19.deflect.pc.best.shift }));
  check('önleme çözümüyle hesap: kayma pencere öngörüsüyle %5 içinde, yön tabloda, bağlantıda yv', /önleme yörüngesinden/.test(vi.dir) && Math.abs(vi.sh - vi.pred) < 0.05 * vi.pred, `${vi.t} — kayma ${vi.sh && vi.sh.toFixed(1)} km, öngörü ${vi.pred.toFixed(1)} km`);

  // ---- çekim traktörü: kuvvet fizikten, sonuç tablosunda; kinetik değilken parçalanma kutusu yok
  await page.click('#dfAgain'); await page.check('input[name=dfMethod][value=tractor]');
  await page.click('#dfLeads .chip:has-text("2 yıl önce")');                 // önleme çözümü itki gününü çarpma gününe çekmişti; traktör 2 yıl önce başlar, 365 gün sürer
  const gtF = await txt(page, '#dfGtF');
  check('çekim traktörü seçilince kuvvet G·M·m/d² ile gösterilir, kinetik alanları ve önleme bölümü gizlenir; önleme yönü yörünge boyuna döner', /F = G·M·m\/d² ≈ [\d,]+ N/.test(gtF) && !(await vis(page, '#dfKin')) && !(await vis(page, '#dfIc')) && (await vis(page, '#dfGt'))
    && await page.evaluate(() => document.querySelector('#dfDir').value === 'along' && document.querySelector('#dfDir option[value=vec]').disabled), gtF);
  await page.click('#dfRun');
  await page.waitForFunction(() => !document.querySelector('#dfResult').hidden && document.querySelector('#dfStale').hidden && /yontem=cek/.test(window.__adres()), null, { timeout: 280000 });
  const gt = await page.evaluate(() => ({ row: [...document.querySelectorAll('#dfOut tr')].map((r) => r.textContent).find((t) => /Çekim traktörü/.test(t)) || '', need: document.querySelector('#dfNeed').textContent, dis: document.querySelector('#dfDisrupt').hidden, u: document.querySelector('#dfUD').textContent }));
  check('çekim traktörü sonucu: tablo satırı, "ne kadar gerekir" araç kütlesiyle, belirsizlik yalnız çaptan, parçalanma kutusu yok', /20\.000 kg · 2,0 yarıçap/.test(gt.row) && /yarıçap uzaklıkta/.test(gt.need) && gt.dis && /kütlesinden bağımsızdır/.test(gt.u), `${gt.row} — ${gt.need.slice(0, 90)}`);
  await page.click('#dfAgain'); await page.check('input[name=dfMethod][value=kinetic]'); await page.click('#dfRun');
  await page.waitForFunction(() => !document.querySelector('#dfResult').hidden && document.querySelector('#dfStale').hidden && /yontem=kin/.test(window.__adres()), null, { timeout: 280000 });

  // ---- 3B
  await page.click('#df3d');
  check('"3B\'de göster": yollar etkin, kamera Dünya merkezli', await page.waitForFunction(() => !!window.LS19.deflect.paths && window.LS19.world.cam.mode === 'EARTH' && window.LS19.deflect.pathD.visible, null, { timeout: 60000 }).then(() => true, () => false));
  await page.waitForTimeout(1500);
  await shot(page, '9-3b');

  // ---- çapraz bağlantılar ve alan değiştirme
  await page.click('#labBack'); check('geri düğmesi merkeze döner; ana sayfa gökyüzü motorunu bırakmaz', (await txt(page, '#labTitle')) === 'Laboratuvar' && (await vis(page, '#lab-home')) && await page.evaluate(() => window.LS19.mode === 'sky' && !/exp=/.test(window.__adres())));
  await page.click('#lab-home [data-exp=ay]');
  check('"Ay görevi" Laboratuvar içinde açılır: görev motoru, Görev sekmesi ve görev çubuğu; araç kurulana dek uçuş göstergesi gizli; adres exp=ay', await page.evaluate(() => window.LS19.view === 'lab' && window.LS19.labui.page === 'ay' && window.LS19.mode === 'mission' && document.body.dataset.engine === 'mission' && !document.querySelector('#tab-gorev').hidden && document.querySelector('#labTitle').textContent === 'Ay görevi' && /exp=ay/.test(window.__adres())) && !(await vis(page, '#hud')) && (await vis(page, '#controls')) && (await vis(page, '#lab-ay .tabs')) && !(await vis(page, '#skyControls')));
  await page.click('#lab-ay [data-tab=dv]');
  check('Ay görevi sekmeleri Laboratuvar panelinde çalışır (Δv sekmesi; saptırma sayfası gizli kalır)', await page.evaluate(() => !document.querySelector('#tab-dv').hidden && document.querySelector('#tab-gorev').hidden && document.querySelector('#lab-saptirma').hidden && window.LS19.ui.tab === 'dv'));
  await shot(page, '10-ay-gorevi');
  await page.mouse.click(5, 790); await page.keyboard.press('Escape');
  check('Esc deneyden Laboratuvar ana sayfasına döner', await page.evaluate(() => window.LS19.labui.page === 'home'));
  await page.keyboard.press('m'); check('M kısayolu: Laboratuvar → Canlı Gökyüzü', await page.evaluate(() => window.LS19.view === 'sky' && window.LS19.mode === 'sky'));
  await page.keyboard.press('m'); check('… → Laboratuvar (açık sayfa korunur)', await page.evaluate(() => window.LS19.view === 'lab' && window.LS19.labui.page === 'home') && (await vis(page, '#labPanel')));
  await page.click('#lab-home [data-exp=ay]'); await page.keyboard.press('k');
  check('K kısayolu Ay görevinin Kontrol sekmesini açar', await page.evaluate(() => window.LS19.labui.page === 'ay' && !document.querySelector('#tab-kontrol').hidden));
  await page.click('[data-workspace=sky]'); await page.evaluate(() => window.LS19.ui.setTab('asteroit'));
  await page.evaluate(() => { const A = window.LS19.asts; A.select(A.index.get('99942')); });
  await page.waitForFunction(() => /Laboratuvarda dene/.test(document.querySelector('#astSel').textContent), null, { timeout: 30000 });
  await page.click('#astSel button:has-text("Laboratuvarda dene")');
  check('Asteroitler sekmesindeki "Laboratuvarda dene" Laboratuvar alanında saptırma deneyini bu hedefle açar', await page.evaluate(() => window.LS19.view === 'lab' && window.LS19.labui.page === 'saptirma' && /Apophis/.test(document.querySelector('#dfSteps .ss').textContent)));
  check('konsol hatası yok (masaüstü)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================================================================= paylaşılan bağlantı: aynı deneme kendiliğinden kurulur ve hesaplanır
if (bolum(14)) {
  const q = '?sats=0&mode=lab&exp=saptirma&hedef=99942&yil=50&gecis=2029-04-13&yontem=kin&m=5000&U=6.1&beta=3.6&itki=2027-04-13&yon=along&senaryo=varsayim';
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, q);
  const done = await page.waitForFunction(() => window.LS19.deflect && window.LS19.deflect.result && !document.querySelector('#dfResult').hidden, null, { timeout: 280000 }).then(() => true, () => false);
  const st = await page.evaluate(() => ({ step: [...document.querySelectorAll('#dfSteps .step')].findIndex((li) => li.classList.contains('open')) + 1, t: document.querySelector('#dfVT').textContent, m: document.querySelector('#dfMass').value,
    hypo: document.querySelector('input[name=dfScn][value=hypo]').checked, ap: document.querySelector('#dfApply').value, g: !document.querySelector('#dfGauge').hidden, s1: document.querySelector('#dfSteps .ss').textContent }));
  check('bağlantı: Apophis seçilir, 13 Nisan 2029 geçişi taranır, itki ayarları kurulur ve sonuç kendiliğinden hesaplanır', done && st.step === 4 && /Apophis/.test(st.s1) && st.m === '5000' && st.hypo && st.ap === '2027-04-13' && st.g, JSON.stringify(st));
  await page.click('#dfLink').catch(() => {});
  check('"Bağlantıyı kopyala" adresi panoya ya da kopyalama kutusuna verir (hata yok)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.click('#labBack'); await page.click('#lab-home [data-exp=ay]');
  check('başka deneye geçince saptırma parametreleri adresten silinir', await page.evaluate(() => /exp=ay/.test(window.__adres()) && !/hedef=|gecis=/.test(window.__adres())));
  await ctx.close();
}

// ================================================================= adres parametreleri ve öteki alanlar (gerileme)
if (bolum(2)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&ast=0&mode=lab&exp=saptirma');
  check('?mode=lab&exp=saptirma doğrudan Laboratuvar › Asteroit saptırma\'yı açar', await page.evaluate(() => window.LS19.view === 'lab' && window.LS19.labui.page === 'saptirma' && document.querySelector('#labTitle').textContent === 'Asteroit saptırma'));
  check('katalog kapalıyken (?ast=0) hızlı seçim çipleri etkisiz, durum satırı bilgi verir', await page.evaluate(() => [...document.querySelectorAll('#dfQuick .chip')].every((c) => c.disabled) && document.querySelector('#dfCatalog').textContent.length > 3));
  await page.goto(base + 'index.html?sats=0&ast=0&tab=saptirma', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => { const l = document.querySelector('#loading'); return l && getComputedStyle(l).display === 'none'; }, null, { timeout: 280000 });
  check('eski adres ?tab=saptirma Laboratuvar › Asteroit saptırma\'yı açar', await page.evaluate(() => window.LS19.view === 'lab' && window.LS19.labui.page === 'saptirma'));
  await page.goto('about:blank');                                                       // aynı kısa adrese gitmek yenileme sayılır (yer korunur): yeni açılış olsun
  await page.goto(base + 'index.html?sats=0&ast=0', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => { const l = document.querySelector('#loading'); return l && getComputedStyle(l).display === 'none'; }, null, { timeout: 280000 });
  check('varsayılan açılış Laboratuvar deney merkezi: görev göstergesi ve görev çubuğu gizli, düğme etkin', (await vis(page, '#lab-home')) && !(await vis(page, '#hud')) && !(await vis(page, '#controls')) && await page.evaluate(() => document.querySelector('[data-workspace=lab]').classList.contains('on') && window.LS19.view === 'lab' && window.LS19.labui.page === 'home'));
  await page.click('#lab-home [data-exp=ay]'); await page.waitForFunction(() => window.LS19.labui.page === 'ay' && window.LS19.mode === 'mission');
  await page.click('[data-workspace=sky]');
  check('Canlı Gökyüzü: saat ve panel görünür, Laboratuvar paneli gizli', (await vis(page, '#skyHud')) && (await vis(page, '#skyPanel')) && !(await vis(page, '#labPanel')));
  await page.click('[data-workspace=lab]'); await page.click('[data-workspace=sky]');
  await page.click('[data-workspace=lab]');
  check('Canlı Gökyüzü → Laboratuvar: açık deney (Ay görevi) geri gelir, görev motoru yeniden seçilir', await page.evaluate(() => window.LS19.view === 'lab' && window.LS19.labui.page === 'ay' && window.LS19.mode === 'mission') && (await vis(page, '#controls')) && (await vis(page, '#lab-ay')));
  await page.evaluate(() => window.LS19.labui.show('home')); await page.click('[data-workspace=sky]'); await page.click('[data-workspace=lab]'); await page.click('[data-workspace=sky]');
  check('Laboratuvar ana sayfası ↔ Canlı Gökyüzü geçişi aynı gökyüzü motorunda kalır (motor yeniden kurulmaz)', await page.evaluate(() => window.LS19.mode === 'sky' && window.LS19.view === 'sky'));
  for (const [q, want, name] of [['mode=mission', 'ay', 'eski ?mode=mission'], ['tab=kontrol', 'ay', 'eski ?tab=kontrol']]) {
    await page.goto(base + 'index.html?sats=0&ast=0&' + q, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => { const l = document.querySelector('#loading'); return l && getComputedStyle(l).display === 'none'; }, null, { timeout: 280000 });
    check(name + ' Laboratuvar › Ay görevi\'ni açar' + (q === 'tab=kontrol' ? ' (Kontrol sekmesi)' : ''), await page.evaluate(([w, k]) => window.LS19.view === 'lab' && window.LS19.labui.page === w && window.LS19.mode === 'mission' && (!k || !document.querySelector('#tab-kontrol').hidden), [want, q === 'tab=kontrol']));
  }
  check('konsol hatası yok (alan geçişleri)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================================================================= Laboratuvar › Ay görevi: dört adım (Görev → Araç ve güdüm → Uçuş → Sonuç)
if (bolum(3)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&ast=0&mode=lab&exp=ay');
  {
    // gerçek parça malzemesi (layer.material, gerçek düğüm) saydam yapılıp kendi katman grubunda derlenir: yeni program doğmamalı, ısınma malzemesinin programını kullanmalı
    const wr = await page.evaluate(() => { const w = window.LS19.world, r = w.renderer, gl = r.getContext(), M = w.warmMats || [], out = [];
      [w.earthWeld, w.earthHls, w.moonTiles2].forEach((L, k) => {
        const mat = L.material(M[k].uniforms.tileMap.value, L.node(L.minZ, 3, 1)); mat.transparent = true;
        const o = new w.earth.constructor(w.earth.geometry, mat); o.frustumCulled = false; L.group.add(o);
        const hid = []; for (let p = o; p; p = p.parent) if (!p.visible) { hid.push(p); p.visible = true; }
        const n0 = r.info.programs.length; r.compile(w.scene, w.camera); const n1 = r.info.programs.length;
        const cp = r.properties.get(mat).currentProgram, wp = r.properties.get(M[k]).currentProgram;
        out.push({ grew: n1 - n0, same: !!cp && cp === wp, linked: !!wp && gl.getProgramParameter(wp.program, gl.LINK_STATUS) });
        for (const p of hid) p.visible = false; L.group.remove(o); mat.dispose();
      });
      return { n: M.length, out, left: w.scene.children.some((o) => M.includes(o.material)) }; });
    check('açılış derlemesi bindirme parçalarının (WELD, HLS, Kaguya) saydam geçiş programlarını kapsar: gerçek parça malzemesi yeni program doğurmaz', wr.n === 3 && !wr.left && wr.out.every((x) => x.grew === 0 && x.same && x.linked), JSON.stringify(wr));
  }
  const stepOn = () => page.evaluate(() => (document.querySelector('#lab-ay > .tabs .tab.on') || {}).dataset?.tab);
  check('Ay görevi dört adımla açılır: 1. adım (Görev) etkin, özetler dolu', (await stepOn()) === 'gorev' && await page.evaluate(() => ['gorev', 'arac', 'ucus', 'dv'].join() === [...document.querySelectorAll('#lab-ay > .tabs .tab')].map((b) => b.dataset.tab).join()
    && /Eki 2026/.test(document.querySelector('#aySum-gorev').textContent) && document.querySelector('#aySum-arac').textContent === 'İki kademe · Optimal' && /Hazır|T\+/.test(document.querySelector('#aySum-ucus').textContent) && document.querySelector('#aySum-dv').textContent === 'İnişte belli olur'),
    await page.evaluate(() => [...document.querySelectorAll('#lab-ay .ss')].map((e) => e.textContent).join(' | ')));
  check('1. ve 2. adım tamam işaretli (görev kurulu)', await page.evaluate(() => ['gorev', 'arac'].every((t) => document.querySelector(`#lab-ay > .tabs .tab[data-tab="${t}"]`).classList.contains('done'))));
  check('1. adım: profil ve tarih görünür, yörünge ayrıntıları katlı', (await vis(page, '#cfgProfile')) && (await vis(page, '#dateInput')) && !(await page.evaluate(() => document.querySelector('#cfgBox').open)));
  await shot(page, 'a1-gorev');
  // Ay iniş yeri: Apollo 15 seçilip tasarlanınca küredeki delik, arazi yaması, işaretçi ve HUD yarıçapı o yere taşınır; Apollo 11'e dönülür
  {
    const ready = () => page.waitForFunction(() => window.LS19.ui.design && document.querySelector('#loading').style.display !== 'flex' && !/Tasarlanıyor/.test(document.querySelector('#aySum-gorev').textContent), null, { timeout: 280000 });
    await page.selectOption('#cfgMoonSite', 'A15'); await page.click('#btnDesign'); await page.waitForTimeout(500); await ready();
    const okA15 = await page.waitForFunction(() => window.LS19.world.moonSite && window.LS19.world.moonSite.id === 'A15' && window.LS19.world.terrainReady, null, { timeout: 280000 }).then(() => true, () => false);
    const st = await page.evaluate(() => { const W = window.LS19.world, d = W.moonU.siteDir.value, m = W.moonSite, sp = W.terrainSite, c = m.me.map((x) => x * m.r);
      return { id: m.id, design: window.LS19.ui.design.MOONSITE, dirErr: Math.hypot(d.x - m.me[0], d.y - m.me[1], d.z - m.me[2]), patchKm: Math.hypot(sp[0] - c[0], sp[1] - c[1], sp[2] - c[2]), info: document.querySelector('#moonSiteInfo').textContent, label: document.querySelector('.lbl-site').textContent }; });
    check('iniş yeri Apollo 15: tasarım MOONSITE taşır, küredeki delik yönü ve arazi yaması o yerde (< 1 km), yarıçap kaynağı ve etiket gösterilir', okA15 && st.design === 'A15' && st.dirErr < 1e-9 && st.patchKm < 1 && /1\.?735,36 km/.test(st.info) && /küresel doku/.test(st.info) && /Apollo 15/.test(st.label), JSON.stringify(st));
    await page.selectOption('#cfgMoonSite', 'A11'); await page.click('#btnDesign'); await page.waitForTimeout(500); await ready();
    const okA11 = await page.waitForFunction(() => window.LS19.world.moonSite.id === 'A11' && window.LS19.world.terrainReady && !window.LS19.ui.design.MOONSITE, null, { timeout: 280000 }).then(() => true, () => false);
    check('Apollo 11\'e dönünce delik, yama ve tasarım yeniden Huzur Denizi\'nde (varsayılan tasarıma alan yazılmaz)', okA11);
    // APOLLO11 profili × Apollo 16, 13 Ekim 2026 → ilk uygun aydınlanma penceresi 13 Kasım 2026 fırlatması (eskiden yakınsamaz, Aralık'a kayardı); pencere yinelemesi: test_moonsite.js
    await page.selectOption('#cfgProfile', 'APOLLO11'); await page.selectOption('#cfgMoonSite', 'A16'); await page.fill('#dateInput', '2026-10-13'); await page.click('#btnDesign');
    const okA16 = await page.waitForFunction(() => window.LS19.ui.design && window.LS19.ui.design.MOONSITE === 'A16' && window.LS19.world.moonSite.id === 'A16', null, { timeout: 280000 }).then(() => true, () => false);
    const a16 = await page.evaluate(() => ({ sum: document.querySelector('#aySum-gorev').textContent, log: [...document.querySelectorAll('#designLog li')].map((l) => l.textContent).join(' | '), launch: window.LS19.ui.design.LAUNCH.t_launch }));
    check('Apollo 16 (APOLLO11 profili, 13 Ekim 2026): Tasarla ilk uygun pencereyi yinelemeden kurar, Görev özeti istenen günü değil gerçek fırlatma tarihini (13 Kasım) gösterir', okA16 && !/sonraki pencere deneniyor/.test(a16.log) && /13 Kas 2026/.test(a16.sum), a16.sum);
    await page.selectOption('#cfgMoonSite', 'A11'); await page.selectOption('#cfgProfile', 'APOLLO'); await page.click('#btnDesign');
    await page.waitForFunction(() => window.LS19.ui.design && !window.LS19.ui.design.MOONSITE && window.LS19.world.moonSite.id === 'A11', null, { timeout: 280000 });
    await page.selectOption('#cfgProfile', 'L2');
    const free = await page.evaluate(() => [...document.querySelectorAll('#cfgMoonSite option')].every((o) => !o.disabled));
    await page.selectOption('#cfgProfile', 'APOLLO');
    check('L2 halo profilinde de altı iniş yeri seçilebilir (kapalı kombinasyon yok)', free);
  }
  await page.click('#tab-gorev [data-goto=arac]');
  check('"Devam" 2. adımı açar: araç ve güdüm kartları, seçili olanlar işaretli', (await stepOn()) === 'arac' && await page.evaluate(() => document.querySelector('#tab-arac [data-vehicle="two"]').classList.contains('on') && document.querySelector('#tab-arac [data-landing="opt"]').classList.contains('on')));
  await page.click('#tab-arac [data-landing="zem"]');
  check('paneldeki güdüm seçimi görev çubuğu menüsüyle eşlenir ve özet güncellenir', await page.waitForFunction(() => document.querySelector('#controls [data-landing="zem"]').classList.contains('on') && document.querySelector('#aySum-arac').textContent === 'İki kademe · ZEM/ZEV', null, { timeout: 10000 }).then(() => true, () => false));
  await page.click('#tab-arac [data-landing="opt"]');
  await shot(page, 'a2-arac');
  await page.click('#tab-arac [data-goto=ucus]');
  check('3. adım (Uçuş): Çizelge açık, görev çizelgesi dolu', (await stepOn()) === 'ucus' && (await vis(page, '#tab-plan')) && await page.evaluate(() => document.querySelectorAll('#plan li').length > 5 && window.LS19.ui.tab === 'plan'));
  // görev iptali okuması (park yörüngesinde: Dünya'ya inmek için perijeyi 40 km'ye düşüren yakış)
  await page.click('#abRun');
  const abDone = await page.waitForFunction(() => !document.querySelector('#abOut').hidden || /Hata/.test(document.querySelector('#abMsg').textContent), null, { timeout: 280000 }).then(() => true, () => false);
  const abt = await page.evaluate(() => ({ t: document.querySelector('#abVT').textContent, rows: [...document.querySelectorAll('#abTbl tr')].map((r) => r.textContent), msg: document.querySelector('#abMsg').textContent }));
  check('görev iptali: ayrı iş parçacığında dönüş Δv\'si, şimdi / en iyi an satırları ve kalan Δv (m/s, > 1.000) ile karşılaştırma', abDone && /Eve dönülebilir|yetmez|Serbest dönüş/.test(abt.t) && abt.rows.some((r) => /Aracın kalan Δv/.test(r) && +r.replace(/\D+/g, '') > 1000), `${abt.t} — ${abt.rows.slice(0, 2).join(' | ')} — ${abt.msg}`);
  await page.click('#tab-ucus [data-tab=kontrol]');
  check('Uçuş aletleri: Kontrol sekmesi açılır, adım 3 etkin kalır, kare başına güncellenen sekme "kontrol"', (await stepOn()) === 'ucus' && (await vis(page, '#tab-kontrol')) && await page.evaluate(() => window.LS19.ui.tab === 'kontrol'));
  await page.click('#lab-ay > .tabs [data-tab=gorev]'); await page.keyboard.press('k');
  check('K kısayolu Uçuş adımını ve Kontrol aletini birlikte açar', (await stepOn()) === 'ucus' && await page.evaluate(() => !document.querySelector('#tab-kontrol').hidden));
  await page.click('#tab-ucus [data-tab=plan]');
  await shot(page, 'a3-ucus');
  // inişe atla (fizik deterministik: olaya atlama görevi baştan, ekransız koşar)
  await page.evaluate(() => { const p = window.LS19.ui.plan.find((q) => q.key === 'INDI'); window.LS19.send({ cmd: 'seek', t: p.t + 120 }); });
  const landed = await page.waitForFunction(() => /İniş ✓|Sert temas/.test(document.querySelector('#aySum-dv').textContent), null, { timeout: 280000 }).then(() => true, () => false);
  check('inişten sonra 4. adım özeti ve "yeni sonuç" işareti', landed && await page.evaluate(() => document.querySelector('#lab-ay > .tabs .tab[data-tab="dv"]').classList.contains('new') && document.querySelector('#aySum-ucus').textContent === 'Uçuş bitti'), await txt(page, '#aySum-dv'));
  await page.click('#lab-ay > .tabs [data-tab=dv]');
  const vr = await page.evaluate(() => ({ cls: document.querySelector('#ayVerdict').className, t: document.querySelector('#ayVT').textContent, d: document.querySelector('#ayVD').textContent, rows: [...document.querySelectorAll('#ayVTbl tr')].map((r) => r.textContent), isNew: document.querySelector('#lab-ay > .tabs .tab[data-tab="dv"]').classList.contains('new') }));
  check('4. adım (Sonuç): iniş başarılı kartı, temas ölçüleri; işaret kalkar', /good/.test(vr.cls) && vr.t === 'İniş başarılı' && vr.rows.length >= 5 && vr.rows.some((r) => /Kalan yakıt/.test(r)) && !vr.isNew, vr.rows.join(' · '));
  await shot(page, 'a4-sonuc');
  const lk = await page.evaluate(() => ({ q: Object.fromEntries(new URLSearchParams(window.__adres())), hist: [...document.querySelectorAll('#ayHistTbl tbody tr')].map((r) => r.textContent), open: !document.querySelector('#ayHist').hidden }));
  check('Ay görevi bağlantısı adreste (tarih, profil, araç, güdüm; varsayılan yer/roket yazılmaz) ve biten uçuş "Denemelerim"de', lk.q.exp === 'ay' && lk.q.date === '2026-10-13' && lk.q.profile === 'APOLLO' && lk.q.arac === 'two' && lk.q.gudum === 'opt' && !lk.q.yer && !lk.q.roket
    && lk.open && lk.hist.length === 1 && /İniş başarılı/.test(lk.hist[0]), JSON.stringify(lk));
  await page.click('#ayRestart');
  check('"Baştan uçur" görevi yeniden başlatır, Uçuş › Çizelge açılır, sonuç sıfırlanır', await page.waitForFunction(() => document.querySelector('#aySum-dv').textContent === 'İnişte belli olur' && !document.querySelector('#tab-plan').hidden && /info/.test(document.querySelector('#ayVerdict').className), null, { timeout: 60000 }).then(() => true, () => false));
  await page.goto(base + 'index.html?sats=0&ast=0&tab=dv', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => { const l = document.querySelector('#loading'); return l && getComputedStyle(l).display === 'none'; }, null, { timeout: 280000 });
  check('Sonuç: dağılım denemesi ve profil karşılaştırması kapalı bölümlerde (sayfa kısa kalır)', await page.evaluate(() => !document.querySelector('#ayMcBox').open && !document.querySelector('#ayCmpBox').open && !document.querySelector('#ayWinBox').open));
  await page.evaluate(() => { for (const id of ['#ayMcBox', '#ayCmpBox']) document.querySelector(id).open = true; });
  check('eski ?tab=dv Sonuç adımını açar (Δv bütçesi ve karşılaştırma orada)', (await stepOn()) === 'dv' && (await vis(page, '#dvtable')) && (await vis(page, '#cmptable')));
  // dağılım denemesi (Monte Carlo): denemede 3 uçuş (seçenek listesine eklenir), ayrı iş parçacıkları
  await page.evaluate(() => { const sel = document.querySelector('#mcN'); sel.add(new Option('3', '3')); sel.value = '3'; });
  await page.click('#mcRun');
  const mcDone = await page.waitForFunction(() => /^3 uçuş/.test(document.querySelector('#mcMsg').textContent), null, { timeout: 280000 }).then(() => true, () => false);
  const mc = await page.evaluate(() => ({ t: document.querySelector('#mcVT').textContent, rows: document.querySelectorAll('#mcTbl tr').length, hist: document.querySelectorAll('#mcHistTbl tbody tr').length,
    cv: (() => { const c = document.querySelector('#mcScatter'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })(), seeds: window.LS19.aymc.runs.map((r) => r.seed).sort().join(), stages: window.LS19.aymc.opts.stages, vehicle: window.LS19.aymc.opts.vehicle, prop: window.LS19.aymc.runs.map((r) => r.prop) }));
  check('Monte Carlo: 3 uçuş tamamlanır (tohum 1–3), başarı oranı, özet tablo, iniş/temas grafiği ve geçmiş satırı', mcDone && /^\d\/3 iniş başarılı/.test(mc.t) && mc.rows >= 6 && mc.cv > 300 && mc.hist === 1 && mc.seeds === '1,2,3', JSON.stringify(mc));
  check('Monte Carlo seçili aracı uçurur: iki kademe → tasarımda 3 kademe, kalan yakıt Node ölçümüne yakın (~300 kg)', mc.vehicle === 'two' && mc.stages === 3 && mc.prop.every((x) => x > 250 && x < 350), JSON.stringify({ stages: mc.stages, prop: mc.prop }));
  await page.click('#mcCmp');
  const cmpDone = await page.waitForFunction(() => /^9 uçuş/.test(document.querySelector('#mcMsg').textContent), null, { timeout: 280000 }).then(() => true, () => false);
  const cmp = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#mcCmpTbl tbody tr')].map((r) => r.textContent), vis: !document.querySelector('#mcCmpOut').hidden && document.querySelector('#mcTbl').hidden,
    pairs: window.LS19.aymc.runs.reduce((m, r) => { m[r.landing] = (m[r.landing] || []).concat(r.seed).sort(); return m; }, {}) }));
  check('güdüm karşılaştırması: aynı 3 tohum üç güdümle (9 uçuş), tablo 3 satır, ZEM/ZEV\'e göre eşleştirilmiş yakıt farkı', cmpDone && cmp.vis && cmp.rows.length === 3 && /karşılaştırma tabanı/.test(cmp.rows[2]) && /kg \(%90 aralığı/.test(cmp.rows[1])
    && ['opt', 'free', 'zem'].every((l) => (cmp.pairs[l] || []).join() === '1,2,3'), cmp.rows.join(' | '));
  check('konsol hatası yok (Ay görevi adımları)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ================================================================= Laboratuvar › Lagrange noktaları: dört adım, dönen çerçeve çizimi, bağlantı
if (bolum(4)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&ast=0&mode=lab');
  const ink = (sel) => page.evaluate((s) => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res())))).then(() => page.evaluate((s) => { const c = document.querySelector(s), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; }, sel));
  await page.click('#lab-home [data-exp=lagrange]');
  await page.waitForFunction(() => document.querySelectorAll('#lgPts tbody tr').length === 5, null, { timeout: 60000 });
  const l1 = await page.evaluate(() => ({ exp: document.body.dataset.exp, engine: window.LS19.mode, title: document.querySelector('#labTitle').textContent, rows: [...document.querySelectorAll('#lgPts tbody tr')].map((r) => r.textContent), sum: document.querySelector('#lgSum1').textContent, sky: getComputedStyle(document.querySelector('#skyControls')).display !== 'none', dock: getComputedStyle(document.querySelector('#controls')).display === 'none' }));
  check('Lagrange noktaları ağaçtan açılır: gökyüzü motoru, görev çubuğu gizli; beş nokta (L1/L2 kararsız, L4/L5 kararlı), Dünya–Ay μ özeti', l1.exp === 'lagrange' && l1.engine === 'sky' && l1.title === 'Lagrange noktaları' && l1.dock && l1.rows.length === 5
    && /58\.07\d km/.test(l1.rows[0]) && /kararsız/.test(l1.rows[0]) && /kararlı: salınım/.test(l1.rows[3]) && /0,01215/.test(l1.sum), JSON.stringify(l1));
  check('dönen çerçeve çizimi dolu (cisimler, beş nokta)', (await ink('#lgMap')) > 500);
  await page.click('[data-lgstep="2"] > .sh'); await page.click('#lgCSnap .chip:nth-child(1)');
  const g1 = await page.evaluate(() => document.querySelector('#lgSum2').textContent); const ink2 = await ink('#lgMap');
  await page.click('#lgCSnap .chip:nth-child(4)'); const g4 = await page.evaluate(() => document.querySelector('#lgSum2').textContent);
  check('Enerji: C(L1)\'de kapılar kapalı, C(L4)\'te L3 de açık; yasak bölge gölgelenir', /kapılar kapalı/.test(g1) && /L3 de açık|her yer açık/.test(g4) && ink2 > 20000, `${g1} | ${g4} | ${ink2}`);
  await page.click('[data-lgstep="3"] > .sh'); await page.click('[data-lgpt="L1"]'); await page.fill('#lgDr', '10'); await page.fill('#lgDays', '30'); await page.click('#lgRun');
  await page.waitForFunction(() => !document.querySelector('#lgVerdict').hidden, null, { timeout: 60000 });
  const r1 = await page.evaluate(() => ({ cls: document.querySelector('#lgVerdict').className, t: document.querySelector('#lgVT').textContent, rows: [...document.querySelectorAll('#lgVTbl tr')].map((r) => r.textContent) }));
  check('Deney L1 (10 km hata): "L1 noktasında kalmaz", ölçülen ve doğrusal e-katlanma süreleri yan yana', /bad/.test(r1.cls) && r1.t === 'L1 noktasında kalmaz' && r1.rows.some((x) => /doğrusal kuram\)1,5 gün/.test(x)) && r1.rows.some((x) => /tümlemeden ölçülen\)1,5 gün/.test(x)), r1.rows.join(' | '));
  check('uzaklık–zaman grafiği çizilir', (await ink('#lgDist')) > 300);
  await page.click('[data-lgpt="L4"]'); await page.fill('#lgDr', '500'); await page.fill('#lgDays', '365'); await page.click('#lgRun');
  await page.waitForFunction(() => /L4/.test(document.querySelector('#lgVT').textContent), null, { timeout: 60000 });
  check('Deney L4 (500 km, bir yıl): "L4 noktası çevresinde kalır"', await page.evaluate(() => /good/.test(document.querySelector('#lgVerdict').className) && document.querySelector('#lgVT').textContent === 'L4 noktası çevresinde kalır'));
  await page.click('[data-lgstep="4"] > .sh');
  await page.waitForFunction(() => document.querySelectorAll('#lgHaloTbl tr').length >= 6, null, { timeout: 60000 });
  await page.click('[data-lgfam="nrho"]'); await page.waitForFunction(() => /NRHO/.test(document.querySelector('#lgSum4').textContent), null, { timeout: 60000 });
  const h = await page.evaluate(() => ({ wk: !!window.LS19.lagrange.haloWk, sum: document.querySelector('#lgSum4').textContent, fly: !document.querySelector('#lgFly').hidden, rows: [...document.querySelectorAll('#lgHaloTbl tr')].map((r) => r.textContent) }));
  check('Halo (ayrı iş parçacığında hesaplanır): NRHO 9:2 periyodu 6,56 gün, Ay görevi profiline geçiş düğmesi', h.wk && /6,56 gün/.test(h.sum) && h.fly && h.rows.some((x) => /Artemis profili/.test(x)), h.sum);
  const q = await page.evaluate(() => Object.fromEntries(new URLSearchParams(window.__adres())));
  check('adres deneyin anahtarlarını taşır (sistem, nokta, hata, süre, halo ailesi)', q.exp === 'lagrange' && q.sistem === 'em' && q.nokta === 'L4' && q.sapma === '500' && q.sure === '365' && q.aile === 'nrho', JSON.stringify(q));
  await page.click('#lgFly');
  const fly = await page.waitForFunction(() => window.LS19.labui.page === 'ay' && /Artemis/.test(document.querySelector('#aySum-gorev').textContent) && window.LS19.ui.design && window.LS19.ui.design.profile === 'HALO', null, { timeout: 400000 }).then(() => true, () => false);
  const q2 = await page.evaluate(() => Object.fromEntries(new URLSearchParams(window.__adres())));
  check('"Ay görevinde bu bekleme yörüngesiyle uç": Ay görevi Artemis (NRHO) profiliyle tasarlanır; Lagrange anahtarları adresten silinir', fly && !q2.sistem && !q2.aile && q2.exp === 'ay', JSON.stringify(q2));
  check('konsol hatası yok (Lagrange)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
if (bolum(5)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&ast=0&mode=lab&exp=lagrange&sistem=ozel&kutle=0.05&nokta=L4&sapma=100&hata=0&yonu=x&sure=365');
  await page.waitForFunction(() => !document.querySelector('#lgVerdict').hidden, null, { timeout: 60000 });
  const r = await page.evaluate(() => ({ t: document.querySelector('#lgVT').textContent, cls: document.querySelector('#lgVerdict').className, sum: document.querySelector('#lgSum1').textContent, l4: document.querySelectorAll('#lgPts tbody tr')[3].textContent }));
  check('bağlantıyla açılış: varsayımsal μ = 0,05 (Routh sınırının üstü) → L4 de kararsız, deney kendiliğinden koşar ve L4\'te kalmaz', /0,05/.test(r.sum) && /kararsız/.test(r.l4) && /bad/.test(r.cls) && !/çevresinde kalır/.test(r.t), JSON.stringify(r));
  check('konsol hatası yok (Lagrange bağlantısı)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ================================================================= Canlı Gökyüzü: zaman düğmesi yok, kamera sağ altta yuvarlak düğme
if (bolum(6)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&ast=0&mode=sky');
  await page.waitForFunction(() => window.LS19.mode === 'sky' && window.LS19.skyui, null, { timeout: 60000 });
  check('Canlı Gökyüzü: zaman düğmeleri yok (Şimdi, Duraklat, Hız, zamanda atlama); kamera düğmesi sağ altta, o anki görünümün simgesiyle', await page.evaluate(() => {
    const d = document.querySelector('#skyControls'), r = d.getBoundingClientRect(), btn = d.querySelector('.camdial-btn');
    return !document.querySelector('#skyNow, #skyPause, [data-rate], #skyBack, #skyFwd') && d.classList.contains('camdial') && r.right > innerWidth - 40 && r.bottom > innerHeight - 40 && btn.dataset.ic === 'globe' && /Dünya/.test(btn.textContent); }));
  await page.click('#skyControls .camdial-btn'); await page.click('#skyControls [data-skycam=MOON]'); await page.waitForTimeout(500);
  check('kamera menüsünden Ay: görünüm değişir, düğmenin simgesi ve adı Ay olur, menü kapanır', await page.evaluate(() => { const btn = document.querySelector('#skyControls .camdial-btn');
    return window.LS19.world.cam.mode === 'MOON' && btn.dataset.ic === 'moon' && /Ay/.test(btn.textContent) && document.querySelector('#skyControls .tm-pop').hidden; }));
  await page.keyboard.press('5'); await page.waitForTimeout(300);
  const k5 = await page.evaluate(() => window.LS19.world.cam.mode === 'SOLAR' && document.querySelector('#skyControls .camdial-btn').dataset.ic === 'sun');
  for (const k of [' ', 'n', '.', '.', ',']) await page.keyboard.press(k === ' ' ? 'Space' : k);
  check('klavye: 5 Güneş sistemi; Boşluk, N, virgül ve nokta saati gerçek zamandan çıkarmaz', k5 && await page.evaluate(() => window.LS19.clock.isLive() && window.LS19.clock.rate === 1 && !window.LS19.clock.paused));
  check('konsol hatası yok (gökyüzü kamerası)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
if (bolum(7)) {
  const { ctx, page, errors } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, '?sats=0&ast=0&mode=sky');
  await page.waitForFunction(() => window.LS19.mode === 'sky' && window.LS19.skyui, null, { timeout: 60000 });
  const before = await page.evaluate(() => document.querySelector('#skyPanel').classList.contains('open'));
  await page.click('#btnSkyPanel');
  const after = await page.evaluate(() => document.querySelector('#skyPanel').classList.contains('open'));
  check('telefon: kamera ve panel düğmeleri sağ altta yan yana; panel düğmesi Canlı Gökyüzü panelini açıp kapatır', before !== after && await page.evaluate(() => { const a = document.querySelector('#skyControls .camdial-btn').getBoundingClientRect(), b = document.querySelector('#btnSkyPanel').getBoundingClientRect();
    return Math.abs(a.top - b.top) < 4 && b.right <= innerWidth && a.right < b.left && document.documentElement.scrollWidth <= innerWidth; }));
  await shot(page, 'm-gok-kamera');
  check('konsol hatası yok (telefon gökyüzü kamerası)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ================================================================= Laboratuvar › Çarpma riski (eskiden Canlı Gökyüzü sekmesi + Laboratuvar kısayolu)
if (bolum(8)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&mode=lab');
  await page.click('#lab-home [data-exp=carpma]');
  check('Çarpma riski Laboratuvar\'da açılır, Canlı Gökyüzü\'ne atmaz: görünüm lab, motor gökyüzü, başlık, sayfa görünür, adres exp=carpma', await page.evaluate(() => window.LS19.view === 'lab' && window.LS19.mode === 'sky' && document.body.dataset.mode === 'lab'
    && document.body.dataset.exp === 'carpma' && /exp=carpma/.test(window.__adres()) && !document.querySelector('#lab-carpma').hidden && document.querySelector('#labTitle').textContent === 'Çarpma riski' && !document.querySelector('#labBack').hidden));
  await page.waitForTimeout(1500);
  check('Laboratuvar\'da Canlı Gökyüzü\'nün gözlemci ve takip etiketleri çizilmez', await page.evaluate(() => window.LS19.tracker.obsLabel.style.display === 'none'));
  await page.click('#cpMode [data-m=ast]');
  const n = await page.waitForFunction(() => document.querySelectorAll('#cpAstList li').length || 0, null, { timeout: 120000 }).then((h) => h.jsonValue(), () => 0);
  check('Asteroitler: Sentry sanal çarpıcıları Laboratuvar sayfasında listelenir', n > 0, n + ' satır');
  await page.evaluate(() => { window.LS19.setWorkspace('sky'); window.LS19.setSkyCam('EARTH'); }); await page.waitForTimeout(1500);                  // kamera gözlemcinin üstüne: Dünya'nın arka yüzünde kalırsa etiket bilerek gizlenir
  check('Canlı Gökyüzü\'ne dönünce gözlemci etiketi geri gelir', await page.evaluate(() => window.LS19.tracker.obsLabel.style.display !== 'none'));
  await page.evaluate(() => window.LS19.setWorkspace('lab'));
  await page.click('#labBack');
  check('geri: Laboratuvar merkezi; Çarpma riski ağaçta deney olarak duruyor (kısayol yok)', await page.evaluate(() => !document.querySelector('#lab-home').hidden && !!document.querySelector('#lab-home [data-exp=carpma]') && !document.querySelector('[data-go]')));
  check('konsol hatası yok (Çarpma riski)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
if (bolum(9)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&ast=0&tab=carpma');
  check('eski ?tab=carpma bağlantısı Laboratuvar › Çarpma riski\'ni açar', await page.evaluate(() => window.LS19.view === 'lab' && document.body.dataset.exp === 'carpma' && !document.querySelector('#lab-carpma').hidden));
  check('konsol hatası yok (eski Çarpma bağlantısı)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ================================================================= cihazda başarım okuması (?olcum=1)
if (bolum(10)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&ast=0&olcum=1');
  const ok = await page.waitForFunction(() => { const e = document.querySelector('#perfHud'); return e && /üçgen \d/.test(e.textContent) && /oran \d/.test(e.textContent); }, null, { timeout: 60000 }).then(() => true, () => false);
  const t = await page.evaluate(() => (document.querySelector('#perfHud') || {}).textContent || '');
  check('?olcum=1: başarım kutusu dolar (kare aralıkları, üçgen, oran, doku katmanı); parametresiz açılışta yüklenmez', ok && /kare \d/.test(t) && /doku (KTX2|WebP)/.test(t), t.replace(/\n/g, ' | ').slice(0, 200));
  check('konsol hatası yok (başarım okuması)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ================================================================= Ay görevi bağlantısı: başka bir tarayıcıda açılınca aynı görev (iniş yeri, roket, araç, güdüm)
if (bolum(11)) {
  const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 800 } }, '?sats=0&ast=0&mode=lab&exp=ay&date=2026-10-13&profile=APOLLO&yer=A15&roket=SATURN_V&arac=one&gudum=zem');
  const okL = await page.waitForFunction(() => window.LS19.ui.design && window.LS19.ui.design.MOONSITE === 'A15' && window.LS19.world.moonSite.id === 'A15' && document.querySelector('#loading').style.display === 'none', null, { timeout: 400000 }).then(() => true, () => false);
  const st = await page.evaluate(() => ({ site: window.LS19.ui.design.MOONSITE, rocket: window.LS19.ui.design.STAGES[0].rocket, nSt: window.LS19.ui.design.STAGES.length, sel: document.querySelector('#cfgMoonSite').value,
    veh: document.querySelector('#tab-arac [data-vehicle="one"]').classList.contains('on'), land: document.querySelector('#tab-arac [data-landing="zem"]').classList.contains('on'), q: Object.fromEntries(new URLSearchParams(window.__adres())) }));
  check('bağlantı açılışta uygulanır: Apollo 15, Saturn V, tek kademe, ZEM/ZEV; adres aynı anahtarları geri yazar', okL && st.site === 'A15' && st.rocket === 'SATURN_V' && st.sel === 'A15' && st.veh && st.land
    && st.q.yer === 'A15' && st.q.roket === 'SATURN_V' && st.q.arac === 'one' && st.q.gudum === 'zem' && st.q.profile === 'APOLLO' && st.q.date === '2026-10-13', JSON.stringify(st));
  await page.click('#labBack'); await page.click('#lab-home [data-exp=saptirma]');
  const q2 = await page.evaluate(() => Object.fromEntries(new URLSearchParams(window.__adres())));
  await page.click('#labBack'); await page.click('#lab-home [data-exp=ay]');
  const q3 = await page.evaluate(() => Object.fromEntries(new URLSearchParams(window.__adres())));
  check('saptırmaya geçince Ay görevi anahtarları adresten silinir, Ay görevine dönünce geri yazılır', q2.exp === 'saptirma' && !q2.arac && !q2.yer && !q2.date && q3.exp === 'ay' && q3.yer === 'A15' && q3.arac === 'one', JSON.stringify({ q2, q3 }));
  check('konsol hatası yok (Ay görevi bağlantısı)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ================================================================= telefon
if (bolum(12)) {
  const { ctx, page, errors } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, '?sats=0&mode=lab');
  check('telefon: Laboratuvar paneli kendiliğinden açılır, üst çubuk 390 px\'e sığar (yatay taşma yok)', await page.evaluate(() => { const m = document.querySelector('#modebar').getBoundingClientRect(); return document.querySelector('#labPanel').classList.contains('open') && m.left >= 0 && m.right <= innerWidth + 0.5 && document.documentElement.scrollWidth <= innerWidth; }));
  await shot(page, 'm1-merkez');
  check('telefon: merkezde gökyüzü katmanları kurulmamış', await page.evaluate(() => !window.LS19.asts && !window.LS19.sats));
  await page.evaluate(() => window.LS19.labui.show('ay')); await page.waitForFunction(() => window.LS19.mode === 'mission');
  check('telefon: görev motorunda da Laboratuvar paneli tam genişlik (tablet daraltması telefona sızmaz)', await page.evaluate(() => document.body.dataset.engine === 'mission' && document.querySelector('#labPanel').getBoundingClientRect().width >= innerWidth - 20));
  await page.evaluate(() => window.LS19.labui.show('home'));
  await page.click('#lab-home [data-exp=saptirma]');
  await page.waitForFunction(() => window.LS19.asts && window.LS19.asts.n > 0, null, { timeout: 120000 });
  await page.click('#dfQuick [data-des="99942"]'); await waitCas(page);
  await shot(page, 'm2-gecis');
  await page.click('#dfNext2'); await shot(page, 'm3-itki');
  await page.click('#dfRun'); await page.waitForFunction(() => !document.querySelector('#dfResult').hidden, null, { timeout: 280000 });
  await page.waitForTimeout(800); await shot(page, 'm4-sonuc');
  check('telefon: hiçbir adım gövdesi paneli yatay taşırmaz', await page.evaluate(() => { const p = document.querySelector('#labPanel .labpage:not([hidden])'); return p.scrollWidth <= p.clientWidth + 1; }));
  await page.click('#df3d'); await page.waitForTimeout(1500);
  check('telefon: "3B\'de göster" paneli kapatır (3B görünüm açık kalsın)', await page.evaluate(() => !document.querySelector('#labPanel').classList.contains('open') && !!window.LS19.deflect.paths));
  await shot(page, 'm5-3b');
  await page.click('#btnSkyPanel'); await page.click('#labBack'); await page.click('#lab-home [data-exp=ay]');
  check('telefon: Laboratuvar › Ay görevi görev motorunu açar, adım çubuğu panele sığar', await page.evaluate(() => window.LS19.mode === 'mission' && document.querySelector('#labPanel').classList.contains('open') && (() => { const t = document.querySelector('#lab-ay > .tabs'); return t.scrollWidth <= t.clientWidth + 1 && document.querySelector('#labPanel').scrollWidth <= document.querySelector('#labPanel').clientWidth + 1; })()));
  check('telefon: adım adları kesilmez (Görev, Araç, Uçuş, Sonuç tam okunur; adım çubuğu panelin içinde)', await page.evaluate(() => { const bar = document.querySelector('#lab-ay > .tabs').getBoundingClientRect();
    return [...document.querySelectorAll('#lab-ay > .tabs .tab')].every((t) => { const st = t.querySelector('.st'), r = t.getBoundingClientRect(); return st.scrollWidth <= st.clientWidth + 1 && r.left >= bar.left - 0.5 && r.right <= bar.right + 0.5; }); }));
  await page.click('#btnPanel');
  await page.click('#btnPanel'); await page.click('#labBack'); await page.click('#lab-home [data-exp=lagrange]');
  check('telefon: Lagrange noktaları paneli açık, çizim ve adımlar yatay taşmaz', await page.evaluate(() => { const p = document.querySelector('#labPanel .labpage:not([hidden])'); return p.id === 'lab-lagrange' && document.querySelector('#labPanel').classList.contains('open') && p.scrollWidth <= p.clientWidth + 1 && document.querySelector('#lgMap').clientWidth > 300; }));
  await shot(page, 'm7-lagrange');
  {
    const cdp = await page.context().newCDPSession(page);
    await page.evaluate(() => document.querySelector('#lab-lagrange [data-lgsys=ozel]').click());            // özel sistem: kütle oranı kaydırıcısı görünür
    const v0 = await page.evaluate(() => { const e = document.querySelector('#lgMu'); e.scrollIntoView({ block: 'end' }); return e.value; });          // yarım sayfada yapışkan çizimin altında kalmasın await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const b = document.querySelector('#lgMu').getBoundingClientRect(); return [b.left, b.width, b.top + b.height / 2]; });
    const ev = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: r[2] }] });
    await ev('touchStart', r[0] + r[1] * 0.2); for (let i = 1; i <= 10; i++) { await ev('touchMove', r[0] + r[1] * (0.2 + 0.06 * i)); await page.waitForTimeout(16); } await ev('touchEnd'); await page.waitForTimeout(200);
    check('telefon: kaydırıcı parmakla sürüklenir (sayfa büyütme kuralı kaydırıcıyı kilitlemez)', await page.evaluate((v) => document.querySelector('#lgMu').value !== v, v0));
    await cdp.detach();
    await page.evaluate(() => { document.querySelector('#lab-lagrange [data-lgsys=em]').click(); document.querySelector('#lab-lagrange [data-lggo="3"]').click(); });
    await page.focus('#lgDays');
    check('telefon: paneldeki yazı alanına girilince panel tam yüksekliğe çıkar (klavye yarım sayfayı daraltmasın)', await page.waitForFunction(() => document.querySelector('#labPanel').getBoundingClientRect().height > innerHeight * 0.75, null, { timeout: 5000 }).then(() => true, () => false));
    await page.evaluate(() => document.activeElement.blur());
    check('telefon: yazı alanından çıkınca panel önceki yüksekliğine döner (tam ekranda kalmaz)', await page.waitForFunction(() => { const h = document.querySelector('#labPanel').getBoundingClientRect().height; return h > 0 && h < innerHeight * 0.6; }, null, { timeout: 5000 }).then(() => true, () => false));
  }
  await page.click('#labBack'); await page.click('#lab-home [data-exp=ay]'); await page.click('#btnPanel');
  check('telefon: görev çubuğundaki panel düğmesi Laboratuvar panelini kapatır (3B uçuş görünür)', await page.evaluate(() => !document.querySelector('#labPanel').classList.contains('open')) && (await vis(page, '#controls')));
  await shot(page, 'm6-ay-gorevi');
  check('konsol hatası yok (telefon)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
// ================================================================= telefon: Ay görevi bağlantısıyla açılış (panel açık)
if (bolum(13)) {
  const { ctx, page, errors } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, '?sats=0&ast=0&mode=lab&exp=ay');
  check('telefon: Ay görevi bağlantısında panel açık (deney adı ve geri düğmesi görünür), görev çubuğu ve üst çubuk sığar', await page.evaluate(() => { const m = document.querySelector('#modebar').getBoundingClientRect(); return document.querySelector('#labPanel').classList.contains('open') && !document.querySelector('#labBack').hidden && window.LS19.labui.page === 'ay' && m.right <= innerWidth + 0.5 && document.documentElement.scrollWidth <= innerWidth; }) && (await vis(page, '#controls')));
  await shot(page, 'm0-acilis');
  const h0 = await page.evaluate(() => (history.state && history.state.based ? -1 : history.length));          // yeni sekme about:blank kaydıyla başlar
  await page.click('#btnPanel');
  check('telefon: merkez geçmiş kaydı ilk dokunuşta eklenir (etkileşimsiz eklenen kaydı tarayıcı geri düğmesinde atlar)', h0 > 0 && await page.evaluate((n) => history.length === n + 1 && history.state.based && history.state.nav === 'lab/ay', h0), String(h0));
  check('telefon: panel düğmesi açılış panelini kapatır (3B uçuş tam ekran)', await page.evaluate(() => !document.querySelector('#labPanel').classList.contains('open')));
  await page.evaluate(() => { window.LS19.setPlay(true); window.LS19.setPlay(false); });                         // araç kurulur: uçuş göstergesi görünür
  await page.waitForFunction(() => document.querySelector('#hud').getClientRects().length > 0);
  check('telefon: bilgi kartı tek satır (evre, irtifa, hız); dokununca tam kart açılır', await page.evaluate(() => { const h = document.querySelector('#hud'); return h.getBoundingClientRect().height < 50 && !h.classList.contains('open') && getComputedStyle(h.querySelector('.grid2')).display === 'none'; })
    && await (async () => { await page.tap('#hud'); return page.evaluate(() => { const h = document.querySelector('#hud'); const ok = h.classList.contains('open') && h.getBoundingClientRect().height > 150; h.click(); return ok; }); })());
  await page.click('#btnPanel'); await page.waitForTimeout(400);
  check('telefon: panel alttan yarım yükseklikte açılır (3B uçuş üstte görünür), tutamağa dokununca tam ekran', await page.evaluate(() => { const p = document.querySelector('#labPanel').getBoundingClientRect(); return p.height > innerHeight * 0.4 && p.height < innerHeight * 0.6 && p.top > innerHeight * 0.3; })
    && await (async () => { await page.waitForFunction(() => !document.querySelector('#labPanel').getAnimations().length, null, { timeout: 5000 }).catch(() => {});
      const g = await page.evaluate(() => { const r = document.querySelector('#labPanel .sheet-grip').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await page.touchscreen.tap(g[0], g[1]);
      return page.waitForFunction(() => document.querySelector('#labPanel').getBoundingClientRect().height > innerHeight * 0.75, null, { timeout: 5000 }).then(() => true, () => false); })());
  {
    const cdp = await page.context().newCDPSession(page);
    const settle = () => page.waitForFunction(() => !document.querySelector('#labPanel').getAnimations().length, null, { timeout: 5000 }).catch(() => {});          // yükseklik geçişi bitmeden tutamaç yeri oynar
    const drag = async (dy) => { await settle(); const g = await page.evaluate(() => { const r = document.querySelector('#labPanel .sheet-grip').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      const ev = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: g[0], y }] });
      await ev('touchStart', g[1]); for (let i = 1; i <= 10; i++) { await ev('touchMove', g[1] + dy * i / 10); await page.waitForTimeout(16); } await ev('touchEnd'); await page.waitForTimeout(100); await settle(); };
    const st = () => page.evaluate(() => { const p = document.querySelector('#labPanel'); return [p.classList.contains('open'), p.getBoundingClientRect().height / innerHeight]; });
    await drag(550); const down = await st();
    await page.click('#btnPanel'); await page.waitForTimeout(400); await drag(-300); const up = await st();
    check('telefon: tutamaç aşağı sürüklenince panel kapanır, yarımdan yukarı sürüklenince tam ekran olur', !down[0] && up[0] && up[1] > 0.75, JSON.stringify([down, up]));
    await cdp.detach();
  }
  await page.click('#btnPanel');
  await page.click('#controls .flighttm .tm-btn');
  check('telefon: alt çubukta Başlat, hız, kamera, ⋯ ve panel; sinematik gösterim ⋯ menüsünde', await page.evaluate(() => getComputedStyle(document.querySelector('#btnCine')).display === 'none' && document.querySelector('#btnCineMenu').getClientRects().length > 0 && document.querySelector('#controls .flighttm .ico-more').getClientRects().length > 0));
  await page.keyboard.press('Escape');
  {
    const cdp = await ctx.newCDPSession(page), d0 = await page.evaluate(() => window.LS19.world.cam.dist), tp = (a) => a.map(([x, y], i) => ({ x, y, id: i }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp([[170, 450], [220, 450]]) });
    for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp([[170 - k * 12, 450], [220 + k * 12, 450]]) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(300);
    check('telefon: iki parmakla açınca kamera yaklaşır, sayfa büyümez', await page.evaluate((d) => window.LS19.world.cam.dist < d && window.visualViewport.scale === 1, d0));
  }
  await page.click('#btnPanel'); await page.click('#labBack'); await page.click('#lab-home [data-exp=lagrange]'); await page.waitForTimeout(800);
  await page.goBack(); await page.waitForTimeout(800);
  check('telefon: geri hareketi deneyden merkeze döner, siteden çıkmaz', await page.evaluate(() => document.body.dataset.exp === 'home' && /127\.0\.0\.1|localhost/.test(location.host)));
  await page.goBack(); await page.waitForTimeout(800); const ex1 = await page.evaluate(() => document.body.dataset.exp);
  await page.goBack(); await page.waitForTimeout(800);
  check('telefon: açılıştaki deneyden de geri gelinir; ilk açılış kaydının altında merkez var (geri düğmesi siteden çıkmaz)', ex1 === 'ay' && await page.evaluate(() => document.body.dataset.exp === 'home' && /127\.0\.0\.1|localhost/.test(location.host)), ex1);
  await page.click('#lab-home [data-exp=ay]'); await page.waitForTimeout(800);            // önceki geri denetimleri merkezde bıraktı: kalkış Ay görevinden
  await page.evaluate(() => document.querySelector('#btnAscent').click());
  await page.waitForFunction(() => !document.querySelector('#ascBar').hidden, null, { timeout: 60000 }); await page.waitForTimeout(1500);
  await page.evaluate(() => { const f = document.querySelector('#atFlash'); f.textContent = 'TLI kademesi · Kennedy Uzay Merkezi LC-39B (28.6271°K, 80.6041°B)'; f.classList.add('on'); }); await page.waitForTimeout(500);
  check('telefon: kalkış telemetri bandı ve olay alt yazısı ekrana sığar (sayaç kesilmez)', await page.evaluate(() => { const t = document.querySelector('#ascTele'), out = [...t.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return e.getClientRects().length && (b.right > innerWidth + 0.5 || b.left < -0.5); });
    return t.scrollWidth <= t.clientWidth + 1 && !out.length && document.querySelector('#atT').getBoundingClientRect().right <= t.getBoundingClientRect().right; }));
  await shot(page, 'm8-kalkis');
  await page.goBack(); await page.waitForTimeout(1200);
  check('telefon: kalkışı izlerken geri, kalkışı kapatıp Ay görevine döner (siteden çıkmaz)', await page.evaluate(() => !window.LS19.ascent.active && !document.body.classList.contains('launch-cine') && document.body.dataset.exp === 'ay' && /127\.0\.0\.1|localhost/.test(location.host) && !(history.state && history.state.layer)));
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await page.keyboard.press('c'); await page.waitForFunction(() => window.LS19.cinema.on, null, { timeout: 30000 }); await page.waitForTimeout(800);
  check('telefon: sinematik gösterimde klavye kısayolu satırı gizli (dokunmatik)', await page.evaluate(() => { const h = document.querySelector('.cine-hint'); return !h || getComputedStyle(h).display === 'none'; }));
  await page.goBack(); await page.waitForTimeout(1200);
  check('telefon: sinematik gösterimde geri, gösterimi kapatır (siteden çıkmaz)', await page.evaluate(() => !window.LS19.cinema.on && document.body.dataset.exp === 'ay' && /127\.0\.0\.1|localhost/.test(location.host)));
  check('konsol hatası yok (telefon açılış)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
const bad = res.filter((x) => !x).length;
console.log(bad ? `\n${bad} HATA` : `\nTüm denetimler geçti (ekran görüntüleri: ${outDir})`);
process.exit(bad ? 1 : 0);
