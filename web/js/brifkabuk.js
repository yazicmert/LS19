// Brifing kabuğu: Laboratuvar deneylerinin ortak girişi. LS19 önce deneyi adım adım kurdurur (her adımda önerisi ve sayılarla gerekçesi), sonra deney başlar.
// Kabuk deneyden bağımsızdır: kart (giriş, adımlar, gezinme, telefonda büyüyen sayfa), öneri ve gerekçe kutuları, seçenek listeleri, sahnedeki işaretler,
// kameranın adıma göre yumuşak geçişi, görüntü kaydırma (cisim kartın arkasında kalmasın) ve Esc ile geri. Deneyin kendisi alt sınıftadır:
//   brifing.js (Ay görevi) · brifsaptirma.js (Asteroit saptırma) …
// Alt sınıfın doldurduğu yerler:
//   introCard(kind) → { eye, h, lead, acts: [{ act, t, cls }], fine }   giriş kartı; onAct(act) düğmesi
//   renderStep(k, body, next, yeni)                                     adımın gövdesi (next: "Devam" düğmesi; kapatılabilir, etiketi değişebilir;
//                                                                       yeni: adıma şimdi girildi, değilse aynı adım yenileniyor)
//   nextLabel(k) · recommendFor(k) → { v, why, a } · reasonsFor(k) → [{ t, a }]
//   aim(c, x, show, dt) → { az, el } | null                             sahne: kameranın bakışı ve işaretler (show: bu karede görünen işaretler)
//   frameExtra(c, x) · onOpen(kind) · onClosing(how)
import * as E from './engine.js';
import { fmt } from './format.js';
import { t as tr } from './i18n.js';
import { icon } from './icons.js';

export const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const unit = (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
// gerekçe argümanı: { n, d } sayı (yerel biçim) ya da metin (çevrilir)
const fa = (x) => (x && typeof x === 'object' ? fmt(x.n, x.d) : tr(String(x)));

// deneyler arası geçiş (app.js kurar): { items: [{ exp, t, icon }], go(exp) }. Brifing kartının tepesinde; brifing açıkken panel gizli olduğundan
// başka deneye geçmenin yolu budur. exp 'home': Laboratuvar merkezi
export const BRIEF_NAV = { items: [], go: null };
export class BriefShell {
  // host: { world, latest(), root, onClose(how) }
  // o: { id, domId, label, seen (localStorage anahtarı), steps [{ k, t, s }], scenes { k: { mode, dist, el, az, spin … } }, hide [world anahtarları], hideVehicle }
  constructor(host, o) {
    this.h = host; this.o = o; this.id = o.id; this.steps = o.steps;
    this.active = false; this.step = -1; this.sel = {}; this.waiting = false; this.cam = null; this.pins = {};
    this.root = el('section', 'brief'); this.root.id = o.domId || 'brief-' + o.id; this.root.hidden = true; this.root.setAttribute('aria-label', o.label);
    this.fade = el('div', 'brief-fade');
    this.card = el('div', 'brief-card');
    this.root.append(this.fade, this.card);
    (host.root || document.body).appendChild(this.root);
    this.onKey = (e) => {
      if (!this.active || e.key !== 'Escape') return;
      e.stopPropagation(); e.preventDefault();
      if (this.step > 0 && !this.waiting) this.go(this.step - 1); else if (this.step === 0) this.intro(this.kind);
    };
    window.addEventListener('keydown', this.onKey, true);
  }
  seen() { try { return localStorage.getItem(this.o.seen) === '1'; } catch (e) { return false; } }
  markSeen() { try { localStorage.setItem(this.o.seen, '1'); } catch (e) { /* özel pencere */ } }

  // ---------------------------------------------------------------- açılış ve kapanış
  open(kind = 'new') {
    this.kind = kind; this.active = true; this.root.hidden = false; this.waiting = false;
    document.body.classList.add('briefing'); document.body.dataset.brief = this.id;
    const W = this.h.world;
    this.saved = { camObj: W.cam, cam: { ...W.cam }, fov: W.camera && W.camera.fov, vis: (this.o.hide || []).map((k) => [k, W[k] && W[k].visible]) };
    this.onOpen(kind);
    this.intro(kind);
  }
  close(how = null) {
    if (!this.active) return;
    this.active = false; this.root.hidden = true; this.onClosing(how); this.hidePins(); this.markSeen(); this.viewOffset(this.h.world, true);
    document.body.classList.remove('briefing'); delete document.body.dataset.brief;
    const W = this.h.world;
    if (this.o.hideVehicle && W.vehicle) W.vehicle.visible = !W.skyMode;                // gökyüzü motorunda araç gizli kalır (app.js syncWorkspace)
    if (W.labelsEl) W.labelsEl.style.display = '';
    if (this.saved) for (const [k, v] of this.saved.vis) if (W[k] && v != null) W[k].visible = v;
    // başka alana geçildi: kamera eski hâline. Kayıt, brifingin açıldığı motorun kamera nesnesine yazılır: deney değişince motor da değiştiyse
    // (Ay görevi ↔ gökyüzü; app.js switchEngine world.cam'i değiştirir) bir motorun kamerası ötekine sızmaz
    // Gökyüzü motorunda otomatik kamera yoktur: orada her kapanışta eski kameraya dönülür (kamera kuran düğmeler kapanıştan sonra kurar)
    if (how === 'away' || W.skyMode) {
      const s = this.saved; if (s) { Object.assign(s.camObj || W.cam, s.cam); if (s.cam.userFov && s.fov && s.camObj === W.cam && W.camera) { W.camera.fov = s.fov; W.camera.updateProjectionMatrix(); } }
    }
    else Object.assign(W.cam, { auto: true, key: '' });                    // otomatik kamera deneyin anına göre yeniden seçer
    if (this.h.onClose) this.h.onClose(how, this.id);
  }
  onOpen() {}
  onClosing() {}

  // deney seçici (BRIEF_NAV): bu brifingin deneyi seçili
  navHtml() {
    if (!BRIEF_NAV.items.length) return '';
    return `<nav class="brief-labnav" aria-label="${esc(tr('Deneyler'))}">${BRIEF_NAV.items.map((b) => `<button type="button" data-exp="${b.exp}" class="${b.exp === this.id ? 'on' : ''}" aria-current="${b.exp === this.id ? 'page' : 'false'}" title="${esc(tr(b.t))}">${icon(b.icon)}<span>${esc(tr(b.t))}</span></button>`).join('')}</nav>`;
  }
  bindNav() { this.card.querySelectorAll('.brief-labnav [data-exp]').forEach((b) => (b.onclick = () => { if (b.dataset.exp !== this.id && BRIEF_NAV.go) BRIEF_NAV.go(b.dataset.exp); })); }

  // ---------------------------------------------------------------- giriş kartı: sol-ortada büyük başlık, sahne arkada
  intro(kind) {
    this.step = -1; this.setScene('intro'); this.root.classList.add('is-intro');
    const I = this.introCard(kind);
    this.card.className = 'brief-card brief-intro';
    this.card.innerHTML = `${this.navHtml()}<p class="brief-eye">${esc(tr(I.eye))}</p>
      <h1 class="brief-h">${esc(tr(I.h))}</h1>
      <p class="brief-lead">${esc(tr(I.lead))}</p>
      <div class="brief-acts">${I.acts.map((a) => `<button type="button" class="${a.cls || 'ghost'}" data-act="${a.act}">${esc(tr(a.t))}</button>`).join('')}</div>
      ${I.fine ? `<p class="brief-fine">${esc(tr(I.fine))}</p>` : ''}`;
    this.card.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => (b.dataset.act === 'start' ? this.go(0) : this.onAct(b.dataset.act))));
    this.bindNav();
    this.focusTitle();
  }
  onAct() {}

  // ---------------------------------------------------------------- adımlar
  // Adım değişince kartın tamamı kurulur; aynı adımda yalnız gövde yenilenir: düğmeler yerinde kalır (basılmakta olan düğmenin tıklaması kaybolmaz),
  // gövdedeki odak ve kaydırma korunur
  go(i) {
    const to = Math.max(0, Math.min(this.steps.length - 1, i));
    if (this.step === to && this.card.querySelector('.brief-body')) { this.govde(false); return; }
    this.step = to;
    this.root.classList.remove('is-intro');
    this.setScene(this.steps[to].k);
    this.kart(); this.govde(true); this.card.scrollTop = 0;
    this.focusTitle();
  }
  // adımın çatısı: tutamak, deney seçici, adım noktaları, başlık, boş gövde, gezinme
  kart() {
    const S = this.steps[this.step], N = this.steps.length;
    const dots = this.steps.map((q, k) => `<li class="${k < this.step ? 'done' : k === this.step ? 'cur' : ''}"><span>${k + 1}</span><em>${esc(tr(q.t))}</em></li>`).join('');
    this.card.className = 'brief-card brief-step' + (this.full ? ' full' : '');
    this.card.innerHTML = `<button type="button" class="brief-grab" aria-expanded="${this.full ? 'true' : 'false'}" aria-label="Listeyi büyüt ya da sahneyi göster"><span></span></button>${this.navHtml()}<ol class="brief-dots" aria-label="Adımlar">${dots}</ol>
      <p class="brief-eye">${this.step + 1} / ${N} · ${esc(tr(S.s))}</p>
      <h2 class="brief-h" tabindex="-1">${esc(tr(S.t))}</h2>
      <div class="brief-body"></div>
      <div class="brief-nav"><button type="button" class="ghost" data-act="back"></button><button type="button" class="primary" data-act="next"></button></div>`;
    const grab = this.card.querySelector('.brief-grab');
    grab.onclick = () => { this.full = !this.full; this.card.classList.toggle('full', this.full); grab.setAttribute('aria-expanded', String(this.full)); };      // telefon: tam ekran liste ↔ sahne
    this.card.querySelector('[data-act="back"]').onclick = () => (this.step === 0 ? this.intro(this.kind) : this.go(this.step - 1));
    this.card.querySelector('[data-act="next"]').onclick = () => this.go(this.step + 1);
    this.bindNav();
  }
  // adımın içeriği; yeni: adıma şimdi girildi (geçici hatalar yeniden denenir), değilse aynı adımın yenilenmesi. Adımın çizimi arka plan hesabını başlatabilir,
  // hesap da daha çizim bitmeden yenileme isteyebilir: o istek araya girmez (gövde iki kez dolmasın), çizim bitince bir kez yapılır
  govde(yeni) {
    if (this.ciziliyor) { this.yenile = { yeni: !!yeni || !!(this.yenile && this.yenile.yeni) }; return; }
    this.ciziliyor = true; this.yenile = null;
    let ek;
    try { this.govdeCiz(yeni); if (this.yenile) { ek = this.yenile; this.yenile = null; this.govdeCiz(ek.yeni); } } finally { this.ciziliyor = false; this.yenile = null; }
  }
  govdeCiz(yeni) {
    const k = this.stepKey(), body = this.card.querySelector('.brief-body'), nav = this.card.querySelector('.brief-nav');
    const next = nav.querySelector('[data-act="next"]'), back = nav.querySelector('[data-act="back"]');
    const ciz = () => {
      const go = this.card.querySelector('.brief-go'); if (go) go.remove();
      nav.hidden = false; next.hidden = false; next.disabled = false;
      next.textContent = tr(this.nextLabel(k)); back.textContent = tr(this.step === 0 ? 'Giriş' : 'Önceki adım');
      body.replaceChildren(); this.renderStep(k, body, next, yeni);
    };
    if (yeni) ciz(); else this.odakla(this.card, () => { const y = body.scrollTop; ciz(); if (y) body.scrollTop = y; });
  }
  // kutunun içi yeniden kurulurken klavye odağı aynı öğede kalır. Öğe kimliği: seçenek değeri, düğme görevi, yoksa etiket ve sınıfla sırası;
  // öğe artık yoksa (ör. "LS19 seçsin" → "Seçili") seçili seçeneğe, o da yoksa başlığa geçer. Yazı alanında yazılan ve imleç de korunur
  odakla(kutu, ciz) {
    const a = document.activeElement;
    if (!a || a === kutu || !kutu.contains(a)) { ciz(); return; }
    const sec = ['v', 'go', 'act', 'exp'].filter((q) => a.dataset && a.dataset[q] != null).map((q) => `[data-${q}="${CSS.escape(a.dataset[q])}"]`)[0] || a.tagName.toLowerCase() + (a.type && a.tagName === 'INPUT' ? `[type="${a.type}"]` : '');
    const sira = [...kutu.querySelectorAll(sec)].indexOf(a), yazi = a.tagName === 'INPUT' ? a.value : null;
    let bas = null; try { bas = a.selectionStart; } catch (e) { /* imleci olmayan alan türü */ }
    ciz();
    if (kutu.contains(a) && !a.hidden) return;
    let n = kutu.querySelectorAll(sec)[sira];
    if (!n || n.disabled || n.className.split(' ')[0] !== a.className.split(' ')[0]) n = kutu.querySelector('.brief-opt.on:not(:disabled)');
    if (!n) { this.focusTitle(); return; }
    n.focus({ preventScroll: true });
    if (yazi != null && n.tagName === 'INPUT' && n.type === 'search') { n.value = yazi; if (bas != null) n.setSelectionRange(bas, bas); }
  }
  nextLabel() { return 'Devam'; }
  stepKey() { const S = this.steps[this.step]; return S ? S.k : null; }
  redraw() { if (this.active && this.step >= 0) this.go(this.step); }
  focusTitle() { const h = this.card.querySelector('.brief-h'); if (h && h.focus) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
  // brifingin sonundaki başlatma düğmeleri: kaydırılan alanın dışında (telefonda da hep görünür). acts [{ go, t, cls }]; onGo(go) seçileni başlatır
  goButtons(acts, backLabel, onGo) {
    const nav = this.card.querySelector('.brief-nav'), [first, ...rest] = acts;
    const go = el('div', 'brief-go', `<button type="button" class="${first.cls || 'primary'}" data-go="${first.go}">${esc(tr(first.t))}</button>`
      + (rest.length ? `<div>${rest.map((a) => `<button type="button" class="${a.cls || 'ghost'}" data-go="${a.go}">${esc(tr(a.t))}</button>`).join('')}</div>` : ''));
    this.card.insertBefore(go, nav);
    nav.hidden = false; nav.querySelector('[data-act="next"]').hidden = true;
    if (backLabel) nav.querySelector('[data-act="back"]').textContent = tr(backLabel);
    go.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => onGo(b.dataset.go)));
    return go;
  }
  // bekleme göstergesi (hesap sürerken gövde ve gezinme)
  waitBox(body, lead, note) {
    body.innerHTML = `<p class="brief-lead">${esc(tr(lead))}</p><div class="brief-wait" role="status"><span class="brief-spin" aria-hidden="true"></span><span>${esc(tr(note))}</span></div>`;
  }
  // hata kutusu; yeniden verilirse "Yeniden dene" düğmesi (geçici hatalar: ağ, efemeris parçası)
  failBox(body, msg, hint, yeniden = null) {
    body.innerHTML = `<p class="brief-err" role="alert">${esc(msg)}</p>${hint ? `<p class="brief-note">${esc(tr(hint))}</p>` : ''}${yeniden ? `<p><button type="button" class="ghost" data-act="yeniden">${esc(tr('Yeniden dene'))}</button></p>` : ''}`;
    if (yeniden) body.querySelector('[data-act="yeniden"]').onclick = yeniden;
    const nav = this.card.querySelector('.brief-nav'); nav.hidden = false; nav.querySelector('[data-act="next"]').hidden = true;
  }

  // LS19 önerisi: gerekçe ve "LS19 seçsin" düğmesi (seçili değilse); ardından seçimin sayılarla gerekçesi
  rec(body, step, cur, apply) {
    const r = this.recommendFor(step);
    if (r) {
      const box = el('div', 'brief-rec');
      box.innerHTML = `<b>LS19 önerisi</b><p>${esc(tr(r.why, ...(r.a || []).map(fa)))}</p>${r.v === cur ? '<span class="brief-ok">Seçili</span>' : r.v == null ? '' : '<button type="button" class="chip">LS19 seçsin</button>'}`;
      const b = box.querySelector('button'); if (b) b.onclick = () => apply(r.v);
      body.appendChild(box);
    }
    this.why(body, step);
  }
  recommendFor() { return null; }
  reasonsFor() { return []; }
  why(body, step) {
    const R = this.reasonsFor(step); if (!R || !R.length) return;
    body.appendChild(el('div', 'brief-why', `<b>Bu seçim</b><ul>${R.map((q) => `<li>${esc(tr(q.t, ...(q.a || []).map(fa)))}</li>`).join('')}</ul>`));
  }
  // seçenek listesi: items [{ v, t, s, meta, warn, disabled, svg }]
  options(body, name, items, cur, onPick) {
    const list = el('div', 'brief-opts'); list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', name);
    for (const it of items) {
      const b = el('button', 'brief-opt' + (it.v === cur ? ' on' : '') + (it.warn ? ' warn' : ''));
      b.type = 'button'; b.dataset.v = it.v; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(it.v === cur)); b.disabled = !!it.disabled;
      b.innerHTML = `<span class="bo-t">${esc(tr(it.t))}</span>${it.meta ? `<span class="bo-m">${esc(it.meta)}</span>` : ''}${it.svg || ''}<span class="bo-s">${esc(tr(it.s || ''))}</span>`;
      if (it.svg) b.classList.add('has-svg');
      b.onclick = () => onPick(it.v);
      list.appendChild(b);
    }
    body.appendChild(list);
    return list;
  }
  // iki-üç seçenekli düğme grubu (gelişmiş ayarlar): items [[v, t]]
  seg(parent, name, cur, items, onPick) {
    const g = el('div', 'brief-seg'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', name);
    for (const [v, t] of items) { const b = el('button', cur === v ? 'on' : '', esc(tr(t))); b.type = 'button'; b.setAttribute('aria-pressed', String(cur === v)); b.onclick = () => onPick(v); g.appendChild(b); }
    parent.appendChild(el('p', 'brief-lab', esc(tr(name)))); parent.appendChild(g);
  }

  // ---------------------------------------------------------------- 3B sahne
  setScene(k) {
    const sc = this.o.scenes[k] || this.o.scenes.intro, prev = this.cam;
    this.cam = { ...sc, k, az: sc.az ?? (prev && prev.mode === sc.mode ? prev.az : 0.6), el: sc.el ?? 0.3 };
    if (prev && prev.mode !== sc.mode) { this.fade.classList.add('on'); clearTimeout(this.fadeT); this.fadeT = setTimeout(() => this.fade.classList.remove('on'), 260); }
  }
  // app.js her karede (world.update'ten sonra): kamera, gizlenenler, işaretler
  frame(dt) {
    if (!this.active || !this.cam) return;
    const W = this.h.world, x = this.h.latest(); if (!x) return;
    if (this.o.hideVehicle) { if (W.vehicle) W.vehicle.visible = false; if (W.vehMarker) W.vehMarker.visible = false; }
    const c = this.cam;
    for (const k of this.o.hide || []) if (W[k]) W[k].visible = this.keepVisible(k, c);            // three: yalnız tam false gizler
    if (W.labelsEl) W.labelsEl.style.display = 'none';
    const show = new Set();
    c.t = (c.t || 0) + dt;
    const a = this.aim(c, x, show, dt);
    let az = c.az, elv = c.el;
    if (a) { az = a.az; elv = a.el; } else c.az += (c.spin || 0) * dt;
    for (const k in this.pins) if (!show.has(k)) this.pins[k].hidden = true;
    this.frameExtra(c, x);
    this.viewOffset(W);
    // dikey ekran (telefon): yatay görüş dar, cisim ve sistem sığsın diye uzaklaşılır
    const asp = W.camera ? W.camera.aspect : 1.6, dist = Math.max(c.dist * (asp < 1 ? this.portraitScale(c, asp) : 1), this.yanSigdir(W, c));
    const cur = W.cam, k = 1 - Math.exp(-dt / 0.45), wrap = (q) => Math.atan2(Math.sin(q), Math.cos(q));
    if (cur.mode !== c.mode || (c.focus && cur.focus !== c.focus)) Object.assign(cur, { mode: c.mode, az, el: elv, dist }, c.focus ? { focus: c.focus } : {});
    else Object.assign(cur, { az: cur.az + wrap(az - cur.az) * k, el: cur.el + (elv - cur.el) * k, dist: Math.exp(Math.log(cur.dist) + (Math.log(dist) - Math.log(cur.dist)) * k) });
    cur.auto = false; cur.userFov = false;                                            // elle yakınlaştırılmış görüş açısı brifinge taşınmaz
  }
  // kart yandayken sahnenin yarı genişliği (sigKm) karttan artan alana sığar; 56 piksel: işaretin adı
  yanSigdir(W, c) {
    const { w, h } = this.olcu || {}; if (!c.sigKm || !(w > 700) || this.root.classList.contains('is-intro')) return 0;
    const px = Math.max(60, (w - (this.card.offsetWidth || 432) - 14) / 2 - 56);
    return c.sigKm * (h / 2) / (Math.tan(W.camera.fov * Math.PI / 360) * px);
  }
  keepVisible() { return false; }
  aim() { return null; }
  frameExtra() {}
  portraitScale(c, asp) { return c.mode === 'SYSTEM' || c.mode === 'SOLAR' ? Math.min(2.2, 0.95 / asp) : 1.75; }
  // görüntü kaydırma (THREE.PerspectiveCamera.setViewOffset): cisim kartın arkasında kalmasın. Masaüstünde sağa (kart solda), telefonda yukarı
  // (sayfa altta; tam ekran listede kaydırma yok). Girişte başlık solda/altta: sahne sağa/yukarı. İşaretler aynı izdüşümle (project) yerinde kalır
  viewOffset(W, off = false) {
    const cam = W.camera, cv = W.canvas; if (!cam || !cv) return;
    const w = cv.clientWidth, h = cv.clientHeight; this.olcu = { w, h };                                      // karenin tek tuval ölçümü (placePin de kullanır)
    const narrow = w <= 700, intro = this.root.classList.contains('is-intro');
    let ox = 0, oy = 0;
    if (!off) {
      const sys = this.cam && (this.cam.mode === 'SYSTEM' || this.cam.wide), site = this.cam && this.cam.site;
      this.fitH = 0;
      if (narrow && this.cam && this.cam.fit && !intro && !this.full) {                    // fit: sahne kartın üstündeki boş alanın ortasına (bütün sistem, dokunarak seçim)
        const top = 64, bot = Math.max(top + 120, Math.min(h, this.card.getBoundingClientRect().top - cv.getBoundingClientRect().top));
        this.fitH = bot - top; oy = Math.round(h / 2 - (top + bot) / 2);
      } else if (narrow) { oy = intro ? Math.round(h * 0.2) : this.full ? 0 : Math.round(h * (site ? 0.27 : 0.21)); if (sys && !intro) ox = Math.round(w * 0.28); }      // telefonda Dünya–Ay: Dünya solda, Ay sağda sığar
      else ox = intro ? -Math.round(w * 0.16) : -Math.round(Math.min(260, ((this.card.offsetWidth || 432) + 14) / 2));
    }
    const k = [w, h, ox, oy].join(); if (k === this.vo) return; this.vo = k;
    if (!ox && !oy) cam.clearViewOffset(); else cam.setViewOffset(w, h, ox, oy, w, h);
    cam.updateProjectionMatrix();
  }
  hidePins() { for (const k in this.pins) this.pins[k].hidden = true; this.clearScene(); }
  clearScene() {}
  // ekran işareti: p (km, Dünya merkezli); cen verilirse p bir yüzey noktasıdır ve cismin arka yüzündeyse gizlenir.
  // o: { on (seçili), pick (dokununca seçer: düğme; null: şu an seçilemez), left (ad solda: komşu işaretler çakışmasın), up / down (ad üstte / altta: yakın işaretlerin adlarıyla çakışmasın) }
  // Gök cismi işareti (yüzey noktası değil, seçilemez) soluk ve küçük çizilir; seçilebilir işaretler (Lagrange noktaları, hedefler) seçilince vurgulanır.
  placePin(key, p, label, cen = null, o = {}) {
    const W = this.h.world, eye = W.eye, cam = W.camera;
    let n = this.pins[key];
    if (!n) { n = this.pins[key] = el(o.pick !== undefined ? 'button' : 'div', 'brief-pin' + (cen || o.pick !== undefined ? '' : ' body'), '<i></i><b></b>'); if (n.tagName === 'BUTTON') n.type = 'button'; this.root.insertBefore(n, this.card); }
    n.classList.toggle('on', !!o.on); n.classList.toggle('pick', !!o.pick); n.classList.toggle('up', !!o.up); n.classList.toggle('down', !!o.down); n.onclick = o.pick || null; if (n.tagName === 'BUTTON') { n.disabled = !o.pick && document.activeElement !== n; n.setAttribute('aria-pressed', String(!!o.on)); }
    if (!eye || !cam) { n.hidden = true; return; }
    const v = cam.position.clone().set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]).project(cam);
    let facing = true;
    if (cen) { const toEye = unit([eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]]), up = unit(E.sub(p, cen)); facing = toEye[0] * up[0] + toEye[1] * up[1] + toEye[2] * up[2] > 0.05; }
    if (!facing || v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) { n.hidden = true; return; }
    const { w: gw, h: gh } = this.olcu || (this.olcu = { w: W.canvas.clientWidth, h: W.canvas.clientHeight }), px = (v.x + 1) / 2 * gw;
    n.hidden = false; n.style.transform = `translate(${px.toFixed(1)}px, ${((1 - v.y) / 2 * gh).toFixed(1)}px)`;
    const b = n.querySelector('b'), tl = tr(label); if (b.textContent !== tl) b.textContent = tl;
    // ad genişliği yalnız ad, pencere ya da yazı tipi değişince ölçülür: işaret başına her karede ölçmek tarayıcıya her seferinde biçem hesabı yaptırırdı
    const ok = `${tl}|${gw}|${document.fonts ? document.fonts.status : ''}`; if (n.adK !== ok || !n.adW) { n.adK = ok; n.adW = b.offsetWidth; }
    // ad ekrana sığmıyorsa işaretin öbür yanına geçer (telefonda kenara düşen işaretler kesilmesin)
    const bw = n.adW + 24; n.classList.toggle('left', o.left ? px > bw : px + bw > gw);
  }
}
