// Kalkış canlandırmasını oynatır (Ay görevi › Uçuş): fizik worker'ı duraklatılır, ana iş parçacığı t_launch − 10 s'den yörüngeye girişe kadar
// ascent.js'in kinematik yolunu kendi saatiyle oynatır; tam roket (scene.setAscent) kademeleri gerçek zaman çizelgesine (rockets.js ascent) göre bırakır.
// Bitince görev girişten (fizik başlangıcı) sürer. Görev fiziği ve Δv hesapları değişmez.
import { buildAscent, scaleEvents, fmtMet } from './ascent.js';
import { rocketOf } from './rockets.js';
import { LEGACY_SITE } from './pads.js';
import { atmosphere, massState, sampleAt } from './ascentsim.js';
import { qMul } from './attitude.js';
import { directShot, autoWarp, timeline, SHOT_NAMES, SITES, siteEye, sight, ascentCallouts, labelRows, soundSpeed, TOWER_M } from './launchcam.js';
import { MU_E as MU, OMEGA_E as OMEGA, ellipsoidAlt } from './geo.js';
import { $ } from './uiutil.js';
import { fmt } from './format.js';
import { launchHour } from './weather.js';
import { isEn, t as cevir } from './i18n.js';
import { cloudState, wxSummary } from './clouds.js';
import { padKey } from './padmodels.js';

// (0,0,1) → d döndüren birim kuaterniyon [x, y, z, w]
function quatZto(d) {
  const c = d[2]; if (c < -0.999999) return [1, 0, 0, 0];
  const ax = [-d[1], d[0], 0], s = Math.sqrt((1 + c) * 2);
  return [ax[0] / s, ax[1] / s, ax[2] / s, s / 2];
}

const MINOR = new Set(['tw', 'm1', 'co', 'thr']);                  // zaman çizgisinde etiketsiz küçük noktalar (anons alt yazısı yeter)

// kalkış sahnesinin tanımı (scene.js setAscent / preloadAscent): roket (rockets.js) ve rampa ({ lat, lon, name })
const PROP = { saturnv: 'kerolox', f9: 'kerolox', fh: 'kerolox', generic: 'kerolox', sls: 'solid', vulcan: 'solid' };
export function ascentSpec(rk, pad) {
  const A = rk && rk.ascent; if (!A) return null;
  return { lv: A.lv, prop: PROP[A.lv] || 'kerolox', pad: A.lv === 'sls' ? 'ml' : 'concrete', padKey: padKey(pad.name || rk.pad), site: { lat: pad.lat, lon: pad.lon } };
}
export class AscentPlayer {
  constructor({ world, E, send, getDesign, getIns, getState, onEnd }) {
    this.world = world; this.E = E; this.send = send; this.getDesign = getDesign; this.getIns = getIns; this.getState = getState; this.onEnd = onEnd;
    this.active = false; this.starting = null; this.warp = 10; this.camUser = 'auto'; this.bar = $('#ascBar'); this.txt = $('#ascTxt'); this.credit = $('#ascCredit'); this.tele = $('#ascTele');
    this.bar.addEventListener('click', (e) => {
      const c = e.target.closest('[data-ascam]'); if (c) {
        this.camUser = c.dataset.ascam; if (this.world.cam.mode !== 'LAUNCH') Object.assign(this.world.cam, this.camLaunch); this.syncBar();
        // dokunmatikte ipucu (title) görünmez: kameranın ne gösterdiği yayın alt yazısında, ilk cümlesiyle
        if (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches && c.title) this.flash(c.title.split(/[;(]/)[0].trim(), 3200);
        return;
      }
      if (e.target.closest('[data-ascui]')) { this.cine = !this.cine; this.applyCine(); return; }
      const b = e.target.closest('[data-asc]'); if (!b) return;
      const v = b.dataset.asc; if (v === 'end') this.stop(); else { this.warp = +v; this.userWarp = true; this.syncBar(); }
    });
    // telemetri bandı: panellerle görünümde kontrol çubuğunun üstünde (çubuk atıfla iki satıra sarınca bant da yükselir); sinematik görünümde ekranın
    // altında — sol alttaki atıf bandın altına taşarsa bant atıfın üstüne çıkar (üst üste binmez)
    this.placeTele = () => {
      if (!this.tele || this.bar.hidden) return;
      if (document.body.classList.contains('launch-cine')) {
        const cr = this.credit && this.credit.textContent ? this.credit.getBoundingClientRect() : null, tw = this.tele.offsetWidth || 640;
        const clash = cr && cr.width > 0 && cr.right + 12 > (window.innerWidth - tw) / 2;
        this.tele.style.bottom = `${clash ? Math.round(window.innerHeight - cr.top + 10) : 30}px`; return;
      }
      const b = parseFloat(getComputedStyle(this.bar).bottom) || 92; this.tele.style.bottom = `${Math.round(b + this.bar.offsetHeight + 8)}px`;
    };
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.placeTele()).observe(this.bar);
    // sinematik görünüm: kontroller fare/dokunma/tuşla belirir, ~2,8 s sonra söner (üstüne gelince ya da odaktayken açık kalır)
    this.poke = (ms = 2800) => {
      if (!this.active) return;
      document.body.classList.add('asc-ui-on'); clearTimeout(this.pokeT);
      this.pokeT = setTimeout(() => document.body.classList.remove('asc-ui-on'), ms);
    };
    this.onPoke = () => this.poke();
    this.onResize = () => { this.placeTele(); this.placeLabels(); };
  }
  // sinematik kalkış (varsayılan): görev panelleri, üst gezinme ve alt denetimler gizlenir; ekranda sahne, yayın bandı ve olay alt yazıları kalır
  applyCine() {
    const on = this.active && this.cine;
    document.body.classList.toggle('launch-cine', on);
    const b = this.bar.querySelector('[data-ascui]'); if (b) { b.classList.toggle('on', !on); b.setAttribute('aria-pressed', String(!on)); }
    this.placeTele();
  }
  // yayın alt yazısı: olay adı bandın üstünde birkaç saniye görünür (Max-Q, ayrılmalar; açılışta roket ve rampa)
  flash(text, ms = 4200) {
    if (this.quiet) { if (this.onCue) this.onCue(text, ms); return; }                 // sessiz kip (sinematik fragman): alt yazı fragmanın bindirmesine gider
    const f = this.teleEl && this.teleEl.flash; if (!f) return;
    f.textContent = text; f.classList.add('on'); clearTimeout(this.flashT);
    this.flashT = setTimeout(() => f.classList.remove('on'), ms);
  }
  syncBar() {
    this.bar.querySelectorAll('[data-asc]').forEach((b) => b.classList.toggle('on', b.dataset.asc === String(this.warp)));
    this.bar.querySelectorAll('[data-ascam]').forEach((b) => b.classList.toggle('on', b.dataset.ascam === this.camUser));
  }
  // yayın tarzı telemetri bandı: aşama, yere göre hız (km/sa), irtifa, T+ saati ve olay zaman çizgisi (Max-Q, ayrılmalar, yörünge)
  buildTele() {
    // çıkış durumundan anonslar (kule geçildi, Mach 1, kademe motor kesmeleri; gaz değişimi varsa): zaman çizgisinde küçük nokta, geçilince alt yazı
    this.callouts = this.path.sim ? ascentCallouts({ samples: this.path.sim.samples, veh: this.A.veh, towerM: TOWER_M[this.A.lv] ?? TOWER_M.generic, tempK: (h) => atmosphere(h).T }) : [];
    this.coShown = new Set();
    const T = this.tele; if (!T || this.quiet) return;
    const tl = this.tl = timeline(this.A.events, this.path.sim && this.path.sim.maxQ, this.A.tIns, this.callouts), tEnd = this.A.tIns, t0 = -10;
    const x = (t) => ((t - t0) / (tEnd - t0) * 100).toFixed(2) + '%';            // uçlara yakın etiketler bandın içine doğru hizalanır (at-l, at-r)
    T.innerHTML = `<div class="at-row"><span class="at-st" id="atSt"></span><span class="at-k">HIZ</span><b id="atV">0</b><span class="at-u">km/sa</span><span class="at-k">İRTİFA</span><b id="atH">0</b><span class="at-u">km</span>`
      + `<b id="atT" class="at-t">T−00:10</b><span class="at-cam"><span id="atCam"></span><small id="atCamNote"></small></span></div>`
      + `<div class="at-row at-sub"><span class="at-k">MACH</span><i id="atM">—</i><span class="at-k">MENZİL</span><i id="atR">0</i><span class="at-u">km</span><span class="at-k">EKSENEL İVME</span><i id="atG">—</i><span class="at-u">g</span><span class="at-k">EYLEMSİZ HIZ</span><i id="atVi">—</i><span class="at-u">km/sa</span></div><div class="at-flash" id="atFlash"></div>`
      + `<div class="at-line"><i id="atFill"></i>${tl.map((e, i) => { const px = parseFloat(x(e.t)), edge = px > 80 ? ' at-r' : px < 20 ? ' at-l' : ''; return `<span class="at-ev at-${e.kind}${edge}${MINOR.has(e.kind) ? ' at-minor' : ''}" style="left:${x(e.t)}" data-i="${i}"><em>${cevir(e.name)}</em></span>`; }).join('')}<span class="at-ev at-zero" style="left:${x(0)}"></span></div><div class="at-next" id="atNext"></div>`;
    this.teleEl = { st: T.querySelector('#atSt'), v: T.querySelector('#atV'), h: T.querySelector('#atH'), t: T.querySelector('#atT'), m: T.querySelector('#atM'), r: T.querySelector('#atR'), g: T.querySelector('#atG'), vi: T.querySelector('#atVi'), fill: T.querySelector('#atFill'), ev: [...T.querySelectorAll('[data-i]')], cam: T.querySelector('#atCam'), note: T.querySelector('#atCamNote'), flash: T.querySelector('#atFlash'), next: T.querySelector('#atNext') };
    this.teleX = x; this.teleLast = 0; this.nextTxt = null; T.hidden = false; this.placeTele(); this.placeLabels();
  }
  // olay adları komşusuyla çakışmayan ilk sıraya (ölçülen genişlikle: dil ve ekran genişliği fark ettirir); dar ekranda adlar gizlidir, sıradaki olay ayrı satırda yazar
  placeLabels() {
    const T = this.tele; if (!T || T.hidden || !this.teleEl) return;
    const em = [...T.querySelectorAll('.at-ev:not(.at-minor) em')], R = em.map((e) => e.getBoundingClientRect()); if (!R.length || !R[0].width) return;
    const rows = labelRows(R.map((r) => [r.left, r.right])), n = Math.max(...rows) + 1;
    em.forEach((e, i) => { e.style.top = `${11 + 14 * Math.max(0, rows[i])}px`; e.style.visibility = rows[i] < 0 ? 'hidden' : ''; });
    T.querySelector('.at-line').style.marginBottom = `${10 + 14 * n}px`;
  }
  // T± görev saatidir (sol üst gösterge ve görev çizelgesiyle aynı); olay noktaları ve dolgu roketin uçuş zamanında (tasarım roketin giriş süresini kullandığından ikisi aynı)
  updTele(real, met, h, vRel, stageName, shot, X = null) {
    const E = this.teleEl; if (!E) return;
    const now = performance.now(); if (now - this.teleLast < 90) return; this.teleLast = now;            // ~11 Hz (yayın göstergesi gibi; her karede DOM yazılmaz)
    const k = Math.max(0, Math.floor(Math.abs(met))), sgn = met < 0 ? '−' : '+';                     // sol üst göstergeyle aynı yuvarlama (format.js fmtDur)
    E.t.textContent = `T${sgn}${String(Math.floor(k / 60)).padStart(2, '0')}:${String(k % 60).padStart(2, '0')}`;
    E.v.textContent = fmt(vRel * 3600, 0); E.h.textContent = fmt(h, h < 10 ? 1 : 0);
    if (X) { E.m.textContent = X.mach != null ? fmt(X.mach, X.mach < 10 ? 2 : 1) : '—'; E.r.textContent = fmt(X.down, X.down < 10 ? 1 : 0); E.g.textContent = X.gAx != null ? fmt(X.gAx, 2) : '—'; E.vi.textContent = fmt(X.vIn * 3600, 0); }
    E.st.textContent = stageName; E.fill.style.width = this.teleX(Math.max(-10, real)); E.cam.textContent = SHOT_NAMES[shot.shot] || ''; E.note.textContent = shot.note || '';
    this.tl.forEach((e, i) => E.ev[i].classList.toggle('done', real >= e.t));
    const ne = this.tl.find((e) => e.t > real && !MINOR.has(e.kind)), nx = ne ? `Sıradaki: ${ne.name} · ${fmtMet(ne.t)}` : '';
    if (nx !== this.nextTxt) { this.nextTxt = nx; E.next.textContent = nx; }
  }
  // opts.quiet: sinematik fragman kipi — kontrol çubuğu, yayın bandı ve panel gizleme yok (fragmanın kendi bindirmesi var), hızı fragman verir
  // (this.warp, userWarp), olay alt yazıları onCue(text, ms), görüntü atfı onCredit(text) ile iletilir; opts.from: başlangıç (kalkışa göre s, varsayılan −10)
  // kalkışı önceden hazırla (roket kimliği, rampa: pads.js siteOf ya da null = varsayılan LC-39B); tasarlanmış görevden: preloadDesign
  preload(rocketId, pad) { const p = pad || LEGACY_SITE; return this.world.preloadAscent ? this.world.preloadAscent(ascentSpec(rocketOf(rocketId), { lat: p.lat, lon: p.lon, name: p.name })) : null; }
  preloadDesign(D) {
    const L = D && D.LAUNCH; if (!L || this.active) return null;
    const rk = rocketOf(D.STAGES && D.STAGES[0] ? D.STAGES[0].rocket : null);
    return this.world.preloadAscent ? this.world.preloadAscent(ascentSpec(rk, { lat: L.lat ?? LEGACY_SITE.lat, lon: L.lon ?? LEGACY_SITE.lon, name: L.site })) : null;
  }
  // → true başladı, false başlatılamaz, null yüklenirken stop() ile vazgeçildi
  async start(opts = {}) {
    const D = this.getDesign(), ins = this.getIns(), base = this.getState();
    if (this.active || this.starting || !D || !ins || !base) return false;          // starting: model yüklenirken ikinci başlatma (çift tıklama) yok sayılır
    this.quiet = !!opts.quiet; this.onCue = opts.onCue || null; this.onCredit = opts.onCredit || null; this.lastCredit = null;
    const L = D.LAUNCH, rk = rocketOf(D.STAGES && D.STAGES[0] ? D.STAGES[0].rocket : null), A = rk.ascent;
    if (!A) return false;
    const site = { lat: L.lat ?? LEGACY_SITE.lat, lon: L.lon ?? LEGACY_SITE.lon };
    this.path = buildAscent({ site, tLaunch: L.t_launch, ins, icrfToItrf: this.E.earthIcrfToItrf, rE: this.E.R_E, veh: A.veh, tInsReal: A.tIns, inc: D.inc });
    this.events = scaleEvents(A.events, A.tIns, this.path.T); this.A = A; this.rk = rk; this.ad = rk.arac || rk.name; this.base = base;
    this.t = L.t_launch + (opts.from ?? -10); this.lastMsg = '';
    this.send({ cmd: 'pause', on: true });
    const cam = this.camRef = this.world.cam; this.camPrev = { mode: cam.mode, auto: cam.auto, dist: cam.dist, el: cam.el, az: cam.az };
    // kamera: yerden izleme → takip (scene.js LAUNCH); takipte roketin arkasında, biraz yanda ve üstte
    Object.assign(cam, { auto: false, mode: 'LAUNCH', dist: rk.ascent.lv === 'saturnv' || rk.ascent.lv === 'sls' || rk.ascent.lv === 'fh' ? 0.34 : 0.24, el: 0.12, az: Math.PI + 0.45 });
    this.camLaunch = { auto: false, mode: 'LAUNCH', dist: cam.dist, el: cam.el, az: cam.az };      // başka kameraya geçilip kalkış kamerası seçilince dönülecek görünüm
    // uçuş yönü (rampada yatay, doğu/kuzey bileşenleriyle): yer kamerası buna dik durur; rampa Dünya ile döndükçe aynı bileşenlerle yeniden kurulur
    { const d0 = this.path.padAt(L.t_launch), d1 = ins.r.map((c) => c / Math.hypot(...ins.r)), k = d0[0] * d1[0] + d0[1] * d1[1] + d0[2] * d1[2], hz = d1.map((c, i) => c - k * d0[i]);
      const e = [-d0[1], d0[0], 0], en = Math.hypot(...e), ea = e.map((c) => c / en), na = [d0[1] * ea[2] - d0[2] * ea[1], d0[2] * ea[0] - d0[0] * ea[2], d0[0] * ea[1] - d0[1] * ea[0]];
      const ke = hz[0] * ea[0] + hz[1] * ea[1] + hz[2] * ea[2], kn = hz[0] * na[0] + hz[1] * na[1] + hz[2] * na[2], kk = Math.hypot(ke, kn) || 1; this.drEN = [ke / kk, kn / kk]; }
    // kalkış gerçek hızda (×1) izlenir; T+20 s'den sonra ×10, kademe ayrılmaları ×2 (kullanıcı hız seçtiyse dokunulmaz) — launchcam.autoWarp
    this.warp = 1; this.userWarp = this.quiet; this.camUser = 'auto';
    // kalkıştaki alev: birinci kademenin yakıtı (Saturn V S-IC, Falcon: gazyağı; SLS, Vulcan: katı iticiler baskın)
    // rampa: SLS'te NASA Mobile Launcher, diğerlerinde beton platform; çevresi Sentinel-2 görüntüsü
    const yuk = this.starting = { iptal: false, bitti: null, son: null }; yuk.son = new Promise((r) => { yuk.bitti = r; });
    try { await this.world.setAscent(ascentSpec(rk, { ...site, name: L.site })); if (yuk.iptal) await this.world.setAscent(null); }
    finally { this.starting = null; if (yuk.iptal) this.kameraDon(); yuk.bitti(); }
    if (yuk.iptal) return null;
    this.debris = []; this.debId = 0; this.done = new Set(); this.prevCut = 0; this.hiddenNow = [];
    this.active = true; this.lastEv = null; this.qShown = false; this.buildTele();      // model yüklendikten sonra oynamaya başla
    if (!this.quiet) {
      this.bar.hidden = false; this.syncBar();
      this.cine = true; this.applyCine(); this.poke(4500);
      for (const ev of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(ev, this.onPoke, { passive: true });
      window.addEventListener('resize', this.onResize);
    }
    this.flash(`${this.ad} · ${L.site || rk.pad || ''}`.replace(/ · $/, ''), 5000);
    // kalkış saatinin gerçek havası (Open-Meteo): bulut katmanları, pus; gelmezse açık hava kalır ve nedeni alt yazıda
    const tMs = this.E.utcMsFromT ? this.E.utcMsFromT(L.t_launch) : null;
    const yol = this.path;                                                             // geç gelen yanıt sonraki kalkışa uygulanmaz
    if (tMs != null) launchHour(site.lat, site.lon, tMs).then((r) => {
      if (!this.active || this.path !== yol) return;
      const c = cloudState(r.h); if (this.world.setAscentWeather) this.world.setAscentWeather(c);
      setTimeout(() => { if (this.active && this.path === yol) this.flash(r.h ? wxSummary(c, isEn) : `Hava verisi yok (${/limit|429|sınır/i.test(r.why || '') ? 'istek sınırı' : String(r.why || '').slice(0, 40)}): açık hava`, 4500); }, 5200);
    });
    return true;
  }
  // çizim konumu: sahnede Dünya küre (R_E), rampa ise WGS-84 elipsoidinde — alçakta küre yüzeyine yaslanır (20 km'de söner); telemetri gerçek konumu kullanır
  drawR(r) { const u = Math.hypot(...r), h = u - this.path.R0, lift = (this.E.R_E - this.path.R0) * Math.max(0, 1 - h / 20); return r.map((c) => c * (1 + lift / u)); }
  // ayrılan kademe: ayrılma anındaki durumdan balistik (ters kare çekim + dönen havada sürüklenme, β ≈ 2000 kg/m²), geriye 4 m/s ayrılma itişi, yavaş takla
  propagate(d, dt) {
    for (let left = dt; left > 1e-6;) {
      const h_ = Math.min(0.5, left), r = d.r, v = d.v, R = Math.hypot(...r), alt = R - this.path.R0;
      if (alt < 0) { d.gone = true; return; }
      const va = [v[0] + OMEGA * r[1], v[1] - OMEGA * r[0], v[2]], sp = Math.hypot(...va), rho = atmosphere(alt).rho, D = 0.5 * rho * (sp * 1000) ** 2 / 2000 / 1000;
      const g = MU / (R * R * R);
      for (let k = 0; k < 3; k++) { v[k] += h_ * (-g * r[k] - (sp > 0 ? D * va[k] / sp : 0)); r[k] += h_ * v[k]; }
      left -= h_;
    }
  }
  // kare: canlandırma durumu (scene.update'e giden x)
  tick(dt) {
    const P = this.path, k0 = this.A.tIns / P.T;                                        // canlandırma süresi → gerçek uçuş süresi
    const dts = dt * this.warp; this.t += dts;
    if (this.t >= P.tIns) { this.stop(); return null; }
    const s = P.at(this.t), met = this.t - P.tLaunch, real = met * this.A.tIns / P.T, q = quatZto(s.dir);
    this.real = real;                                                                 // gerçek uçuş zamanı (kalkışa göre s): fragman hızı buna göre verir
    let cut = 0; const hidden = new Set(); let last = null;
    for (const e of this.events) if (met >= e.tScaled) {
      if (e.cut != null) cut = Math.max(cut, e.cut); if (e.part) hidden.add(e.part); last = e;
      if (!this.done.has(e)) {                                                       // yeni ayrılma: parça kendi balistik yoluna
        this.done.add(e);
        const back = s.dir.map((c) => -0.004 * c);
        // kimlik tekil ve artan: listedeki sıradan (length + 1) türetilseydi yere düşüp silinen bir parçanın kimliği sonraki ayrılmaya geçer, sahne o kimliğin
        // eski modelini (ör. birinci kademe) yeni parçanın yerinde gökyüzünde yeniden gösterirdi
        this.debris.push({ id: ++this.debId, lo: this.prevCut, hi: e.cut ?? 0, part: e.part || null, hidden: [...hidden].filter((p) => p !== e.part),
          r: s.r.slice(), v: s.v.map((c, k) => c / k0 + back[k]), q0: q, age: 0, spin: 0.15 + 0.1 * Math.random() });
        if (e.cut != null) this.prevCut = e.cut;
      }
    }
    // parçalar gerçek zamanda uçar: yolun hızı canlandırma saniyesi başınadır (s.v), çekim gerçek saniyede; canlandırma gerçek uçuştan kısa/uzunsa (k0 ≠ 1)
    // aynı zaman ölçeğinde birleştirilmezse kademe fazla yükselip aracın üstüne çıkar ve bir süre sonra gökyüzünde yeniden belirirdi
    for (const d of this.debris) { this.propagate(d, dts * k0); d.age += dts * k0; }
    this.debris = this.debris.filter((d) => !d.gone && d.age < 900);
    const up = s.up, h = s.h;
    // rampa çerçevesi (Dünya ile döner) ve Güneş'in araca göre yüksekliği
    const pu = P.padAt(this.t), east = (() => { const e = [-pu[1], pu[0], 0], n = Math.hypot(...e); return e.map((c) => c / n); })(), north = [pu[1] * east[2] - pu[2] * east[1], pu[2] * east[0] - pu[0] * east[2], pu[0] * east[1] - pu[1] * east[0]];
    const sun = this.E.sunPos(this.t), sd = [sun[0] - s.r[0], sun[1] - s.r[1], sun[2] - s.r[2]], sn = Math.hypot(...sd), sunUp = (sd[0] * up[0] + sd[1] * up[1] + sd[2] * up[2]) / sn;
    const half = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
    const st = s.stage != null && s.stage >= 0 ? s.stage : 0, thrNow = met >= 0 && (s.stage == null || s.stage >= 0) ? 1 : 0;   // kademe arası süzülmede motor sönük
    // yayın kurgusu (launchcam.js): çekim seçimi ve otomatik hız
    // gerçek kameralar: yer izleme montajı ve takip uçağı rampa çerçevesinde sabit; roketi yalnız ufkun üstündeyken görürler (launchcam.js)
    const dr = east.map((c, i) => c * this.drEN[0] + north[i] * this.drEN[1]), padP = { pos: pu.map((c) => c * this.E.R_E), up: pu, dr }, rv = this.drawR(s.r);
    const see = { track: sight(siteEye(padP, SITES.track), rv, this.E.R_E), air: sight(siteEye(padP, SITES.air), rv, this.E.R_E) };
    const shot = directShot({ met: real, events: this.A.events, maxQ: P.sim && P.sim.maxQ, user: this.camUser, see });
    if (!this.userWarp) { const w = autoWarp(real, shot.slow); if (w !== this.warp) { this.warp = w; this.syncBar(); } }
    const vRel = s.sim ? s.sim.v : s.vRel ? Math.hypot(...s.vRel) : 0;                  // fiziksel yolda benzetimin hızı (çizilen yolun yayı giriş noktasına ölçekli; ascent.js)
    // gösterge değerleri: irtifa HUD ile aynı tanım (WGS-84, gerçek kutup; yol yüksekliği h rampa yarıçapına göredir ve girişte görev irtifasından ~70 m sapardı),
    // Mach, yer menzili, eksenel (hissedilen) ivme, eylemsiz hız (görev fiziğine geçişte gösterge bununla sürer)
    const hG = Math.max(0, ellipsoidAlt(s.r, this.E.earthIcrfToItrf(this.t)[2])), X = this.ascX(s, real, met, hG, vRel);
    const nSep = (this.A.events || []).filter((e) => e.cut != null && real >= e.t).length;                // kademe süzülmesinde de doğru kademe
    this.updTele(real, met, hG, vRel, met < 0 ? 'GERİ SAYIM' : `${nSep + 1}. KADEME`, shot, X);
    this.world.ascentFrame({ cut, hidden, thr: thrNow, h, pAmb: atmosphere(h).p, sunUp, prop: (this.A.props || [])[st], shot, met: real, dtFlight: dts * k0, q: s.q || 0,
      sunDir: sd.map((c) => c / sn), upV: up,
      pad: { pos: padP.pos, east, north, up: pu, dr },
      debris: this.debris.map((d) => ({ id: d.id, lo: d.lo, hi: d.hi, part: d.part, hidden: d.hidden, r: this.drawR(d.r), q: qMul(d.q0, half(d.spin * d.age * 0.02)) })) });
    // canlandırma gerçek zamanlıdır (tasarım roketin kendi giriş süresini kullanır: design.js ascentTime); eski bir tasarımda süre farklıysa gerçek uçuş zamanı da yazılır
    const scaled = Math.abs(k0 - 1) > 0.005, msg = met < 0 ? `${this.ad} rampada · T−${Math.floor(-met)} s`
      : scaled ? `${this.ad} · gerçek uçuşta ${fmtMet(real)}${last ? ` · ${last.name} (${fmtMet(last.t)})` : ''}` : `${this.ad}${last ? ` · ${last.name} (${fmtMet(last.t)})` : ''}`;
    const mq = P.sim && P.sim.maxQ, nearQ = mq && Math.abs(real - mq.t) < 6 ? ` · MAX-Q ${(mq.q / 1000).toFixed(0)} kPa` : '';
    for (const c of this.callouts || []) if (real >= c.t && real < c.t + 8 && !this.coShown.has(c)) { this.coShown.add(c); this.flash(c.name, 3000); }   // anonslar (kule, Mach 1, motor kesme)
    if (last && last !== this.lastEv) { this.lastEv = last; this.flash(last.name); }                            // yeni olay: yayın alt yazısı
    else if (mq && !this.qShown && real >= mq.t && real < mq.t + 20) { this.qShown = true; this.flash(`MAX-Q · ${(mq.q / 1000).toFixed(0)} kPa`); }
    const full = msg + ` · irtifa ${fmt(hG, hG < 10 ? 1 : 0)} km` + (s.q != null && met > 0 && h < 100 ? ` · q ${fmt(s.q / 1000, 1)} kPa` : '') + nearQ;
    if (full !== this.lastMsg) { this.txt.textContent = full; this.lastMsg = full; }
    const cr = this.world.asc && h < 40 ? this.world.asc.credit : '';
    if (this.quiet) { if (cr !== this.lastCredit) { this.lastCredit = cr; if (this.onCredit) this.onCredit(cr); } }      // sessiz kip: atıf fragmanın bindirmesinde
    else if (this.credit && this.credit.textContent !== cr) { this.credit.textContent = cr; this.placeTele(); }
    const x = { ...this.base, t: this.t, r: s.r, v: s.v, q, k: 0, thr: 0, phase: 'KALKIS', debris: [], local: null, att: null };
    // gösterge (ui.js hud): kalkışta roketin kendi değerleri — yere göre hız (bantla aynı), yaklaşık kütle (kalkış kütlesi × model oranı), yanan kademenin
    // kalan yakıtı, itki; görev aracının (yörüngede başlayan fizik) kütlesi ve yakıtı değil
    const veh = this.A.veh, ms = veh ? massState(veh, real) : null;
    // yakıt satırı: yanan kademe (kalan yakıt oranı); kademe arası süzülmede ateşlenecek kademe (dolu), son yanma bittiyse son kademe
    const lastT1 = veh ? veh.stages[veh.stages.length - 1].t1 : 0, burning = met < 0 || (ms && ms.si >= 0), after = !burning && real >= lastT1;
    const asc = { spd: vRel, ...X, m: ms && veh.m0 && met >= 0 ? veh.m0 * 1000 * ms.frac : veh && veh.m0 ? veh.m0 * 1000 : null, thr: thrNow,
      stage: burning ? 'Yanan kademe' : after ? 'Son kademe' : 'Sıradaki kademe', left: met < 0 ? 1 : burning ? ms.left : after ? null : 1 };
    this.hud = { ...x, altKm: hG, asc }; return { ...x, r: this.drawR(s.r) };
  }
  // kalkış göstergesinin türetilmiş değerleri: Mach (yere göre hız / ses hızı; U.S. Standard Atmosphere 1976, 86 km'ye dek), yer menzili (benzetimin yayı − Dünya dönüşü;
  // fiziksel yol yoksa rampa ile alt nokta arası), eksenel ivme (benzetimin hız türevi − yerçekimi: itki − sürüklenme, g₀ biriminde; kademe arası süzülmede ~0), eylemsiz hız (km/s)
  ascX(s, real, met, hG, vRel) {
    const P = this.path, u = s.r.map((c) => c / Math.hypot(...s.r)), pad = P.padAt(this.t);
    const down = s.sim ? s.sim.down : P.R0 * Math.acos(Math.max(-1, Math.min(1, u[0] * pad[0] + u[1] * pad[1] + u[2] * pad[2])));
    const mach = met > 0 && hG < 86 ? vRel / soundSpeed(atmosphere(hG).T) : met > 0 ? null : 0;
    let gAx = met > 0 ? null : 1;
    if (met > 0 && P.sim) {
      const a = sampleAt(P.sim.samples, real - 0.5), b = sampleAt(P.sim.samples, real + 0.5), dt = (b.t - a.t) || 1, r = 0.5 * (a.r + b.r), vr = 0.5 * (a.vr + b.vr), vt = 0.5 * (a.vt + b.vt);
      const ar = (b.vr - a.vr) / dt - vt * vt / r + MU / (r * r), at = (b.vt - a.vt) / dt + vr * vt / r;
      gAx = Math.hypot(ar, at) / 9.80665e-3;
    }
    return { mach, down, gAx, vIn: s.sim ? s.sim.vi : Math.hypot(...s.v) };
  }
  // kalkıştan önceki kamera, kalkışın açıldığı motorun kamera nesnesine geri yazılır (bu arada alan değiştiyse world.cam başka nesnedir);
  // kalkış kamerasından çıkılmışsa (kullanıcı ya da fragman başka kamera kurduysa) dokunulmaz
  kameraDon() { const c = this.camRef; if (c && c.mode === 'LAUNCH') Object.assign(c, this.camPrev); }
  // oynarken durdurur; model yüklenirken başlatmayı geçersiz kılar. Dönünce yeni kalkış başlatılabilir
  async stop() {
    const yuk = this.starting;
    if (yuk) { yuk.iptal = true; await yuk.son; return; }
    if (!this.active) return;
    this.active = false; this.bar.hidden = true; if (this.tele) this.tele.hidden = true; this.teleEl = null;
    for (const ev of ['pointermove', 'pointerdown', 'keydown']) window.removeEventListener(ev, this.onPoke);
    window.removeEventListener('resize', this.onResize); clearTimeout(this.pokeT); clearTimeout(this.flashT);
    document.body.classList.remove('launch-cine', 'asc-ui-on');
    await this.world.setAscent(null);
    this.kameraDon();
    this.onEnd && this.onEnd({ quiet: this.quiet });
  }
}
