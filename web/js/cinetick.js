// Sinematik gösterimin akışı (cinema.js'ten ayrıldı): denetim zamanlayıcısının her adımında gösterim durumuna göre yapılacaklar.
//   Zaman hızı kapalı çevrim: istenen benzetim zamanı eğrisinden ileri besleme + hata düzeltmesi (fizik worker'ına 'warp' komutu); yakışta sınır, böylece yakışlar atlanmaz.
//   CineTick, Cinema sınıfına karıştırılır.
import { fmtDur } from './format.js';
import { translateText } from './i18n.js';
import { clamp } from './cinemath.js';
import { bolumAdi } from './cineplan.js';
import { isBurn, cekimBasi } from './cineshots.js';

const KOMUT_MS = 60;                                                                // hız komutları en sık bu arayla gönderilir
const YAKIS_HIZI = 90;                                                              // yakışta en yüksek zaman hızı
const enCokHiz = (s, x) => Math.min(s.wmax || 20000, isBurn(x) ? YAKIS_HIZI : Infinity);
// zaman hedefli çekimin bitişi; durum güdümlü çekimde yok. Benzetim onu geçemez (warp komutunun until'i): ana iş parçacığı takılınca (uzun kare, parça yükleme)
// son komut ×20 000'de kalıp fizik işçisi bir sonraki çekimin olayını (ör. LOI yakışı) tek seferde geçiyordu; sınırda bekler, sonraki çekim yeni komutla açar
const zamanHedefi = (s) => (!s.wf && !s.until ? s.tEnd : null);
const gecenSure = (simdi, t) => (t != null ? simdi - t : -1);
// durum güdümlü çekim olaydan biraz önce yakalanır (plan tahmini sapabilir)
const yakalamaAni = (s, P) => cekimBasi(s, P) - (s.wf ? 20 : 0);

export class CineTick {
  tick(dt) {
    if (!this.on) return;
    const x = this.h.latest();
    if (!x) return;
    this.reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.gercekAnlar(x);
    if (this.askidaMi()) return;
    switch (this.state) {
      case 'boot': case 'preview': case 'asc-boot': return;
      case 'intro': this.tickIntro(dt); return;
      case 'ascent': this.tickAscent(dt); return;
      case 'post-asc':                                                              // kalkış bitti: görev girişe sarılınca çekimler başlar
        if (!this.paused && this.giristeMi(x)) this.gorevdenBasla();
        return;
      case 'wait':                                                                  // yeni görev kuruldu ve ilk durum geldi mi
        if (this.giristeMi(x)) { this.wall = 0; this.playIntro(); }
        return;
      case 'catch': this.tickYakala(x, dt); return;
      default: this.tickFilm(x, dt);
    }
  }
  // sekme gizli ve fizik duraklatılmış: gösterim de bekler (yoksa dönünce film, aracın henüz varmadığı sahnede olurdu)
  askidaMi() {
    const askida = !this.opts.export && !!(this.h.hidden && this.h.hidden());
    if (askida !== this.askida) {
      this.askida = askida;
      if (this.audio && this.audio.suspend) this.audio.suspend(askida);
    }
    return askida;
  }
  // görev girişe sarıldı mı (t ≈ INS)
  giristeMi(x) { return performance.now() - this.restartAt > 250 && Math.abs(x.t - this.planMap().INS) < 400; }
  gorevdenBasla() {
    this.h.send({ cmd: 'warp', value: 1 });
    this.h.play(true);
    this.startShot(0);
  }

  // ---------------------------------------------------------------- yakalama: kararma altında çekimin başlangıcına hızla ilerle; süren yakalamanın süresi (t0) korunur
  yakala(i) {
    const s = this.shots[i], t0 = this.state === 'catch' && this.catchUp ? this.catchUp.t0 : this.wall;
    this.catchUp = { shot: s, tStart: yakalamaAni(s, this.planMap()), t0, cut: !!s.afterCut, w: 0, name: bolumAdi(s.grp) };
    this.state = 'catch';
  }
  tickYakala(x, dt) {
    const c = this.catchUp, gecen = this.wall - c.t0;
    c.tStart = yakalamaAni(c.shot, this.P0);                                        // gerçek an yolda kesinleşebilir
    const kalan = c.tStart - x.t;
    if (c.cut && gecen > 0.6) {
      const met = 'T+' + fmtDur(Math.max(0, x.t - (this.h.ui.tLaunch || 0)));
      this.ui.slate(translateText('Kurgu: sahne atlanıyor') + (c.name ? ' → ' + c.name : ''), met);
    }
    if (kalan <= 0.8 || gecen > (c.cut ? 90 : 30)) {
      this.yakalandi(c);
      return;
    }
    c.w = Math.max(c.w, clamp(kalan / 0.9, 1, 40000));                              // hız sabit kalır (kalan süreyle azalsa ekran 4–6 s siyah kalıyordu), hedefin ötesine 'until' geçirmez
    this.warpCmd = c.w;
    if (performance.now() - this.lastSend > KOMUT_MS) {
      this.lastSend = performance.now();
      this.lastUntil = undefined;
      this.h.send({ cmd: 'warp', value: c.w, until: c.tStart });
    }
    if (!this.paused) this.wall += dt;
  }
  yakalandi(c) {
    this.evFloor = c.tStart - 30;                                                   // geçilen sürenin olayları (worker'dan geç gelir) sonraki sahnede alt yazı olmasın
    this.cues = [];
    this.warpCmd = 1;
    this.lastUntil = undefined;
    this.h.send({ cmd: 'warp', value: 1 });
    this.catchUp = null;
    this.ui.slate(null);
    this.sahnele(this.shots.indexOf(c.shot));
    this.ui.fade(0, 520);
    this.state = 'run';
  }

  // ---------------------------------------------------------------- süren çekim (kararma ve bitişten sonrası dahil)
  tickFilm(x, dt) {
    if (!this.paused) this.wall += dt;
    if (this.pending && this.wall >= this.pending.at) this.kararmaBitti();
    const s = this.shot;
    if (!s) return;
    if (this.state === 'ended') {
      this.tickCues();
      this.strip(x);
      return;
    }
    if (!this.paused) this.shotT += dt;
    const tau = clamp(this.shotT / this.durOf(s), 0, 1), cx = this.cekimDurumu(x, tau);
    this.temasiIzle(x);
    this.hiziAyarla(s, x, cx, dt);
    this.olaylariIzle(s, x);
    this.kartlariIzle(s, x);
    this.tickCues();
    this.ui.tags(s.tags && this.cut.tags && !this.pending ? this.tagsFor(x) : []);
    this.strip(x);
    this.ui.progress(this.progressAt(this.i, tau));
    this.bitisiIzle(s, x, cx);
  }
  kararmaBitti() {
    const n = this.shots.indexOf(this.pending.shot);
    this.pending = null;
    this.startShot(n);
  }
  // çekim koşullarının (wf, until) gördüğü durum: konum, çekim süresi, ateşlemeden ve temastan beri geçen süre (s; yoksa −1). Yakış bitince burnT korunur (until bunu görür)
  cekimDurumu(x, tau) {
    if (isBurn(x) && this.burnStart == null) this.burnStart = this.shotT;
    const { shotT } = this;
    return { tau, shotT, burnT: gecenSure(shotT, this.burnStart), sinceLand: gecenSure(shotT, this.landT) };
  }
  temasiIzle(x) {
    if (x.phase !== 'INDI' && !x.done) {
      this.landT = null;
      return;
    }
    this.landT ??= this.shotT;
    if (!this.landed) {
      this.landed = true;
      if (this.audio && this.audio.land) this.audio.land();
    }
    if (this.simLand != null) return;
    this.simLand = x.result && x.result.tContact != null ? x.result.tContact : x.t;
    if (this.P0) this.P0.INDI = this.simLand;
  }

  // ---------------------------------------------------------------- zaman hızı
  hiziAyarla(s, x, cx, dt) {
    const bitis = zamanHedefi(s);
    if (this.pending && !this.paused) {
      this.warpCmd = this.kararmaHizi(s, x, bitis);
    } else {
      const w = this.paused ? 1 : this.istenenHiz(s, x, cx);
      // artışta yumuşak, azalışta anında (olayı geçmesin)
      this.warpCmd = w > this.warpCmd ? this.warpCmd + (w - this.warpCmd) * (1 - Math.exp(-dt / 0.35)) : w;
    }
    const degisti = Math.abs(this.warpCmd - (this.lastWarp || 0)) > Math.max(0.02, 0.02 * this.warpCmd);
    if (performance.now() - this.lastSend <= KOMUT_MS || (bitis === this.lastUntil && !degisti)) return;
    this.lastSend = performance.now();
    this.lastWarp = this.warpCmd;
    this.lastUntil = bitis;
    this.h.send({ cmd: 'warp', value: this.warpCmd, until: bitis });
  }
  // kararma sürerken çekimden kalan benzetim süresi tamamlanır: sonraki çekim siyah ekranda beklemeden başlar. Durum güdümlü çekimde sim olayı geçmesin: ×1
  kararmaHizi(s, x, bitis) {
    if (bitis == null) return 1;
    return clamp((bitis - x.t) / Math.max(0.05, this.pending.at - this.wall), 1, enCokHiz(s, x));
  }
  // ileri besleme (eğri türevi) + hata düzeltmesi, ya da çekimin durum güdümlü hızı (wf)
  istenenHiz(s, x, cx) {
    const enAz = s.wmin ?? 1, enCok = enCokHiz(s, x);
    if (s.wf) return clamp(s.wf(x, cx), enAz, enCok);
    const [hedef, egim] = s.f(cx.tau);
    let w = egim / this.durOf(s) + (hedef - x.t) / 0.8;
    // yaklaşma sınırlayıcı: zaman hedefli çekimlerde kalan benzetim süresi / 0.45 s'den hızlı gidilmez (worker→ana iş parçacığı gecikmesi yüzünden hedef aşılmasın)
    if (!s.until) w = Math.min(w, Math.max(enAz, (s.tEnd - x.t) / 0.45));
    return clamp(w, enAz, enCok);
  }

  // ---------------------------------------------------------------- olaylar, kartlar, çekim sonu
  // ayrılma (parlama, çarpma) ve motor sesi; ateşlemede darbe (çekim değişse de bir kez)
  olaylariIzle(s, x) {
    const au = this.audio, parca = (x.debris || []).length, yanar = isBurn(x) && !this.paused;
    if (parca > this.sepSeen) {
      if (s.flashOnSep && !this.reduced) this.ui.flash();
      if (au) au.thump();
      this.sepSeen = parca;
    }
    if (au) {
      au.update(yanar ? x.thr : 0, this.warpCmd, false);
      if (yanar && !this.wasBurn && au.hit) au.hit(0.9);
    }
    this.wasBurn = yanar;
  }
  kartlariIzle(s, x) {
    if (!this.cardDone && this.kartGoster(s, x)) {
      this.cardDone = true;
      this.cardAt = this.shotT;
    }
    if (s.narr && !this.narrDone && this.notVakti(s)) {
      this.narrDone = true;
      this.narrate(s.narr, s.grp || s.id);
    }
  }
  // vakti gelen kartı (bölüm, açılış, kapanış) göster → gösterildi mi
  kartGoster(s, x) {
    if (s.chapter && this.bolumVakti(s.chapter)) {
      if (this.audio) this.audio.chapter(s.chIdx);
      this.chapterCard(s, this.ctxText(x), s.chapter.hold);
      return true;
    }
    if (s.card && this.shotT >= s.card.at) {
      this.acilisKarti(s, s.card.hold * this.cut.hold);
      return true;
    }
    if (!s.closing || this.shotT < 3.2) return false;
    if (this.audio) this.audio.chapter(7);
    this.closingCard(x);
    return true;
  }
  bolumVakti(ch) {
    if (ch.at === 'land') return this.landT != null && this.shotT - this.landT >= 0.2;
    return this.shotT >= ch.at;
  }
  // anlatıcı notu bölüm kartından ~1,4 s sonra, kartsız çekimde 1 s'de
  notVakti(s) {
    if (this.cardAt != null) return this.shotT >= this.cardAt + 1.4;
    return !s.chapter && !s.card && !s.closing && this.shotT >= 1;
  }
  bitisiIzle(s, x, cx) {
    if (s.closing) {
      if (this.shotT >= this.durOf(s)) this.finish();
      return;
    }
    if (this.pending) return;
    const erken = s.until && this.shotT >= (s.minT || 1) * this.opts.scale && s.until(x, cx);
    if (erken || this.cekimDoldu(s, x, cx.tau)) this.endShot();
  }
  // sim hedefine vardı mı ya da zaman aşımı
  cekimDoldu(s, x, tau) {
    const dur = this.durOf(s);
    if (s.wf) return this.shotT >= dur * 3;
    if (tau < 1) return false;
    const pay = Math.max(2, 0.012 * (s.tEnd - s.tStart), 0.3 * (this.warpCmd || 1));
    return x.t >= s.tEnd - pay || this.shotT >= dur * 2.2;
  }
}
