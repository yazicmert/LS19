// Asteroit saptırma brifingi (Laboratuvar › Asteroit saptırma'nın girişi): LS19 önce denemeyi adım adım kurdurur, sonra sonucu gerçek yörünge hesabıyla verir.
// Akış: giriş → 1 Hangi asteroit? → 2 Ne zaman? (yakın geçiş, senaryo) → 3 Nasıl? (yöntem) → 4 Neyle? (roket ve fırlatma penceresi; ya da itki zamanı) → 5 Brifing.
// Hesabın tamamı deneyin kendi motorundadır (DeflectUI → deflectwork.js): brifing onun arayüzünü sürer, panel aynı durumu gösterir; brifing kapanınca deney
// panelde sürer. Bu dosya durumu ve hesap olaylarını taşır; adımların kartları brifsaptirmaadim.js'te, sonuç brifsaptirmaozet.js'te, 3B sahne
// brifsaptirmasahne.js'te. Saf mantık brifsaptirmatext.js'te; kart, işaretler ve kamera ortak brifing kabuğunda (brifkabuk.js).
import { BriefShell } from './brifkabuk.js';
import { DF_STEPS, caFacts, recommendCa, recommendRocket, recommendDf, reasonsDf } from './brifsaptirmatext.js';
import { dateLong } from './labtext.js';
import { rocketOf } from './rockets.js';
import { t as tr } from './i18n.js';
import { mixin } from './mixin.js';
import { SaptirmaAdimlari } from './brifsaptirmaadim.js';
import { SaptirmaOzeti } from './brifsaptirmaozet.js';
import { SaptirmaSahnesi, SCENES } from './brifsaptirmasahne.js';

const SEEN = 'ls19.brifing.saptirma';
const TARAMA = { suruyor: 'busy', hata: 'err' };                                // DeflectUI.scanSt → brifingin tarama durumu ('ok' | 'busy' | 'err' | 'idle')

export class DeflectBrief extends BriefShell {
  // host: { world, latest() → { t }, root, dui (DeflectUI), asts (AsteroidLayer), rockets() → roket kimlikleri, padOf(roket), onClose }
  constructor(host) {
    super(host, { id: 'saptirma', label: 'Saptırma brifingi', seen: SEEN, steps: DF_STEPS, scenes: SCENES, hide: [] });
    this.lines = null;
  }
  get dui() { return this.h.dui; }
  get A() { return this.h.asts; }
  // roket adımı yalnız kinetik çarpıcıda rampayı gösterir; öteki yöntemlerde asteroidin yakın planı kalır
  setScene(k) { super.setScene(k === 'arac' && this.sel.method !== 'kinetic' ? 'yontem' : k); }

  // ---------------------------------------------------------------- açılış ve kapanış
  onOpen() {
    const D = this.dui, T = D.target;
    this.sel = { des: T ? T.des : null, ca: D.caSel, hypo: D.hypo(), method: D.method(), rocket: null, lead: D.leadId };
    this.scan = T ? this.taramaDurumu() : 'idle';
    this.det = T && T.i != null ? this.A.details(T.i, this.h.latest().t) : null;
    this.path = null; this.pathReq = null; this.pathErr = null; this.ic = null; this.res = null; this.err = null; this.msg = ''; this.q = '';
    D.hook = (type, d) => this.onEvent(type, d);
    if (this.scan === 'ok' && D.caSel >= 0) this.needPath();
  }
  taramaDurumu() { return this.dui.scanned ? 'ok' : TARAMA[this.dui.scanSt] || 'idle'; }
  onClosing() { if (this.dui.hook) this.dui.hook = null; this.waiting = false; }

  introCard(kind) {
    const ret = kind === 'return';
    return {
      eye: 'LS19 · Gezegen savunması',
      h: ret ? 'Yeni bir deneme kuralım mı?' : 'Dünya\'yı bir asteroitten koruyalım.',
      lead: ret ? 'Son denemen panelde duruyor. İstersen başka bir hedef, geçiş ya da yöntemle baştan kur.'
        : 'Bir asteroit seç, Dünya\'ya yaklaştığı anı seç, nasıl iteceğine ve hangi roketle gideceğine karar ver. LS19 her adımda önerisini sayılarla söyler; sonucu gerçek yörünge hesabıyla bulur.',
      acts: [{ act: 'start', t: ret ? 'Yeni deneme kur' : 'Denemeyi kur', cls: 'primary' }, { act: 'panel', t: ret ? 'Kaldığım yerden devam' : 'Paneli kendim kullanayım' }],
      fine: ret ? '' : 'Hesap gerçek: JPL yörünge çözümü, Güneş sistemi efemerisi (DE440), Dünya\'nın çekimi ve Yarkovsky etkisiyle.',
    };
  }
  onAct() { this.close(null); }

  // ---------------------------------------------------------------- hesap istekleri
  // seçili geçişin yolu (iş parçacığı tek: sonraki istek öncekini iptal eder; yol yoksa yeniden istenir). Hatası geçişe bağlı saklanır: kart her çizimde burayı
  // çağırır, aynı geçiş kendiliğinden yeniden istenmez; "Yeniden dene" düğmesi, adıma yeniden girmek ya da başka geçiş seçmek yeniden ister
  needPath() {
    const D = this.dui, bu = (x) => !!x && x.ca === D.caSel;
    if (bu(this.path) || bu(this.pathErr)) return;
    if ((this.ic && this.ic.st === 'busy') || this.waiting) return;
    if (this.pathReq === D.caSel && D.mode === 'path') return;
    if (D.requestPath()) this.pathReq = D.caSel;
  }
  // fırlatma penceresi (tüm roketler, tek örgü): yöntemden bağımsız; geçiş seçilince arka planda başlar
  ensureIc() {
    const D = this.dui, key = this.icKey();
    if (this.ic && (this.ic.key === key || this.ic.st === 'busy')) return;
    if (D.caSel < 0 || D.busy || this.waiting) return;
    const ok = D.intercepts(this.h.rockets(), this.sel.rocket || 'FH');
    this.ic = ok ? { key, st: D.mode === 'porkchop' ? 'busy' : 'err' } : null;
  }
  icKey() { const s = this.sel; return [s.des, s.ca, Math.round(this.dui.mass())].join('|'); }
  resKey() { const s = this.sel; return [s.des, s.ca, s.hypo, s.method, s.method === 'kinetic' ? s.rocket : s.lead].join('|'); }
  // şu anki seçimlerin sonucu (yoksa null)
  sonuc() { return this.res && this.res.key === this.resKey() ? this.res : null; }
  // yakın geçişi seç: yolu ve sonuçları yeniden istenir
  gecisSec(k) {
    const D = this.dui;
    D.selectCa(k); this.sel.ca = k; this.sel.hypo = !caFacts(D.cas[k], D.scanEt0).impact;
    this.needPath();
  }
  gecisiUnut() { this.path = null; this.pathErr = null; this.ic = null; this.res = null; }

  // ---------------------------------------------------------------- hesap olayları (DeflectUI.emit)
  onEvent(type, d) {
    if (!this.active) return;
    if (type === 'catalog') this.adimdaYenile('hedef', this.step < 0);
    else if (type === 'progress') this.ilerleme(d);
    else if (type === 'target') { this.det = d; this.adimdaYenile('hedef'); }
    else if (type === 'scan') this.taramaGeldi();
    else if (type === 'iptal') { this.pathReq = null; if (this.ic && this.ic.st === 'busy') this.ic = null; }           // başka bir hesap pencere hesabının yerine geçti: gerekince yeniden istenir
    else if (type === 'path') { this.yolGeldi(d); this.ensureIc(); this.adimdaYenile('arac'); }      // yol geldi: fırlatma penceresi arka planda (yöntem adımı gerçek roket sayılarıyla karşılaştırır)
    else if (type === 'intercepts') this.pencereGeldi(d);
    else if (type === 'deflect') this.sonucGeldi(d);
    else if (type === 'error') this.hataGeldi(d);
  }
  adimdaYenile(k, kosul = false) { if (kosul || this.stepKey() === k) this.redraw(); }
  ilerleme(m) {
    this.msg = m;
    const w = this.card.querySelector('.brief-wait span:last-child'); if (w) w.textContent = tr(m);
  }
  taramaGeldi() {
    const D = this.dui, k = recommendCa(D.cas, D.scanEt0);
    this.scan = 'ok'; this.gecisiUnut();
    if (k >= 0) this.gecisSec(k); else this.sel.ca = -1;
    this.adimdaYenile('hedef', this.stepKey() === 'gecis');
  }
  yolGeldi(d) {
    this.pathReq = null; this.pathErr = null;
    if (d.ca === this.dui.caSel) this.path = { ca: d.ca, pts: d.path };
  }
  pencereGeldi(d) {
    const D = this.dui, S = this.sel;
    const bests = Object.fromEntries(Object.entries(d.bests || {}).map(([id, b]) => [id, b && { ...b, parca: D.parcalanma(b.m, b.U).ratio }]));
    this.ic = { key: this.icKey(), bests, bE: d.bE, st: 'ok' };
    if (!S.rocket || !bests[S.rocket]) S.rocket = recommendRocket(bests) || Object.keys(bests).find((id) => bests[id]) || null;
    this.adimdaYenile('arac', this.stepKey() === 'yontem');
  }
  sonucGeldi(d) {
    const D = this.dui;
    this.waiting = false; this.res = { key: this.resKey(), r: d, v: D.verdict, unc: D.unc, p: D.lastP };
    this.adimdaYenile('brifing');
  }
  // hata yalnız çıktığı işin adımında gösterilir; adıma yeniden girilince ya da düğmeyle iş yeniden denenir
  hataGeldi(d) {
    const m = String(d || '');
    if (this.scan === 'busy') this.scan = 'err';
    if (this.ic && this.ic.st === 'busy') this.ic.st = 'err';
    if (this.pathReq != null) { this.pathErr = { ca: this.pathReq, m }; this.pathReq = null; }
    this.err = m; this.hesapHatasi = this.waiting; this.waiting = false;
    this.redraw();
  }

  // ---------------------------------------------------------------- adımlar
  ctx() {
    const D = this.dui, T = D.target, ic = this.ic, hazir = ic && ic.st === 'ok' && ic.key === this.icKey();
    return { det: this.det, cas: D.cas, nowEt: D.scanEt0, M: T ? D.mass() : 0, R: T ? parseFloat(document.querySelector('#dfD').value) * 500 : 0,
      kinPending: !hazir && !!ic && ic.st === 'busy', bests: hazir ? ic.bests : null, bE: ic && ic.bE, rocketName: (id) => rocketOf(id).name, date: (et) => dateLong(et) };
  }
  nextLabel(k) { return k === 'arac' ? 'Sonucu hesapla' : 'Devam'; }
  recommendFor(step) { return recommendDf(step, this.sel, this.ctx()); }
  reasonsFor(step) { return reasonsDf(step, this.sel, this.ctx()); }
  renderStep(k, body, next, yeni) {
    if (yeni) this.yenidenDene(k);
    if (k === 'hedef') this.stepTarget(body, next);
    else if (k === 'gecis') this.stepPass(body, next);
    else if (k === 'yontem') this.stepMethod(body);
    else if (k === 'arac') this.stepVehicle(body, next);
    else this.stepBrief(body);
  }
  // Geçici hatalar (efemeris parçası indirilemedi…) kalıcı değildir: adımın işi hatada kaldıysa ya da hiç başlamadıysa yeniden kurulur
  yenidenDene(k) {
    const D = this.dui, T = D.target;
    if (k === 'gecis' && this.sel.des && T && T.el && (this.scan === 'err' || this.scan === 'idle')) { this.scan = 'busy'; this.err = null; this.msg = ''; D.scan(); }
    this.pathErr = null;
    if ((k === 'yontem' || k === 'arac') && this.ic && this.ic.st === 'err') { this.ic = null; this.err = null; }
    if (k === 'brifing') this.hesapHatasi = false;
  }
  tekrar() { this.yenidenDene(this.stepKey()); this.redraw(); }
}

mixin(DeflectBrief, SaptirmaAdimlari, SaptirmaOzeti, SaptirmaSahnesi);
