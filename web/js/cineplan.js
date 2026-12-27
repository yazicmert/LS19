// Sinematik gösterimin kurgusu ve çekim listesi (cinema.js'ten ayrıldı): plan + yapımcı kurgusu → çekimler, süreler, zaman çizelgesi; Yapımcı masasının
// bölüm bilgisi ve tahmini süresi; oynarken değişen kurgu ve kesinleşen olay anları. CinePlan, Cinema sınıfına karıştırılır.
import { VIEW } from './moonsite.js';
import { rocketOf } from './rockets.js';
import { translateText } from './i18n.js';
import { normalize, applyCut, loadFonts, GROUPS, GROUP_OF } from './producer.js';
import { uydumEtkin as uydum } from './usersat.js';
import { clamp } from './cinemath.js';
import { ascentDuration } from './cineascent.js';
import { buildShots, cekimBasi, etkinSure, ayYorungesiSonu, inisAni } from './cineshots.js';

// kurgu oynarken değişince süren çekime yeni listeden aktarılanlar
const CANLI_ALANLAR = ['rig', 'rigs', 'shake', 'lines', 'osc', 'beacon', 'syn', 'tags', 'cardPos', 'chapter', 'card', 'narr', 'userCam', 'chIdx', 'dur'];
export const bolumAdi = (grp) => translateText((GROUPS.find((g) => g.k === grp) || {}).name || '');

export class CinePlan {
  // plan (ui.plan) → anahtar:zaman; temas gerçekleştiyse INDI gerçek temas anıdır (plan tahmini ±40 s sapar: kapanış çekimi yüzey olaylarını kaçırmasın)
  planMap(anma = false) {
    const P = {};
    for (const p of this.h.ui.plan || []) P[p.key] = p.t;
    if (!anma && this.simLand != null) P.INDI = this.simLand;
    return P;
  }
  // tasarımın roketi (tanımlıysa)
  roket() {
    const D = this.h.ui.design;
    return D && D.STAGES && D.STAGES[0] ? rocketOf(D.STAGES[0].rocket) : null;
  }
  kalkisVerisi() {
    const rk = this.roket();
    return (this.h.ascent && rk && rk.ascent) || null;
  }
  listeAyari(ascent, userSat) { return { landing: this.h.landing && this.h.landing(), ascent, userSat }; }

  // kurgunun çekim listesi (bölüm sıra numaralarıyla; kalkış bölümü 01)
  cekimler() {
    const L = applyCut(buildShots(this.P0, this.listeAyari(!!this.asc, this.satOpt(this.cut))), this.cut);
    let n = this.asc ? 1 : 0;
    for (const s of L) if (s.chapter) s.chIdx = ++n;
    this.chTotal = n;
    return L;
  }

  // ---------------------------------------------------------------- Yapımcı masası için
  // bu görevdeki bölümler (plan olaylarına göre; plan yoksa hepsi): { k, name, title, sub, live (alt yazı canlı veriden) }
  chapterInfo() {
    const kalkis = !!this.kalkisVerisi(), planned = (this.h.ui.plan || []).length > 0;
    const shots = planned ? buildShots(this.planMap(), this.listeAyari(kalkis, uydum())) : [];
    const cekimiVar = (g) => shots.some((s) => GROUP_OF[s.id] === g.k);
    return GROUPS.filter((g) => !planned || (g.k === 'asc' ? kalkis : cekimiVar(g))).map((g) => {
      const { title, sub } = this.bolumYazilari(g, shots), live = typeof sub !== 'string';
      return { k: g.k, name: g.name, title, sub: live ? '' : sub, live };
    });
  }
  bolumYazilari(g, shots) {
    if (g.k === 'asc') return { title: g.title, sub: null };
    if (g.k === 'outro') return { title: 'İNİŞ BAŞARILI', sub: 'LS19 · Look Star 19' };
    const s = shots.find((q) => GROUP_OF[q.id] === g.k && (q.chapter || q.card));
    return s ? s.chapter || s.card : { title: '', sub: null };
  }
  // kurgunun tahmini süresi (s): kalkış açılışı (uçuş zamanına göre) + çekimler (süre, zaman hızı sınırı, tempo). Kapatılan bölümlerin kararma altındaki
  // geçişi ve hesap duraklamaları sayılmaz (≈). Plan yoksa null.
  // parts: true ise { total, parts: { bölüm → s } } (Yapımcı masasının zaman şeridi)
  estimate(cut, parts = false) {
    if (!(this.h.ui.plan || []).length) return null;
    const K = normalize(cut), RA = K.ch.asc.on ? this.kalkisVerisi() : null, us = uydum(), P = this.planMap(true);
    const shots = applyCut(buildShots(P, this.listeAyari(!!RA, us && K.ch.uydu.on ? us : null)), K), by = {};
    let total = 0;
    if (RA) total = by.asc = ascentDuration(RA.events || [], RA.tIns);
    for (const s of shots) {
      const T = s.T(P), sure = etkinSure(s, Math.max(0, T[T.length - 1][1] - T[0][1])) * K.tempo;
      total += sure;
      if (s.grp) by[s.grp] = (by[s.grp] || 0) + sure;
    }
    return parts ? { total, parts: by } : total;
  }

  // ---------------------------------------------------------------- süreler ve zaman çizelgesi (ekran saniyesi)
  ascDur() { return this.asc ? this.asc.dur * this.opts.scale : 0; }
  durOf(s) { return (s.durEff || s.dur) * this.opts.scale; }
  // bölüm başlarının filmdeki yeri (0–1) ve kısa adı
  tickMarks() {
    const kalkisS = this.ascDur(), sum = kalkisS + this.shots.reduce((q, s) => q + this.durOf(s), 0);
    const out = this.asc ? [{ p: 0, label: translateText('Kalkış') }] : [];
    let acc = kalkisS;
    for (const s of this.shots) {
      if (s.chapter) out.push({ p: acc / sum, label: translateText(s.chapter.short || '') });
      acc += this.durOf(s);
    }
    return out;
  }
  // i. çekimin tau anı filmin neresi (0–1); i < 0: kalkış açılışı (tau: oynatılan kesir)
  progressAt(i, tau) {
    const kalkisS = this.ascDur();
    let sum = kalkisS, once = kalkisS;
    for (let k = 0; k < this.shots.length; k++) {
      const d = this.durOf(this.shots[k]);
      if (k < i) once += d;
      sum += d;
    }
    const gecen = i < 0 ? tau * kalkisS : once + tau * this.durOf(this.shots[i]);
    return gecen / Math.max(1, sum);
  }

  // ---------------------------------------------------------------- Plandaki anlar anma değeridir; fizik sıradaki yakışın gerçek anını bilince (tNext) sonraki çekimler ona göre kurulur (P0'ı eğriler kapanışta tutar):
  // LOI yakışın süresine bağlıdır (en yakın geçişten yarı süre önce); DOI ve ona bağlı ayrılma, PDI, temas iniş yerinin yörünge altına gelmesini bekler (NRHO'da ~50 dk geç)
  gercekAnlar(x) {
    const P = this.P0;
    if (!P || !(x.t < x.tNext)) return;
    if (P.LOI != null && x.t < P.LOI && Math.abs(x.tNext - P.LOI) < 600) P.LOI = x.tNext;
    if (x.phase === 'AY_YORUNGESI') this.inisiKaydir(P, 'DOI', x);
    else if (x.phase === 'INIS_SUZULME') this.inisiKaydir(P, 'PDI', x);
  }
  // sıradaki yakış k ('DOI' ya da 'PDI') x.tNext'te: k ve sonrasındaki anlar aynı farkla kayar
  inisiKaydir(P, k, x) {
    if (P[k] == null || x.tNext < P[k] - 2000) return;                                // Ay yörüngesinde sıradaki yakış LOI-2 de olabilir (DOI'den en az bir tur önce)
    const d = x.tNext - P[k];
    for (const q of k === 'DOI' ? ['DOI', 'SEP2', 'PDI', 'INDI'] : ['PDI', 'INDI']) if (d && P[q] != null) P[q] += d;
    if (k === 'PDI') this.ayrilmaAni(P, x);
    // süren Ay yörüngesi çekimi, öne gelen olayın önünde biter
    const s = this.shot, son = ayYorungesiSonu(P);
    if (s && s.id === 'llo' && son < s.tEnd) s.tEnd = Math.max(x.t, son);
  }
  // Ay yörünge kademesi irtifa ölçütüyle ayrılır (hSep): o yüksekliğe iniş anı iki cisim yayından; plandaki "PDI − 200 s" 8–149 s sapar, ayrılma çekimden önce oluyordu
  ayrilmaAni(P, x) {
    const D = this.h.ui.design;
    if (P.SEP2 == null || x.k !== 1 || !D || !D.SEP2) return;
    const dt = inisAni(x, VIEW.site.r + D.SEP2.hSep);
    if (dt != null) P.SEP2 = x.t + dt;
  }

  // ---------------------------------------------------------------- canlı kurgu
  // fragman oynarken yapımcının değişikliği (Yapımcı masası, yanaşık ya da ayrı pencere): görünüm, yazı, renk, ses hemen; çekim listesi yeniden kurulur
  // (bölüm, kamera, uzunluk, metin, geçiş gelecek çekimlere; o anki çekimin kamerası ve kartı da hemen). Fizik ve geçmiş çekimler değişmez.
  liveCut(cut) {
    if (!this.on) return;
    const K = normalize(cut), olcek0 = this.opts.scale;
    this.cut = K;
    this.opts.scale = ((this.opts0 && this.opts0.scale) || 1) * K.tempo;
    this.filmDokusu(K);
    loadFonts([K.hFont, K.tFont]);
    this.gorunum(K);
    if (this.audio && this.audio.setMix) this.audio.setMix({ mood: K.mood, sfx: K.sfx });
    if (!this.shots || !this.P0 || this.state === 'ended') return;
    this.listeyiDegistir(this.cekimler(), olcek0);
    this.ui.ticks(this.tickMarks());
    const cur = this.shot;
    if (!cur || this.i < 0) return;
    this.ui.progress(this.progressAt(this.i, clamp(this.shotT / Math.max(0.1, this.durOf(cur)), 0, 1)));
    if (this.state === 'preview') this.previewCards(cur);                            // önizleme: kart ve alt yazı yeni ayarlarla
  }
  // oynayan gösterimin çekim listesini yenisiyle değiştir: süren çekim yerinde kalır (kamerası sıçramaz), sıradaki hedefler (yakalama, kararma sonrası) yeni listede
  // kimlikleriyle bulunur (sıra numaraları eski listenindi). olcek0: değişiklikten önceki film hızı ölçeği (süren çekimin eski süresi onunla hesaplanır)
  listeyiDegistir(fresh, olcek0 = this.opts.scale) {
    const P = this.planMap(), bekleyen = this.state === 'catch' && this.catchUp ? this.catchUp : this.pending;
    if (this.shot && this.i >= 0) this.surenCekimiYerlestir(fresh, P, olcek0);
    this.shots = fresh;
    if (bekleyen && bekleyen.shot) this.hedefiBul(fresh, P, bekleyen.shot);
  }
  surenCekimiYerlestir(fresh, P, olcek0) {
    const cur = this.shot, j = fresh.findIndex((s) => s.id === cur.id);
    if (j >= 0) {
      this.surenCekimiGuncelle(cur, fresh[j], olcek0);
      fresh[j] = cur;
      this.i = j;
      return;
    }
    // bölümü kapatıldı: bu çekim biter, sonra kurgudaki ilk sonraki çekim (yakalama ile)
    const nx = fresh.findIndex((s) => cekimBasi(s, P) >= cur.tStart), at = nx < 0 ? fresh.length : nx;
    if (fresh[at]) fresh[at].afterCut = true;
    fresh.splice(at, 0, cur);
    this.i = at;
  }
  // süren çekimin kamerası, kartı, bayrakları, uzunluğu hemen değişir
  surenCekimiGuncelle(cur, yeni, olcek0) {
    const oldDur = (cur.durEff || cur.dur) * olcek0;
    for (const key of CANLI_ALANLAR) cur[key] = yeni[key];
    if (!yeni.rigs) delete cur.rigs;
    cur.durEff = etkinSure(cur, Math.max(0, cur.tEnd - cur.tStart));
    const kay = oldDur > 0 ? this.shotT * (this.durOf(cur) / oldDur - 1) : 0;        // τ korunur: kamera sıçramaz
    this.shotT += kay;
    for (const k of ['burnStart', 'landT', 'cardAt']) if (this[k] != null) this[k] += kay;             // yakış, temas ve kart anları da kayar: geçen süreleri değişmez
    this.sahneBayraklari(cur);
    this.qInit = false;
  }
  // bekleyen hedef çekimi yeni listede bul; bölümü kapatıldıysa ondan sonraki ilk çekim
  hedefiBul(fresh, P, hedef) {
    let n = fresh.findIndex((s) => s.id === hedef.id);
    if (n < 0) {
      const t0 = cekimBasi(hedef, P);
      n = fresh.findIndex((s, k) => k > this.i && cekimBasi(s, P) >= t0 - 1);
      if (n < 0) {
        this.pending = null;
        this.ui.slate(null);
        this.finish();
        return;
      }
      fresh[n].afterCut = true;
    }
    if (this.state === 'catch') this.yakala(n);
    else this.pending.shot = fresh[n];
  }
}
