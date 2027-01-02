// Laboratuvar › Lagrange noktaları: arayüz (dört adım). Hesap lagrange.js'te (saf, Node'da sınanır); harita lagrangemap.js, uzaklık grafiği lagrangedist.js,
// kart ve tablo yazıları lagrangecard.js.
// Tümleme kısa sürer (Dünya–Ay L1, 60 gün: ~40 ms; yıllar süren deney iş parçacığında); halo üyesi yarım saniyeye dek sürebilir: hesaptan önce durum yazılır, çizim sonraki karede.
import * as G from './lagrange.js';
import { tamAdres } from './adres.js';
import { fmt } from './format.js';
import { $ } from './uiutil.js';
import { sayiOku } from './girdi.js';
import { t, workerOpts } from './i18n.js';
import { prepCanvas } from './lagrangedraw.js';
import { drawMap } from './lagrangemap.js';
import { drawDist } from './lagrangedist.js';
import { gateTexts, haloRows, haloSummary, kararlilikYazi, runRows, sysNote, TUT_NOTU } from './lagrangecard.js';

const IDS = ['L1', 'L2', 'L3', 'L4', 'L5'];
const ALANLAR = [['lgDr', 'drKm', 'km'], ['lgDv', 'dvMps', 'm/s'], ['lgDays', 'days', 'gün'], ['lgAra', 'araGun', 'gün']];      // deney formunun sayı alanları → durum, birim
const UZUN = 100;                                // boyutsuz süre (Dünya–Ay 435 gün): daha uzun deney iş parçacığında tümlenir (10 yıl masaüstünde ~0,5 sn, telefonda birkaç katı)
const OND = fmt(0.5, 1)[1];                      // arayüz dilinin ondalık ayracı

const alanYaz = (x) => String(x).replace('.', OND);      // sayı alanında tam duyarlık, binlik ayraç yok
const mk = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
// seçenek düğmesi; veri: dataset alanı ve değeri
function chip(yazi, alan, deger) {
  const b = mk('button', 'chip', yazi);
  b.type = 'button'; b.dataset[alan] = deger;
  return b;
}
function tabloDoldur(sel, rows) {
  $(sel).replaceChildren(...rows.map(([ad, deger]) => {
    const tr = mk('tr');
    tr.append(mk('td', null, t(ad)), mk('td', 'num', deger));
    return tr;
  }));
}
// aynı öbekteki düğmelerden değeri v olanı seçili gösterir
function chipSec(alan, v) {
  for (const b of document.querySelectorAll(`[data-${alan}]`)) {
    const on = b.dataset[alan] === v;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}
// düğme verisi (data-lg…) → işi
const TIKLA = {
  lgsys: (u, v) => u.setSys(v),
  lgview: (u, v) => { u.st.view = v; u.syncChips(); u.draw(); },
  lggo: (u, v) => u.open(+v),
  lgc: (u, v) => { u.st.Cj = +v; u.syncC(); u.draw(); u.link(); },
  lgpt: (u, v) => { u.st.point = v; u.st.view = null; u.syncChips(); u.deneyiBirak(); u.link(); },
  lgfam: (u, v) => { u.st.haloL = v; u.syncChips(); u.computeHalo(); },
  lgproj: (u, v) => { u.st.proj = v; u.syncChips(); u.draw(); },
};

export class LagrangeUI {
  // onFly(profil): Ay görevini o halo profiliyle açar (app.js); onLink(o): kalınan yeri yazar (adres.js)
  constructor({ onFly = null, onLink = null } = {}) {
    this.onFly = onFly; this.onLink = onLink; this.shown = false;
    this.st = { sys: 'em', mu: 0.012150584, point: 'L1', drKm: 10, dvMps: 0, dir: 'x', days: 60, tut: false, araGun: null, Cj: null, haloL: '2', haloAz: 13000, step: 1, view: null, proj: 'xz' };
    this.run = null; this.halo = null;
    const L = G.lgStateFromLink(tamAdres().searchParams);
    if (L) { Object.assign(this.st, L); this.fromLink = true; }
    this.bindButtons($('#lab-lagrange'));
    this.bindInputs();
    if (window.ResizeObserver) new ResizeObserver(() => { if (this.shown) { this.draw(); this.drawDist(); } }).observe($('#lgMap'));
  }
  bindButtons(root) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !root.contains(b)) return;
      const alan = Object.keys(TIKLA).find((k) => b.dataset[k]);
      if (alan) TIKLA[alan](this, b.dataset[alan]);
    });
    for (const li of root.querySelectorAll('[data-lgstep] > .sh')) li.addEventListener('click', () => this.open(+li.parentElement.dataset.lgstep));
    $('#lgRun').addEventListener('click', () => this.doRun());
    $('#lgFly').addEventListener('click', () => { if (this.halo && this.halo.preset && this.onFly) this.onFly(this.halo.preset); });
    $('#lgLink').addEventListener('click', () => this.copyLink());
  }
  bindInputs() {
    const on = (id, olay, f) => $(id).addEventListener(olay, f);
    on('#lgMu', 'input', () => { this.st.mu = 10 ** +$('#lgMu').value; this.st.Cj = null; this.renderSys(); this.deneyiBirak(); });
    on('#lgMu', 'change', () => this.link());
    on('#lgC', 'input', () => { const [a, b] = this.cRange(); this.st.Cj = a + (b - a) * +$('#lgC').value / 1000; this.syncC(); this.drawSoon(); });
    on('#lgC', 'change', () => this.link());
    on('#lgAz', 'input', () => this.azYaz());
    on('#lgAz', 'change', () => { this.st.haloAz = +$('#lgAz').value; this.computeHalo(); });
    for (const id of ['#lgDr', '#lgDv', '#lgDays', '#lgDir', '#lgAra']) on(id, 'change', () => this.formOku());
    on('#lgTut', 'change', () => { this.st.tut = $('#lgTut').checked; this.deneyiBirak(true); this.link(); });
  }
  // form → durum (tek yer): geçersiz alan (boş, eksi) son geçerli değerine döner, sınır dışı kırpılır; alan her zaman kullanılan değeri gösterir
  // alanın yanında yazılır: okunamayan değer, sınıra çekilen değer ve iki türlü okunabilen binlik ("1.000" Türkçede bin, "1,000" İngilizcede bin)
  formOku() {
    const msg = ALANLAR.map((a) => this.alanOku(...a)).filter((m) => m != null);
    if (msg.length) this.formMsg(msg.filter(Boolean).join(' '));
    this.st.dir = Object.hasOwn(G.DIRS, $('#lgDir').value) ? $('#lgDir').value : 'x';
  }
  // alan değişmemişse null; değişmişse kullanıcıya not (yoksa boş)
  alanOku(id, k, birim) {
    const e = $('#' + id), ham = String(e.value).trim();
    if (ham === alanYaz(this.st[k])) return null;
    const v = G.lgAlan(k, ham, OND), o = sayiOku(ham, OND), deger = (x) => `${fmt(x, Math.min(6, (String(x).split('.')[1] || '').length))} ${t(birim)}`;
    if (v != null) this.st[k] = v;
    e.value = alanYaz(this.st[k]);
    if (v == null) return ham ? t('"{0}" geçerli bir değer değil; {1} kullanılıyor.', ham, deger(this.st[k])) : '';
    if (v < o.v) return t('En çok {0} girilebilir.', deger(v));
    if (v > o.v) return t('En az {0} girilebilir.', deger(v));
    return o.belirsiz ? t('"{0}" şöyle okundu: {1}.', ham, deger(v)) : '';
  }
  formMsg(m = '') { $('#lgFormMsg').textContent = m; $('#lgFormMsg').hidden = !m; }
  formYaz() {
    $('#lgDr').value = alanYaz(this.st.drKm); $('#lgDv').value = alanYaz(this.st.dvMps); $('#lgDays').value = alanYaz(this.st.days); $('#lgDir').value = this.st.dir;
    this.tutYaz();
  }
  // düzeltme satırı: aralık, noktanın en az yakıt isteyen aralığından başlar; kararlı noktada düzeltme gerekmez
  tutYaz() {
    const I = this.I.find((p) => p.id === this.st.point), var_ = G.tutulur(I, this.sys), on = this.st.tut && var_;
    this.st.araGun ??= var_ ? +(G.TUT_ORAN * I.efoldDays).toPrecision(2) : 7;
    $('#lgTut').checked = on; $('#lgTut').disabled = !var_; $('#lgAraRow').hidden = !on; $('#lgAra').value = alanYaz(this.st.araGun);
    $('#lgTutNot').textContent = on ? t('Araç bu aralıkla yerini ölçer ve küçük bir yakışla düzeltilir; yukarıdaki hatalar her ölçümün hatası sayılır.') : var_ ? '' : t('Düzeltme denemesi yalnız hatanın hızlı büyüdüğü L1, L2 ve L3 noktalarında yapılır.');
    $('#lgTutNot').hidden = !$('#lgTutNot').textContent;
  }
  // sistem, μ ya da nokta değişti: eldeki deney artık başka bir düzeneğindir; kart, özet ve yol birlikte kalkar
  deneyiBirak(ayniNokta = false) { if (!ayniNokta) this.st.araGun = null; this.tutYaz(); this.kosSeq = (this.kosSeq || 0) + 1; this.run = null; this.renderRun(); this.syncChips(); this.draw(); }
  get sys() { return G.systemOf(this.st.sys, this.st.mu); }
  // brifingin seçimleri (briflagrange.js): sistem, nokta, konum hatası (x yönünde), süre → Deney adımı açık, deney koşulmuş
  applyBrief({ sys, point, errKm, days }) {
    if (sys !== this.st.sys) this.setSys(sys);
    Object.assign(this.st, { point, drKm: errKm, dvMps: 0, dir: 'x', days, tut: false, araGun: null, view: null });
    this.formYaz(); this.formMsg();
    if (!this.shown) this.show();
    this.syncChips(); this.open(3); this.doRun();
  }
  // deney sayfası açılınca (app.js): ilk kez çizer; bağlantıyla gelindiyse deneyi de koşar
  show() {
    const first = !this.shown;
    this.shown = true;
    if (first) {
      this.worker(); this.renderSys(); this.fill();
      if (this.fromLink && this.st.point) this.doRun(true);
      if (this.fromLink && this.st.haloL) this.computeHalo(true);
    }
    this.draw(); this.drawDist(); this.link();
  }

  // ---------------------------------------------------------------- durum → arayüz
  fill() {
    $('#lgPoint').replaceChildren(...IDS.map((id) => chip(id, 'lgpt', id)));
    this.formYaz(); this.syncChips(); this.open(this.st.step || 1, true);
  }
  syncChips() {
    const { sys, point, haloL, proj, haloAz } = this.st, [azMin, azMax] = G.HALO_AZ[haloL === '1' ? 1 : 2], az = $('#lgAz');
    chipSec('lgsys', sys); chipSec('lgpt', point); chipSec('lgfam', haloL); chipSec('lgproj', proj); chipSec('lgview', this.viewMode());
    $('#lgMuRow').hidden = sys !== 'ozel';
    $('#lgAzRow').hidden = haloL === 'nrho';
    az.min = azMin; az.max = azMax; az.value = Math.min(azMax, Math.max(azMin, haloAz)); this.azYaz();
  }
  azYaz() { const s = fmt(+$('#lgAz').value, 0) + ' km'; $('#lgAzVal').textContent = s; $('#lgAz').setAttribute('aria-valuetext', s); }
  // deney var ve bir süre izlendi (cismin içinde ya da sistemin dışında başlayan deneyde zaman yok: yol ve grafik de çizilmez)
  get izlendi() { return !!this.run && this.run.tEnd > 0; }
  // telefonda yapışık harita ile grafik birlikte sığsın diye harita kısalır (style.css)
  grafikVar() { $('#lab-lagrange').classList.toggle('grafikli', this.st.step === 3 && this.izlendi); }
  open(n, quiet = false) {
    this.st.step = n; this.grafikVar();
    for (const li of document.querySelectorAll('#lgSteps > [data-lgstep]')) {
      const o = +li.dataset.lgstep === n;
      li.classList.toggle('open', o); li.querySelector('.sh').setAttribute('aria-expanded', o ? 'true' : 'false');
    }
    if (n === 4 && !this.halo && !this.haloBusy) this.computeHalo();
    if (!quiet) { this.syncChips(); this.draw(); this.drawDist(); }
  }
  setSys(id) {
    if (id === this.st.sys) return;
    this.st.sys = id; this.st.Cj = null; this.st.view = null;
    this.syncChips(); this.renderSys(); this.deneyiBirak(); this.link();
  }
  cText(c) { return fmt(c, G.cDigits(this.P)); }
  cRange() {
    const P = this.P, c1 = P[0].C, c4 = P[3].C, d = Math.max(c1 - c4, 1e-9);
    return [c4 - 0.15 * d, c1 + 0.15 * d];
  }
  renderSys() {
    const S = this.sys, mu = G.muText(S.mu);
    this.P = G.points(S.mu); this.I = this.P.map((p) => G.pointInfo(p, S));
    $('#lgMu').value = Math.log10(this.st.mu); $('#lgMuVal').textContent = 'μ = ' + mu; $('#lgMu').setAttribute('aria-valuetext', mu);
    this.renderPoints();
    $('#lgSysNote').textContent = sysNote(S);
    $('#lgSum1').textContent = `${S.id === 'ozel' ? t('Varsayımsal') : S.name} · μ = ${mu}`;
    $('#lgCSnap').replaceChildren(...['L1', 'L2', 'L3', 'L4'].map((id, k) => chip(id === 'L4' ? 'C(L4, L5)' : `C(${id})`, 'lgc', String(this.P[k].C))));
    if (!Number.isFinite(this.st.Cj)) this.st.Cj = 0.5 * (this.P[0].C + this.P[1].C);          // L1 açık, L2 kapalı: en öğretici ara
    this.syncC();
  }
  renderPoints() {
    $('#lgPts tbody').replaceChildren(...this.I.map((p) => {
      const tr = mk('tr');
      tr.append(mk('td', null, p.id), mk('td', 'num', G.fmtKm(p.d2Km)), mk('td', 'num', this.cText(p.C)), mk('td', p.lin.stable ? 'good' : 'bad', kararlilikYazi(p)));
      return tr;
    }));
  }
  syncC() {
    const [a, b] = this.cRange(), C = this.st.Cj, yazi = this.cText(C), { uzun, kisa } = gateTexts(G.gates(C, this.P), this.st.sys);
    $('#lgC').value = String(Math.round(1000 * (C - a) / (b - a))); $('#lgCVal').textContent = 'C = ' + yazi; $('#lgC').setAttribute('aria-valuetext', yazi);
    $('#lgGate').textContent = uzun;
    $('#lgSum2').textContent = `C = ${yazi} · ${kisa}`;
  }

  // ---------------------------------------------------------------- deney
  doRun(quiet = false) {
    this.formOku();
    const { point, drKm, dvMps, dir, days, sys, mu, araGun } = this.st, tut = this.st.tut && !$('#lgTut').disabled, S = this.sys, id = (this.kosSeq = (this.kosSeq || 0) + 1);
    if (!(drKm > 0) && !(dvMps > 0)) { this.run = null; this.renderRun(t('Konum ya da hız hatası ver: hatasız araç noktada sonsuza dek durur (kuramda).')); return; }
    if (tut && days <= araGun) { this.run = null; this.renderRun(t('Süre, düzeltme aralığından uzun olmalı.')); return; }
    const u = G.DIRS[dir], opts = { araGun: tut ? araGun : null, dr: u.map((x) => x * drKm), dv: u.map((x) => x * dvMps), days };
    const done = (run) => { if (id === this.kosSeq) this.runBitti(run, { drKm, dvMps, dir }); };       // değilse bu sırada düzenek değişti ya da yeni deney başladı
    if (days * 86400 / S.T_s > UZUN && typeof Worker !== 'undefined') {
      this.run = null; this.renderRun(' ', t('Deney hesaplanıyor…')); this.draw();
      this.worker(); this.kosCb = done; this.haloWk.postMessage({ id, kos: { sys, mu, point, opts } });
    } else done(G.deneyKos(S, point, opts));
    if (!quiet) this.link();
  }
  runBitti(run, girdi) {
    this.run = run && Object.assign(run, { girdi }); this.st.view = null;
    this.renderRun(run ? '' : ' ', t('Deney hesaplanamadı.')); this.syncChips(); this.draw(); this.drawDist();
  }
  // deney yoksa msg (varsa) baslik altında bilgi kartında yazılır
  renderRun(msg = '', baslik = t('Deney yok')) {
    const r = this.run, S = this.sys;
    $('#lgDist').hidden = $('#lgDistNote').hidden = !this.izlendi; this.grafikVar();
    if (!r) {
      this.renderVerdict({ kind: 'info', title: msg ? baslik : '', detail: msg }, null, []);
      $('#lgVerdict').hidden = !msg; $('#lgSum3').textContent = t('Henüz denenmedi');
      return;
    }
    const v = G.verdict(r, S);
    $('#lgDistNote').textContent = t(r.araGun ? 'Noktaya uzaklık (logaritmik). Hata iki düzeltme arasında büyür, her düzeltmeden sonra yeniden küçülür. Noktalı turuncu çizgi noktanın yakını sayılan sınır.'
      : 'Noktaya uzaklık (logaritmik). Kararsız noktada başta düz bir çizgi: üstel büyüme. Kesikli çizgi doğrusal kuramın öngörüsü, noktalı turuncu çizgi noktanın yakını sayılan sınır.');
    this.renderVerdict(v, r.araGun ? t(TUT_NOTU) : G.gunesNotu(r, S), runRows(r, this.I.find((p) => p.id === r.id)));
    $('#lgVerdict').hidden = false; $('#lgSum3').textContent = v.title;
  }
  renderVerdict({ kind, title, detail }, not, rows) {
    $('#lgVerdict').className = 'verdict ' + kind; $('#lgVT').textContent = title; $('#lgVD').textContent = detail;
    if (not != null) $('#lgVN').textContent = not;
    $('#lgVN').hidden = !not;
    tabloDoldur('#lgVTbl tbody', rows);
  }

  // ---------------------------------------------------------------- halo
  // hesap iş parçacığında (lagrangework.js); kaydırıcı yanıttan önce yeniden oynarsa eski yanıt sıra numarasıyla atılır. Worker yoksa (eski tarayıcı) burada.
  computeHalo(quiet = false) {
    const fam = this.st.haloL || '2', spec = fam === 'nrho' ? { nrho: true } : { L: +fam, Az: this.st.haloAz }, id = (this.haloSeq = (this.haloSeq || 0) + 1);
    this.haloBusy = true; $('#lgHaloMsg').textContent = t('Halo yörüngesi hesaplanıyor…');
    const done = (h, err) => { if (id === this.haloSeq) this.haloBitti(err ? null : h, err, quiet); };
    if (typeof Worker === 'undefined') { setTimeout(() => { try { done(G.haloOf(spec)); } catch (e) { done(null, e); } }, 20); return; }
    this.worker(); this.haloSira = { id, spec, done }; this.haloGonder();
  }
  haloBitti(halo, err, quiet) {
    this.halo = halo; $('#lgHaloMsg').textContent = err ? t('Bu genlikte halo yörüngesi bulunamadı; başka bir genlik dene.') : '';
    this.haloBusy = false; this.renderHalo(); this.syncChips(); this.draw();
    if (!quiet) this.link();
  }
  renderHalo() {
    const h = this.halo;
    $('#lgFly').hidden = !(h && h.preset && this.onFly);
    tabloDoldur('#lgHaloTbl tbody', h ? haloRows(h) : []);
    $('#lgSum4').textContent = h ? haloSummary(h) : '';
  }

  // ---------------------------------------------------------------- iş parçacığı
  // iş parçacığına bir seferde bir halo isteği: kaydırıcı hızlı değişirken (ok tuşu basılı) aradaki genlikler hesaplanmaz, yalnız sonuncu gönderilir
  haloGonder() {
    const s = this.haloSira;
    if (!s || this.haloCb.size) return;
    this.haloSira = null; this.haloCb.set(s.id, s.done); this.haloWk.postMessage({ id: s.id, spec: s.spec });
  }
  // iş parçacığı deney ilk açılınca kurulur (modülleri halo adımına gelmeden yüklensin: boş sayfada ilk yanıt ~0,23 sn, sonrakiler 0,15–0,2 sn)
  worker() {
    if (this.haloWk || typeof Worker === 'undefined') return;
    this.haloWk = new Worker(new URL('./lagrangework.js', import.meta.url), workerOpts());
    this.haloWk.onmessage = (e) => { if ('kos' in e.data) this.kosYaniti(e.data); else this.haloYaniti(e.data); };
    this.haloWk.onerror = () => this.workerCoktu();
    this.haloCb = new Map();
  }
  kosYaniti({ id, kos }) {
    const f = this.kosCb;
    if (f && id === this.kosSeq) { this.kosCb = null; f(kos); }
  }
  haloYaniti({ id, h, err }) {
    const f = this.haloCb.get(id);
    if (f) { this.haloCb.delete(id); f(h, err); }
    this.haloGonder();
  }
  // bekleyen bütün istekler hatayla biter; sonraki istek iş parçacığını yeniden kurar
  workerCoktu() {
    const halolar = [...this.haloCb.values(), ...(this.haloSira ? [this.haloSira.done] : [])], kos = this.kosCb;
    this.haloCb = new Map(); this.haloSira = null; this.haloWk = null;
    for (const f of halolar) f(null, 'worker');
    this.kosCb = null;
    if (kos) kos(null);
  }

  // ---------------------------------------------------------------- çizim
  viewMode() {
    const { view, step, point, sys } = this.st;
    if (view) return view;
    if (step === 4) return this.halo ? 'point' : 'near';
    if (step !== 3) return sys === 'se' ? 'near' : 'all';
    // deneyden sonra yol: sınırın içinde kalan ya da küçük cisimden uzak noktadaki yol öteki görünümlerde bir pikselden küçüktür
    const yakin = ['L1', 'L2'].includes(point);
    if (this.izlendi && (!yakin || this.run.tLeave == null)) return 'point';
    return yakin ? 'near' : 'all';
  }
  // kaydırıcı sürüklenirken olaylar kareden sık gelebilir: kare başına en çok bir çizim
  // Bütün çizimler kare başında (rAF) yapılır: 2D tuval rAF dışında (iş parçacığı yanıtı, zamanlayıcı, tıklama görevi) çizilirse Chrome görevin sonunda
  // tuval karesini kapatırken arkadaki WebGL sahnesinin GPU işini bekler (SharedContextRateLimiter). Yazılım çiziminde (SwiftShader) bu bekleme
  // 40+ sn ölçüldü; gerçek GPU'da birkaç kare beklenir. Aynı karede birden çok istek tek çizime iner.
  drawSoon(dist = false) {
    if (dist) this.wantDist = true;
    if (this.rafDraw) return;
    this.rafDraw = requestAnimationFrame(() => {
      this.rafDraw = 0; this.drawNow();
      if (this.wantDist) { this.wantDist = false; this.drawDistNow(); }
    });
  }
  draw() { this.drawSoon(); }
  drawDist() { this.drawSoon(true); }
  // çizilen dönen çerçeve: sistem ve denge noktaları birlikte. Halo adımı her zaman Dünya–Ay'dır (halo.js); 1. adımda seçilen sistem onu etkilemez
  cerceve() {
    if (this.st.step !== 4) return { S: this.sys, P: this.P };
    if (!this.dunyaAy) { const S = G.systemOf('em'); this.dunyaAy = { S, P: G.points(S.mu) }; }
    return this.dunyaAy;
  }
  drawNow() {
    const cv = this.shown && this.P && prepCanvas($('#lgMap')), { st } = this;
    if (cv) drawMap(cv, { ...this.cerceve(), st, view: this.viewMode(), halo: st.step === 4 ? this.halo : null, deney: st.step === 3 && this.izlendi ? this.run : null });
  }
  drawDistNow() {
    const cv = this.shown && this.run && this.st.step === 3 && prepCanvas($('#lgDist'));
    if (cv) drawDist(cv, this.run);
  }

  // ---------------------------------------------------------------- bağlantı
  linkState() {
    const s = this.st, haloVar = this.halo || this.haloBusy || s.step === 4;
    return G.lgLinkFromState({ sys: s.sys, mu: s.mu, point: s.point, drKm: s.drKm, dvMps: s.dvMps, dir: s.dir, days: s.days, tut: s.tut && !$('#lgTut').disabled, araGun: s.araGun, Cj: s.Cj, haloL: haloVar ? s.haloL : null, haloAz: s.haloAz });
  }
  link() { if (this.shown && this.onLink) this.onLink(this.linkState()); }
  async copyLink() {
    const u = new URL(location.pathname, location.origin), msg = $('#lgLinkMsg');
    u.searchParams.set('mode', 'lab'); u.searchParams.set('exp', 'lagrange');
    for (const [k, v] of Object.entries(this.linkState())) u.searchParams.set(k, v);
    try { await navigator.clipboard.writeText(u.href); msg.textContent = t('Bağlantı kopyalandı.'); }
    catch (e) { msg.textContent = ''; window.prompt(t('Bağlantıyı kopyala:'), u.href); }
    setTimeout(() => { if (msg.textContent === t('Bağlantı kopyalandı.')) msg.textContent = ''; }, 4000);
  }
}
