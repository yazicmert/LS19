// Kalkışın yayın bandı ve kontrol çubuğu (ascentplay.js'ten ayrıldı; AscentPlayer'a karıştırılır): telemetri bandı, olay zaman çizgisi, alt yazılar, kamera ve hız düğmeleri,
// sinematik görünümde denetimlerin belirip sönmesi. Bandın değerlerini her karede ascentstep.js verir (updTele).
import { fmtMet } from './ascent.js';
import { atmosphere } from './ascentsim.js';
import { timeline, SHOT_NAMES, ascentCallouts, labelRows, TOWER_M } from './launchcam.js';
import { fmt } from './format.js';
import { t as cevir } from './i18n.js';

const MINOR = new Set(['tw', 'm1', 'co', 'thr']);                  // zaman çizgisinde etiketsiz küçük noktalar (anons alt yazısı yeter)
const GERI_SAYIM = -10;                                            // bandın zaman çizgisinin başı (kalkışa göre s)
const DENETIM_OLAYLARI = ['pointermove', 'pointerdown', 'keydown'];
// bandın değiştirilen öğeleri: this.teleEl anahtarı → kimlik
const OGELER = { st: 'atSt', v: 'atV', h: 'atH', t: 'atT', m: 'atM', r: 'atR', g: 'atG', vi: 'atVi', fill: 'atFill', cam: 'atCam', note: 'atCamNote', flash: 'atFlash', next: 'atNext' };
const iki = (x) => String(x).padStart(2, '0');

function olayNoktasi(e, i, x) {
  const px = parseFloat(x(e.t)), edge = px > 80 ? ' at-r' : px < 20 ? ' at-l' : '';            // uçlara yakın etiketler bandın içine doğru hizalanır (at-l, at-r)
  return `<span class="at-ev at-${e.kind}${edge}${MINOR.has(e.kind) ? ' at-minor' : ''}" style="left:${x(e.t)}" data-i="${i}"><em>${cevir(e.name)}</em></span>`;
}
const bantHtml = (tl, x) => '<div class="at-row"><span class="at-st" id="atSt"></span>'
  + '<span class="at-k">HIZ</span><b id="atV">0</b><span class="at-u">km/sa</span><span class="at-k">İRTİFA</span><b id="atH">0</b><span class="at-u">km</span>'
  + '<b id="atT" class="at-t">T−00:10</b><span class="at-cam"><span id="atCam"></span><small id="atCamNote"></small></span></div>'
  + '<div class="at-row at-sub"><span class="at-k">MACH</span><i id="atM">—</i><span class="at-k">MENZİL</span><i id="atR">0</i><span class="at-u">km</span>'
  + '<span class="at-k">EKSENEL İVME</span><i id="atG">—</i><span class="at-u">g</span><span class="at-k">EYLEMSİZ HIZ</span><i id="atVi">—</i><span class="at-u">km/sa</span></div>'
  + '<div class="at-flash" id="atFlash"></div>'
  + `<div class="at-line"><i id="atFill"></i>${tl.map((e, i) => olayNoktasi(e, i, x)).join('')}<span class="at-ev at-zero" style="left:${x(0)}"></span></div><div class="at-next" id="atNext"></div>`;

export class AscentBand {
  // ---------------------------------------------------------------- kontrol çubuğu
  bagla() {
    this.bar.addEventListener('click', (e) => this.tiklandi(e));
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.placeTele()).observe(this.bar);
    this.onPoke = () => this.poke();
    this.onResize = () => { this.placeTele(); this.placeLabels(); };
  }
  tiklandi(e) {
    const c = e.target.closest('[data-ascam]');
    if (c) { this.kameraSec(c); return; }
    if (e.target.closest('[data-ascui]')) { this.cine = !this.cine; this.applyCine(); return; }
    const b = e.target.closest('[data-asc]');
    if (!b) return;
    if (b.dataset.asc === 'end') { this.stop(); return; }
    this.warp = +b.dataset.asc; this.userWarp = true;
    this.syncBar();
  }
  kameraSec(c) {
    this.camUser = c.dataset.ascam;
    if (this.world.cam.mode !== 'LAUNCH') Object.assign(this.world.cam, this.camLaunch);
    this.syncBar();
    // dokunmatikte ipucu (title) görünmez: kameranın ne gösterdiği yayın alt yazısında, ilk cümlesiyle
    if (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches && c.title) this.flash(c.title.split(/[;(]/)[0].trim(), 3200);
  }
  syncBar() {
    this.bar.querySelectorAll('[data-asc]').forEach((b) => b.classList.toggle('on', b.dataset.asc === String(this.warp)));
    this.bar.querySelectorAll('[data-ascam]').forEach((b) => b.classList.toggle('on', b.dataset.ascam === this.camUser));
  }
  arayuzuAc() {
    this.bar.hidden = false; this.syncBar();
    this.cine = true; this.applyCine(); this.poke(4500);
    for (const ev of DENETIM_OLAYLARI) window.addEventListener(ev, this.onPoke, { passive: true });
    window.addEventListener('resize', this.onResize);
  }
  arayuzuKapat() {
    this.bar.hidden = true;
    if (this.tele) this.tele.hidden = true;
    this.teleEl = null;
    for (const ev of DENETIM_OLAYLARI) window.removeEventListener(ev, this.onPoke);
    window.removeEventListener('resize', this.onResize);
    clearTimeout(this.pokeT); clearTimeout(this.flashT);
    document.body.classList.remove('launch-cine', 'asc-ui-on');
  }
  // sinematik görünüm: kontroller fare/dokunma/tuşla belirir, ~2,8 s sonra söner (üstüne gelince ya da odaktayken açık kalır)
  poke(ms = 2800) {
    if (!this.active) return;
    document.body.classList.add('asc-ui-on');
    clearTimeout(this.pokeT);
    this.pokeT = setTimeout(() => document.body.classList.remove('asc-ui-on'), ms);
  }
  // sinematik kalkış (varsayılan): görev panelleri, üst gezinme ve alt denetimler gizlenir; ekranda sahne, yayın bandı ve olay alt yazıları kalır
  applyCine() {
    const on = this.active && this.cine, b = this.bar.querySelector('[data-ascui]');
    document.body.classList.toggle('launch-cine', on);
    if (b) { b.classList.toggle('on', !on); b.setAttribute('aria-pressed', String(!on)); }
    this.placeTele();
  }

  // ---------------------------------------------------------------- yayın alt yazısı ve bandın yeri
  // olay adı bandın üstünde birkaç saniye görünür (Max-Q, ayrılmalar; açılışta roket ve rampa)
  flash(text, ms = 4200) {
    if (this.quiet) { if (this.onCue) this.onCue(text, ms); return; }                 // sessiz kip (sinematik fragman): alt yazı fragmanın bindirmesine gider
    const f = this.teleEl && this.teleEl.flash;
    if (!f) return;
    f.textContent = text; f.classList.add('on');
    clearTimeout(this.flashT);
    this.flashT = setTimeout(() => f.classList.remove('on'), ms);
  }
  // panellerle görünümde kontrol çubuğunun üstünde (çubuk atıfla iki satıra sarınca bant da yükselir); sinematik görünümde ekranın altında
  placeTele() {
    if (!this.tele || this.bar.hidden) return;
    if (document.body.classList.contains('launch-cine')) { this.tele.style.bottom = `${this.sinemaAlti()}px`; return; }
    const b = parseFloat(getComputedStyle(this.bar).bottom) || 92;
    this.tele.style.bottom = `${Math.round(b + this.bar.offsetHeight + 8)}px`;
  }
  // sol alttaki atıf bandın altına taşarsa bant atıfın üstüne çıkar (üst üste binmez)
  sinemaAlti() {
    if (!this.credit || !this.credit.textContent) return 30;
    const cr = this.credit.getBoundingClientRect(), tw = this.tele.offsetWidth || 640;
    const clash = cr.width > 0 && cr.right + 12 > (window.innerWidth - tw) / 2;
    return clash ? Math.round(window.innerHeight - cr.top + 10) : 30;
  }
  // olay adları komşusuyla çakışmayan ilk sıraya (ölçülen genişlikle: dil ve ekran genişliği fark ettirir); dar ekranda adlar gizlidir, sıradaki olay ayrı satırda yazar
  placeLabels() {
    const T = this.tele;
    if (!T || T.hidden || !this.teleEl) return;
    const em = [...T.querySelectorAll('.at-ev:not(.at-minor) em')], R = em.map((e) => e.getBoundingClientRect());
    if (!R.length || !R[0].width) return;
    const rows = labelRows(R.map((r) => [r.left, r.right])), n = Math.max(...rows) + 1;
    em.forEach((e, i) => {
      e.style.top = `${11 + 14 * Math.max(0, rows[i])}px`;
      e.style.visibility = rows[i] < 0 ? 'hidden' : '';
    });
    T.querySelector('.at-line').style.marginBottom = `${10 + 14 * n}px`;
  }

  // ---------------------------------------------------------------- telemetri bandı: aşama, yere göre hız (km/sa), irtifa, T+ saati ve olay zaman çizgisi (Max-Q, ayrılmalar, yörünge)
  buildTele() {
    const { A, path } = this, T = this.tele;
    // çıkış durumundan anonslar (kule geçildi, Mach 1, kademe motor kesmeleri; gaz değişimi varsa): zaman çizgisinde küçük nokta, geçilince alt yazı
    this.callouts = path.sim ? ascentCallouts({ samples: path.sim.samples, veh: A.veh, towerM: TOWER_M[A.lv] ?? TOWER_M.generic, tempK: (h) => atmosphere(h).T }) : [];
    this.coShown = new Set();
    if (!T || this.quiet) return;
    const x = (t) => ((t - GERI_SAYIM) / (A.tIns - GERI_SAYIM) * 100).toFixed(2) + '%';
    this.tl = timeline(A.events, path.sim && path.sim.maxQ, A.tIns, this.callouts);
    T.innerHTML = bantHtml(this.tl, x);
    this.teleEl = { ev: [...T.querySelectorAll('[data-i]')] };
    for (const [k, id] of Object.entries(OGELER)) this.teleEl[k] = T.querySelector('#' + id);
    this.teleX = x; this.teleLast = 0; this.nextTxt = null;
    T.hidden = false;
    this.placeTele(); this.placeLabels();
  }
  // T± görev saatidir (sol üst gösterge ve görev çizelgesiyle aynı); olay noktaları ve dolgu roketin uçuş zamanında (tasarım roketin giriş süresini kullandığından ikisi aynı)
  updTele(real, met, h, vRel, stageName, shot, X) {
    const E = this.teleEl, now = performance.now();
    if (!E || now - this.teleLast < 90) return;                                                     // ~11 Hz (yayın göstergesi gibi; her karede DOM yazılmaz)
    this.teleLast = now;
    const k = Math.max(0, Math.floor(Math.abs(met)));                                               // sol üst göstergeyle aynı yuvarlama (format.js fmtDur)
    E.t.textContent = `T${met < 0 ? '−' : '+'}${iki(Math.floor(k / 60))}:${iki(k % 60)}`;
    E.v.textContent = fmt(vRel * 3600, 0); E.h.textContent = fmt(h, h < 10 ? 1 : 0);
    this.ikinciSatir(X);
    E.st.textContent = stageName; E.fill.style.width = this.teleX(Math.max(GERI_SAYIM, real));
    E.cam.textContent = SHOT_NAMES[shot.shot] || ''; E.note.textContent = shot.note || '';
    this.olaylariIsaretle(real);
  }
  ikinciSatir(X) {
    const E = this.teleEl;
    E.m.textContent = X.mach != null ? fmt(X.mach, X.mach < 10 ? 2 : 1) : '—';
    E.r.textContent = fmt(X.down, X.down < 10 ? 1 : 0);
    E.g.textContent = X.gAx != null ? fmt(X.gAx, 2) : '—';
    E.vi.textContent = fmt(X.vIn * 3600, 0);
  }
  olaylariIsaretle(real) {
    const E = this.teleEl;
    this.tl.forEach((e, i) => E.ev[i].classList.toggle('done', real >= e.t));
    const ne = this.tl.find((e) => e.t > real && !MINOR.has(e.kind)), nx = ne ? `Sıradaki: ${ne.name} · ${fmtMet(ne.t)}` : '';
    if (nx !== this.nextTxt) { this.nextTxt = nx; E.next.textContent = nx; }
  }
}
