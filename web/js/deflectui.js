// Saptırma laboratuvarı (Laboratuvar › Asteroit saptırma): 1 Hedef → 2 Yakın geçiş → 3 İtki → 4 Sonuç.
// Hesap deflectwork.js iş parçacığında (DeflectEngine); bu dosya yalnız arayüz, grafikler ve 3B yollar. Metin/karar mantığı: labtext.js (Node'da sınanır).
import * as THREE from 'three';
import * as E from './engine.js';
import { AU, R_E, massOf, ngFromSbdb, tractorForce } from './deflect.js';
import { CLASS_TR } from './asteroids.js';
import { fmt } from './format.js';
import { $, mk, listeKur, aramaKutusu } from './uiutil.js';
import { DfIsci } from './dfisci.js';
import { tamAdres, adresYaz } from './adres.js';
import { sig, kmText, distText, caDist, sizeText, dateLong, etToISO, etFromISO, RHO, QUICK_TARGETS, leadChoices, defaultLead, leadText, verdictOf, needText,
  targetSummary, caSummary, pushSummary, DIRS, dartNote, ngText, LINK_KEYS, linkFromState, stateFromLink, historyRow, historyCsv, uncertText, interceptRows, disruptionOf, laterRows, passText, kgSayi, onceText, kmEksen, howText, jplText, not3b, etiketYeri } from './labtext.js';
import { circlesInView } from './keyhole.js';
import { workerOpts, isEn, t as tr } from './i18n.js';
import { covFromSbdb, massSigma, diamSigma, dvSigma, carpmaOlasiligi, ellipse, BETA_SIG } from './uncert.js';
import { ROCKET_IDS, rocketOf, tliCapacity } from './rockets.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => window.matchMedia && matchMedia('(max-width: 760px)').matches;
const STEP_LOCK = ['Önce bir hedef seç', 'Önce bir yakın geçiş seç', 'Önce itkiyi hesapla'];
const TARAMA = { yok: 'Hedef bilgileri alınıyor…', suruyor: 'Taranıyor…', bitti: 'Yakın geçiş bulunamadı', hata: 'Tarama yapılamadı' };       // 2. adımın özeti (geçiş seçili değilken)
const HIST_KEY = 'ls19.dfHist', HIST_MAX = 30;
const howCell = (h) => { const td = mk('td', null, howText(h)); if (h.hypo) td.append(' · ', mk('span', 'k', 'çarpacak olsaydı')); return td; };
const loadHist = () => { try { const a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); return Array.isArray(a) ? a.filter((h) => h && h.link && Number.isFinite(h.caEt)) : []; } catch (e) { return []; } };
const saveHist = (a) => { try { localStorage.setItem(HIST_KEY, JSON.stringify(a)); } catch (e) { /* özel pencere ya da kota: geçmiş yalnız bu oturumda kalır */ } };

export class DeflectUI {
  constructor({ world, asts, getT, setCam, ui }) {
    Object.assign(this, { world, asts, getT, setCam, ui });
    this.target = null; this.cas = []; this.caSel = -1; this.pickSeq = 0; this.isci = new DfIsci(() => new Worker(new URL('./deflectwork.js', import.meta.url), workerOpts()));
    this.result = null; this.lastP = null; this.resLink = ''; this.girdiNo = 0;          // sonuç, onu veren ayarlar ve bağlantısı hep birlikte değişir
    this.scanSt = 'yok'; this.scanIn = null;                                // 'yok' | 'suruyor' | 'bitti' | 'hata'; scanIn: taranan başlangıç ve yıl (alanlar sonradan değişebilir)
    this.scanId = 0; this.scanEt0 = 0; this.leads = []; this.leadId = null; this.leadsFor = ''; this.massEdited = false; this.stale = false; this.paths = null;
    this.hook = null;                                                       // brifing (brifsaptirma.js): hesap olayları (target, scan, intercepts, deflect, error, progress)
    this.steps = [...document.querySelectorAll('#dfSteps .step')];
    // paylaşılan bağlantı (?mode=lab&exp=saptirma&hedef=…): katalog hazır olunca hedef seçilir, tarama bitince geçiş ve itki kurulup hesaplanır
    const q = tamAdres().searchParams;
    this.link = q.get('exp') === 'saptirma' || q.get('tab') === 'saptirma' ? stateFromLink(q) : null; this.linkRun = null;
    this.hist = loadHist();
    this.bind();
    this.renderHist();
    $('#dfDart').textContent = dartNote();
    this.buildQuick(); this.renderLeads(); this.refresh(); this.setStep(1);
    // 3B yollar (Dünya merkezli)
    const line = (c, op) => { const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(260 * 3), 3)),
      new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: op, toneMapped: false })); l.frustumCulled = false; l.visible = false; world.scene.add(l); return l; };
    this.pathN = line(0xd8dde6, 0.8); this.pathD = line(0xff8a3d, 0.95);
    this.lblN = mk('div', 'lbl lbl-df', 'nominal'); this.lblD = mk('div', 'lbl lbl-df2', 'saptırılmış');
    for (const l of [this.lblN, this.lblD]) { l.style.display = 'none'; $('#labels').appendChild(l); }
  }

  get busy() { return this.isci.kind === 'scan' || this.isci.kind === 'deflect'; }     // panelin ana hesabı sürüyor
  get mode() { return this.isci.kind; }
  get scanned() { return this.scanSt === 'bitti'; }
  emit(type, d) { if (this.hook) this.hook(type, d); }

  // ---------------------------------------------------------------- brifingin kullandığı arayüz (panel aynı durumu gösterir: brifing kapanınca deney panelde sürer)
  selectCa(k) { if (this.caSel === k || !this.cas[k]) return; this.gecisDegisti(k); this.renderCas(); this.refresh(); }
  setMethod(m) { const r = document.querySelector(`input[name=dfMethod][value=${m}]`); if (r && !r.checked) { r.checked = true; this.syncMethod(); this.inputsChanged(); } }
  pickLead(id) { const c = this.leads.find((q) => q.id === id && q.ok); if (!c) return; this.leadId = c.id; $('#dfApply').value = etToISO(c.et, false); this.renderLeads(); this.inputsChanged(); }
  parcalanma(m, U) { return disruptionOf(m, U, this.mass(), parseFloat($('#dfD').value), parseFloat($('#dfRho').value)); }      // ratio ≥ 1: çarpma bu asteroidi parçalar
  // seçili yakın geçişin çevresinde nominal yol (olay 'path' → { ca, path }); brifingin yakın geçiş sahnesi
  requestPath() {
    if (!this.target || this.caSel < 0 || this.busy) return false;
    this.isci.iste('path', { p: { ca: this.caSel } }, { bitti: (d) => this.emit('path', d), hata: (m) => this.emit('error', m) });
    return true;
  }
  // önleme penceresi tüm roketler için (tek örgü; panelin çizimi seçili roketle): olay 'intercepts' → r.bests { roket: en iyi çözüm }
  intercepts(rockets, rocket = rockets[0]) {
    if (!this.pencereGirdisi()) return false;
    $('#dfRocket').value = rocket; this.resetIc(); this.prepareStep3();
    return this.pencere(rocket, rockets);
  }

  // ---------------------------------------------------------------- bağlamalar
  bind() {
    this.kutu = aramaKutusu($('#dfSearch'), $('#dfResults'), (q) => this.search(q));
    this.steps.forEach((li, k) => li.querySelector('.sh').addEventListener('click', () => { if (this.enabled(k + 1)) this.setStep(k + 1); }));
    $('#dfScan').addEventListener('click', () => this.scan());
    $('#dfLonger').addEventListener('click', () => { $('#dfYears').value = 120; this.scan(); });
    $('#dfOther').addEventListener('click', () => { this.setStep(1); $('#dfSearch').focus(); });
    $('#dfNext2').addEventListener('click', () => { if (this.caSel < 0) return; this.prepareStep3(); this.setStep(3); });
    document.querySelectorAll('input[name=dfMethod]').forEach((r) => r.addEventListener('change', () => { this.syncMethod(); this.inputsChanged(); }));
    document.querySelectorAll('input[name=dfScn]').forEach((r) => r.addEventListener('change', () => { this.syncScenario(); this.inputsChanged(); }));
    for (const id of ['#dfMass', '#dfU', '#dfBeta', '#dfF', '#dfDays', '#dfGtM', '#dfGtK', '#dfGtDays']) $(id).addEventListener('input', () => this.inputsChanged());
    $('#dfDir').addEventListener('change', () => this.inputsChanged());
    $('#dfApply').addEventListener('input', () => { this.leadId = null; this.renderLeads(); this.inputsChanged(); });
    for (const id of ['#dfD', '#dfRho']) $(id).addEventListener('input', () => { this.massEdited = true; this.renderMass(); this.inputsChanged(); });
    $('#dfRun').addEventListener('click', () => this.compute());
    $('#dfRerun').addEventListener('click', () => this.compute());
    $('#dfAgain').addEventListener('click', () => this.setStep(3));
    $('#df3d').addEventListener('click', () => this.show3d());
    $('#dfLink').addEventListener('click', () => this.copyLink());
    // önleme görevi: roketler (başarımı yayımlanmış olanlar), fırlatma penceresi, en iyi çözümü uygula
    const rs = $('#dfRocket'); for (const id of ROCKET_IDS) if (tliCapacity(id) > 0) { const o = document.createElement('option'); o.value = id; o.textContent = rocketOf(id).name; rs.appendChild(o); }
    rs.value = 'FH';
    for (const ev of ['pointermove', 'pointerdown']) $('#dfPork').addEventListener(ev, (e) => this.porkOku(e));
    $('#dfPork').addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.porkOku(null); });
    $('#dfIcRun').addEventListener('click', () => this.porkchop());
    $('#dfIcUse').addEventListener('click', () => this.useIntercept());
    rs.addEventListener('change', () => { const yon = $('#dfDir').value; this.resetIc(); if ($('#dfDir').value !== yon) this.inputsChanged(); });      // önleme yönü silindiyse sonuç artık bu ayarların değil
    $('#dfHistCsv').addEventListener('click', () => this.downloadCsv());
    $('#dfHistClear').addEventListener('click', () => { this.hist = []; saveHist(this.hist); this.renderHist(); });
    // grafikler görünür olunca (adım açılınca, "ayrıntılar" açılınca, panel yeniden boyutlanınca) çizilir
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (this.result) this.drawCharts(); if (this.pc) this.drawPork(); }); ro.observe($('#dfBplane')); ro.observe($('#dfSweep')); ro.observe($('#dfPork')); }
    this.syncMethod(); this.syncScenario();
  }
  buildQuick() {
    const box = $('#dfQuick'); box.replaceChildren();
    for (const q of QUICK_TARGETS) {
      const b = mk('button', 'chip', q.name); b.type = 'button'; b.dataset.des = q.des; b.title = q.why;
      b.addEventListener('click', () => this.setTargetDes(q.des));
      box.appendChild(b);
    }
    this.onCatalog();
  }
  // katalog yüklendikçe ya da değiştikçe (AstUI çağırır): hızlı seçimleri ve durum satırını güncelle
  onCatalog() {
    const A = this.asts, idx = A.index;
    document.querySelectorAll('#dfQuick .chip').forEach((b) => { const ok = !!(idx && idx.has(b.dataset.des)); b.disabled = !ok; });
    const st = $('#dfCatalog'); st.textContent = A.n > 0 ? '' : (A.info && A.info.status) || 'Katalog yükleniyor…';
    if (this.link && idx && A.n > 0) { const L = this.link; this.link = null; this.applyLink(L); }
    this.emit('catalog');
  }
  // bağlantıdaki ya da geçmişteki bir denemeyi kur: hedefi seç, aynı aralığı tara, aynı geçişi ve itkiyi seçip hesapla
  applyLink(L) {
    const i = this.asts.index && this.asts.index.get(L.des);
    if (i == null) { this.setStep(1); $('#dfCatalog').textContent = `Bağlantıdaki hedef (${L.des}) katalogda bulunamadı.`; return; }
    this.setTarget(i, { link: L });
  }

  // ---------------------------------------------------------------- 1 · hedef
  search(q) {
    const A = this.asts, ul = $('#dfResults'), L = q ? A.search(q) : [];
    if (q && !L.length) { listeKur(ul, [{ li: mk('li', 'dim', A.n ? A.aramaNotu() : (A.info && A.info.status) || 'Katalog yükleniyor…') }]); return; }
    listeKur(ul, L.map((i) => {
      const c = A.C.cls[i], des = A.C.des[i];
      return { li: mk('li', null, `${A.label(i)} · ${(CLASS_TR[c] || c || '').split(' (')[0]}${A.C.pha[i] ? ' · potansiyel tehlikeli' : ''}`), sec: () => { this.kutu.bitti(); this.setTargetDes(des); } };
    }));
  }
  // kalıcı adla (des) seç: liste açıkken katalog yenilenirse sıra numaraları kayar
  setTargetDes(des, opts) { const i = this.asts.index && this.asts.index.get(des); if (i != null) this.setTarget(i, opts); }
  // opts.hypo: senaryoyu önceden seç (Çarpma sekmesinden gelen sanal çarpıcılar "çarpacak olsaydı" ile başlar)
  async setTarget(i, opts = {}) {
    const A = this.asts, my = ++this.pickSeq;
    this.isci.iptal(); A.select(i);
    this.target = { i, name: A.label(i), des: A.C.des[i], Dkm: A.diam(i) };
    this.cas = []; this.scanSt = 'yok'; this.gecisDegisti(-1);
    if (opts.hypo != null) this.setScenario(!!opts.hypo);
    const L = opts.link || null; this.linkRun = L;
    if (L) { if (L.start) $('#dfStart').value = L.start; if (L.years) $('#dfYears').value = L.years; }
    else this.writeUrl(null);
    this.renderTarget(null); this.renderCas(); this.setStep(2); this.refresh();
    $('#dfScanStatus').textContent = 'Hedef bilgileri alınıyor…';
    const t = this.getT(), today = etToISO(t + (E.jdTdb(0) - 2451545) * 86400, false);
    if (!$('#dfStart').value) $('#dfStart').value = today;
    const des = A.C.des[i], det = await A.fetchDetail(i); if (my !== this.pickSeq) return;
    i = A.index.get(des) ?? -1; if (i < 0) { this.taramaHatasi('Hedef katalogda yok'); return; }        // beklerken katalog yeniden kurulmuş olabilir (dizinler kayar)
    this.target.i = i;
    const d = A.details(i, t);
    let el = A.elementsOf(i), src = 'katalog öğeleri (12 hane)', ng = null, cov = null;
    if (det && det.orbit && det.orbit.elements) {
      const e = {}; for (const x of det.orbit.elements) e[x.name] = +x.value;
      if (Number.isFinite(e.a) && Number.isFinite(e.ma)) {
        el = { a: e.a, e: e.e, i: e.i, om: e.om, w: e.w, ma: e.ma, epoch: +det.orbit.epoch }; src = `JPL çözümü ${det.orbit.orbit_id || ''} (tam duyarlık)`;
        ng = ngFromSbdb(det.orbit.model_pars);                            // aynı çözümün kütleçekimsel olmayan parametreleri (öğelerle birlikte kestirilmiştir)
        cov = covFromSbdb(det.orbit, { full: !!ng });                   // yörünge kovaryansı (cov=mat; A1/A2 dahil); yoksa null: yalnız itkinin belirsizliği
      }
    }
    const msrc = { GM: d.GM || 0, GMsig: d.GMsig || 0, D: d.D, Dsig: d.Dsig || 0, Dmeasured: !!d.Dmeas, alb: d.alb, albSig: d.albSig || 0, rhoMeasured: !!d.rhoMeas };
    Object.assign(this.target, { cc: det && det.orbit && det.orbit.condition_code != null ? +det.orbit.condition_code : d.cc, el, src, ng, cov, msrc, ca: (det && det.ca_data) || [], Dkm: d.D, GM: d.GM || (A.C.gm[i] > 0 ? A.C.gm[i] : 0) });
    $('#dfD').value = d.D > 0 ? +d.D.toPrecision(4) : ''; this.massEdited = false; $('#dfRho').value = d.rho || RHO(d.spec);
    if (L && L.D && L.rho) { $('#dfD').value = L.D; $('#dfRho').value = L.rho; this.massEdited = true; }
    this.renderTarget(d); this.renderMass(); this.refresh();
    this.emit('target', d);
    this.scan();
  }
  renderTarget(d) {
    const tg = $('#dfTarget'), T = this.target; tg.replaceChildren(); if (!T) return;
    tg.appendChild(mk('b', null, T.name));
    if (!d) { tg.appendChild(mk('div', 'k', 'Ayrıntılar alınıyor…')); return; }
    tg.appendChild(mk('div', null, [d.cls, d.D > 0 ? 'Ø ' + sizeText(d.D) : '', `H ${fmt(d.H, 1)}`].filter(Boolean).join(' · ')));
    if (d.moid != null) tg.appendChild(mk('div', null, `Dünya yörüngesine en çok ${distText(d.moid * AU)} yaklaşır (MOID)${d.sentry ? ` · Sentry çarpma olasılığı ${sig(d.sentry.ip, 2)}` : ''}`));
    if (d.moid > 0.05) tg.appendChild(mk('div', 'hint', 'Yörüngesi Dünya\'ya 0,05 AB\'den fazla yaklaşmıyor: yakın geçiş bulunamayabilir. Apophis gibi daha yakın bir hedef de deneyebilirsin.'));
    tg.appendChild(mk('div', 'k', 'Başlangıç durumu: ' + T.src));
    if (T.cov) { const n = mk('div', 'k', 'Yörünge kovaryansı: JPL'); n.title = 'Yörüngenin gözlemlerden gelen belirsizliği: sonuçta çarpma olasılığı ve geçiş noktasının belirsizlik elipsi buna dayanır.'; tg.appendChild(n); }
    if (T.ng) { const n = mk('div', 'k', ngText(T.ng)); n.title = 'Isıl ışımanın (Yarkovsky etkisi) yörünge boyunca küçük ama sürekli itkisi: JPL bunu gözlemlerden kestirir. Yüzyıllık taşımalarda yakın geçişi binlerce km kaydırabilir; motor bunu hesaba katar.'; tg.appendChild(n); }
  }
  mass() {
    const D = parseFloat($('#dfD').value), rho = parseFloat($('#dfRho').value);
    return massOf({ D, rho, GM: this.target && this.target.GM && !this.massEdited ? this.target.GM : 0 });
  }
  renderMass() { if (this.target) $('#dfM').textContent = `Kütle ≈ ${kgSayi(this.mass(), 2)} kg${this.target.GM && !this.massEdited ? ' (ölçülmüş GM)' : ''}`; }

  // ---------------------------------------------------------------- 2 · yakın geçiş
  // seçili geçiş değişti (k; -1: yok): ona bağlı her şey — süren hesap, sonuç, fırlatma penceresi, itki seçenekleri — birlikte sıfırlanır
  gecisDegisti(k) {
    this.isci.iptal();
    this.caSel = k; this.result = null; this.lastP = null; this.verdict = null; this.resLink = ''; this.stale = false; this.leadsFor = '';
    this.clearResult(); this.hide3d(); this.resetIc();
  }
  taramaHatasi(m) { this.scanSt = 'hata'; $('#dfScanStatus').textContent = m; this.refresh(); this.emit('error', m); }
  scan() {
    const T = this.target; if (!T || !T.el) return;
    const start = $('#dfStart').value, years = Math.max(1, Math.min(120, Math.round(+$('#dfYears').value) || 50));          // tam yıl: bağlantı da tam yıl taşır
    if (!/^\d{4}-\d\d-\d\d$/.test(start)) { if (this.scanned) $('#dfScanStatus').textContent = 'Başlangıç tarihi geçersiz.'; else this.taramaHatasi('Başlangıç tarihi geçersiz.'); return; }
    this.gecisDegisti(-1); this.cas = []; this.scanId++; this.scanSt = 'suruyor'; this.scanIn = { start, years };
    $('#dfScanStatus').textContent = 'Yakın geçişler taranıyor…';
    this.isci.iste('scan', { el: T.el, ng: T.ng || null, cov: T.cov || null, etStart: etFromISO(start), years, name: T.name }, {
      ilerleme: (m) => { $('#dfScanStatus').textContent = m; this.emit('progress', m); },
      bitti: (d) => this.taramaBitti(d),
      hata: (m) => this.taramaHatasi('Hata: ' + m),
      iptal: () => { this.scanSt = 'yok'; },
    });
    this.renderCas(); this.refresh();
  }
  taramaBitti(d) {
    this.cas = d.cas; this.scanSt = 'bitti'; this.scanEt0 = d.et0; this.scanEt1 = d.et1; this.scanMs = d.ms;
    if (d.cas.length) this.caSel = d.cas.reduce((b, c, k) => (c.dist < d.cas[b].dist ? k : b), 0);
    this.renderCas(); this.refresh();
    if (this.linkRun) this.continueLink();
    this.emit('scan', this.cas);
  }
  renderCas() {
    const ul = $('#dfCas'), st = $('#dfScanStatus'), empty = $('#dfCasEmpty'); ul.replaceChildren();
    const jpl = this.target ? this.target.ca || [] : [];
    const closest = this.cas.length ? this.cas.reduce((b, c, k) => (c.dist < this.cas[b].dist ? k : b), 0) : -1;
    this.cas.forEach((c, k) => {
      const li = mk('li'), b = mk('button', 'cacard'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === this.caSel ? 'true' : 'false');
      const date = etToISO(c.et), [yy, mo, dd] = date.slice(0, 10).split('-'), key = `${yy}-${MON[+mo - 1]}-${dd}`, j = jpl.find((x) => x.cd && x.cd.slice(0, 11) === key), cd = caDist(c.dist);
      const sub = [cd.sub, c.bp ? `v∞ ${fmt(c.bp.vinf, 1)} km/s` : '', jplText(c.dist, j, this.target.cc)].filter(Boolean).join(' · ');
      const head = mk('span', 'cd', dateLong(c.et)); if (k === closest && this.cas.length > 1) head.appendChild(mk('span', 'badge', 'en yakın'));
      b.append(head, mk('span', 'cm', cd.main), mk('span', 'cs', sub));
      b.addEventListener('click', () => this.selectCa(k));
      li.appendChild(b); ul.appendChild(li);
    });
    if (this.scanned) {
      st.textContent = `${dateLong(this.scanEt0)} – ${dateLong(this.scanEt1)} arası: ${this.cas.length === 1 ? '1 yakın geçiş (0,05 AB\'den yakın)' : this.cas.length ? this.cas.length + ' yakın geçiş (0,05 AB\'den yakın)' : 'yakın geçiş yok'} · ${fmt(this.scanMs / 1000, 1)} s`;
    }
    empty.hidden = !(this.scanned && !this.cas.length);
    if (!empty.hidden) {
      const yrs = this.scanIn.years;
      $('#dfEmptyTxt').textContent = yrs < 120 ? 'Bu hedef taranan aralıkta Dünya\'ya yaklaşmıyor. Taramayı uzatabilir ya da başka bir hedef seçebilirsin.' : 'Bu hedef 120 yıl boyunca Dünya\'ya yaklaşmıyor. Başka bir hedef seç.';
      $('#dfLonger').hidden = yrs >= 120;
    }
    $('#dfNext2').disabled = this.caSel < 0;
  }

  // bağlantı: tarama bitti → aynı günün geçişi, itki ayarları, hesap
  continueLink() {
    const L = this.linkRun; this.linkRun = null;
    if (L.caDay) {
      const k = this.cas.findIndex((c) => etToISO(c.et, false) === L.caDay);
      if (k < 0) { $('#dfScanStatus').textContent = `Bağlantıdaki yakın geçiş (${L.caDay}) bu taramada yok: bir geçiş seç.`; return; }
      this.caSel = k; this.renderCas();
    }
    if (this.caSel < 0) return;
    this.prepareStep3();
    const r = document.querySelector(`input[name=dfMethod][value=${['thrust', 'tractor'].includes(L.method) ? L.method : 'kinetic'}]`); if (r) { r.checked = true; this.syncMethod(); }
    if (L.method === 'tractor') { if (L.gm) $('#dfGtM').value = L.gm; if (L.gk) $('#dfGtK').value = L.gk; if (L.days) $('#dfGtDays').value = L.days; }
    for (const [k, id] of [['m', '#dfMass'], ['U', '#dfU'], ['beta', '#dfBeta'], ['F', '#dfF'], ['days', '#dfDays']]) if (L[k] != null && !(L.method === 'tractor' && k === 'days')) $(id).value = L[k];
    if (L.dir === 'vec' && L.dirVec) this.setIcDir(L.dirVec);
    else if (L.dir) $('#dfDir').value = L.dir;
    if (L.hypo != null) this.setScenario(L.hypo);
    if (L.applyDay) { $('#dfApply').value = L.applyDay; this.leadId = (this.leads.find((c) => c.ok && etToISO(c.et, false) === L.applyDay) || {}).id || null; this.renderLeads(); }
    this.inputsChanged(); this.setStep(3);
    if (L.applyDay) this.compute();
  }
  // şu anki ayarların bağlantı durumu (hesaplanmış bir geçiş ve hedef varsa)
  linkState() {
    const T = this.target, ca = this.cas[this.caSel]; if (!T || !ca) return null;
    const q = this.readParams();
    return { des: T.des, start: this.scanIn.start, years: this.scanIn.years, caDay: etToISO(ca.et, false), method: q.method,
      m: q.m, U: q.U, beta: q.beta, F: q.F, days: q.days, gm: q.gm, gk: q.gk, applyDay: $('#dfApply').value, dir: q.dir, dirVec: q.dirVec, hypo: q.hypo,
      ...(this.massEdited ? { D: +$('#dfD').value, rho: +$('#dfRho').value } : {}) };
  }
  // kalınan yer (adres.js): saptırma açıkken son hesaplanan denemenin parametreleri (yeni hedef seçilince silinir)
  writeUrl(o) {
    if (!window.history || !history.replaceState) return;
    const u = tamAdres(); for (const k of LINK_KEYS) u.searchParams.delete(k);
    if (o && document.body.dataset.exp === 'saptirma') for (const [k, v] of Object.entries(o)) u.searchParams.set(k, v);
    if (u.href !== tamAdres().href) adresYaz(u);
  }
  linkUrl(qs) { const u = new URL(location.pathname, location.origin); u.searchParams.set('mode', 'lab'); u.searchParams.set('exp', 'saptirma'); for (const [k, v] of new URLSearchParams(qs)) u.searchParams.set(k, v); return u.href; }
  async copyLink() {
    const msg = $('#dfLinkMsg'); if (!this.result || !this.resLink) return;                // ekrandaki sonucun bağlantısı (geçmiş temizlense de)
    const url = this.linkUrl(this.resLink);
    try { await navigator.clipboard.writeText(url); msg.textContent = 'Bağlantı kopyalandı.'; }
    catch (e) { msg.textContent = ''; window.prompt(tr('Bağlantıyı kopyala:'), url); }
    setTimeout(() => { if (msg.textContent === 'Bağlantı kopyalandı.') msg.textContent = ''; }, 4000);
  }
  // ---------------------------------------------------------------- deneme geçmişi
  remember(st) {
    const o = linkFromState(st), qs = this.resLink = String(new URLSearchParams(o));
    const row = historyRow(this.result, this.lastP, this.target, qs);
    this.hist = [row, ...this.hist.filter((h) => h.link !== qs)].slice(0, HIST_MAX); saveHist(this.hist);
    this.writeUrl(o); this.renderHist();
  }
  renderHist() {
    const box = $('#dfHist'), tb = $('#dfHistTbl tbody'); tb.replaceChildren();
    box.hidden = !this.hist.length; $('#dfHistN').textContent = this.hist.length ? `(${this.hist.length})` : '';
    this.hist.forEach((h, k) => {
      const tr = mk('tr', 'hrow ' + h.kind); tr.tabIndex = 0; tr.title = 'Bu denemeyi yeniden kur';
      tr.append(mk('td', null, `${h.name} · ${dateLong(h.caEt)}`), howCell(h), mk('td', 'num', leadText(h.leadDays)),
        mk('td', 'num', `${kmText(h.shiftKm)} / ${kmText(h.bEKm)}`), mk('td', 'res', h.title));
      const go = () => { const L = stateFromLink(new URLSearchParams(this.hist[k].link)); if (L) this.applyLink(L); };
      tr.addEventListener('click', go); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); go(); } });
      tb.appendChild(tr);
    });
  }
  downloadCsv() {
    if (!this.hist.length) return;
    const rows = this.hist.map((h) => ({ ...h, link: this.linkUrl(h.link) }));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', historyCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    a.download = isEn ? 'ls19_deflection_runs.csv' : 'ls19_saptirma_denemeleri.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------------------------------------------------------------- önleme görevi (fırlatma penceresi)
  // çözüm yalnız hesaplandığı roket ve geçiş için geçerlidir: biri değişince süren hesap bırakılır, sonuç ve önleme yönü silinir
  resetIc() {
    if (this.isci.kind === 'porkchop') this.isci.iptal();
    this.pc = this.pcG = null; $('#dfIcOut').hidden = true; $('#dfIcMsg').textContent = '';
    if ($('#dfDir').value === 'vec') $('#dfDir').value = 'along';
    this.icDir = null; $('#dfDir').querySelector('option[value=vec]').disabled = true;
  }
  setIcDir(u) { this.icDir = u; const o = $('#dfDir').querySelector('option[value=vec]'); o.disabled = false; $('#dfDir').value = 'vec'; }
  porkchop() {
    if (!this.target || !this.cas[this.caSel] || this.busy) return;
    if (!this.pencereGirdisi()) { $('#dfIcMsg').textContent = 'Gelişmiş bölümünde kütle ve β geçerli olmalı.'; return; }
    this.pencere($('#dfRocket').value);
  }
  pencereGirdisi() {
    if (!this.target || !this.cas[this.caSel] || this.busy) return null;
    const M = this.mass(), beta = +$('#dfBeta').value; return M > 0 && beta >= 1 ? { M, beta } : null;
  }
  // penceredeki kaymalar hesaplandığı kütle ve β içindir: biri değişince yazıyla söylenir, eski değere dönülünce uyarı kalkar
  pencereMesaji(m = this.icMsg) {
    this.icMsg = m; const g = this.pcG, eski = g && (g.M !== this.mass() || g.beta !== +$('#dfBeta').value);
    $('#dfIcMsg').textContent = eski ? 'Asteroidin kütlesi ya da β değişti: bu pencere eski değerlerle, yeniden hesapla.' : m;
  }
  // fırlatma penceresini iste; rockets verilirse (brifing) her roketin en iyi çözümü de döner
  pencere(rocket, rockets = null) {
    const dugme = (kapali, metin = '') => { $('#dfIcRun').disabled = kapali; $('#dfIcMsg').textContent = metin; };
    this.isci.iptal(); dugme(true, 'Hesaplanıyor…'); const girdi = this.pencereGirdisi();
    this.isci.iste('porkchop', { p: { ca: this.caSel, rocket, ...(rockets ? { rockets } : {}), ...girdi } }, {
      ilerleme: (m) => { $('#dfIcMsg').textContent = m; this.emit('progress', m); },
      bitti: (d) => { dugme(false); this.pcG = girdi; this.renderPork(d.r, rocket); this.emit('intercepts', d.r); },
      hata: (m) => { dugme(false, 'Hata: ' + m); this.emit('error', m); },
      iptal: () => { dugme(false); this.emit('iptal', 'intercepts'); },
    });
    return true;
  }
  renderPork(r, rocket) {
    this.pc = r; const b = r.best;
    $('#dfIcOut').hidden = false;
    if (!b) { this.pencereMesaji('Bu roketle bu geçişten önce ulaşılabilen bir önleme yörüngesi bulunamadı.'); $('#dfIcBest').replaceChildren(); $('#dfIcUse').disabled = true; this.drawPork(); return; }
    this.pencereMesaji(tr(`${fmt(r.nL * r.nT, 0)} yörünge denendi. En büyük kayma ${kmText(b.shift)}: yakalama yarıçapının %${fmt(100 * b.shift / r.bE, b.shift < 0.1 * r.bE ? 1 : 0)}.`) + (this.parcalanma(b.m, b.U).ratio >= 1 ? ' ' + tr('Ama bu çarpıcı asteroidi parçalar: kaymalar geçersiz.') : '')); $('#dfIcUse').disabled = false;
    const tb = mk('table', 'tbl');
    for (const [k, v] of interceptRows(b, r.bE, rocketOf(rocket).name)) { const tr = mk('tr'); tr.append(mk('td', null, k), mk('td', 'num', v)); tb.appendChild(tr); }
    $('#dfIcBest').replaceChildren(tb);
    this.drawPork();
  }
  drawPork() {
    const r = this.pc; if (!r) return;
    const P0 = this.prep($('#dfPork')); if (!P0) return;
    const { g, w, h } = P0, L = 40, R = 6, T = 24, B = 50, cw = (w - L - R) / r.nL, ch = (h - T - B) / r.nT, DAY = 86400;
    this.porkG = { L, R, T, B, w, h };
    g.fillStyle = '#0d1118'; g.fillRect(L, T, w - L - R, h - T - B);
    // renk: kayma, örgünün kendi aralığında (en büyüğün 1/1000'i → en büyük) logaritmik; mor → turuncu → sarı (en koyusu da boş zeminden 3:1 ayrılır). Yakalama yarıçapını aşan bölge (kurtarır) beyaz çizgiyle çevrili
    let mx = 0; for (const v of r.shift) if (v > mx) mx = v;
    const lo = Math.log10(mx / 1000), stops = [[0, [112, 88, 190]], [0.55, [230, 90, 60]], [1, [255, 236, 150]]];
    const renk = (t) => { let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++; const [t0, c0] = stops[k], [t1, c1] = stops[k + 1], f = (t - t0) / (t1 - t0); return `rgb(${c0.map((x, i) => Math.round(x + (c1[i] - x) * f)).join(',')})`; };
    const col = (v) => renk(Math.max(0, Math.min(1, (Math.log10(v) - lo) / 3)));
    for (let i = 0; i < r.nL; i++) for (let j = 0; j < r.nT; j++) { const v = r.shift[i * r.nT + j]; if (Number.isFinite(v)) { g.fillStyle = col(v); g.fillRect(L + i * cw, h - B - (j + 1) * ch, Math.ceil(cw), Math.ceil(ch)); } }
    // kurtaran bölgenin sınırı (hücreler 1 pikselden ince olabilir): dışı beyaz, içi koyu çizgi; açık sarı hücrelerin yanında da seçilir
    const ic = (a, b) => a >= 0 && a < r.nL && b >= 0 && b < r.nT && r.shift[a * r.nT + b] >= r.bE;
    if (mx >= r.bE) for (const [renkS, d] of [['#0d1118', 0], ['#ffffff', 1]]) {
      g.fillStyle = renkS;
      for (let i = 0; i < r.nL; i++) for (let j = 0; j < r.nT; j++) {
        if (!ic(i, j)) continue; const x = L + i * cw, y = h - B - (j + 1) * ch, X = Math.ceil(cw), Y = Math.ceil(ch);
        if (!ic(i - 1, j)) g.fillRect(x - d, y, 1, Y); if (!ic(i + 1, j)) g.fillRect(x + cw - 1 + d, y, 1, Y);
        if (!ic(i, j + 1)) g.fillRect(x, y - d, X, 1); if (!ic(i, j - 1)) g.fillRect(x, y + ch - 1 + d, X, 1);
      }
    }
    g.strokeStyle = '#3a4150'; g.strokeRect(L, T, w - L - R, h - T - B);
    g.fillStyle = '#9aa3b2'; g.fillText('uçuş süresi (gün) ↑ · fırlatma günü →', 6, 12);
    for (let j = 0; j < r.nT; j += Math.max(1, Math.round(r.nT / 5))) g.fillText(fmt((r.j0 + j) * r.h / DAY, 0), 4, h - B - j * ch - 2);
    const kisa = r.nL * r.h / DAY < 150; let sonX = -Infinity;                      // kısa pencerede ay adı yinelenirdi: gün de yazılır
    for (let i = 0; i < r.nL; i += Math.max(1, Math.round(r.nL / (kisa ? 3 : 4)))) { const s = etToISO(r.L0 + i * r.h, false).slice(0, kisa ? 10 : 7), b = g.measureText(s).width, x = Math.min(L + i * cw, w - b - 2); if (x > sonX + 5) { g.fillText(s, x, h - B + 13); sonX = x + b; } }
    if (r.best) { const b = r.best; g.strokeStyle = '#5ee7ff'; g.lineWidth = 2; g.beginPath(); g.arc(L + (b.i + 0.5) * cw, h - B - (b.j + 0.5) * ch, 6, 0, 7); g.stroke(); g.lineWidth = 1; }
    if (!(mx > 0)) return;
    // renk ölçeği: 10'un kuvvetleri ve (aralıktaysa) yakalama yarıçapı bE
    const by = h - 30, bw = w - L - R, bx = (v) => L + (Math.log10(v) - lo) / 3 * bw;
    for (let k = 0; k < 60; k++) { g.fillStyle = renk((k + 0.5) / 60); g.fillRect(L + k * bw / 60, by, Math.ceil(bw / 60), 7); }
    g.fillStyle = '#9aa3b2'; g.fillText('kayma', 4, by + 7);
    const dolu = [];
    if (r.bE >= 10 ** lo && r.bE <= mx) { const x = bx(r.bE); g.fillStyle = '#ffffff'; g.fillRect(x - 1, by - 2, 2, 11); const tw = g.measureText('bE').width, q = Math.min(Math.max(x - tw / 2, L), w - tw - 2); g.fillText('bE', q, h - 7); dolu.push([q - 6, q + tw + 6]); }
    g.fillStyle = '#9aa3b2';
    for (let e = Math.ceil(lo); 10 ** e <= mx; e++) {
      const x = bx(10 ** e), tx = kmEksen(10 ** e), tw = g.measureText(tx).width, q = Math.min(Math.max(x - tw / 2, L), w - tw - 2); g.fillRect(x, by + 7, 1, 3);
      if (!dolu.some((d) => q < d[1] && q + tw > d[0])) { g.fillText(tx, q, h - 7); dolu.push([q - 6, q + tw + 6]); }
    }
  }
  // fırlatma penceresinde işaretçinin altındaki hücrenin değeri (fare ya da dokunma); e null: ipucu
  porkOku(e) {
    const r = this.pc, G = this.porkG, el = $('#dfPorkVal'), ipucu = 'Bir noktanın değerini okumak için grafiğin üstüne gel ya da dokun.';
    if (!e || !r || !G) { el.textContent = ipucu; return; }
    const q = $('#dfPork').getBoundingClientRect(), i = Math.floor((e.clientX - q.left - G.L) / (G.w - G.L - G.R) * r.nL), j = Math.floor((G.h - G.B - (e.clientY - q.top)) / (G.h - G.T - G.B) * r.nT);
    if (!(i >= 0 && i < r.nL && j >= 0 && j < r.nT)) { el.textContent = ipucu; return; }
    const v = r.shift[i * r.nT + j];
    el.textContent = tr('Fırlatma günü {0}, uçuş {1} gün: {2}', dateLong(r.L0 + i * r.h), fmt((r.j0 + j) * r.h / 86400, 0), Number.isFinite(v) ? tr('kayma {0}', kmText(v)) : tr('çözüm yok'));
  }
  // en iyi çözümü itkiye uygula (brifing: seçilen roketin en iyisi; b ve roket verilir)
  useIntercept(b = this.pc && this.pc.best, rocket = null) {
    if (!b) return;
    if (rocket) $('#dfRocket').value = rocket;
    const r = document.querySelector('input[name=dfMethod][value=kinetic]'); if (r) { r.checked = true; this.syncMethod(); }
    $('#dfMass').value = Math.floor(b.m); $('#dfU').value = +b.U.toFixed(2);
    $('#dfApply').value = etToISO(b.etA, false); this.leadId = null; this.renderLeads();
    this.setIcDir(b.uDir); this.inputsChanged();
    this.pencereMesaji('Çözüm uygulandı: kütle, çarpma hızı, çarpma günü ve yönü önleme yörüngesinden. Şimdi Hesapla.');
  }

  // ---------------------------------------------------------------- 3 · itki
  method() { const r = document.querySelector('input[name=dfMethod]:checked'); return r ? r.value : 'kinetic'; }
  hypo() { const r = document.querySelector('input[name=dfScn]:checked'); return !!r && r.value === 'hypo'; }
  setScenario(h) { const r = document.querySelector(`input[name=dfScn][value=${h ? 'hypo' : 'real'}]`); if (r) { r.checked = true; this.syncScenario(); } }
  syncMethod() {
    const m = this.method(), k = m === 'kinetic';
    $('#dfKin').hidden = !k; $('#dfThr').hidden = m !== 'thrust'; $('#dfGt').hidden = m !== 'tractor'; $('#dfIc').hidden = !k;
    // önleme yönü (çarpma hızının yönü) yalnız kinetik çarpmada anlamlı: başka yöntemde seçenek kapanır, seçiliyse yörünge boyuna döner
    const vo = $('#dfDir').querySelector('option[value=vec]'); vo.disabled = !k || !this.icDir;
    if (!k && $('#dfDir').value === 'vec') $('#dfDir').value = 'along';
    document.querySelectorAll('input[name=dfMethod]').forEach((r) => r.closest('.mcard').classList.toggle('on', r.checked));
  }
  syncScenario() { document.querySelectorAll('input[name=dfScn]').forEach((r) => r.closest('.mcard').classList.toggle('on', r.checked)); }
  // yakın geçiş seçilince itki zamanı seçeneklerini ve varsayılanı kur (kullanıcı seçimini aynı geçişte korur)
  prepareStep3() {
    const ca = this.cas[this.caSel]; if (!ca) return;
    const key = this.scanId + ':' + this.caSel; if (this.leadsFor === key) return;
    this.leadsFor = key; this.leads = leadChoices(ca.et, this.scanEt0);
    const d = defaultLead(this.leads); this.leadId = d ? d.id : null;
    $('#dfApply').min = etToISO(this.scanEt0, false); $('#dfApply').max = etToISO(ca.et - 86400, false);
    $('#dfApply').value = d ? etToISO(d.et, false) : etToISO(Math.max(this.scanEt0, ca.et - 30 * 86400), false);
    this.renderLeads(); this.inputsChanged();
  }
  renderLeads() {
    const box = $('#dfLeads'); box.replaceChildren();
    for (const c of this.leads) {
      if (!c.ok) continue;
      const b = mk('button', 'chip' + (this.leadId === c.id ? ' on' : ''), onceText(c.label)); b.type = 'button'; b.setAttribute('aria-pressed', this.leadId === c.id ? 'true' : 'false');
      b.addEventListener('click', () => { this.leadId = c.id; $('#dfApply').value = etToISO(c.et, false); this.renderLeads(); this.inputsChanged(); });
      box.appendChild(b);
    }
    if (!box.children.length && this.leads.length) box.appendChild(mk('span', 'k', 'Yakın geçişe çok az kaldı: itki tarihini "Gelişmiş" bölümünden seç.'));
    this.applyReadout();
  }
  applyReadout() {
    const ca = this.cas[this.caSel], el = $('#dfApplyTxt'), v = $('#dfApply').value; el.className = 'k small';
    if (!ca || !/^\d{4}-\d\d-\d\d$/.test(v)) { el.textContent = ''; return; }
    const et = etFromISO(v), days = (ca.et - et) / 86400;
    if (days < 1 / 24) { el.textContent = 'İtki tarihi yakın geçişten önce olmalı.'; el.classList.add('err'); }
    else if (et < this.scanEt0) { el.textContent = `İtki tarihi tarama başlangıcından (${dateLong(this.scanEt0)}) önce olamaz.`; el.classList.add('err'); }
    else el.textContent = `İtki: ${dateLong(et)} · yakın geçişten ${leadText(days)} önce`;
  }
  readParams() {
    const v = $('#dfApply').value, method = this.method();
    const dir = $('#dfDir').value;
    if (method === 'tractor') {                                              // çekim traktörü: kuvvet fizikten (F = G·M·m/d², d = k·R)
      const M = this.mass(), R = parseFloat($('#dfD').value) * 500, gm = +$('#dfGtM').value, gk = +$('#dfGtK').value, days = +$('#dfGtDays').value;
      return { method, M, etApply: /^\d{4}-\d\d-\d\d$/.test(v) ? etFromISO(v) : NaN, dir, hypo: this.hypo(), gm, gk, R, days, F: tractorForce(M, gm, gk * R), m: +$('#dfMass').value, U: +$('#dfU').value, beta: +$('#dfBeta').value };
    }
    return { method, M: this.mass(), etApply: /^\d{4}-\d\d-\d\d$/.test(v) ? etFromISO(v) : NaN, dir, ...(dir === 'vec' && this.icDir ? { dirVec: this.icDir } : {}), hypo: this.hypo(),
      m: +$('#dfMass').value, U: +$('#dfU').value, beta: +$('#dfBeta').value, F: +$('#dfF').value, days: +$('#dfDays').value };
  }
  // alanlar değişince: özetleri yenile, hesaplanmış sonuç varsa "eski" işaretle
  inputsChanged() {
    this.girdiNo++;
    this.applyReadout(); this.setMsg('');
    if (this.method() === 'tractor') { const q = this.readParams(); $('#dfGtF').textContent = q.F > 0 ? `Çekim kuvveti F = G·M·m/d² ≈ ${sig(q.F, 3)} N (${fmt(q.gk * q.R, 0)} m uzaklıkta); asteroide verdiği ivme G·m/d² kütlesinden bağımsızdır.` : ''; }
    if (this.pcG) this.pencereMesaji();
    if (this.result) { this.stale = true; if (this.isci.kind !== 'deflect') $('#dfStale').hidden = false; }
    this.refresh();
  }
  setMsg(t, err = false) { const el = $('#dfStatus'); el.textContent = t; el.classList.toggle('err', !!err); }
  validate(p, ca) {
    if (!(p.M > 0)) return 'Gelişmiş bölümünde hedefin çapını ve yoğunluğunu gir.';
    if (!Number.isFinite(p.etApply)) return 'İtki tarihini seç.';
    if (p.etApply < this.scanEt0) return `İtki tarihi tarama başlangıcından (${dateLong(this.scanEt0)}) önce olamaz.`;
    if (!(p.etApply < ca.et - 3600)) return 'İtki, yakın geçişten önce olmalı.';
    if (p.method === 'kinetic' && !(p.m > 0 && p.U > 0 && p.beta >= 1)) return 'Araç kütlesi ve çarpma hızı pozitif, β ≥ 1 olmalı.';
    if (p.method === 'thrust' && !(p.F > 0 && p.days > 0)) return 'Kuvvet ve süre pozitif olmalı.';
    if (p.method === 'tractor' && !(p.gm > 0 && p.days > 0 && p.R > 0)) return 'Araç kütlesi, süre ve asteroidin çapı pozitif olmalı.';
    if (p.method === 'tractor' && !(p.gk >= 1.2)) return 'Araç yüzeyin üstünde durmalı: uzaklık en az 1,2 yarıçap.';
    if (p.dir === 'vec' && !p.dirVec) return 'Önleme yönü yok: önce fırlatma penceresini hesapla ya da başka bir yön seç.';
    if (p.method !== 'kinetic' && p.etApply + p.days * 86400 >= ca.et - 3600) return 'İtki süresi yakın geçişe kadar bitmeli: süreyi kısalt ya da daha erken başlat.';
    return '';
  }
  compute() {
    const ca = this.cas[this.caSel]; if (!this.target || !ca) { this.setStep(2); return; }
    const q = this.readParams(), bad = this.mass() > 0 ? this.validate(q, ca) : 'Hedefin çapı ve yoğunluğu gerekli: JPL bu cismin çapını vermiyorsa bir değer gir.';
    if (bad) { this.setMsg(bad, true); this.setStep(3); this.emit('error', bad); return; }
    const p = { ca: this.caSel, ...q, D: parseFloat($('#dfD').value), rho: parseFloat($('#dfRho').value), elleKutle: this.massEdited };
    const link = this.linkState(), girdi = this.girdiNo;                    // sonuç bu ayarlarındır: beklerken alanlar değişirse "eski" sayılır
    this.isci.iptal(); this.setMsg(''); this.hide3d();
    $('#dfStale').hidden = true; $('#dfResult').hidden = true; $('#dfRunning').hidden = false; $('#dfRunning').textContent = 'Hesaplanıyor…'; $('#df3d').disabled = true;
    this.isci.iste('deflect', { p }, {
      ilerleme: (m) => { $('#dfRunning').textContent = m; this.emit('progress', m); },
      bitti: (d) => {
        this.result = d.r; this.lastP = p; this.stale = this.girdiNo !== girdi;
        this.renderResult(); this.refresh(); this.remember(link); this.emit('deflect', d.r);
      },
      hata: (m) => { this.oncekiSonuc(); this.setMsg('Hata: ' + m, true); this.setStep(3); this.refresh(); this.emit('error', m); },
      iptal: () => this.oncekiSonuc(),
    });
    if (this.isci.kind === 'deflect') this.setStep(4);
    this.refresh();
  }
  // hesap sonuçsuz bitti: varsa önceki sonuç, kendi ayarlarıyla ve "ayarlar değişti" uyarısıyla geri gelir
  oncekiSonuc() {
    $('#dfRunning').hidden = true; if (!this.result) return;
    this.stale = true; $('#dfResult').hidden = false; $('#dfStale').hidden = false; $('#df3d').disabled = false;
  }

  // ---------------------------------------------------------------- 4 · sonuç
  clearResult() {
    this.mc = null;
    $('#dfResult').hidden = true; $('#dfRunning').hidden = true; $('#dfStale').hidden = true; $('#dfOut').replaceChildren(); this.clearCharts();
  }
  renderResult() {
    const r = this.result, p = this.lastP, v = verdictOf(r, p);
    $('#dfRunning').hidden = true; $('#dfResult').hidden = false; $('#dfStale').hidden = !this.stale; $('#df3d').disabled = false;
    const box = $('#dfVerdict'); box.className = 'verdict ' + v.kind; this.verdict = v;
    $('#dfVT').textContent = v.title; $('#dfVD').textContent = v.detail;
    const g = $('#dfGauge'), olcek = v.hypo && !v.parcalanir; g.hidden = !olcek; $('#dfGaugeTxt').textContent = '';
    if (olcek) {
      const max = Math.max(1.25, v.ratio * 1.08);
      g.style.setProperty('--fill', String(Math.min(1, v.ratio / max))); g.style.setProperty('--mark', String(1 / max));
      $('#dfGaugeTxt').textContent = `Kayma ${kmText(v.dB)} · gereken (yakalama yarıçapı) ${kmText(v.bE)}`;
    }
    $('#dfNeed').textContent = needText(r, p); $('#df3dNote').textContent = not3b(r, p.hypo);
    const dq = p.method === 'kinetic' ? disruptionOf(p.m, p.U, r.M, p.D, p.rho) : null, dbx = $('#dfDisrupt');
    dbx.hidden = !dq || dq.kind === 'ok'; if (dq) { dbx.className = 'unc ' + (dq.kind === 'bad' ? 'bad' : 'warn'); $('#dfDT').textContent = dq.kind === 'bad' ? 'Parçalanma ölçütü' : 'Parçalanma riski'; $('#dfDD').textContent = dq.olcu || dq.text; }
    this.renderUnc();
    this.renderLater();
    this.renderTable();
    this.drawCharts();
  }
  // belirsizlik: kütle ve β (log-normal) + yörünge kovaryansı (B-düzlemi) → çarpma olasılığı (uncert.js)
  renderUnc() {
    const r = this.result, p = this.lastP, T = this.target;
    const msrc = p.elleKutle ? { D: p.D, Dmeasured: true } : (T.msrc || {});
    const sM = massSigma(msrc), sBeta = BETA_SIG, sDv = dvSigma(p.method, sM, sBeta, diamSigma(msrc)), SB = p.hypo ? null : r.SB || null;
    const mc = carpmaOlasiligi({ n0: p.hypo ? [0, 0] : [r.b0.xi, r.b0.zeta], shift: [r.dXi, r.dZeta], bE: r.b0.bE, sDv, SB });
    this.mc = { ...mc, sDv, SB };
    const u = uncertText(mc, { hypo: p.hypo, sM, sBeta, sDv, method: p.method, SB, dvReqMps: r.dvReqMps, M: r.M, p, parcalanir: !!(this.verdict && this.verdict.parcalanir) });
    this.unc = u;
    const box = $('#dfUnc'); box.hidden = false; box.className = 'unc ' + u.kind;
    $('#dfUT').textContent = u.title; $('#dfUD').replaceChildren(...u.detail.flatMap((t, k) => (k ? [' ', mk('span', null, t)] : [mk('span', null, t)])));
  }
  // sonraki geçişler (gerçek yörünge senaryosu): nominal ve saptırılmış yörünge geçişten sonra tümlenir
  renderLater() {
    const r = this.result, p = this.lastP, box = $('#dfLaterBox'), lt = r.later;
    box.hidden = !!p.hypo || !lt; if (box.hidden) return;
    const tb = $('#dfLater tbody'); tb.replaceChildren();
    const rows = laterRows(lt);
    for (const x of rows) {
      const tr = mk('tr'), cn = mk('td', 'num', passText(x.n)), cd = mk('td', 'num', passText(x.d));
      if (x.n && x.n.impact) cn.classList.add('bad'); if (x.d && x.d.impact) cd.classList.add('bad');
      tr.append(mk('td', null, dateLong(x.et)), cn, cd); tb.appendChild(tr);
    }
    const kalan = laterRows(lt, Infinity).length - rows.length;
    if (!rows.length) { const tr = mk('tr'); tr.append(mk('td', 'dim', 'Bu aralıkta 0,05 AB\'den yakın başka geçiş yok'), mk('td'), mk('td')); tb.appendChild(tr); }
    $('#dfLaterNote').textContent = `${kalan > 0 ? `${tr('Tabloda yer almayan geçiş sayısı: {0}.', kalan)} ` : ''}${tr(`Yakın geçişten ${dateLong(lt.etEnd)} tarihine dek (0,05 AB'den yakın geçişler). Büyük bir yakın geçiş yörüngeyi değiştirir: küçük bir kayma bile sonraki geçişleri binlerce km oynatabilir. Daha uzak geçişler kaotik bölgededir; belirsizlikle birlikte okunmalıdır.`)}`;
  }
  renderTable() {
    const r = this.result, p = this.lastP, out = $('#dfOut'); out.replaceChildren();
    const dB = Math.hypot(r.dXi, r.dZeta), bE = r.b0.bE;
    const tb = mk('table', 'tbl'), row = (k, v, cls) => { const tr = mk('tr'); if (cls) tr.className = cls; tr.append(mk('td', null, k), mk('td', 'num', v)); tb.appendChild(tr); };
    row('Yakın geçiş', `${etToISO(r.ca.et)} UTC · ${distText(r.ca.dist)}`);
    row('İtki anı / önceden uyarı', `${etToISO(r.ca.et - r.leadDays * 86400, false)} · ${fmt(r.leadDays, 0)} gün (${fmt(r.leadDays / 365.25, 2)} yıl)`);
    row('Asteroit kütlesi', `${kgSayi(r.M, 2)} kg`);
    if (p.method === 'kinetic') row('Çarpıcı', `${fmt(p.m, 0)} kg · ${fmt(p.U, 2)} km/s · β ${fmt(p.beta, 2)} · momentum ${sig(p.m * p.U * 1000, 3)} kg·m/s`);
    else if (p.method === 'tractor') row('Çekim traktörü', `${fmt(p.gm, 0)} kg · ${fmt(p.gk, 1)} yarıçap (${fmt(p.gk * p.R, 0)} m) · F ${sig(r.Fn, 3)} N × ${fmt(p.days, 0)} gün`);
    else row('Sürekli kuvvet', `${sig(r.Fn, 3)} N × ${fmt(p.days, 0)} gün · toplam itme ${sig(r.Fn * p.days * 86400, 3)} N·s`);
    if (p.method === 'kinetic') { const q = disruptionOf(p.m, p.U, r.M, p.D, p.rho); row('Parçalanma (Q / Q*_D)', `${sig(q.Q, 2)} / ${sig(q.Qs, 2)} J/kg (%${fmt(100 * q.ratio, q.ratio < 0.1 ? 1 : 0)})`, q.kind === 'ok' ? '' : 'hl'); }
    row('Hız değişimi Δv', `${sig(r.dvMps * 1000, 3)} mm/s (${tr(DIRS[p.dir])})`);
    row('Yarı büyük eksen / periyot', `${r.orbit.da >= 0 ? '+' : ''}${sig(r.orbit.da, 3)} km / ${r.orbit.dP >= 0 ? '+' : ''}${sig(r.orbit.dP, 3)} s`);
    row('B-düzleminde kayma |ΔB|', `${kmText(dB)} = ${sig(dB / R_E, 3)} R⊕`, 'hl');
    row('  Δζ (zamanlama) / Δξ', `${fmt(r.dZeta, 1)} / ${fmt(r.dXi, 1)} km`);
    if (p.method === 'kinetic') row('  doğrusal tahmin (STM)', `${fmt(Math.hypot(r.lin.dXi, r.lin.dZeta), 1)} km`);
    if (r.dtCa != null) row('Geçiş anındaki kayma', `${fmt(r.dtCa, 1)} s`);
    row('Yakalama yarıçapı bE', `${kmText(bE)} (v∞ ${fmt(r.b0.vinf, 2)} km/s, çekim odaklaması dahil)`);
    row('En yakın geçiş', `${distText(r.b0.rp)} → ${r.after ? distText(r.after.rp) : '—'}${r.after && r.after.impact ? ' — ÇARPMA' : ''}`);
    out.appendChild(tb);
  }
  clearCharts() { for (const id of ['#dfBplane', '#dfSweep']) { const c = $(id); c.getContext('2d').clearRect(0, 0, c.width, c.height); } }
  drawCharts() { this.drawBplane(); this.drawSweep(); }
  prep(c) {
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return null;                                                // gizli (kapalı adım ya da katlanmış ayrıntı): görünür olunca ResizeObserver yeniden çizer
    c.width = w * dpr; c.height = h * dpr; const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.font = '11px system-ui, sans-serif'; return { g, w, h };
  }
  drawBplane() {
    const r = this.result, p = this.lastP; if (!r) return;
    const P0 = this.prep($('#dfBplane')); if (!P0) return;
    const { g, w, h } = P0;
    const n0 = p.hypo ? [0, 0] : [r.b0.xi, r.b0.zeta], n1 = [n0[0] + r.dXi, n0[1] + r.dZeta], bE = r.b0.bE;
    const kh = this.mc ? this.mc.kQ[2] : 1, n2 = [n0[0] + kh * r.dXi, n0[1] + kh * r.dZeta];
    const ext = Math.max(bE * 1.4, Math.abs(n0[0]), Math.abs(n0[1]), Math.abs(n1[0]), Math.abs(n1[1]), Math.abs(n2[0]), Math.abs(n2[1])) * 1.15;
    const cx = w / 2, cy = h / 2 + 6, s = Math.min(w, h - 24) / 2 / ext;
    const P = (q) => [cx + q[0] * s, cy - q[1] * s];
    g.strokeStyle = '#2b313c'; g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); g.moveTo(cx, 16); g.lineTo(cx, h); g.stroke();
    g.fillStyle = '#9aa3b2'; g.fillText('ξ', w - 12, cy - 4); g.fillText('ζ', cx + 5, 26);
    const bas = `Dünya'ya göre geçiş noktası (ölçek ±${kmText(ext)})`; g.fillText(g.measureText(bas).width <= w - 8 ? bas : `±${kmText(ext)}`, 6, 12);
    g.setLineDash([4, 4]); g.strokeStyle = '#e66767'; g.beginPath(); g.arc(cx, cy, bE * s, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#2f6fbf'; g.beginPath(); g.arc(cx, cy, Math.max(2, R_E * s), 0, 7); g.fill();
    const a = P(n0), b = P(n1), mc = this.mc, dB = Math.hypot(r.dXi, r.dZeta), rez = [];
    // etiketler en son, birbirine ve noktalara değmeyecek yerlere yazılır (etiketYeri); yakın plan kutuları önce yer ayırır
    const dolu = [[0, 0, w, 15], [w - 14, cy - 14, w, cy], [cx + 3, 16, cx + 13, 28], [a[0] - 5, a[1] - 5, a[0] + 5, a[1] + 5], [b[0] - 5, b[1] - 5, b[0] + 5, b[1] + 5]];
    if (r.enc && !p.hypo) {                                                   // rezonans çemberleri (keyhole.js; Valsecchi vd. 2003)
      g.save(); g.beginPath(); g.rect(0, 16, w, h - 16); g.clip();
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(180, 140, 255, .55)'; g.fillStyle = 'rgba(200, 170, 255, .9)';
      for (const C of circlesInView(r.enc, 0, 0, ext / AU, 30, 8)) {
        const cy2 = cy - C.D * AU * s, rr = C.R * AU * s; if (rr > 50 * w) continue;
        g.beginPath(); g.arc(cx, cy2, rr, 0, 2 * Math.PI); g.stroke();
        const ang = Math.atan2(-(a[1] - cy2), a[0] - cx), lx = cx + rr * Math.cos(-ang), ly = cy2 + rr * Math.sin(-ang);       // etiket: nominal noktaya en yakın yerde
        rez.push([`${C.k}:${C.h}`, lx, ly]);
      }
      g.setLineDash([]); g.restore();
    }
    if (mc && mc.SB && !p.hypo) {                                           // yörünge belirsizliği: 1σ ve 3σ elipsleri, nominal ve saptırılmış noktada
      const e = ellipse(mc.SB);
      for (const [c, q] of [[a, '#d8dde6'], [b, '#ff8a3d']]) for (const k of [1, 3]) {
        g.strokeStyle = q; g.globalAlpha = k === 1 ? 0.7 : 0.35; g.beginPath(); g.ellipse(c[0], c[1], Math.max(1, k * e.s1 * s), Math.max(1, k * e.s2 * s), -e.ang, 0, 2 * Math.PI); g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (mc) {                                                                // itkinin belirsizliği: %5–95 kayma aralığı
      const lo = P([n0[0] + mc.kQ[0] * r.dXi, n0[1] + mc.kQ[0] * r.dZeta]), hi = P([n0[0] + mc.kQ[2] * r.dXi, n0[1] + mc.kQ[2] * r.dZeta]);
      g.strokeStyle = 'rgba(255, 138, 61, .45)'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(lo[0], lo[1]); g.lineTo(hi[0], hi[1]); g.stroke(); g.lineCap = 'butt';
    }
    g.strokeStyle = '#ff8a3d'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.lineWidth = 1;
    g.fillStyle = '#d8dde6'; g.beginPath(); g.arc(a[0], a[1], 4, 0, 7); g.fill();
    g.fillStyle = '#ff8a3d'; g.beginPath(); g.arc(b[0], b[1], 4, 0, 7); g.fill();
    const BW = Math.min(120, w * 0.42);
    if (dB * s < 14) {                                       // kayma ölçekte görünmüyor: yakın plan kutusu
      const bx = w - BW - 6, by = h - BW - 6, m = [(n0[0] + n1[0]) / 2, (n0[1] + n1[1]) / 2], e2 = Math.max(dB, 1e-6) * 0.9, s2 = BW / 2 / e2; dolu.push([bx, by, bx + BW, by + BW]);
      g.fillStyle = 'rgba(12,15,21,0.92)'; g.strokeStyle = '#3a4150'; g.fillRect(bx, by, BW, BW); g.strokeRect(bx, by, BW, BW);
      const Q = (q) => [bx + BW / 2 + (q[0] - m[0]) * s2, by + BW / 2 - (q[1] - m[1]) * s2], a2 = Q(n0), b2 = Q(n1);
      g.strokeStyle = '#ff8a3d'; g.beginPath(); g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); g.stroke();
      g.fillStyle = '#d8dde6'; g.beginPath(); g.arc(a2[0], a2[1], 3.5, 0, 7); g.fill();
      g.fillStyle = '#ff8a3d'; g.beginPath(); g.arc(b2[0], b2[1], 3.5, 0, 7); g.fill();
      g.fillStyle = '#9aa3b2'; g.fillText(`yakın plan: ${kmText(dB)}`, bx + 4, by + 12);
    }
    const kucuk = bE * s < 12;
    if (kucuk) {                                             // büyük kaymada Dünya ve yakalama dairesi piksel altında kalır: ayrı yakın plan (sol alt; kayma doğrultusu o köşedeyse sol üst)
      const alt = !(b[0] < BW + 14 && b[1] > h - BW - 14), bx = 6, by = alt ? h - BW - 6 : 20, e3 = bE * 1.3, s3 = BW / 2 / e3, o = [bx + BW / 2, by + BW / 2 + 6]; dolu.push([bx, by, bx + BW, by + BW]);
      g.fillStyle = 'rgba(12,15,21,0.92)'; g.strokeStyle = '#3a4150'; g.fillRect(bx, by, BW, BW); g.strokeRect(bx, by, BW, BW);
      g.save(); g.beginPath(); g.rect(bx, by, BW, BW); g.clip();
      g.fillStyle = '#2f6fbf'; g.beginPath(); g.arc(o[0], o[1], R_E * s3, 0, 7); g.fill();
      g.setLineDash([4, 4]); g.strokeStyle = '#e66767'; g.beginPath(); g.arc(o[0], o[1], bE * s3 * 0.94, 0, 7); g.stroke(); g.setLineDash([]);
      const Q = (q) => [o[0] + q[0] * s3 * 0.94, o[1] - q[1] * s3 * 0.94], a3 = Q(n0), b3 = Q(n1);
      g.strokeStyle = '#ff8a3d'; g.beginPath(); g.moveTo(a3[0], a3[1]); g.lineTo(b3[0], b3[1]); g.stroke();
      g.fillStyle = '#d8dde6'; g.beginPath(); g.arc(a3[0], a3[1], 3.5, 0, 7); g.fill();
      g.restore();
      const tx = `Dünya · bE ${kmText(bE)}`; g.fillStyle = 'rgba(12,15,21,0.85)'; g.fillRect(bx + 1, by + 1, BW - 2, 15); g.fillStyle = '#9aa3b2'; g.fillText(tx, bx + 4, by + 12);
    }
    const yaz = (tx, x, y, c, zorunlu) => { const q = etiketYeri(dolu, x, y, g.measureText(tx).width, w, h, zorunlu); if (q) { g.fillStyle = c; g.fillText(tx, q.x, q.y); } };
    yaz('saptırılmış', b[0], b[1], '#ff8a3d', true);
    yaz(p.hypo ? 'çarpma noktası (varsayım)' : 'nominal', a[0], a[1], '#d8dde6', true);
    if (!kucuk) yaz('yakalama yarıçapı', cx + bE * s * 0.72, cy - bE * s * 0.72, '#e66767', false);
    for (const [tx, x, y] of rez) if (x > 4 && x < w - 4 && y > 20 && y < h - 4) yaz(tx, x, y, 'rgba(200, 170, 255, .9)', false);
  }
  drawSweep() {
    const r = this.result; if (!r || !r.sweep.length) return;
    const P0 = this.prep($('#dfSweep')); if (!P0) return;
    const { g, w, h } = P0;
    const R = 8, T = 24, B = 26, xs = r.sweep.map((q) => q.lead), ys = r.sweep.map((q) => q.shift).filter((v) => v > 0);
    const x0 = Math.log10(Math.min(...xs)), x1 = Math.log10(Math.max(...xs));
    const y0 = Math.floor(Math.log10(Math.min(...ys, r.b0.bE / 3))), y1 = Math.ceil(Math.log10(Math.max(...ys, r.b0.bE * 3)));
    const L = 8 + Math.max(...Array.from({ length: y1 - y0 + 1 }, (_, k) => g.measureText(kmEksen(10 ** (y0 + k))).width));          // eksen payı yazıların genişliğinden
    const X = (v) => L + (Math.log10(v) - x0) / (x1 - x0 || 1) * (w - L - R), Y = (v) => T + (1 - (Math.log10(Math.max(v, 1e-9)) - y0) / (y1 - y0 || 1)) * (h - T - B);
    const bas = `Aynı Δv (${sig(r.dvMps * 1000, 3)} mm/s) ile kayma — itki anına göre`; g.fillStyle = '#9aa3b2'; g.fillText(g.measureText(bas).width <= w - 8 ? bas : `Δv ${sig(r.dvMps * 1000, 3)} mm/s`, 6, 12);
    g.strokeStyle = '#262b34';
    for (let e = y0; e <= y1; e++) { const y = Y(10 ** e); g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke(); g.fillText(kmEksen(10 ** e), 2, y + 4); }
    let sonX = -Infinity; for (const d of [1, 10, 100, 1000, 10000]) if (Math.log10(d) >= x0 - 0.01 && Math.log10(d) <= x1 + 0.01) { const x = X(d); g.beginPath(); g.moveTo(x, T); g.lineTo(x, h - B); g.stroke(); const s = `${fmt(d, 0)} gün`, b = g.measureText(s).width, xs = Math.min(x - 12, w - b - 2); if (xs < sonX + 6) continue; g.fillText(s, xs, h - 8); sonX = xs + b; }
    g.setLineDash([4, 4]); g.strokeStyle = '#e66767'; g.beginPath(); g.moveTo(L, Y(r.b0.bE)); g.lineTo(w - R, Y(r.b0.bE)); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e66767'; g.fillText('bE', w - R - 16, Y(r.b0.bE) - 4);
    g.strokeStyle = '#ffb36b'; g.lineWidth = 1.6; g.beginPath();
    let kalem = false; for (const q of r.sweep) { if (!(q.shift > 0)) { kalem = false; continue; } const x = X(q.lead), y = Y(q.shift); if (kalem) g.lineTo(x, y); else g.moveTo(x, y); kalem = true; } g.stroke(); g.lineWidth = 1;
    const dB = Math.hypot(r.dXi, r.dZeta), p = this.lastP; g.fillStyle = g.strokeStyle = '#ff8a3d';
    if (p.method !== 'kinetic') { g.lineWidth = 3; g.beginPath(); g.moveTo(X(r.leadDays), Y(dB)); g.lineTo(X(Math.max(10 ** x0, r.leadDays - p.days)), Y(dB)); g.stroke(); g.lineWidth = 1; }         // sürekli itki: başından sonuna yatay çizgi (eğri tek andaki itkinindir)
    g.beginPath(); g.arc(X(r.leadDays), Y(dB), 4, 0, 7); g.fill();
    g.fillStyle = '#9aa3b2'; g.fillText('önceden uyarı süresi →', w - R - 4 - g.measureText('önceden uyarı süresi →').width, h - B - 4);
  }

  // ---------------------------------------------------------------- adımlar
  enabled(n) { return n === 1 || (n === 2 && !!this.target) || (n === 3 && this.caSel >= 0) || (n === 4 && (!!this.result || this.mode === 'deflect')); }
  setStep(n) {
    if (n === 3) this.prepareStep3();
    this.steps.forEach((li, k) => { const on = k + 1 === n; li.classList.toggle('open', on); li.querySelector('.sh').setAttribute('aria-expanded', on ? 'true' : 'false'); });
    const li = this.steps[n - 1];
    requestAnimationFrame(() => { if (li.offsetParent) li.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); if (n === 4 && this.result) this.drawCharts(); });
  }
  // durum → görünüm: adım numarası/işareti, kilit, tek satırlık özet
  refresh() {
    const T = this.target, ca = this.caSel >= 0 ? this.cas[this.caSel] : null, q = this.readParams(), v = this.result ? this.verdict : null;
    let lead = 'tarih seç';
    if (ca && Number.isFinite(q.etApply)) { const d = (ca.et - q.etApply) / 86400; lead = d > 0 ? onceText(leadText(d)) : 'tarih geçersiz'; }
    const guncel = !!this.result && !this.stale && this.mode !== 'deflect', done = [!!T, !!ca, guncel, false];
    const sums = [
      targetSummary(T && { name: T.name, Dkm: T.Dkm }),
      ca ? caSummary(ca) : T ? TARAMA[this.scanSt] : STEP_LOCK[0],
      ca ? pushSummary(q, lead) : STEP_LOCK[1],
      this.mode === 'deflect' ? 'Hesaplanıyor…' : this.result ? (this.stale ? 'Ayarlar değişti: yeniden hesapla' : v.title) : STEP_LOCK[2],
    ];
    this.steps.forEach((li, k) => {
      const ok = this.enabled(k + 1), btn = li.querySelector('.sh');
      li.classList.toggle('done', done[k]); li.classList.toggle('locked', !ok); btn.disabled = !ok;
      li.querySelector('.ss').textContent = sums[k];
      const sn = li.querySelector('.sn'); sn.textContent = done[k] ? '✓' : String(k + 1);
      li.classList.toggle('good', k === 3 && guncel && v.kind === 'good'); li.classList.toggle('bad', k === 3 && guncel && v.kind === 'bad');
    });
  }

  // ---------------------------------------------------------------- 3B yollar
  show3d() {
    const r = this.result; if (!r) return;
    this.paths = { N: r.pathN, D: r.pathD }; this.lblN.textContent = this.lastP && this.lastP.hypo ? 'gerçek yörünge' : 'nominal';
    const cdist = r.after ? Math.min(r.ca.dist, r.after.dist) : r.ca.dist;
    this.setCam('EARTH'); Object.assign(this.world.cam, { dist: Math.max(4 * cdist, 50000), el: 0.5 });
    if (narrow()) $('#labPanel').classList.remove('open');                  // telefonda panel 3B görünümü kapatmasın
  }
  hide3d() { this.paths = null; }
  update(eye) {
    const P = this.paths, vis = !!eye && !!P && document.body.dataset.exp === 'saptirma' && this.world.cam.mode !== 'SOLAR' && this.world.cam.mode !== 'OBS';
    this.pathN.visible = this.pathD.visible = vis;
    if (!vis) { this.lblN.style.display = this.lblD.style.display = 'none'; return; }
    for (const [l, arr, lbl] of [[this.pathN, P.N, this.lblN], [this.pathD, P.D, this.lblD]]) {
      const a = l.geometry.attributes.position.array, n = arr.length / 3;
      let best = 0, bd = Infinity;
      for (let k = 0; k < n; k++) {
        a[3 * k] = arr[3 * k] - eye[0]; a[3 * k + 1] = arr[3 * k + 1] - eye[1]; a[3 * k + 2] = arr[3 * k + 2] - eye[2];
        const dd = Math.hypot(arr[3 * k], arr[3 * k + 1], arr[3 * k + 2]); if (dd < bd) { bd = dd; best = k; }
      }
      l.geometry.setDrawRange(0, n); l.geometry.attributes.position.needsUpdate = true;
      const v = new THREE.Vector3(arr[3 * best] - eye[0], arr[3 * best + 1] - eye[1], arr[3 * best + 2] - eye[2]).project(this.world.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) lbl.style.display = 'none';
      else { lbl.style.display = 'block'; lbl.style.transform = `translate(${((v.x + 1) / 2) * this.world.canvas.clientWidth}px, ${((1 - v.y) / 2) * this.world.canvas.clientHeight - (lbl === this.lblN ? 10 : -22)}px) translate(-50%, -100%)`; }
    }
  }
}
