// Laboratuvar arayüzü sınaması (Node): (1) labtext.js saf yardımcıları (biçim, itki zamanı, sonuç yargısı), (2) arayüz sözleşmesi:
// JS'nin başvurduğu her kimlik index.html'de var, iki çalışma alanı (Canlı Gökyüzü · Laboratuvar), deney kaydı ↔ ağaç ↔ sayfa tutarlı,
// Ay görevi Laboratuvar'ın içinde (görev motoru), Saptırma Canlı Gökyüzü'nden taşındı (gökyüzü motoru); görünüm → motor eşlemesi ve eski adresler (saf işlevler).
// Tarayıcı akışı (adımlar, boş durum, 3B, telefon): tools/lab_deneme.mjs
import { uiSrc, skySrc } from './scenesrc.js';
import { deflectuiSrc } from './labsrc.js';
import fs from 'fs';
import * as L from '../js/labtext.js';
import { LAB_PAGES, EXPERIMENTS, LAB_HOME, engineFor, resolveView } from '../js/labui.js';
import { appSrc } from './appsrc.js';

let ok = true;
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); ok = ok && !!c; };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = read('index.html'), css = read('css/style.css'), cine = read('css/cinema.css'), app = appSrc() + '\n' + read('js/canvasinput.js') + '\n' + read('js/windowscan.js') + '\n' + read('js/profilecompare.js'), uij = uiSrc(), dui = deflectuiSrc(), lui = read('js/labui.js'), aui = read('js/astui.js'), iui = read('js/impactui.js'), icons = read('js/icons.js');

// ---------------------------------------------------------------- 1. saf yardımcılar
console.log('labtext.js');
const et = L.etFromISO('2029-04-13'), start = L.etFromISO('2026-10-11');
check(L.etToISO(et, false) === '2029-04-13' && L.etToISO(et) === '2029-04-13 00:00', 'tarih ↔ TDB gidiş-dönüş');
check(L.dateLong(et) === '13 Nisan 2029', 'uzun tarih: ' + L.dateLong(et));
check(L.kmText(38012.4) === '38.012 km' && L.kmText(2.3e6) === '2,30 milyon km' && L.kmText(0.5) === '0,5 km', 'km biçimi');
check(L.caDist(38012).main === '38.012 km' && /Ay uzaklığının 0,099 katı/.test(L.caDist(38012).sub) && /AB/.test(L.caDist(5e6).sub), 'yakın geçiş mesafesi: ana değer + Ay uzaklığı karşılaştırması');
check(L.sizeText(0.34) === '340 m' && L.sizeText(0.0015) === '1,5 m' && L.sizeText(5.8) === '5,8 km' && L.sizeText(0) === '', 'boyut: metre/kilometre');
const ch = L.leadChoices(et, start), d = L.defaultLead(ch);
check(ch.map((c) => c.ok).join() === 'false,false,true,true,true' && d && d.id === '2y', 'Apophis 2029 (tarama 2026-10-11): 5 ve 10 yıl önce geçersiz, varsayılan 2 yıl');
check(L.defaultLead(L.leadChoices(L.etFromISO('2060-01-01'), start)).id === '5y', 'uzak geçişte varsayılan 5 yıl (10 yıl değil)');
check(L.defaultLead(L.leadChoices(L.etFromISO('2026-11-01'), start)) === null, 'geçişe 3 aydan az varsa çip yok (tarih Gelişmiş\'ten)');
check(L.leadText(730.5) === '2 yıl' && L.leadText(365.25) === '1 yıl' && L.leadText(91.3) === '3 ay' && L.leadText(20) === '20 gün', 'süre metni');
const r = { dXi: 3000, dZeta: 4000, b0: { bE: 12000, rp: 38012, impact: false, vinf: 5.8 }, after: { rp: 40000, impact: false }, dvReqMps: 0.002, M: 2.7e10, FreqN: 3.5 };
let v = L.verdictOf(r, { hypo: true });
check(v.kind === 'bad' && Math.abs(v.ratio - 5000 / 12000) < 1e-12 && /yetmez/.test(v.title) && /%42/.test(v.detail), 'çarpacak olsaydı: kayma < bE → "yetmez", %42 sağlandı');
v = L.verdictOf({ ...r, dXi: 9000, dZeta: 9000 }, { hypo: true });
check(v.kind === 'good' && /kurtulur/.test(v.title) && v.ratio > 1, 'çarpacak olsaydı: kayma ≥ bE → "Dünya kurtulur"');
check(L.verdictOf(r, { hypo: false }).kind === 'info', 'gerçek yörünge, ıskalıyor → bilgi');
check(L.verdictOf({ ...r, b0: { ...r.b0, impact: true } }, { hypo: false }).kind === 'good', 'nominal çarpma, saptırılmış ıskalama → "Çarpma önlendi"');
check(L.verdictOf({ ...r, after: { rp: 3000, impact: true } }, { hypo: false }).kind === 'bad', 'ıskalarken saptırma çarpmaya yol açarsa → kötü');
check(L.verdictOf({ ...r, after: null }, { hypo: false }).kind === 'info', 'saptırılmış geçiş bulunamazsa çökmez');
v = L.verdictOf({ ...r, after: null }, { hypo: false });
check(/^Nominal geçişin 40 günü içinde Dünya'ya 0,2 AB'den yakın geçiş kalmadı\. Doğrusal tahmine göre/.test(v.detail) && !/kaydı/.test(v.detail), 'saptırılmış geçiş yoksa hüküm bunu söyler, kaymanın tahmin olduğunu yazar');
check(/geçiş kalmadı/.test(L.verdictOf({ ...r, after: null, b0: { ...r.b0, impact: true } }, { hypo: false }).detail), 'çarpma önlendi, geçiş kalmadı: gerekçe boş değil');
check(/≈ 2\.500 kg/.test(L.needText(r, { method: 'kinetic', beta: 3.6, U: 6.1, m: 580 })) && /3,50 N × 365 gün/.test(L.needText(r, { method: 'thrust', days: 365 })), '"ne kadar gerekir": kinetik kg, sürekli N × gün');
check(L.pushSummary({ method: 'kinetic', m: 580, U: 6.1 }, '2 yıl önce') === 'Kinetik · 580 kg × 6,1 km/s · 2 yıl önce', 'itki özeti');
check(L.QUICK_TARGETS.length >= 4 && L.QUICK_TARGETS.every((q) => q.des && q.name && q.why), 'hızlı hedefler');
check(/DART/.test(L.dartNote()) && /2,99 mm\/s/.test(L.dartNote()), 'DART doğrulama notu');

// ---------------------------------------------------------------- 2. arayüz sözleşmesi
console.log('arayüz sözleşmesi');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]), idSet = new Set(ids);
check(ids.length === idSet.size, `index.html'de yinelenen kimlik yok (${ids.length})`);
const refs = (src) => [...new Set([...src.matchAll(/'#([A-Za-z][A-Za-z0-9_-]*)(?=[' .\[:>,])/g)].map((m) => m[1]))].filter((id) => !/^[0-9a-f]{6}$/i.test(id));          // altı hanelik onaltılık: tuval rengi, kimlik değil
for (const [name, src] of [['deflectui.js', dui], ['labui.js', lui], ['astui.js', aui]]) {
  const miss = refs(src).filter((id) => !idSet.has(id));
  check(miss.length === 0, `${name}: başvurulan tüm kimlikler index.html'de var (${refs(src).length})${miss.length ? ' — eksik: ' + miss.join(', ') : ''}`);
}
const ws = [...html.matchAll(/data-workspace="(\w+)"/g)].map((m) => m[1]);
check(ws.join() === 'sky,lab', 'üst çubukta iki çalışma alanı: ' + ws.join(' · '));
check(/<body data-mode="lab" data-engine="mission" data-exp="home">/.test(html) && /data-workspace="lab" class="on" aria-selected="true"/.test(html)
  && /<div id="lab-home" class="labpage">/.test(html) && /<div id="lab-ay" class="labpage labtabs" hidden>/.test(html) && /id="labBack"[^>]*hidden/.test(html) && /<h2 id="labTitle">Laboratuvar<\/h2>/.test(html),
  'varsayılan açılış Laboratuvar deney merkezi (Ay görevi dışında deneyler de var; görev motoru arkada hazırlanır); HTML ilk durumu JS ile aynı');
check(/<aside id="labPanel"[^>]*data-for="lab"/.test(html) && /id="skyControls"[^>]*data-for="sky lab@sky"/.test(html), 'Laboratuvar paneli her deneyde; zaman/kamera çubuğu Canlı Gökyüzü\'nde ve Laboratuvar gökyüzü motorundayken');
check(['hud', 'manual', 'controls'].every((id) => new RegExp(`id="${id}"[^>]*data-for="lab@mission"`).test(html)), 'uçuş göstergesi, elle kumanda ve görev çubuğu Laboratuvar\'da görev motoru çalışırken');
check(!/data-for="mission"|data-for="[^"]*\bmission\b(?!")/.test(html.replace(/lab@mission/g, '')) && !html.includes('id="panel"'), 'eski "mission" alanı ve ayrı görev paneli (#panel) kaldırıldı');
const lab = html.slice(html.indexOf('id="labPanel"'), html.indexOf('id="skyControls"'));
check(['gorev', 'kontrol', 'dv', 'grafik', 'yorunge', 'efemeris'].every((t) => lab.includes(`id="tab-${t}"`) && lab.includes(`data-tab="${t}"`)) && /id="lab-ay" class="labpage labtabs"/.test(lab), 'Ay görevi sekmeleri (6) Laboratuvar panelinde, #lab-ay sayfasında');
const ruleOk = (eng) => new RegExp(`body\\[data-mode="lab"\\]\\[data-engine="${eng}"\\] \\[data-for\\]:not\\(\\[data-for~="lab"\\]\\):not\\(\\[data-for~="lab@${eng}"\\]\\)`).test(css);
check(/body\[data-mode="sky"\] \[data-for\]:not\(\[data-for~="sky"\]\)/.test(css) && ruleOk('mission') && ruleOk('sky'), 'CSS: data-for gizleme kuralı görünüm + motor (lab@mission, lab@sky)');
check(!/#panel\b/.test(css) && !/#panel\b/.test(cine) && /#skyPanel, #labPanel \{ position: absolute/.test(css) && /#skyPanel\.open, #labPanel\.open/.test(css), 'CSS: #panel kuralları Laboratuvar paneline taşındı; aynı yerleşim ve telefon düzeni');
check(/\.labpage\.labtabs \{[^}]*overflow: hidden[^}]*flex-direction: column/.test(css), 'sekmeli deney sayfası: sekme çubuğu sabit, sayfalar kendi içinde kayar');
const skyview = skySrc();
check(/for \(const k of \[[^\]]*'stagetag'[^\]]*\]\) if \(this\.labels\[k\]\) this\.labels\[k\]\.style\.display = 'none'/.test(read('js/scene.js')) && /if \(on\) \{ this\.gorevGizle\(\);/.test(skyview), 'Canlı Gökyüzü\'ne geçince görev etiketleri gizlenir (Laboratuvar\'ın kademe etiketi dahil)');
const skyTabs = [...html.slice(html.indexOf('id="skyPanel"'), html.indexOf('id="labPanel"')).matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]);
check(skyTabs.join() === 'takip,uydular,asteroit,firlatma' && !html.includes('id="tab-saptirma"') && !html.includes('id="tab-carpma"'), 'Saptırma ve Çarpma Canlı Gökyüzü\'nden çıktı (Laboratuvar\'da); sekmeler (fırlatma takvimi dahil): ' + skyTabs.join(', '));
const exps = [...html.matchAll(/class="exp"[^>]*data-exp="(\w+)"/g)].map((m) => m[1]), gos = [...html.matchAll(/data-go="(\w+)"/g)].map((m) => m[1]);
check(exps.every((e) => LAB_PAGES[e] && idSet.has('lab-' + e)), 'ağaçtaki her deney için sayfa (#lab-…) ve başlık var: ' + exps.join());
check(Object.keys(EXPERIMENTS).every((e) => exps.includes(e) && idSet.has('lab-' + e)) && exps.join() === 'ay,saptirma,carpma,lagrange', 'deney kaydındaki her deney ağaçta ve sayfası var (Ay görevi, Asteroit saptırma, Çarpma riski, Lagrange noktaları)');
check(Object.values(EXPERIMENTS).every((x) => x.title && (x.engine === 'mission' || x.engine === 'sky') && typeof x.phoneOpen === 'boolean') && EXPERIMENTS.ay.engine === 'mission' && EXPERIMENTS.saptirma.engine === 'sky' && EXPERIMENTS.lagrange.engine === 'sky' && EXPERIMENTS.carpma.engine === 'sky' && EXPERIMENTS.carpma.phoneOpen, 'deney kaydı: başlık, motor, telefon davranışı (Ay görevi → görev motoru, saptırma, çarpma ve Lagrange → gökyüzü)');
check(!gos.length && !/openImpact|openMission|data-go=/.test(lui + html + app), 'kısayol dalı kalmadı: Çarpma riski de Laboratuvar\'da açılan bir deney (Canlı Gökyüzü\'ne atmaz)');
check(engineFor('sky', null, 'mission') === 'sky' && engineFor('lab', 'ay', 'sky') === 'mission' && engineFor('lab', 'saptirma', 'mission') === 'sky' && engineFor('lab', LAB_HOME, 'mission') === 'mission' && engineFor('lab', LAB_HOME, 'sky') === 'sky' && engineFor('lab', 'yok', 'sky') === 'sky', 'görünüm → motor: deney motoru seçer, ana sayfa motoru değiştirmez');
check(/const uyduGorunur = \(\) => S\.VIEW !== 'lab' \|\| labui\.page === 'carpma';/.test(app) && /const labExp = S\.VIEW === 'lab' \? labui\.page : null, showSats = uyduGorunur\(\);/.test(app) && /if \(showSats && S\.sats\.moonEnabled\) loadMoonSats\(t\);/.test(app) && /S\.sats\.update\(t, eye, world\.camera, canvas, showSats && !full, showSats && !full\)/.test(app) && /S\.tracker\.update\(t, eye, world\.camera, canvas, !labExp, full\)/.test(app) && !/sats\.enabled = /.test(app),
  'Laboratuvar\'ın gökyüzü deneylerinde takip/gözlemci etiketleri yok, uydu bulutu yalnız Çarpma riski\'nde; "Canlı göster" ayarına dokunulmaz');
check(/if \(narrowScreen\(\) && S\.VIEW === 'lab'\) \$\('#labPanel'\)\.classList\.add\('open'\);/.test(app), 'telefon: ilk açılışta Laboratuvar deney paneli açık');
// paylaşılabilir bağlantı ve deneme geçmişi
{
  const st = { des: '99942', start: '2026-11-13', years: 50, caDay: '2029-04-13', method: 'kinetic', m: 560, U: 6.1, beta: 3.6, F: 0.1, days: 300, applyDay: '2027-04-13', dir: 'best', hypo: true, D: 0.34, rho: 2600 };
  const o = L.linkFromState(st), back = L.stateFromLink(new URLSearchParams(new URLSearchParams(o).toString()));
  check(['des', 'start', 'years', 'caDay', 'method', 'm', 'U', 'beta', 'applyDay', 'dir', 'hypo', 'D', 'rho'].every((k) => back[k] === st[k]) && back.F == null && back.days == null, 'bağlantı gidiş-dönüş (kinetik: F ve süre yazılmaz)');
  const th = L.stateFromLink(new URLSearchParams(L.linkFromState({ ...st, method: 'thrust', hypo: false, D: 0 })));
  check(th.method === 'thrust' && th.F === 0.1 && th.days === 300 && th.m == null && th.hypo === false && th.D == null, 'sürekli itki bağlantısı; kütle düzenlenmemişse D/rho yok');
  const bad = L.stateFromLink({ hedef: ' 2024 YR4 ', yil: '999', yon: 'constructor', m: '-3', gecis: '2029-4-13', senaryo: 'x', yontem: 'zzz' });
  check(bad.des === '2024 YR4' && bad.years === 120 && bad.dir === null && bad.m === null && bad.caDay === null && bad.hypo === null && bad.method === 'kinetic', 'bozuk bağlantı alanları atılır ya da sınırlanır');
  check(L.stateFromLink({}) === null && L.LINK_KEYS.every((k) => /^[a-zA-Z]+$/.test(k)), 'hedefsiz bağlantı yok sayılır');
  const rr = { ...r, ca: { et, dist: 38011.5 }, leadDays: 730.5, dvMps: 0.0123 }, h = L.historyRow(rr, { method: 'kinetic', m: 560, U: 6.1, hypo: true }, { name: 'Apophis, "test"', des: '99942' }, 'hedef=99942');
  const csv = L.historyCsv([h]).split('\n');
  check(h.kind === 'bad' && h.shiftKm === 5000 && csv.length === 3 && csv[0].startsWith('tarih,hedef') && csv[1].includes('"Apophis, ""test"""') && csv[1].includes(',12.30,') && csv[1].includes(',5000.0,12000.0,carpacak_olsaydi,'), 'geçmiş satırı ve CSV (tırnaklama, nokta ondalık)', csv[1]);
}
check(/LINK_KEYS/.test(app) && /exp !== 'saptirma'/.test(app), 'app.js: saptırma parametreleri yalnız o deneyde adreste kalır');
// belirsizlik metni (uncert.js Monte Carlo → düz dil)
{
  const mcH = { pImpact0: 1, pImpact: 0.04, shiftQ: [9000, 14000, 21000] };
  const uH = L.uncertText(mcH, { hypo: true, sM: 0.4, sBeta: 0.25, sDv: Math.hypot(0.4, 0.25), method: 'kinetic', SB: null, dvReqMps: 0.002, M: 2.7e10, p: { beta: 3.6, U: 6.1 } });
  check(uH.kind === 'good' && uH.title === 'Belirsizlikle: %96,0 olasılıkla ıskalar' && /kütle \(1σ %49\) ve β \(1σ %28\)/.test(uH.detail[0]) && /%95 güvenle/.test(uH.detail[2]) && /kg'lık çarpıcı/.test(uH.detail[2]), 'çarpacak olsaydı: olasılık, kaynaklar ve %95 güven için gereken çarpıcı');
  // kütle elle: Δv·M/(β·U) = 0,01·6,1e10/(3·6.000) = 33.889 kg (belirsizlik 0)
  const kg = L.uncertText(mcH, { hypo: true, sM: 0, sBeta: 0, sDv: 0, method: 'kinetic', SB: null, dvReqMps: 0.01, M: 6.1e10, p: { beta: 3, U: 6 } }).detail[2];
  check(/Δv ≈ 10(,0)? mm\/s: ≈ 34\.000 kg'lık çarpıcı/.test(kg), 'gereken çarpıcı kütlesi elle hesapla aynı (33,9 t, iki basamağa yuvarlı): ' + kg);
  const uR = L.uncertText({ pImpact0: 0.0005, pImpact: 0, shiftQ: [10, 20, 30] }, { hypo: false, sM: 0.3, sBeta: 0.25, sDv: 0.3, method: 'thrust', SB: [[400, 0], [0, 4]], dvReqMps: 1, M: 1, p: {} });
  check(uR.kind === 'good' && uR.title === 'Çarpma olasılığı: itkisiz %0,050 → itkili %0' && /yörünge belirsizliği \(1σ\) ≈ 20,0 km/.test(uR.detail[0]) && !/β/.test(uR.detail[1]), 'gerçek yörünge: itkisiz → itkili çarpma olasılığı, yörünge elipsi; sürekli itkide β yok');
  const kucuk = L.uncertText({ pImpact0: 1.7e-5, pImpact: 3.2e-7, shiftQ: [10, 20, 30] }, { hypo: false, sM: 0.3, sBeta: 0.25, sDv: 0.3, method: 'thrust', SB: [[4, 4], [4, 4]], dvReqMps: 1, M: 1, p: {} });
  check(kucuk.title === 'Çarpma olasılığı: itkisiz %0,0017 → itkili %0,000032' && /≈ 2,8 km/.test(kucuk.detail[0]), 'küçük olasılık %0 diye yazılmaz; yörünge belirsizliği elipsin büyük ekseni: ' + kucuk.title);
  check(/kovaryansı yok/.test(L.uncertText({ pImpact0: 0, pImpact: 0, shiftQ: [1, 2, 3] }, { hypo: false, sM: 0.3, sBeta: 0.25, sDv: 0.3, method: 'kinetic', SB: null, p: {} }).detail[0]) && L.uncertText({ pImpact0: 0, pImpact: 0, shiftQ: [1, 2, 3] }, { hypo: false, sM: 0.3, sBeta: 0.25, sDv: 0.3, method: 'kinetic', SB: null, p: {} }).title === 'Çarpma olasılığı bilinmiyor', 'kovaryans yoksa bunu söyler; %0 demez');
}
// önleme görevi: bağlantıda çarpma yönü ve özet satırları
{
  const st = { des: '99942', start: '2026-11-13', years: 50, caDay: '2029-04-13', method: 'kinetic', m: 3600, U: 12.6, beta: 3.6, applyDay: '2028-09-15', dir: 'vec', dirVec: [0.6, -0.8, 0], hypo: false };
  const o = L.linkFromState(st), back = L.stateFromLink(new URLSearchParams(new URLSearchParams(o).toString()));
  check(o.yv === '0.600000,-0.800000,0.000000' && back.dir === 'vec' && back.dirVec.every((x, k) => Math.abs(x - st.dirVec[k]) < 1e-9), 'bağlantı: önleme yönü (yv) gidiş-dönüş');
  check(L.stateFromLink({ hedef: '1', yon: 'vec' }).dir === null && L.stateFromLink({ hedef: '1', yon: 'vec', yv: '0,0,0' }).dir === null && L.stateFromLink({ hedef: '1', yon: 'vec', yv: '2,0,0' }).dirVec[0] === 1, 'yönsüz ya da sıfır vektörlü "vec" bağlantısı reddedilir; vektör birimlenir');
  const rows = L.interceptRows({ etL: L.etFromISO('2028-06-27'), etA: L.etFromISO('2028-09-15'), tofDays: 80, C3: 17.7, vinf: 4.21, m: 3629, U: 12.64, dvMps: 0.004129, shift: 149.5 }, 13773, 'Falcon Heavy');
  check(rows.length === 7 && rows[0][1] === '27 Haziran 2028 · Falcon Heavy' && /80 gün → çarpma 15 Eylül 2028/.test(rows[1][1]) && /\(%1\)$/.test(rows[6][1]) && /4,13 mm\/s/.test(rows[5][1]), 'önleme görevi özeti: tarih, roket, C3, kütle, hız, Δv, kayma oranı');
}
// çekim traktörü ve parçalanma
{
  const st = { des: '99942', start: '2026-11-13', years: 50, caDay: '2029-04-13', method: 'tractor', gm: 20000, gk: 2, days: 730, applyDay: '2027-01-01', dir: 'along', hypo: true };
  const o = L.linkFromState(st), back = L.stateFromLink(new URLSearchParams(new URLSearchParams(o).toString()));
  check(o.yontem === 'cek' && o.m === '20000' && o.k === '2' && back.method === 'tractor' && back.gm === 20000 && back.gk === 2 && back.days === 730 && back.m === null, 'bağlantı: çekim traktörü (araç kütlesi, uzaklık, süre)');
  check(L.stateFromLink({ hedef: '1', yontem: 'cek', k: '0.5' }).gk === null, 'yüzeyin altına (k < 1) inen traktör bağlantısı reddedilir');
  check(/Çekim traktörü · 20\.000 kg × 730 gün/.test(L.pushSummary({ method: 'tractor', gm: 20000, days: 730 }, '2 yıl önce')), 'itki özeti: çekim traktörü');
  const r = { dvReqMps: 0.002, b0: { bE: 13773 }, M: 4e10, FreqN: 1.2 }, nt = L.needText(r, { method: 'tractor', gk: 2, R: 170, days: 730 });
  const mReq = 1.2 * 340 * 340 / (6.6743e-11 * 4e10);
  check(nt.includes(L.kgSayi(mReq, 2)) && /2,0 yarıçap uzaklıkta 730 gün/.test(nt), '"ne kadar gerekir": traktör için gereken araç kütlesi m = F·d²/(G·M) = ' + L.kgSayi(mReq, 2) + ' kg');
  const dart = L.disruptionOf(579.4, 6.1449, 4.3e9, 0.151, 2400), big = L.disruptionOf(2.6e5, 6.1, 2.7e10, 0.34, 2600), huge = L.disruptionOf(2e6, 10, 2.7e10, 0.34, 2600);
  check(dart.kind === 'ok' && dart.ratio < 0.01 && big.kind === 'warn' && huge.kind === 'bad' && /parçalanır/.test(huge.text), 'parçalanma: DART eşiğin %1\'inden az, 260 t uyarı, 2.000 t parçalanır');
  check(Math.abs(L.disruptionOf(1, 1, 1, 1, 2000).Q - 5e5) < 1e-6, 'Q = ½·m·U²/M');
}
const own = (t) => (['gorev', 'kontrol', 'dv', 'grafik', 'yorunge', 'efemeris'].includes(t) ? 'mission' : ['takip', 'uydular', 'asteroit'].includes(t) ? 'sky' : null);
const rv = (o) => JSON.stringify(resolveView({ tabOwner: own, ...o }));
check(rv({ exp: 'saptirma' }) === JSON.stringify({ view: 'lab', exp: 'saptirma' }) && rv({ exp: 'yok' }) === 'null' && /export const acilisYeri = \(q\) => resolveView\(\{ mode: q\.get\('mode'\), exp: q\.get\('exp'\), tab: q\.get\('tab'\), /.test(app) && /function adresinYeri\(q\) \{[\s\S]*?r = acilisYeri\(q\);\s*if \(r\) setWorkspace\(r\.view, false, r\.exp\)/.test(app), '?exp=… tek başına o deneyi açar; tanınmayan ad yok sayılır');
check(rv({ mode: 'mission' }) === '{"view":"lab","exp":"ay"}' && rv({ mode: 'sky' }) === '{"view":"sky","exp":null}' && rv({ mode: 'lab' }) === '{"view":"lab","exp":"home"}' && rv({ mode: 'lab', exp: 'saptirma' }) === '{"view":"lab","exp":"saptirma"}' && rv({ mode: 'lab', exp: 'xyz' }) === '{"view":"lab","exp":"home"}', 'adresler: ?mode=mission (eski) → Ay görevi; ?mode=lab[&exp=…]; bilinmeyen deney → ana sayfa');
for (const k of ['constructor', 'toString', '__proto__'])
  check(rv({ mode: 'lab', exp: k }) === '{"view":"lab","exp":"home"}' && rv({ exp: k }) === 'null' && engineFor('lab', k, 'mission') === 'mission', `?exp=${k}: nesnenin kalıtılan adı deney sayılmaz`);
check(rv({ tab: 'kontrol' }) === '{"view":"lab","exp":"ay","tab":"kontrol"}' && rv({ tab: 'carpma', mode: 'sky' }) === '{"view":"lab","exp":"carpma"}' && rv({ tab: 'saptirma' }) === '{"view":"lab","exp":"saptirma"}' && rv({}) === 'null', 'eski ?tab= bağlantıları kendi alanını açar; değer yoksa varsayılan açılış');
const steps = html.slice(html.indexOf('id="dfSteps"'), html.indexOf('</ol>', html.indexOf('id="dfSteps"')));
check((steps.match(/class="step[ "]/g) || []).length === 4 && (steps.match(/class="sh"/g) || []).length === 4 && (steps.match(/class="sn"/g) || []).length === 4 && (steps.match(/class="ss"/g) || []).length === 4, 'Saptırma: 4 adım (başlık, numara, özet, gövde)');
check(/data-step="1"[^>]*>\s*<button class="sh"[^>]*aria-expanded="true"/.test(steps) && (steps.match(/aria-expanded="false"[^>]*disabled/g) || []).length === 3, 'yalnız 1. adım açık, 2–4 başlangıçta kilitli ve erişilebilir (aria-expanded, disabled)');
check(/name="dfMethod"/.test(steps) && /name="dfScn"/.test(steps) && /<details class="adv">/.test(steps), 'yöntem ve senaryo seçimi görünür, ayrıntılar "Gelişmiş" altında katlı');
check(/role="radiogroup"/.test(steps) && /aria-live="polite"/.test(steps), 'erişilebilirlik: radyo grupları ve canlı durum bölgeleri');
check(!/\bnew Worker\b|deflectwork/.test(aui) && /new Worker\(new URL\('\.\/deflectwork\.js'/.test(dui), 'hesap iş parçacığı deflectui.js\'de; astui.js yalnız katalog ve bilgi kartı');
check(/world\.vehicle\.visible = S\.MODE !== 'sky' && /.test(app) && /labui\.page !== LAB_HOME && S\.MODE !== 'sky'\) world\.vehicle\.visible = true/.test(app) && (app.match(/world\.vehicle\.visible =/g) || []).length === 3 && /onStart: \(\) => \{ if \(world\.vehicle && S\.MODE !== 'sky'\)/.test(app)
  && /W\.vehicle\.visible = !W\.skyMode;/.test(fs.readFileSync(new URL('../js/brifkabuk.js', import.meta.url), 'utf8')), 'gökyüzü motorunda Ay görevi aracı hiç görünür yapılmaz: Laboratuvar’dan Canlı Gökyüzü’ne dönünce kamera aracın içine düşüyordu');
// deney merkezi = Canlı Gökyüzü'nün Dünya'sı (gerçek saat, aynı kamera ve bulut günü); uydu/asteroit verisi inmez, kullanıcının gökyüzü kamerası çıkışta geri gelir
check(/m = merkezde\(\) && merkezGokte\(\) \? 'sky' : engineFor/.test(app) && /if \(!merkezde\(\)\) initSky\(\);/.test(app) && /if \(m === 'sky' && !skyInit && !merkezde\(\)\) \{ initSky\(\);/.test(app)
  && /world\.cam = \{ mode: 'EARTH', \.\.\.SKY_CAM\.EARTH/.test(app) && /if \(S\.MODE === 'sky'\) world\.cam = gokCam; else camStore\.sky = gokCam;/.test(app) && /const gok = S\.MODE === 'sky' \|\| merkezde\(\);/.test(app),
  'deney merkezi Canlı Gökyüzü\'nün Dünya\'sını gösterir; canlı veri katmanları orada kurulmaz');
check(/if \(S\.MODE === 'mission' && merkezde\(\) && merkezGokte\(\)\) \{ syncWorkspace\(false\); return; \}[^\n]*\n\s*if \(revealAt/.test(app) && /performance\.now\(\) - skyEphHata > 60000 && ensureSky/.test(app),
  'açılış: örtü gökyüzü karesinden sonra kalkar; efemeris inmezse görev motoru kalır, dakikada bir denenir');
check(/k === 'm'\) \{ setWorkspace\(S\.VIEW === 'sky' \? 'lab' : 'sky'\)/.test(app) && /resolveView\(/.test(app) && /q\.get\('exp'\)/.test(app) && /engineFor\(S\.VIEW, exp, S\.MODE\)/.test(app), 'app.js: M kısayolu iki alan arasında geçer; adres çözümü ve motor seçimi labui.js\'teki saf işlevlerle');
check(/data-engine|dataset\.engine = MODE/.test(app) && /dataset\.exp = /.test(app) && /\$\('#btnPanel'\)\.onclick = \(\) => \$\('#labPanel'\)/.test(app) && !/\$\('#panel'\)/.test(app), 'app.js: body görünüm/motor/deney özniteliklerini taşır; görev çubuğundaki panel düğmesi Laboratuvar panelini açar');
check(/pg\.parentElement/.test(uij) && /:scope > \.tabs \.tab/.test(uij) && /isMissionTab/.test(uij), 'ui.js: sekmeler kendi gruplarında değişir (Laboratuvar panelinde Ay görevi sekmeleri, saptırma adımlarıyla karışmaz)');
check(/openLab, \{ hypo: true \}|openLab\(i, \{ hypo: true \}\)/.test(iui) && !/astui\.scan/.test(iui), 'Çarpma sekmesi sanal çarpıcıyı "çarpacak olsaydı" senaryosuyla Laboratuvar\'a gönderir');
check(/label: 'Laboratuvarda dene'/.test(app), 'asteroit kartı: "Laboratuvarda dene" eylemi');
const iconNames = new Set([...icons.matchAll(/^\s{2}(\w+): '/gm)].map((m) => m[1]));
const used = [...new Set([...html.matchAll(/data-icon="(\w+)"/g)].map((m) => m[1]))];
check(used.every((u) => iconNames.has(u)), `index.html'deki tüm simgeler tanımlı (${used.length}); yeni: flask, shield`);
check(/prefers-reduced-motion/.test(css) && /@starting-style \{ \.step\.open \.sb \{ opacity: 0; transform: translateY\(-4px\)/.test(css) && /\.step\.open \.sb \{ transition-property: opacity; \}/.test(css),
  'adım geçişi: transition + @starting-style (kesintisiz); azaltılmış harekette yalnız solma');
// ---------------------------------------------------------------- dil, veri ve görsel denetiminin bulguları (Aralık 2026)
{
  const kir = { method: 'kinetic', hypo: true, m: 21490, U: 15.5, beta: 3.6, D: 0.06, rho: 2600 }, rk = { ...r, dXi: 4e6, dZeta: 0, M: 2.94e8 };
  const vk = L.verdictOf(rk, kir), vg = L.verdictOf(rk, { ...kir, hypo: false }), vs = L.verdictOf(rk, { ...kir, method: 'thrust' });
  check(vk.kind === 'bad' && /parçalanır/.test(vk.title) && vk.parcalanir > 10 && vg.kind === 'bad' && vs.kind === 'good', 'çarpma asteroidi parçalıyorsa kayma ne olursa olsun "Dünya kurtulur" denmez (iki senaryoda da); sürekli itkide denir');
  check(L.uncertText({ pImpact0: 1, pImpact: 0, shiftQ: [1, 2, 3] }, { hypo: true, parcalanir: true }).kind === 'bad', 'parçalanan asteroit için ıskalama olasılığı verilmez');
  check(/parçalar/.test(L.needText({ ...rk, dvReqMps: 5 }, kir)) && !/parçalar/.test(L.needText({ ...rk, dvReqMps: 1e-4 }, kir)), 'gereken kütle de parçalıyorsa söylenir');
  check(/çok uzak/.test(L.needText({ ...r, ca: { dist: 5.8e6 } }, { method: 'thrust', days: 365 })) && !/çok uzak/.test(L.needText({ ...r, ca: { dist: 38011 } }, { method: 'thrust', days: 365 })), 'çok uzak geçişte B-düzlemi sayılarının yaklaşık olduğu yazılır');
  check(L.sig(53506768318, 2) === '54.000.000.000' && L.kgSayi(53506768318) === '5,4×10¹⁰' && L.kgSayi(9.96e10) === '1,0×10¹¹' && L.sci(-2.9e-14) === '-2,90×10⁻¹⁴' && L.sig(41969, 3) === '42.000' && L.sig(5e-11, 2) === '5,0×10⁻¹¹' && L.sig(0.0123, 2) === '0,012', 'sayılar anlamlı basamağa yuvarlanır; çok küçük olasılık 0,000000000 olmaz');
  const u = (pi) => L.uncertText({ pImpact0: 1, pImpact: pi, shiftQ: [1, 2, 3] }, { hypo: true, sM: 0.4, sBeta: 0.2, sDv: 0.45, method: 'thrust', dvReqMps: 1, M: 1, p: {} }).title;
  check(/%99,9'un üstünde/.test(u(7.6e-10)) && /%0,1'in altında/.test(u(1 - 1e-9)) && /%96,0/.test(u(0.04)), 'varsayımlı senaryoda olasılık binde birden ince yazılmaz');
  const N = Array.from({ length: 14 }, (_, k) => ({ et: k * 1e8, dist: 1e6, impact: k === 13 })), ls = L.laterRows({ N, D: [] });
  check(ls.length === 12 && ls[11].n.impact && ls[10].et === 10e8 && L.laterRows({ N, D: [] }, Infinity).length === 14, 'sonraki geçişler tablosu kısaltılınca çarpma satırı düşmez');
  const AU = 149597870.7, jp = { dist: 38000 / AU, dist_min: 37990 / AU, dist_max: 38010 / AU }, gn = { dist: 5e5 / AU, dist_min: 4e5 / AU, dist_max: 6e5 / AU };
  check(/uyumlu/.test(L.jplText(38011, jp)) && L.jplText(39000, jp) === 'JPL: 38.000 km' && /uyumlu .*3σ ±100\.000 km/.test(L.jplText(4.7e5, gn)) && /4\/9/.test(L.jplText(1, null, 4)) && L.jplText(1, null, 0) === '' && L.jplText(1, null, 255) === '', 'JPL uyumu uzaklıkla ölçülür; geniş belirsizlik yazılır');
  const kutu = [[0, 0, 300, 15]], al = Array.from({ length: 6 }, () => L.etiketYeri(kutu, 150, 150, 120, 300, 300, true)), bl = kutu.slice(1);
  check(al.every(Boolean) && bl.every((q, i) => bl.every((p, j) => i === j || q[0] >= p[2] || q[2] <= p[0] || q[1] >= p[3] || q[3] <= p[1])) && L.etiketYeri([[0, 0, 300, 300]], 150, 150, 50, 300, 300) === null, 'aynı noktanın altı etiketi birbirine binmez; yer yoksa isteğe bağlı etiket yazılmaz');
  const h = { method: 'kinetic', link: 'hedef=99942&yontem=kin&m=3543&U=12.8&beta=3.6', how: 'eski' };
  check(L.howText(h) === '3.543 kg × 12,8 km/s' && L.howText({ method: 'thrust', link: 'hedef=1&yontem=sur&F=1&gun=365' }) === '1,0 N × 365 gün' && L.howText({ method: 'kinetic', link: '', how: 'eski' }) === 'eski', 'geçmişteki itki bağlantıdaki sayılardan yazılır (saklanan biçimli metinden değil)');
  check(/gerçek yörüngeyi/.test(L.not3b({ b0: { rp: 278321 }, ca: { dist: 278321 }, after: { dist: 4.7e6 } }, true)) && /dışında/.test(L.not3b({ b0: { rp: 1 }, ca: { dist: 278321 }, after: { dist: 4.7e6 } }, false)) && L.not3b({ b0: { rp: 1 }, ca: { dist: 4e4 }, after: { dist: 4.1e4 } }, false) === '', '3B görünümün notu');
  const I = await import('../js/i18n.js'); I.useDictionary((await import('../js/i18n/en.js')).default);
  const ps = [L.pushSummary({ method: 'kinetic', m: 3542, U: 12.8 }, L.onceText(L.leadText(1))), L.pushSummary({ method: 'tractor', gm: 2e4, days: 365 }, L.onceText('2 yıl')), L.pushSummary({ method: 'thrust', F: 1, days: 365 }, L.onceText('5 yıl'))].join(' | ');
  I.useDictionary(null);
  check(/^Kinetic .* 1 day before \| Gravity tractor .* 2 years before \| Continuous .* 5 years before$/.test(ps), 'İngilizcede 3. adımın başlığı bütünüyle çevrilir: ' + ps);
}

console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
