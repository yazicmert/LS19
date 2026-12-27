// Kalkış canlandırmasını oynatır (Ay görevi › Uçuş): fizik worker'ı duraklatılır, ana iş parçacığı t_launch − 10 s'den yörüngeye girişe kadar
// ascent.js'in kinematik yolunu kendi saatiyle oynatır; tam roket (scene.setAscent) kademeleri gerçek zaman çizelgesine (rockets.js ascent) göre bırakır.
// Bitince görev girişten (fizik başlangıcı) sürer. Görev fiziği ve Δv hesapları değişmez.
// Burada başlatma ve durdurma vardır; kare hesabı ascentstep.js'te, yayın bandı ve düğmeler ascentband.js'te.
import { buildAscent, scaleEvents } from './ascent.js';
import { rocketOf } from './rockets.js';
import { LEGACY_SITE } from './pads.js';
import { $ } from './uiutil.js';
import { launchHour } from './weather.js';
import { isEn } from './i18n.js';
import { cloudState, wxSummary } from './clouds.js';
import { padKey } from './padmodels.js';
import { dot } from './vec3.js';
import { AscentBand } from './ascentband.js';
import { AscentStep, yatayEksenler } from './ascentstep.js';
import { mixin } from './mixin.js';

// kalkış sahnesinin tanımı (scene.js setAscent / preloadAscent): roket (rockets.js) ve rampa ({ lat, lon, name })
const PROP = { saturnv: 'kerolox', f9: 'kerolox', fh: 'kerolox', generic: 'kerolox', sls: 'solid', vulcan: 'solid' };
const BUYUK = new Set(['saturnv', 'sls', 'fh']);                   // takip kamerası büyük rokette daha uzakta başlar
export function ascentSpec(rk, pad) {
  const A = rk && rk.ascent;
  if (!A) return null;
  return { lv: A.lv, prop: PROP[A.lv] || 'kerolox', pad: A.lv === 'sls' ? 'ml' : 'concrete', padKey: padKey(pad.name || rk.pad), site: { lat: pad.lat, lon: pad.lon } };
}
const tasarimRoketi = (D) => rocketOf(D.STAGES && D.STAGES[0] ? D.STAGES[0].rocket : null);
// uçuş yönü (rampada yatay, doğu/kuzey bileşenleriyle): yer kamerası buna dik durur; rampa Dünya ile döndükçe aynı bileşenlerle yeniden kurulur
function ucusYonu(rampa, hedef) {
  const n = Math.hypot(...hedef), d = hedef.map((c) => c / n), k = dot(rampa, d), yatay = d.map((c, i) => c - k * rampa[i]);
  const { east, north } = yatayEksenler(rampa), dogu = dot(yatay, east), kuzey = dot(yatay, north), boy = Math.hypot(dogu, kuzey) || 1;
  return [dogu / boy, kuzey / boy];
}
function havaYazisi(r, c) {
  if (r.h) return wxSummary(c, isEn);
  return `Hava verisi yok (${/limit|429|sınır/i.test(r.why || '') ? 'istek sınırı' : String(r.why || '').slice(0, 40)}): açık hava`;
}

export class AscentPlayer {
  constructor({ world, E, send, getDesign, getIns, getState, onEnd }) {
    Object.assign(this, { world, E, send, getDesign, getIns, getState, onEnd });
    this.active = false; this.starting = null; this.warp = 10; this.camUser = 'auto';
    this.bar = $('#ascBar'); this.txt = $('#ascTxt'); this.credit = $('#ascCredit'); this.tele = $('#ascTele');
    this.bagla();
  }
  // kalkışı önceden hazırla (roket kimliği, rampa: pads.js siteOf ya da null = varsayılan LC-39B); tasarlanmış görevden: preloadDesign
  preload(rocketId, pad) {
    const p = pad || LEGACY_SITE;
    return this.world.preloadAscent ? this.world.preloadAscent(ascentSpec(rocketOf(rocketId), { lat: p.lat, lon: p.lon, name: p.name })) : null;
  }
  preloadDesign(D) {
    const L = D && D.LAUNCH;
    if (!L || this.active) return null;
    const rk = tasarimRoketi(D);
    return this.world.preloadAscent ? this.world.preloadAscent(ascentSpec(rk, { lat: L.lat ?? LEGACY_SITE.lat, lon: L.lon ?? LEGACY_SITE.lon, name: L.site })) : null;
  }

  // ---------------------------------------------------------------- başlatma: → true başladı, false başlatılamaz, null yüklenirken stop() ile vazgeçildi
  // opts.quiet: sinematik fragman kipi — kontrol çubuğu, yayın bandı ve panel gizleme yok (fragmanın kendi bindirmesi var), hızı fragman verir
  // (this.warp, userWarp), olay alt yazıları onCue(text, ms), görüntü atfı onCredit(text) ile iletilir; opts.from: başlangıç (kalkışa göre s, varsayılan −10)
  async start(opts = {}) {
    const D = this.getDesign(), ins = this.getIns(), base = this.getState();
    if (this.active || this.starting || !D || !ins || !base) return false;          // starting: model yüklenirken ikinci başlatma (çift tıklama) yok sayılır
    this.quiet = !!opts.quiet; this.onCue = opts.onCue || null; this.onCredit = opts.onCredit || null; this.lastCredit = null;
    const L = D.LAUNCH, rk = tasarimRoketi(D);
    if (!rk.ascent) return false;
    const site = { lat: L.lat ?? LEGACY_SITE.lat, lon: L.lon ?? LEGACY_SITE.lon };
    this.base = base;
    this.yoluKur(D, ins, rk, site, opts.from ?? -10);
    this.send({ cmd: 'pause', on: true });
    this.kamerayiKur(rk.ascent.lv);
    // kalkış gerçek hızda (×1) izlenir; T+20 s'den sonra ×10, kademe ayrılmaları ×2 (kullanıcı hız seçtiyse dokunulmaz) — launchcam.autoWarp
    this.warp = 1; this.userWarp = this.quiet; this.camUser = 'auto';
    // kalkıştaki alev: birinci kademenin yakıtı (Saturn V S-IC, Falcon: gazyağı; SLS, Vulcan: katı iticiler baskın)
    // rampa: SLS'te NASA Mobile Launcher, diğerlerinde beton platform; çevresi Sentinel-2 görüntüsü
    const yuk = this.starting = { iptal: false, bitti: null, son: null };
    yuk.son = new Promise((r) => { yuk.bitti = r; });
    try {
      await this.world.setAscent(ascentSpec(rk, { ...site, name: L.site }));
      if (yuk.iptal) await this.world.setAscent(null);
    } finally { this.starting = null; if (yuk.iptal) this.kameraDon(); yuk.bitti(); }
    if (yuk.iptal) return null;
    this.oynatmayaBasla();                                                            // model yüklendikten sonra
    this.flash(`${this.ad} · ${L.site || rk.pad || ''}`.replace(/ · $/, ''), 5000);
    this.havayiIste(L, site);
    return true;
  }
  yoluKur(D, ins, rk, site, from) {
    const A = this.A = rk.ascent, tLaunch = D.LAUNCH.t_launch;
    this.path = buildAscent({ site, tLaunch, ins, icrfToItrf: this.E.earthIcrfToItrf, rE: this.E.R_E, veh: A.veh, tInsReal: A.tIns, inc: D.inc });
    this.events = scaleEvents(A.events, A.tIns, this.path.T);
    this.ad = rk.arac || rk.name;
    this.t = tLaunch + from; this.lastMsg = '';
    this.drEN = ucusYonu(this.path.padAt(tLaunch), ins.r);
  }
  // kamera: yerden izleme → takip (ascentpose.js); takipte roketin arkasında, biraz yanda ve üstte
  kamerayiKur(lv) {
    const cam = this.camRef = this.world.cam;
    this.camPrev = { mode: cam.mode, auto: cam.auto, dist: cam.dist, el: cam.el, az: cam.az };
    this.camLaunch = { auto: false, mode: 'LAUNCH', dist: BUYUK.has(lv) ? 0.34 : 0.24, el: 0.12, az: Math.PI + 0.45 };      // başka kameraya geçilip kalkış kamerası seçilince dönülecek görünüm
    Object.assign(cam, this.camLaunch);
  }
  oynatmayaBasla() {
    this.debris = []; this.debId = 0; this.done = new Set(); this.prevCut = 0;
    this.active = true; this.lastEv = null; this.qShown = false;
    this.buildTele();
    if (!this.quiet) this.arayuzuAc();
  }
  // kalkış saatinin gerçek havası (Open-Meteo): bulut katmanları, pus; gelmezse açık hava kalır ve nedeni alt yazıda
  havayiIste(L, site) {
    const tMs = this.E.utcMsFromT ? this.E.utcMsFromT(L.t_launch) : null, yol = this.path;
    if (tMs == null) return;
    const guncel = () => this.active && this.path === yol;                            // geç gelen yanıt sonraki kalkışa uygulanmaz
    launchHour(site.lat, site.lon, tMs).then((r) => {
      if (!guncel()) return;
      const c = cloudState(r.h);
      if (this.world.setAscentWeather) this.world.setAscentWeather(c);
      setTimeout(() => { if (guncel()) this.flash(havaYazisi(r, c), 4500); }, 5200);
    });
  }

  // ---------------------------------------------------------------- durdurma
  // kalkıştan önceki kamera, kalkışın açıldığı motorun kamera nesnesine geri yazılır (bu arada alan değiştiyse world.cam başka nesnedir);
  // kalkış kamerasından çıkılmışsa (kullanıcı ya da fragman başka kamera kurduysa) dokunulmaz
  kameraDon() { const c = this.camRef; if (c && c.mode === 'LAUNCH') Object.assign(c, this.camPrev); }
  // oynarken durdurur; model yüklenirken başlatmayı geçersiz kılar. Dönünce yeni kalkış başlatılabilir
  async stop() {
    const yuk = this.starting;
    if (yuk) { yuk.iptal = true; await yuk.son; return; }
    if (!this.active) return;
    this.active = false;
    this.arayuzuKapat();
    await this.world.setAscent(null);
    this.kameraDon();
    this.onEnd && this.onEnd({ quiet: this.quiet });
  }
}
mixin(AscentPlayer, AscentBand, AscentStep);
