// Sinematik gösterimin girişi ve kalkış açılışı (cinema.js'ten ayrıldı). Kalkışı ascentplay.js sessiz kipte oynatır; hızı, sesi, kartları ve veri şeridini
// buradaki yöntemler verir. CineAscent, Cinema sınıfına karıştırılır.
import * as E from './engine.js';
import { LOC, isEn, translateText, t as tr } from './i18n.js';
import { fmtDur } from './format.js';
import { clamp, fmt } from './cinemath.js';

// ---------------------------------------------------------------- kalkış zaman hızı (gerçek uçuş saniyesine göre): geri sayım ve kalkış (kule, ilk saniyeler) gerçek zamanda;
// her ayrılmanın (kademe, yan/katı itici, burun kaportası, kaçış kulesi: araç üstü kameradan görünür) çevresi yavaş; aralar ×24, son ayrılmadan sonra ×50.
// Geçişler uzaklığa göre doğrusal rampadır: pencereye d uçuş saniyesi kala hız ≈ yavaş + 2·d (ekranda ~1–2 s).
export const ASC = { FROM: -6, LIFT: 10, SLOW: 1.6, PRE: 2, POST: 4, MID: 24, LATE: 50, RAMP: 2 };
const ayrilmaMi = (e) => e.cut != null || e.part;
export function ascentWarp(real, events, tIns) {
  const seps = (events || []).filter((e) => ayrilmaMi(e) && e.t > ASC.LIFT && e.t < tIns).map((e) => e.t);
  const lastSep = seps.length ? Math.max(...seps) : ASC.LIFT;
  let w = real >= lastSep + ASC.POST ? ASC.LATE : ASC.MID;
  w = Math.min(w, 1 + ASC.RAMP * Math.max(0, real - ASC.LIFT));                      // kalkıştan sonra yavaşça hızlan
  for (const t of seps) {
    const d = Math.max(0, t - ASC.PRE - real, real - t - ASC.POST);                  // ayrılma penceresine [t − PRE, t + POST] uzaklık
    w = Math.min(w, ASC.SLOW + ASC.RAMP * d);
  }
  return clamp(w, 1, ASC.LATE);
}
// kalkış açılışının ekran süresi (s): hız çizelgesinin tersinin tümlevi, from → to (uçuş s; varsayılan yörüngeye giriş)
export function ascentDuration(events, tIns, from = ASC.FROM, to = tIns) {
  const son = Math.min(to, tIns), adim = 0.25;
  let sum = 0;
  for (let r = from; r < son; r += adim) sum += Math.min(adim, son - r) / ascentWarp(r + adim / 2, events, tIns);
  return sum;
}

const INTRO_S = 3.4;
const SAYILAR = isEn ? ['one', 'two', 'three', 'four', 'five'] : ['bir', 'iki', 'üç', 'dört', 'beş'];
const irtifaYaz = (km) => (km > 2 ? fmt(km, km > 100 ? 0 : 1) + ' km' : fmt(km * 1000, 0) + ' m');
const hizYaz = (v) => (v > 0.1 ? fmt(v, 3) + ' km/s' : fmt(v * 1000, 0) + ' m/s');

export class CineAscent {
  // ----- soğuk giriş: görev kuruldu, sahne siyah; "LS19 sunar" (ya da yapımcı), tarih ve roket; sonra kalkış açılışı ya da ilk çekim (başlık görüntünün üstünde gelir)
  playIntro() {
    const K = this.cut, ui = this.ui;
    this.state = 'intro';
    this.h.play(false);
    ui.fade(1, 0);
    this.gerilim(0.06);
    ui.intro(K.producer ? tr('{0} sunar', K.producer) : translateText('LS19 sunar'), this.titleLines());
    this.introT = 0;
    this.introOut = false;
  }
  tickIntro(dt) {
    if (this.paused) return;
    this.introT += dt;
    if (!this.introOut && this.introT >= INTRO_S - 0.65) {
      this.introOut = true;
      this.ui.intro(null);
    }
    if (this.introT < INTRO_S) return;
    this.wall = 0;
    if (this.asc) this.startAscent();
    else this.gorevdenBasla();
  }
  // başlık kartının alt satırları: kalkış tarihi (UTC), roket ve rampa
  titleLines() {
    const ms = E.utcMsFromT ? E.utcMsFromT(this.h.ui.tLaunch || 0) : NaN;
    let tarih = '';
    if (Number.isFinite(ms)) {
      const d = new Date(ms), gun = d.toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      tarih = gun + ' · ' + d.toISOString().slice(11, 16) + ' UTC';
    }
    return [tarih, this.asc ? this.roketVeRampa() : ''].filter(Boolean).join('\n');
  }
  roketVeRampa() { return [this.asc.rocket, this.asc.site].filter(Boolean).join(' · '); }

  // ----- kalkış açılışı: kalkış oynatıcısı (ascentplay.js) sessiz kipte; fizik worker'ı onun süresince duraklar, bitince görev girişten sürer (app.js onEnd)
  async startAscent() {
    const A = this.h.ascent(), ui = this.ui, run = this.run;
    this.state = 'asc-boot';
    const ok = await A.start({ quiet: true, from: ASC.FROM, onCue: (text, ms) => this.kalkisYazisi(text, ms), onCredit: (text) => { if (this.on) ui.credit(text); } });
    if (!this.on || this.run !== run) return;                                          // durduran (sok) ya da yeni film (hazirla) kalkışı da kapattı
    if (!ok) {                                                                        // yüklenemedi: film kalkışsız başlar
      this.asc = null;
      ui.ticks(this.tickMarks());
      this.wall = 0;
      this.gorevdenBasla();
      return;
    }
    Object.assign(this.asc, { wall0: this.wall, card: false, chap: false, narr: false, warp: 1, real: ASC.FROM, prev: ASC.FROM });
    this.cueNext = 0;
    if (this.audio) this.audio.chapter(0);
    this.gerilim(0.55);
    this.state = 'ascent';
    ui.root.classList.remove('nostrip');
    ui.fade(0, 900);
  }
  kalkisYazisi(text, ms) {
    if (this.on && this.state === 'ascent' && this.cut.cues && this.wall >= (this.cueNext || 0)) this.ui.cue(text, Math.min(ms || 3200, 3600));
  }
  stopAscent() {
    const A = this.h.ascent && this.h.ascent();
    if (A && (A.active || A.starting)) A.stop();
  }
  tickAscent(dt) {
    const A = this.h.ascent(), a = this.asc, ui = this.ui;
    if (!A.active) {                                                                  // bitti: app.js onEnd görevi girişe sarar
      this.state = 'post-asc';
      this.restartAt = performance.now();
      ui.fade(1, 0);
      ui.credit('');
      return;
    }
    if (!this.paused) this.wall += dt;
    const real = A.real ?? ASC.FROM;
    a.prev = a.real;
    a.real = real;
    if (this.audio) this.kalkisSesi(A);
    const hedef = this.paused ? 0 : ascentWarp(real, a.events, a.tIns);
    a.warp = hedef > a.warp ? a.warp + (hedef - a.warp) * (1 - Math.exp(-dt / 0.35)) : hedef;      // artışta yumuşak, azalışta anında (pencereyi kaçırmasın)
    A.warp = a.warp;
    this.kalkisKartlari();
    this.kalkisSeridi(A);
    ui.progress(this.progressAt(-1, clamp(ascentDuration(a.events, a.tIns, ASC.FROM, real) / Math.max(1, a.dur), 0, 1)));   // uçuş zamanına göre (kare hızından bağımsız)
  }
  // ses: geri sayım (5 … 1), kalkış anonsu, motor (atmosferde güçlü), ayrılmalarda çarpma
  kalkisSesi(A) {
    const { prev, real, events, warp } = this.asc, au = this.audio, h = A.hud;
    this.geriSayim(prev, real);
    for (const e of events) if (ayrilmaMi(e) && prev < e.t && real >= e.t) au.thump();
    const gaz = h && h.asc ? h.asc.thr : Number(real >= 0);
    au.update(this.paused ? 0 : gaz, this.paused ? 1 : warp, !h || (h.altKm || 0) < 70);
  }
  // her saniye tık + sayı (yalnız en son geçilen sayı söylenir: kare atlarsa sayılar üst üste binmez); kalkışta uzun ton
  // tık tam saniyede çalar; sayı, konuşma sentezinin ölçülen başlama gecikmesi (au.lead) kadar ERKEN söyletilir ki ses tıkla aynı anda duyulsun
  geriSayim(prev, real) {
    const au = this.audio, vo = this.cut.voice;                                      // yapımcı görev kontrol anonslarını kapattıysa tıklar kalır, sözler yok
    const ld = au.lead, pl = prev + ld, rl = real + ld;
    for (let n = 5; n >= 1; n--) {
      if (prev < -n && real >= -n) au.tick();
      if (vo && pl < -n && rl >= -n && rl < -n + 0.6) au.say('cd' + n, SAYILAR[n - 1], { urgent: true });
    }
    if (prev < 0 && real >= 0) au.tick(true);
    if (vo && pl < 0 && rl >= 0) au.say('lift', translateText('Ateşleme… kalkış!'), { urgent: true });
  }
  // fragman adı, "KALKIŞ" bölüm kartı ve anlatıcı notu ("… sunar" ve tarih soğuk girişte: playIntro)
  kalkisKartlari() {
    const a = this.asc, K = this.cut, ka = K.ch.asc, ui = this.ui;
    if (!a.card && this.wall - a.wall0 >= 0.5) {
      a.card = true;
      ui.card({ kind: 'title', over: K.over || translateText('Ay görevi'), userOver: !!K.over, title: K.title || 'LS19', user: !!K.title, sub: this.roketVeRampa(), hold: 4.6 * K.hold });
    }
    if (!a.chap && a.real >= 2.5) {
      a.chap = true;
      if (this.audio) this.audio.chapter(1);
      const pos = ka.pos !== 'auto' ? ka.pos : K.cardPos, sub = ka.sub || `${a.rocket}${a.site ? ' · ' + a.site : ''}`;
      if (pos !== 'none') ui.card({ kind: 'chapter', idx: 1, total: this.chTotal, title: ka.title || 'KALKIŞ', user: !!ka.title, sub, userSub: !!ka.sub, hold: 3.8 * K.hold, pos: pos === 'bl' ? '' : pos });
    }
    if (ka.narr && !a.narr && a.real >= 6) {
      a.narr = true;
      this.narrate(ka.narr, 'asc');
    }
  }
  // veri şeridi: kalkış oynatıcısının göstergesi (WGS-84 irtifa, yere göre hız)
  kalkisSeridi(A) {
    const h = A.hud, now = performance.now(), real = this.asc.real;
    if (now - this.lastStrip < 120 || !h) return;
    this.lastStrip = now;
    const met = Math.round(real);
    this.ui.strip({
      met: met < 0 ? 'T−' + fmtDur(-met) : 'T+' + fmtDur(met), phase: real < 0 ? 'Geri sayım' : 'Kalkış', chap: 'Aşama',
      k1: 'İrtifa', v1: irtifaYaz(Math.max(0, h.altKm || 0)), k2: 'Hız', v2: hizYaz(h.asc ? h.asc.spd : 0),
      warp: A.warp > 1.05 ? 'Hızlandırılmış' : 'Gerçek zaman',
    });
  }
}
