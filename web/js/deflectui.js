// Saptırma laboratuvarı (Laboratuvar › Asteroit saptırma): 1 Hedef → 2 Yakın geçiş → 3 İtki → 4 Sonuç.
// Hesap deflectwork.js iş parçacığında (DeflectEngine); bu dosya yalnız arayüz: DeflectUI durumu ve adımları taşır, her adımın işi karıştırılan modüllerdedir
// (deflectui*.js: hedef, tarama, bağlantı, geçmiş, itki, fırlatma penceresi, hesap, sonuç, 3B yollar). Metin/karar mantığı: labtext.js (Node'da sınanır).
import { dartNote, stateFromLink, targetSummary, caSummary, pushSummary, leadText, onceText, etToISO, QUICK_TARGETS } from './labtext.js';
import { $, mk, aramaKutusu } from './uiutil.js';
import { DfIsci } from './dfisci.js';
import { tamAdres } from './adres.js';
import { workerOpts } from './i18n.js';
import { mixin } from './mixin.js';
import { DeflectTarget } from './deflectuitarget.js';
import { DeflectScan } from './deflectuiscan.js';
import { DeflectLink } from './deflectuilink.js';
import { DeflectHistory, loadHist } from './deflectuihistory.js';
import { DeflectWindow } from './deflectuiwindow.js';
import { DeflectPush } from './deflectuipush.js';
import { DeflectRun } from './deflectuirun.js';
import { DeflectResult } from './deflectuiresult.js';
import { DeflectPaths } from './deflectuipaths.js';

const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const STEP_LOCK = ['Önce bir hedef seç', 'Önce bir yakın geçiş seç', 'Önce itkiyi hesapla'];
const TARAMA = { yok: 'Hedef bilgileri alınıyor…', suruyor: 'Taranıyor…', bitti: 'Yakın geçiş bulunamadı', hata: 'Tarama yapılamadı' };       // 2. adımın özeti (geçiş seçili değilken)
const ITKI_ALANLARI = ['#dfMass', '#dfU', '#dfBeta', '#dfF', '#dfDays', '#dfGtM', '#dfGtK', '#dfGtDays'];
const tikla = (id, is) => $(id).addEventListener('click', is);

export class DeflectUI {
  constructor({ world, asts, getT, setCam, ui }) {
    Object.assign(this, { world, asts, getT, setCam, ui });
    this.target = null; this.cas = []; this.caSel = -1; this.pickSeq = 0;
    this.isci = new DfIsci(() => new Worker(new URL('./deflectwork.js', import.meta.url), workerOpts()));
    this.result = null; this.lastP = null; this.resLink = ''; this.girdiNo = 0;          // sonuç, onu veren ayarlar ve bağlantısı hep birlikte değişir
    this.scanSt = 'yok'; this.scanIn = null;                                // 'yok' | 'suruyor' | 'bitti' | 'hata'; scanIn: taranan başlangıç ve yıl (alanlar sonradan değişebilir)
    this.scanId = 0; this.scanEt0 = 0;
    this.leads = []; this.leadId = null; this.leadsFor = '';
    this.massEdited = false; this.stale = false; this.paths = null;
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
    this.yollariKur();
  }

  get busy() { return this.isci.kind === 'scan' || this.isci.kind === 'deflect'; }     // panelin ana hesabı sürüyor
  get mode() { return this.isci.kind; }
  get scanned() { return this.scanSt === 'bitti'; }
  emit(type, d) { if (this.hook) this.hook(type, d); }

  // ---------------------------------------------------------------- brifingin kullandığı arayüz (panel aynı durumu gösterir: brifing kapanınca deney panelde sürer)
  selectCa(k) {
    if (this.caSel === k || !this.cas[k]) return;
    this.gecisDegisti(k); this.renderCas(); this.refresh();
  }
  setMethod(m) {
    const r = document.querySelector(`input[name=dfMethod][value=${m}]`);
    if (r && !r.checked) { r.checked = true; this.syncMethod(); this.inputsChanged(); }
  }
  pickLead(id) {
    const c = this.leads.find((q) => q.id === id && q.ok);
    if (c) this.itkiZamani(c);
  }
  itkiZamani(c) {
    this.leadId = c.id; $('#dfApply').value = etToISO(c.et, false);
    this.renderLeads(); this.inputsChanged();
  }
  // seçili yakın geçişin çevresinde nominal yol (olay 'path' → { ca, path }); brifingin yakın geçiş sahnesi
  requestPath() {
    if (!this.target || this.caSel < 0 || this.busy) return false;
    this.isci.iste('path', { p: { ca: this.caSel } }, { bitti: (d) => this.emit('path', d), hata: (m) => this.emit('error', m) });
    return true;
  }

  // ---------------------------------------------------------------- bağlamalar
  bind() {
    this.kutu = aramaKutusu($('#dfSearch'), $('#dfResults'), (q) => this.search(q));
    this.steps.forEach((li, k) => li.querySelector('.sh').addEventListener('click', () => { if (this.enabled(k + 1)) this.setStep(k + 1); }));
    this.bindTarama(); this.bindItki(); this.bindSonuc(); this.bindPencere(); this.bindGecmis(); this.bindGrafik();
    this.syncMethod(); this.syncScenario();
  }
  bindTarama() {
    tikla('#dfScan', () => this.scan());
    tikla('#dfLonger', () => { $('#dfYears').value = 120; this.scan(); });
    tikla('#dfOther', () => { this.setStep(1); $('#dfSearch').focus(); });
    tikla('#dfNext2', () => { if (this.caSel < 0) return; this.prepareStep3(); this.setStep(3); });
  }
  bindItki() {
    const degisti = () => this.inputsChanged();
    document.querySelectorAll('input[name=dfMethod]').forEach((r) => r.addEventListener('change', () => { this.syncMethod(); this.inputsChanged(); }));
    document.querySelectorAll('input[name=dfScn]').forEach((r) => r.addEventListener('change', () => { this.syncScenario(); this.inputsChanged(); }));
    for (const id of ITKI_ALANLARI) $(id).addEventListener('input', degisti);
    $('#dfDir').addEventListener('change', degisti);
    $('#dfApply').addEventListener('input', () => { this.leadId = null; this.renderLeads(); this.inputsChanged(); });
    for (const id of ['#dfD', '#dfRho']) $(id).addEventListener('input', () => { this.massEdited = true; this.renderMass(); this.inputsChanged(); });
  }
  bindSonuc() {
    tikla('#dfRun', () => this.compute());
    tikla('#dfRerun', () => this.compute());
    tikla('#dfAgain', () => this.setStep(3));
    tikla('#df3d', () => this.show3d());
    tikla('#dfLink', () => this.copyLink());
  }
  // grafikler görünür olunca (adım açılınca, "ayrıntılar" açılınca, panel yeniden boyutlanınca) çizilir
  bindGrafik() {
    if (!window.ResizeObserver) return;
    const ro = new ResizeObserver(() => { if (this.result) this.drawCharts(); if (this.pc) this.drawPork(); });
    for (const id of ['#dfBplane', '#dfSweep', '#dfPork']) ro.observe($(id));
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

  // ---------------------------------------------------------------- adımlar
  enabled(n) {
    if (n === 1) return true;
    if (n === 2) return !!this.target;
    if (n === 3) return this.caSel >= 0;
    return n === 4 && (!!this.result || this.mode === 'deflect');
  }
  setStep(n) {
    if (n === 3) this.prepareStep3();
    this.steps.forEach((li, k) => {
      const on = k + 1 === n;
      li.classList.toggle('open', on); li.querySelector('.sh').setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    const li = this.steps[n - 1];
    requestAnimationFrame(() => {
      if (li.offsetParent) li.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
      if (n === 4 && this.result) this.drawCharts();
    });
  }
  // durum → görünüm: adım numarası/işareti, kilit, tek satırlık özet
  refresh() {
    const T = this.target, ca = this.caSel >= 0 ? this.cas[this.caSel] : null, q = this.readParams();
    const guncel = !!this.result && !this.stale && this.mode !== 'deflect', done = [!!T, !!ca, guncel, false];
    const sums = [
      targetSummary(T && { name: T.name, Dkm: T.Dkm }),
      this.gecisOzeti(ca),
      ca ? pushSummary(q, this.zamanOzeti(ca, q.etApply)) : STEP_LOCK[1],
      this.sonucOzeti(),
    ];
    this.steps.forEach((li, k) => this.adimYaz(li, k, sums[k], done[k], guncel));
  }
  gecisOzeti(ca) {
    if (ca) return caSummary(ca);
    return this.target ? TARAMA[this.scanSt] : STEP_LOCK[0];
  }
  zamanOzeti(ca, et) {
    if (!Number.isFinite(et)) return 'tarih seç';
    const d = (ca.et - et) / 86400;
    return d > 0 ? onceText(leadText(d)) : 'tarih geçersiz';
  }
  sonucOzeti() {
    if (this.mode === 'deflect') return 'Hesaplanıyor…';
    if (!this.result) return STEP_LOCK[2];
    return this.stale ? 'Ayarlar değişti: yeniden hesapla' : this.verdict.title;
  }
  adimYaz(li, k, ozet, bitti, guncel) {
    const ok = this.enabled(k + 1), yargi = k === 3 && guncel ? this.verdict.kind : '';
    li.classList.toggle('done', bitti); li.classList.toggle('locked', !ok); li.querySelector('.sh').disabled = !ok;
    li.querySelector('.ss').textContent = ozet;
    li.querySelector('.sn').textContent = bitti ? '✓' : String(k + 1);
    li.classList.toggle('good', yargi === 'good'); li.classList.toggle('bad', yargi === 'bad');
  }
}

mixin(DeflectUI, DeflectTarget, DeflectScan, DeflectLink, DeflectHistory, DeflectWindow, DeflectPush, DeflectRun, DeflectResult, DeflectPaths);
