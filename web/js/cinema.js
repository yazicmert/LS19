// LS19 sinematik "fragman" yönetmeni: görevi baştan oynatır, çekim listesine göre kamerayı ve zaman hızını yönetir, bölüm kartlarını gösterir.
//   · Bu dosya: gösterimin kurulması ve sökülmesi, tuşlar, çekimlerin sırası, önizleme, kapanış. Sınıfın öteki yöntemleri karıştırılır (mixin):
//     cinetick.js (her adım: zaman hızı, kartlar, çekim sonu), cineplan.js (çekim listesi, süreler, canlı kurgu), cineoverlay.js (kartlar, veri şeridi),
//     cinecues.js (olay alt yazıları), cineascent.js (giriş ve kalkış açılışı).
//   · Çekim listesi cineshots.js, kamera düzenekleri cinerig.js (scene.js 'CINE' kipi bunları çağırır), ortak hesaplar cinemath.js.
//   · Bindirmeler cinemaui.js + css/cinema.css; son işlem (bloom, film) scene.js setCinematic → etki3b/film.js.
//   · Yapımcı kurgusu (producer.js, "Yapımcı masası"): bölümleri açıp kapar, kamerayı, uzunluğu, metinleri, tempoyu, görünümü ve sesi seçer; fizik ve olay sırası değişmez.
import * as THREE from 'three';
import * as E from './engine.js';
import { CineUI } from './cinemaui.js';
import { CineAudio } from './cineaudio.js';
import { translateText } from './i18n.js';
import { normalize, loadCut, filmLook, loadFonts } from './producer.js';
import { uydumEtkin as uydum } from './usersat.js';
import { uydumSahneKur } from './arac3b/kullanici.js';
import { mixin } from './mixin.js';
import { pchip, clamp } from './cinemath.js';
import { cekimPozu } from './cinerig.js';
import { SAT_T, isBurn, etkinSure } from './cineshots.js';
import { CineAscent, ascentDuration } from './cineascent.js';
import { CineCues } from './cinecues.js';
import { CineOverlay } from './cineoverlay.js';
import { CinePlan, bolumAdi } from './cineplan.js';
import { CineTick } from './cinetick.js';

export { pchip };
export { lightCam, limbCam } from './cinerig.js';
export { ASC, ascentWarp, ascentDuration } from './cineascent.js';
export { cueOf, SAY } from './cinecues.js';
export { SAT_T, buildShots, inisAni } from './cineshots.js';

const { sub, unit } = E;
// müzikteki gerilim (nabız) düzeyi, bölüme göre (cineaudio.js intensity): yolculukta sakin, yakışlarda ve inişte yüksek; kapanışta yok
export const GERILIM = { open: 0.15, uydu: 0.25, park: 0.2, tli: 0.8, sep: 0.5, coast: 0.18, loi: 0.7, llo: 0.32, sep2: 0.5, pdi: 0.88, land: 1, outro: 0 };
const IPUCU = '<kbd>Esc</kbd> çık · <kbd>Boşluk</kbd> duraklat · <kbd>→</kbd> sonraki çekim · <kbd>M</kbd> ses aç/kapat';
const IPUCU_DURAKLI = '<kbd>Boşluk</kbd> devam · <kbd>Esc</kbd> çık';
const IPUCU_BITTI = '<kbd>R</kbd> yeniden izle · <kbd>Y</kbd> kurguyu düzenle · <kbd>Esc</kbd> çık';
const icinde = (e, secici) => !!(e.target && e.target.closest && e.target.closest(secici));
const otoHizKutusu = () => document.querySelector('#chkAutoWarp');
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- yönetmen
export class Cinema {
  // host: { world, send(msg), ui, root (DOM), latest() → son durum, play(on), running(), hidden() → sekme gizli ve fizik duraklatılmış, onStart(), onStop(), onError(hata) }
  constructor(host) {
    this.h = host;
    this.cu = null;
    this.on = false;
    this.state = 'idle';
    this.opts = { scale: 1 };
    this.run = this.sarNo = 0;
    this.saved = null;
    this.paused = this.askida = false;
    // süren çekim ve sıradaki
    this.i = -1;
    this.shot = this.pending = this.catchUp = null;
    this.shotT = this.wall = 0;
    this.warpCmd = 1;
    this.lastSend = this.lastStrip = this.lastPose = this.lastStep = 0;
    // yumuşatılmış yönelim
    this.q = new THREE.Quaternion();
    this.qInit = false;
    this.timer = this.activeTimer = 0;
    this.keyHandler = this.moveHandler = null;
  }
  get ui() { return this.cu || (this.cu = new CineUI(this.h.root)); }

  // ---------------------------------------------------------------- kurma
  // gösterimi kur ve başlat → başladı mı. Yükleme beklenirken durdurulursa ya da yeni gösterim başlatılırsa (run değişir) bu çağrı yalnız kendi eklediğini geri alıp çekilir;
  // bir şey yüklenemezse her şey sökülür (on = false), kullanıcıya onError ile söylenir. onceki: yeniden izlemede (restart) ilk gösterimin sakladığı durum
  async start(opts = {}, onceki = null) {
    if (this.on || !this.h.latest() || !this.h.ui.plan || !this.h.ui.plan.length) return false;
    const run = ++this.run, gecerli = () => this.on && this.run === run;
    this.on = true;
    this.state = 'boot';
    this.opts0 = opts;
    this.simLand = this.evFloor = null;
    this.landed = this.wasBurn = this.paused = this.kuruldu = false;
    // yapımcı kurgusu: verilmediyse tarayıcıda saklanan (yoksa yönetmenin kurgusu); tempo süre ölçeğiyle çarpılır (?cine=0.5 ile birlikte)
    this.cut = normalize(opts.cut || loadCut());
    this.opts = { ...opts, scale: (opts.scale || 1) * this.cut.tempo };
    this.saved = onceki || this.oncekiDurum();
    this.keyHandler = (e) => this.key(e);
    window.addEventListener('keydown', this.keyHandler, true);                       // yüklenirken de Esc vazgeçirir
    if (this.h.onStart) this.h.onStart();
    try {
      if (!(await this.hazirla(gecerli))) {
        if (!this.on) await this.h.world.setCinematic(false);
        return false;
      }
    } catch (e) {
      console.error('Fragman kurulamadı', e);
      if (gecerli()) {
        this.stop();
        if (this.h.onError) this.h.onError(e);
      }
      return false;
    }
    this.kur();
    return true;
  }
  // çıkınca dönülecek durum: an, kamera, görüş açısı, zaman hızı, oynama
  oncekiDurum() {
    const W = this.h.world, x = this.h.latest(), chk = otoHizKutusu(), kalkis = this.h.ascent && this.h.ascent();
    const kalkisOncesi = kalkis && W.cam.mode === 'LAUNCH' ? kalkis.camPrev : null;  // düğmeyle açılmış kalkış sürüyorsa: ondan önceki kamera
    return { t: x.t, cam: { ...W.cam, ...kalkisOncesi }, fov: W.camera && W.camera.fov, autoWarp: chk ? chk.checked : true, running: this.h.running(), warp: x.warpSet || 1 };
  }
  // yüklenenler: son işlem, kullanıcının uydusu, yazı tipleri; false: bu arada durduruldu
  async hazirla(gecerli) {
    const W = this.h.world;
    await W.setCinematic(true, { onLevel: (l) => this.onLevel(l), level: this.opts.quality });
    if (!gecerli()) return false;
    this.filmDokusu(this.cut);
    // kullanıcının uydusu (bölüm açıksa): model IndexedDB'den çözülür, sahneye eklenir
    const uydu = uydum() && this.cut.ch.uydu.on && W.scene ? await uydumSahneKur(W.scene) : null;
    if (!gecerli()) {
      if (uydu) uydu.kaldir();
      return false;
    }
    this.uydu = uydu;
    W.cine.place = uydu ? (x, info, rel, q) => this.uyduyuYerlestir(x, info, rel, q) : null;
    const A = this.h.ascent && this.h.ascent();                                      // düğmeyle açılmış ya da önceki filmden yüklenmekte olan kalkış: bitmeden film başlamaz
    if (A && (A.active || A.starting)) {
      await A.stop();
      if (!gecerli()) return false;
    }
    await loadFonts([this.cut.hFont, this.cut.tFont]);                               // seçilen yazı tipleri (en çok 1,5 s beklenir)
    return gecerli();
  }
  // yüklendi: bindirmeler, ses, tuşlar, çekim listesi ve denetim zamanlayıcısı (beklemesiz: yarıda kalamaz)
  kur() {
    const ui = this.ui, K = this.cut, disa = this.opts.export;
    this.kuruldu = true;
    ui.root.classList.remove('ended', 'closing', 'kunye', 'nostrip');
    ui.f.hint.innerHTML = IPUCU;
    this.gorunum(K);
    ui.enter();
    ui.fade(1, 0);
    ui.quality(this.h.world.cine.level === 'ultra' ? '4K' : 'HD');
    this.audio = disa ? disa.recorder : new CineAudio({ mood: K.mood, sfx: K.sfx });   // dışa aktarımda ses kaydedilir (exporter.js), çalınmaz
    if (!this.opts.preview) this.audio.start();
    ui.plain = !!disa;
    ui.root.classList.toggle('exporting', !!disa);
    this.dugmeleriBagla();
    this.h.send({ cmd: 'autoWarp', on: false });
    this.asc = this.kalkisAcilisi();
    this.P0 = this.planMap();                                                         // çekim eğrileri bu nesneyi kapanışta tutar (temas anı sonradan buraya yazılır)
    this.i = -1;
    this.shot = this.pending = this.catchUp = this.cueSon = null;
    this.askida = false;
    this.cues = [];
    this.cueNext = 0;
    this.shots = this.cekimler();
    ui.ticks(this.tickMarks());
    if (this.opts.preview) {                                                          // deneme: çekimler elle (preview) gösterilir, görev yeniden kurulmaz
      this.state = 'preview';
      ui.fade(0, 0);
    } else {                                                                          // görev baştan: worker 'restarted' dönünce (onRestarted) çekimler başlar
      this.h.send({ cmd: 'restart' });
      this.restartAt = performance.now();
    }
    this.lastStep = performance.now();
    this.timer = setInterval(() => this.adim(), 30);
  }
  dugmeleriBagla() {
    const ui = this.ui, kok = ui.root;
    ui.setMuted(this.audio.muted);
    ui.muteBtn.onclick = () => this.toggleMute();
    this.moveHandler = () => {
      kok.classList.add('active');
      clearTimeout(this.activeTimer);
      this.activeTimer = setTimeout(() => kok.classList.remove('active'), 2600);
    };
    window.addEventListener('pointermove', this.moveHandler, { passive: true });
    ui.exitBtn.onclick = () => this.stop();
    ui.editBtn.hidden = !this.h.openDesk;
    ui.editBtn.onclick = () => this.h.openDesk && this.h.openDesk();
  }
  // denetim, çizimden bağımsız zamanlayıcıyla (kare hızı düşse de zaman hızı ve çekim süreleri gerçek zamanda yürür)
  adim() {
    const now = performance.now(), dt = Math.min(0.25, (now - this.lastStep) / 1000);
    this.lastStep = now;
    this.tick(dt);
  }
  // kalkış açılışı: tasarımın roketi kalkış verisi taşıyorsa ve kalkış oynatıcısı varsa (önizlemede yok) → oynatma durumu
  kalkisAcilisi() {
    if (this.opts.preview || this.opts.ascent === false || !this.cut.ch.asc.on) return null;
    const veri = this.kalkisVerisi();
    if (!veri || !this.h.ascent()) return null;
    const { LAUNCH } = this.h.ui.design, rk = this.roket(), events = veri.events || [], rampa = (LAUNCH && LAUNCH.site) || rk.pad || '';
    return { events, tIns: veri.tIns, dur: ascentDuration(events, veri.tIns), rocket: rk.name, site: rampa.replace(/\s*\([^()]*\)\s*$/, '') };          // rampa adı (koordinatsız)
  }
  onRestarted() {
    if (!this.on || this.state !== 'boot') return;
    this.state = 'wait';
    this.restartAt = performance.now();
  }
  // film dokusu ve renk düzeni
  filmDokusu(K) {
    const { post } = this.h.world;
    if (post && post.setLook) post.setLook(filmLook(K));
  }
  gerilim(v) { if (this.audio && this.audio.intensity) this.audio.intensity(v); }

  // ---------------------------------------------------------------- fragmanda kullanıcının uydusu
  // yüklendiyse ve bölümü açıksa { ad }
  satOpt(K) { return this.uydu && K.ch.uydu.on ? { ad: this.uydu.ad } : null; }
  // scene.js her karede cine.place ile çağırır
  uyduyuYerlestir(x, info, rel, q) {
    if (!this.uydu || !this.P0) return;
    if (this.h.world.asc) {                                                          // kalkışta kaportanın içindedir: rampada görünmez
      this.uydu.obj.visible = false;
      return;
    }
    this.uydu.yerlestir(x, info, rel, q, this.P0.INS + SAT_T.ayr, this.P0.TLI ?? Infinity);
  }
  // kamera için uydunun bu karedeki konumu (scene.js yerleştirmesiyle aynı hesap)
  satAt(x, info, W) {
    const k = this.uydu && this.P0 && this.uydu.konum(x, info, W.attQ, this.P0.INS + SAT_T.ayr, this.P0.TLI ?? Infinity);
    return k ? { pos: k.p, cer: k.cer, boy: this.uydu.boy } : null;
  }
  dropSat() {
    const W = this.h.world;
    if (W && W.cine) W.cine.place = null;
    if (this.uydu) this.uydu.kaldir();
    this.uydu = null;
  }

  // ---------------------------------------------------------------- sökme
  // gösterimin kurduğu her şeyi sök (durdurma ve yeniden izleme): zamanlayıcı, tuşlar, kalkış oynatıcısı, ses, uydu, kamera bayrakları, bindirmeler
  sok(aninda = false) {
    clearInterval(this.timer);
    this.timer = 0;
    clearTimeout(this.activeTimer);
    if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler, true);
    if (this.moveHandler) window.removeEventListener('pointermove', this.moveHandler);
    this.keyHandler = this.moveHandler = null;
    this.stopAscent();
    if (this.audio) this.audio.stop();
    this.audio = null;
    this.h.world.cine.rig = null;
    this.sahneBayraklari({});
    this.dropSat();
    this.pending = this.catchUp = null;
    if (this.cu) {
      this.cu.leave(aninda);
      this.cu.previewBar(null);
    }
  }
  stop() {
    if (!this.on) return;
    this.on = false;                                                                  // önce kapanır: sökülen kalkış oynatıcısının bitişi görevi oynatmaz (app.js onEnd)
    this.state = 'idle';
    this.sok();
    this.kamerayaDon();
    if (this.kuruldu) this.goreveDon();                                               // yüklenirken vazgeçildiyse görev hiç değişmedi, olduğu yerde sürer
    this.h.world.setCinematic(false);
    if (this.h.onStop) this.h.onStop();
    if (this.h.onShot) this.h.onShot({ on: false, grp: null, preview: false });
    // önizleme Yapımcı masasından açıldıysa masaya dön; ayrı pencereden ('pop') açılan masayı burada açmaz
    if (this.opts.fromDesk === true && this.h.openDesk) setTimeout(() => this.h.openDesk({ back: true }), 0);
  }
  kamerayaDon() {
    const W = this.h.world, S = this.saved;
    Object.assign(W.cam, S.cam);
    if (!S.cam.userFov || !S.fov || !W.camera) return;
    W.camera.fov = S.fov;                                                             // elle yakınlaştırılmış görüş açısı
    W.camera.updateProjectionMatrix();
  }
  goreveDon() {
    const S = this.saved, chk = otoHizKutusu();
    this.h.send({ cmd: 'autoWarp', on: S.autoWarp });
    this.h.send({ cmd: 'warp', value: S.warp });
    if (chk) chk.checked = S.autoWarp;
    if (this.opts.preview) {                                                          // bölüm önizlemesi benzetimi o ana sardı: önceki ana ve oynama durumuna dön
      if (S.t != null) this.h.send({ cmd: 'seek', t: S.t, play: S.running });
      this.h.play(S.running);
    } else {                                                                          // fragman görevin girişidir: çıkınca (Esc, Çık, bitiş, dışa aktarım) görev
      this.h.send({ cmd: 'restart' });                                                // kaldığı yerden sürmez; baştan kurulur ve duraklatılmış bekler
      this.h.play(false);
    }
  }
  // yeniden izle: aynı ayarlar ve şu anki kurguyla (oynarken değişmiş olabilir) baştan; ilk gösterimden önceki kamera ve zaman hızı saklı kalır (çıkınca onlara dönülür)
  async restart() {
    const o = { ...this.opts0, cut: this.cut }, onceki = this.saved;
    this.on = false;
    this.state = 'idle';
    this.sok(true);
    await this.h.world.setCinematic(false);
    return this.start(o, onceki);
  }

  // ---------------------------------------------------------------- tuşlar ve düğmeler (sinematik kipte diğer kısayollar kapalı)
  key(e) {
    if (this.opts.export) {                                                         // dışa aktarım: tuşlar panelin (İptal); panel dışındakiler de kaydı etkilemez
      if (icinde(e, '.xpanel')) return;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (icinde(e, '#cineDesk')) return;                                             // yanaşık Yapımcı masası: tuşlar masanın (yazı, Esc)
    const k = e.key.toLowerCase();
    if (this.state === 'preview' && k !== 'escape') {                               // önizleme: yalnız Esc ve önizleme çubuğu
      if (!icinde(e, '.cine-pv')) e.stopPropagation();
      return;
    }
    const eylem = this.tusEylemi(k);
    if (eylem) e.preventDefault();
    e.stopPropagation();
    if (eylem) eylem();
  }
  // tuşun işi; kullanılmayan tuşta null
  tusEylemi(k) {
    if (k === 'escape') return () => this.stop();
    if (this.state === 'boot') return () => {};                                     // yükleniyor: yalnız Esc
    switch (k) {
      case ' ': return () => this.setPaused(!this.paused);
      case 'arrowright': return () => this.skip();
      case 'm': return () => this.toggleMute();
      case 'r': return this.state === 'ended' || this.state === 'run' ? () => this.restart() : null;
      case 'y': return this.h.openDesk ? () => this.h.openDesk() : null;             // Yapımcı masası (gösterim kapanır)
      default: return null;
    }
  }
  setPaused(on) {
    const kalkista = this.state === 'ascent' || this.state === 'asc-boot' || this.state === 'intro';
    this.paused = on;
    if (!kalkista) this.h.play(!on);                                                // kalkışta fizik zaten duraklı (kalkış oynatıcısı hızı 0'a çeker)
    this.ui.paused = on;
    const hint = this.ui.f.hint;
    hint.innerHTML = on ? IPUCU_DURAKLI : IPUCU;
    hint.classList.toggle('show', on);
    if (!on) this.ui.showHint(false);
  }
  toggleMute() {
    if (!this.audio) return;
    this.audio.setMuted(!this.audio.muted);
    this.ui.setMuted(this.audio.muted);
  }
  // duraklıyken de geçer: gösterim sürer (kararma duraklıyken ilerlemez, ekran siyah kalırdı)
  skip() {
    const kalkista = this.state === 'ascent';
    if (!kalkista && !(this.shot && !this.shot.closing)) return;
    if (this.paused) this.setPaused(false);
    if (kalkista) this.stopAscent();
    else this.endShot();
  }

  // ---------------------------------------------------------------- çekim yaşam döngüsü
  // çekimi kur (zaman eğrisi, kamera, bayraklar); atlama mantığı startShot'ta
  beginShot(i, tau0 = 0) {
    const W = this.h.world, s = this.shots[i], x = this.h.latest(), kok = this.ui.root;
    this.gerilim(GERILIM[s.grp] ?? 0.3);
    this.i = i;
    this.shot = s;
    this.shotT = tau0 * this.durOf(s);
    this.cardDone = this.narrDone = this.qInit = false;
    this.cardAt = this.landT = this.burnStart = null;
    this.sepSeen = (x.debris || []).length;
    this.egriyiKur(s, s.T(this.planMap()));
    W.cam.auto = false;
    W.cam.mode = 'CINE';
    W.cine.rig = (xx, info, ww) => this.pose(xx, info, ww);
    this.sahneBayraklari(s);
    kok.classList.toggle('nostrip', !!s.noStrip);
    kok.classList.remove('kunye');
    if (this.h.onShot) this.h.onShot({ on: true, grp: s.grp || null, preview: this.state === 'preview' || !!this.opts.preview });
    this.ui.progress(this.progressAt(i, tau0));
  }
  // zaman eğrisi (keys: düğümler), başı, sonu ve gerçek süresi
  egriyiKur(s, keys) {
    s.keys = keys;
    s.f = pchip(keys.map((k) => k[0]), keys.map((k) => k[1]));
    s.tStart = keys[0][1];
    s.tEnd = keys[keys.length - 1][1];
    s.durEff = etkinSure(s, Math.max(0, s.tEnd - s.tStart));
  }
  // scene.js'in çizdiği yardımcılar: görev izi, dönen çerçeve, yörünge, konum işareti
  sahneBayraklari(s) {
    const c = this.h.world.cine;
    c.lines = !!s.lines;
    c.syn = !!s.syn;
    c.osc = !!s.osc;
    c.beacon = !!s.beacon;
  }
  // çekimi kur; yapımcının geçişi: beyaz parlama
  sahnele(i, tau0) {
    this.beginShot(i, tau0);
    if (this.shots[i].flashIn && !this.reduced) this.ui.flash();
  }
  startShot(i) {
    const s = this.shots[i];
    if (!s) { this.finish(); return; }
    const x = this.h.latest(), T = s.T(this.planMap());
    if (x.t >= T[T.length - 1][1] - 0.5 && !s.closing && !s.wf) {                    // sim zaten geçmiş: çekim atlanır
      this.i = i;
      this.endShot();
      return;
    }
    if (this.yakalanmali(s, T[0][1] - x.t)) {
      this.yakala(i);
      this.ui.fade(1, 260);
      return;
    }
    this.sahnele(i);
    // ekran kararmışsa (kararmalı çekim, giriş kartı, kalkış sonrası ya da atlanan kararmalı çekimin bıraktığı kararma) her zaman açılır: kararma istemeyen
    // (dip: false) çekim de olsa. Yoksa çekim boyunca ekran siyah kalır (girişten sonra "open"; park-close atlanınca TLI çekimleri)
    if (s.dip || this.ui.dark > 0) this.ui.fade(0, this.state === 'wait' || this.state === 'post-asc' ? 900 : 520);
    this.state = 'run';
    this.warpCmd = clamp(this.warpCmd, 1, 2);
  }
  // sim planlanan başlangıcın gerisindeyse (gap: kalan benzetim süresi; hesap duraklaması vb.) kararma altında hızla ilerletilir, sonra çekim başlar.
  // Yapımcının çıkardığı bölümün ardından (afterCut) ve olayı hâlâ uzaktayken (geç gelen PDI) durum güdümlü çekimler de yakalanır: kendi hız sınırıyla (×40) dakikalarca beklerdi
  yakalanmali(s, gap) { return (!s.wf && gap > 4) || (s.afterCut && gap > 60) || gap > 300; }
  endShot() {
    const nxt = this.i + 1, s = this.shots[nxt];
    if (!s) {
      this.finish();
    } else if (s.dip && !this.pending) {
      this.ui.fade(1, 280);
      this.pending = { shot: s, at: this.wall + 0.3 };
    } else {
      this.startShot(nxt);
    }
  }
  // kapanış kartından sonra görüntü kararır; amblem, LS19, davet ve adres (dışa aktarılan video da bununla biter)
  finish() {
    const ui = this.ui, { hint } = ui.f, yerel = /^(localhost|127\.|\[?::1)/.test(location.hostname);
    const bittiyse = (ms, f) => ui.after(ms, () => { if (this.on && this.state === 'ended') f(); });
    this.state = 'ended';
    ui.fade(0, 0);
    bittiyse(600, () => ui.fade(1, 1400));
    bittiyse(2100, () => {
      ui.end(translateText('Kendi Ay görevini tasarla'), yerel ? '' : location.host);
      if (this.audio && this.audio.finale) this.audio.finale();
    });
    hint.innerHTML = IPUCU_BITTI;
    hint.classList.add('show');
    ui.root.classList.add('ended');
  }
  // kamera pozu (scene.cameraPose → CINE kipi)
  pose(x, info, W) {
    const s = this.shot;
    if (!s) return null;
    const now = performance.now();
    this.yonelimiYumusat(W, now);
    // denetim 30 ms'de bir yürür, kare her ekran yenilemesinde çizilir: aradaki süre eklenir (yoksa kamera basamak basamak ilerler)
    const yuruyor = this.state === 'run' && !this.paused && !this.askida, ara = yuruyor ? clamp((now - this.lastStep) / 1000, 0, 0.25) : 0;
    const up = unit(sub(info.vehPos, info.central === 'M' ? info.rm : [0, 0, 0]));
    const tau = clamp((this.shotT + ara) / Math.max(0.1, this.durOf(s)), 0, 1);
    const sallanti = this.reduced ? 0 : (s.shake || 0) * (isBurn(x) ? 1 : 0.2);       // yakış sırasında belirgin, dışında hafif
    return cekimPozu({ W, x, info, q: this.q, f: { up }, sat: this.satAt(x, info, W) }, s, tau, sallanti, this.wall + ara);
  }
  // RCS/yönelim titremesi kamerayı sallamasın
  yonelimiYumusat(W, now) {
    const dt = Math.min(0.1, (now - this.lastPose) / 1000 || 0.016);
    this.lastPose = now;
    if (!W.attQ) return;
    if (this.qInit) this.q.slerp(W.attQ, 1 - Math.exp(-dt / 0.35));
    else this.q.copy(W.attQ);
    this.qInit = true;
  }

  // ---------------------------------------------------------------- önizleme: çekimi τ anında göster (sim o ana atlanır ve durur); beginShot + kart/şerit hemen
  // opts: start seçenekleri (cut: kurgu, fromDesk: Yapımcı masasından; Esc masaya döndürür), grp: id yerine bölüm (ilk çekimi)
  async preview(id, tau = 0.5, tOverride = null, opts = {}) {
    if (!this.on && !(await this.start({ preview: true, quality: this.opts.quality, ...opts }))) return false;
    const i = this.shots.findIndex((q) => (id ? q.id === id : q.grp === opts.grp)), s = this.shots[i];
    if (!s) return false;
    const ui = this.ui, name = s.grp ? bolumAdi(s.grp) : s.id, masadan = this.opts.fromDesk;
    if (masadan) {
      ui.fade(1, 0);
      ui.slate(translateText('Önizleme hazırlanıyor'), name);
    }
    if (!(await this.anaSar(tOverride ?? this.cekimAni(s, tau), name))) return false;
    this.h.play(false);
    this.paused = true;
    this.state = 'preview';
    this.beginShot(i, tau);
    ui.slate(null);
    ui.fade(0, masadan ? 300 : 0);
    if (s.flashIn && !this.reduced) ui.flash();
    this.previewCards(s);
    this.lastStrip = 0;
    this.strip(this.h.latest());
    ui.progress(this.progressAt(i, tau));
    if (masadan) this.onizlemeCubugu(i, tau, name);
    return true;
  }
  // çekimin tau konumundaki benzetim zamanı
  cekimAni(s, tau) {
    const T = s.T(this.planMap());
    return pchip(T.map((k) => k[0]), T.map((k) => k[1]))(tau)[0];
  }
  // benzetimi t anına sar ve varmasını bekle (en çok 40 s; masadan açıldıysa yüzde gösterir) → false: bu arada durduruldu
  // ya da başka çekim istendi. play: false: sarma bitince görev oynamaz, önizleme donuk kalır
  async anaSar(t, name) {
    this.h.send({ cmd: 'seek', t, play: false });
    const t0 = performance.now(), run = this.run, no = ++this.sarNo, ilk = (this.h.latest() || {}).t ?? t;
    while (performance.now() - t0 < 40000) {
      await bekle(200);
      if (!this.on || this.run !== run || this.sarNo !== no) return false;
      const x = this.h.latest();
      if (x && Math.abs(x.t - t) < 3) break;
      if (x && this.opts.fromDesk) this.sarmaYuzdesi(x.t, ilk, t, name);
    }
    return true;
  }
  sarmaYuzdesi(simdi, ilk, t, name) {
    const bas = Math.min(ilk, this.planMap().INS ?? ilk), pct = Math.round(clamp((simdi - bas) / ((t - bas) || 1), 0, 0.99) * 100);
    this.ui.slate(translateText('Önizleme hazırlanıyor'), `${name} · %${pct} · ${translateText('Esc: vazgeç')}`);
  }
  // önizleme çubuğu: çekim içinde konum (kamera hareketi; benzetim o anda durur), bölümün öteki çekimleri, masaya dön
  onizlemeCubugu(i, tau, name) {
    const s = this.shots[i], bolum = this.shots.filter((q) => q.grp && q.grp === s.grp);
    this.ui.previewBar({
      name, tau, shots: bolum.length, cur: bolum.indexOf(s), back: this.opts.fromDesk === true ? 'Masaya dön' : 'Önizlemeyi kapat',
      onTau: (v) => {
        this.shotT = v * this.durOf(s);
        this.ui.progress(this.progressAt(i, v));
      },
      onShot: (n) => { if (bolum[n] && bolum[n] !== s) this.preview(bolum[n].id, 0.5); },
      onBack: () => this.stop(),
    });
  }
}
mixin(Cinema, CineTick, CinePlan, CineOverlay, CineCues, CineAscent);
