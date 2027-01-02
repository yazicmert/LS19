// Saptırma brifinginin seçim adımları (DeflectBrief'e karıştırılır): 1 hedef, 2 yakın geçiş ve senaryo, 3 yöntem, 4 roket ya da itki zamanı.
import { AU } from './deflect.js';
import { el, esc } from './brifkabuk.js';
import { TARGETS, METHODS, METHOD_ORDER, methodDv, caFacts, kineticBest, activeRocket, parcalar } from './brifsaptirmatext.js';
import { kmText, caDist, sizeText, dateLong, leadText, sig } from './labtext.js';
import { rocketOf } from './rockets.js';
import { fmt } from './format.js';
import { t as tr } from './i18n.js';

const not = (yazi) => el('p', 'brief-note', esc(tr(yazi)));
const noktali = (...L) => L.filter(Boolean).join(' · ');
const capYazi = (D) => (D > 0 ? 'Ø ' + sizeText(D) : '');
// yöntemin asteroide vereceği hız değişimi. K: bugün uçan roketlerin en iyi önleme çözümü (varsa kinetik çarpıcının gerçek sayısı)
function yontemEtkisi(k, c, K) {
  const dv = (x) => tr('Δv ≈ {0} mm/s', sig(x, 3));
  if (k !== 'kinetic') return dv(methodDv(k, c.M, c.R));
  if (K) return parcalar(K.b) ? tr('asteroidi parçalar') : dv(K.dv);
  return c.kinPending ? tr('hesaplanıyor…') : dv(methodDv(k, c.M, c.R));
}
// roket seçeneği; b: o roketin en iyi çözümü (yoksa seçilemez), bE: yakalama yarıçapı
function roketSecenegi(id, b, bE) {
  const eski = activeRocket(id) ? '' : ' ' + tr('Tarihî: bugün uçmuyor.'), o = { v: id, t: rocketOf(id).name, disabled: !b };
  if (!b) return { ...o, meta: '', s: tr('Bu geçişten önce ulaşan bir yörünge yok.') + eski };
  const meta = parcalar(b) ? tr('asteroidi parçalar (eşiğin {0} katı)', sig(b.parca, 2)) : tr('kayma {0} · %{1}', kmText(b.shift), fmt(100 * b.shift / bE, b.shift < 0.1 * bE ? 1 : 0));
  return { ...o, meta, s: tr('Fırlatma {0}, {1} kg çarpıcı, {2} km/s.', dateLong(b.etL), fmt(b.m, 0), fmt(b.U, 1)) + eski };
}

export class SaptirmaAdimlari {
  // seçim değişti: sonuç artık bu seçimin değil, kart yenilenir
  sec(degisen) { Object.assign(this.sel, degisen); this.res = null; this.redraw(); }

  // ---------------------------------------------------------------- 1: hedef — hızlı hedefler (Güneş sisteminde işaretli, dokununca seçilir) ve katalogda arama
  pickTarget(des) {
    const A = this.A, i = A.index && A.index.get(des); if (i == null) return;
    this.sel = { ...this.sel, des, ca: -1, rocket: null };
    this.scan = 'busy'; this.det = A.details(i, this.h.latest().t); this.gecisiUnut(); this.err = null; this.msg = '';
    this.dui.setTarget(i);
    this.redraw();
  }
  stepTarget(body, next) {
    const A = this.A, hazir = A.n > 0 && A.index, pick = (v) => this.pickTarget(v);
    this.rec(body, 'hedef', this.sel.des, pick);
    this.options(body, 'Hedef', this.hedefler(hazir), this.sel.des, pick);
    this.arama(body, hazir);
    if (!hazir) body.appendChild(not((A.info && A.info.status) || 'Katalog yükleniyor…'));
    if (this.scan === 'busy') body.appendChild(el('div', 'brief-wait', `<span class="brief-spin" aria-hidden="true"></span><span>${esc(tr(this.msg || 'Yakın geçişler taranıyor…'))}</span>`));
    else body.appendChild(not('LS19 seçtiğin asteroidin 50 yıllık yolunu tam fizikle tümler (Güneş, gezegenler, Ay, Yarkovsky) ve Dünya\'ya 0,05 AB\'den yakın geçişlerini bulur.'));
    next.disabled = !this.sel.des;
  }
  hedefler(hazir) {
    const A = this.A, t = this.h.latest().t, cur = this.sel.des, T = this.dui.target;
    const items = TARGETS.map((q) => {
      const i = hazir ? A.index.get(q.des) : null, d = i != null ? A.details(i, t) : null;
      return { v: q.des, t: q.name, meta: d ? noktali(capYazi(d.D), d.moid != null ? 'MOID ' + kmText(d.moid * AU) : '') : '', s: q.why, disabled: i == null };
    });
    if (cur && T && !TARGETS.some((q) => q.des === cur)) items.unshift({ v: cur, t: T.name, meta: this.det ? capYazi(this.det.D) : '', s: 'Aramayla seçilen hedef.' });
    return items;
  }
  // katalogda arama (55.000 asteroit): ilk sonuçlar seçenek olarak
  arama(body, hazir) {
    const row = el('label', 'brief-date brief-search', `<span>${esc(tr('Başka bir asteroit'))}</span><input type="search" placeholder="${esc(tr('ad ya da numara: Eros, 433…'))}" value="${esc(this.q)}" autocomplete="off">`);
    const inp = row.querySelector('input'), res = el('div', 'brief-opts brief-found');
    const find = () => {
      this.q = inp.value; res.replaceChildren();
      if (!hazir || !this.q.trim()) return;
      for (const i of this.A.search(this.q).slice(0, 5)) res.appendChild(this.bulunan(i));
      if (!res.children.length) res.appendChild(not(this.A.aramaNotu()));
    };
    let tm = null; inp.oninput = () => { this.q = inp.value; clearTimeout(tm); tm = setTimeout(find, 150); };
    body.append(row, res); if (this.q) find();
  }
  bulunan(i) {
    const A = this.A, b = el('button', 'brief-opt'); b.type = 'button';
    b.innerHTML = `<span class="bo-t">${esc(A.label(i))}</span><span class="bo-m">${esc(sizeText(A.diam(i)))}</span>`;
    b.onclick = () => { this.q = ''; this.pickTarget(A.C.des[i]); };
    return b;
  }

  // ---------------------------------------------------------------- 2: yakın geçiş ve senaryo
  stepPass(body, next) {
    const D = this.dui;
    if (this.scan === 'busy' || this.scan === 'idle') { this.waitBox(body, 'LS19 yakın geçişleri tarıyor: asteroidin yolu 50 yıl boyunca tam fizikle tümleniyor.', this.msg || 'Yakın geçişler taranıyor…'); next.disabled = true; return; }
    if (this.scan === 'err') { this.failBox(body, tr('Tarama yapılamadı: {0}', tr(this.err || '')), 'Başka bir hedef dene.', () => this.tekrar()); return; }
    if (!D.cas.length) {
      body.appendChild(el('p', 'brief-lead', esc(tr('Bu asteroit önümüzdeki 50 yılda Dünya\'ya 0,05 AB\'den (19 Ay uzaklığı) yaklaşmıyor. Başka bir hedef seç.'))));
      next.disabled = true; return;
    }
    const pick = (k) => { this.gecisiUnut(); this.gecisSec(k); this.redraw(); };
    this.needPath();
    if (this.pathErr && this.pathErr.ca === D.caSel) body.appendChild(this.yolHatasi());
    this.rec(body, 'gecis', this.sel.ca, pick);
    this.options(body, 'Yakın geçiş', D.cas.map((c, k) => this.gecisSecenegi(c, k)), this.sel.ca, pick);
    const adv = el('details', 'brief-adv', `<summary>${esc(tr('Senaryo'))}</summary>`); adv.open = true;
    this.seg(adv, 'Senaryo', this.sel.hypo ? 'hypo' : 'real', [['hypo', 'Çarpacak olsaydı'], ['real', 'Gerçek yörünge']], (v) => this.sec({ hypo: v === 'hypo' }));
    body.appendChild(adv);
    next.disabled = this.sel.ca < 0;
  }
  yolHatasi() {
    const b = el('div', 'brief-rec', `<p class="brief-err" role="alert">${esc(tr('Asteroidin yolu çizilemedi: {0}', tr(this.pathErr.m)))}</p><p><button type="button" class="ghost" data-act="yeniden">${esc(tr('Yeniden dene'))}</button></p>`);
    b.querySelector('[data-act="yeniden"]').onclick = () => this.tekrar();
    return b;
  }
  gecisSecenegi(c, k) {
    const cd = caDist(c.dist), f = caFacts(c, this.dui.scanEt0);
    return { v: k, t: dateLong(c.et), meta: cd.main, s: noktali(cd.sub, f.vinf != null ? tr('{0} km/s', fmt(f.vinf, 1)) : '', f.years > 0 ? tr('{0} sonra', leadText(f.years * 365.25)) : '', f.impact ? tr('ÇARPAR') : '') };
  }

  // ---------------------------------------------------------------- 3: yöntem (varsayılan araçlarla hız değişimi; araç ayrıntıları panelin Gelişmiş bölümünde)
  stepMethod(body) {
    this.ensureIc();
    const c = this.ctx(), K = kineticBest(c.bests);
    const pick = (v) => { this.sel.method = v; this.dui.setMethod(v); this.res = null; this.redraw(); };          // fırlatma penceresi yöntemden bağımsız: korunur
    this.rec(body, 'yontem', this.sel.method, pick);
    this.options(body, 'Yöntem', METHOD_ORDER.map((k) => ({ v: k, t: METHODS[k].t, meta: c.M > 0 ? yontemEtkisi(k, c, K) : '', s: METHODS[k].s })), this.sel.method, pick);
    body.appendChild(not(K ? 'Kinetik çarpıcı: bugün uçan roketlerin en iyi önleme çözümüyle. Sürekli itki 1 N, çekim traktörü 20 t; ikisi de bir yıl. Araç değerleri panelin Gelişmiş bölümünde değiştirilebilir.'
      : 'Hız değişimleri varsayılan araçlarla (DART benzeri çarpıcı; 1 N sürekli itki ve 20 t traktör, birer yıl). Araç değerleri panelin Gelişmiş bölümünde değiştirilebilir.'));
  }

  // ---------------------------------------------------------------- 4: kinetik → roket ve fırlatma penceresi (tüm roketler tek hesapta); öteki yöntemler → itki zamanı
  stepVehicle(body, next) { if (this.sel.method === 'kinetic') this.stepRocket(body, next); else this.stepLead(body, next); }
  stepLead(body, next) {
    const D = this.dui; D.prepareStep3();
    const { days } = D.readParams(), biter = (c) => (c.days - days) * 24 > 1;                                  // itki, geçişten en az 1 saat önce bitmeli (DeflectRun.validate)
    const leads = D.leads.filter((c) => c.ok), uygun = leads.filter(biter), bul = (id) => uygun.find((c) => c.id === id);
    if (!bul(this.sel.lead)) this.sel.lead = (bul(D.leadId) || uygun[0] || {}).id || null;
    body.appendChild(el('p', 'brief-lead', esc(tr('İtki yakın geçişten ne kadar önce başlasın? Ne kadar erken başlarsa, aynı hız değişimi geçiş noktasını o kadar kaydırır.'))));
    this.options(body, 'İtki zamanı', leads.map((c) => ({ v: c.id, t: tr('{0} önce', tr(c.label)), meta: dateLong(c.et), disabled: !biter(c), s: biter(c) ? '' : tr('İtki {0} gün sürer: yakın geçişe kadar bitmez.', fmt(days, 0)) })), this.sel.lead, (v) => this.sec({ lead: v }));
    if (!uygun.length) body.appendChild(not('Yakın geçişe çok az kaldı: itki tarihini panelin Gelişmiş bölümünden seç.'));
    next.disabled = !this.sel.lead;
  }
  stepRocket(body, next) {
    this.ensureIc();
    const yol = !this.ic && this.dui.busy; if (!this.ic && !yol) this.ic = { key: this.icKey(), st: 'err' };      // yol: önceki iş (geçişin yolu) sürüyor, bitince pencere hesabı başlar
    if (yol || this.ic.st === 'busy') { this.waitBox(body, 'LS19 her roket için önleme yörüngelerini deniyor: her fırlatma günü ve uçuş süresi için Lambert yörüngesi, kalkış enerjisi ve çarpma hızı.', this.msg || 'Hesaplanıyor…'); next.disabled = true; return; }
    if (this.ic.st === 'err') { this.failBox(body, tr('Fırlatma penceresi hesaplanamadı: {0}', tr(this.err || '')), 'Daha uzak bir yakın geçiş seç.', () => this.tekrar()); return; }
    const { bests, bE } = this.ic, pick = (v) => this.sec({ rocket: v });
    this.rec(body, 'arac', this.sel.rocket, pick);
    this.options(body, 'Roket', this.h.rockets().map((id) => roketSecenegi(id, bests[id], bE)), this.sel.rocket, pick);
    body.appendChild(not('Yüzde: geçiş noktasının kayması, yakalama yarıçapına oranla. %100 ve üstü: çarpacak olsaydı Dünya kurtulurdu.'));
    next.disabled = !this.sel.rocket || !bests[this.sel.rocket];
  }
}
