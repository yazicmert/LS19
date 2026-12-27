// Yapımcı masasının (producerui.js) zaman çizelgesi: cetvel, V1 klipler (süreleriyle orantılı), A1 müzik izi, oynatma çizgisi; klip işlemleri
// (aç/kapa, kopyala/yapıştır, uzunluk, efekt bırakma, kenardan kırpma). DeskTimeline, ProducerDesk sınıfına karıştırılır.
import { OPT, LEN_K, chapterChanged } from './producer.js';
import { applyIcons } from './icons.js';
import { translateText } from './i18n.js';
import { el, ata, button } from './producerdom.js';
import { CAM_LABEL, LEN_LABEL, TRANS_LABEL, MOOD_LABEL, ORDER, mmss } from './producerlabel.js';

// kliplerin rengi görev evresine göre: Dünya çevresi, transfer, Ay çevresi, iniş, kapanış
const EVRE = { asc: 'dunya', open: 'dunya', park: 'dunya', tli: 'transfer', sep: 'transfer', coast: 'transfer', loi: 'ay', llo: 'ay', sep2: 'ay', pdi: 'inis', land: 'inis', outro: 'kapanis' };
export const FX_MIME = 'application/x-ls19-fx';                                    // Efektler panelinden kliplere sürükle-bırak
const FX_LABEL = { trans: TRANS_LABEL, cam: CAM_LABEL, len: LEN_LABEL };
const GIZLI = { 'aria-hidden': 'true' };
const GEZINME = { ArrowRight: 1, ArrowLeft: -1, Home: -99, End: 99 };               // klavyeyle klipler arasında
const sinirla = (x, a, b) => Math.max(a, Math.min(b, x));
const izAdi = (t, tip) => { const x = ata(el('span', 'pd-trk pd-trk-' + t.toLowerCase(), t), GIZLI); x.title = tip; return x; };

// ölçüler: [{ info, on, sec (tahmini süre), w (çizilen genişlik) }], W: toplam genişlik. Fragman saniyesi → yüzde (yalnız açık klipler zaman kaplar)
function cizelgeYuzdesi(segs, W, t) {
  let accW = 0, accT = 0;
  for (const q of segs) {
    if (q.on && t <= accT + q.sec) return (accW + (q.sec ? (t - accT) / q.sec : 0) * q.w) / W * 100;
    accW += q.w;
    if (q.on) accT += q.sec;
  }
  return 100;
}

export class DeskTimeline {
  // ---------------------------------------------------------------- iskelet: başlık (ipucu, tahmini süre), cetvel, V1 görüntü izi (bölümler), A1 müzik izi
  buildTimeline() {
    const head = el('div', 'pd-tlhead'), grid = el('div', 'pd-tlgrid');
    this.est = ata(el('span', 'pd-est'), { 'aria-live': 'polite' });
    head.append(el('h3', 'pd-ptitle', 'Zaman çizelgesi'), this.est);
    this.ruler = ata(el('div', 'pd-ruler'), GIZLI);
    this.strip = ata(el('div', 'pd-strip'), { role: 'list', 'aria-label': 'Bölümler: sırası ve süreleri' });
    this.audio = ata(el('div', 'pd-audio'), GIZLI);
    this.phl = ata(el('div', 'pd-phlayer'), GIZLI);
    this.ph = el('i', 'pd-ph');
    this.phl.append(this.ph);
    grid.append(el('span', 'pd-trk0'), this.ruler, izAdi('V1', 'Görüntü: bölümler'), this.strip, izAdi('A1', 'Ses: müzik'), this.audio, this.phl);
    this.tlw.replaceChildren(head, this.ilkIpucu(), grid);
    this.bindRuler();
    this.audio.oncontextmenu = (e) => {
      e.preventDefault();
      this.audioMenu(e.clientX, e.clientY, this.audio);
    };
  }
  // ipucu satırı (ilk açılışta bir kez; "?" ile yeniden)
  ilkIpucu() {
    const intro = this.intro = el('p', 'pd-intro');
    intro.hidden = !this.introOn;
    intro.append(
      el('span', null, 'Bir klibe dokun: ayarları Denetçi\'de açılır. Anahtar klibi fragmandan çıkarır, göz önizler; her değişiklik kaydedilir, Ctrl+Z geri alır.'),
      button('pd-introok', 'Anladım', () => {
        this.setIntro(false);
        this.playBtn.focus();
      }));
    this.helpBtn.setAttribute('aria-pressed', String(this.introOn));
    return intro;
  }
  // cetvelde sürükle: oynatma çizgisi klipler arasında gezer, altındaki klip seçilir, monitör o anı gösterir
  bindRuler() {
    const c = this.ruler;
    c.title = translateText('Sürükle: oynatma çizgisi');
    c.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      const go = (ev) => {
        const r = this.strip.getBoundingClientRect();
        this.scrubTo((ev.clientX - r.left) / r.width);
      };
      go(e);
      c.onpointermove = go;
      c.onpointerup = c.onpointercancel = () => { c.onpointermove = null; };
    };
  }

  // ---------------------------------------------------------------- çizelgeyi kurgudan kur (fill çağırır)
  buildStrip() {
    if (!this.strip) return;
    const T = this.h.cinema.estimate(this.cut, true), total = (T && T.total) || 0, segs = this.klipOlculeri((T && T.parts) || {}, total);
    const odak = this.strip.contains(document.activeElement) ? document.activeElement.closest('.pd-clip')?.dataset.k : null;   // yeniden kurulunca odak aynı klipte kalsın
    this.est.textContent = T ? `${translateText('Tahmini süre')} ≈ ${mmss(Math.round(total / 5) * 5)}` : '';
    this.tl = { segs, W: segs.reduce((a, q) => a + q.w, 0) || 1 };                  // oynatma çizgisi ve cetvelde sürükleme için
    this.strip.replaceChildren(...segs.map((q) => this.clip(q)));
    this.cetveliYaz(total);
    this.placeHead();
    if (odak && this.clipEl(odak)) this.clipEl(odak).focus({ preventScroll: true });
    this.sesIzi();
  }
  // açık klip süresiyle orantılı (çok kısa olanlar da tutulabilir genişlikte), kapalı klip ince
  klipOlculeri(parts, total) {
    return this.chapters.map((info) => {
      const { on } = this.cut.ch[info.k], sec = parts[info.k] || 0;
      return { info, on, sec, w: on ? Math.max(sec, total * 0.035, 1) : Math.max(total, 1) * 0.02 };
    });
  }
  // 30 s'de bir çizgi (uzun fragmanda 60 s)
  cetveliYaz(total) {
    const { segs, W } = this.tl, step = total > 240 ? 60 : 30;
    this.ruler.replaceChildren();
    for (let t = 0; t <= total; t += step) {
      const m = el('span', null, mmss(t));
      m.style.left = `${cizelgeYuzdesi(segs, W, t)}%`;
      this.ruler.append(m);
    }
  }
  // A1: müzik izi tek parça
  sesIzi() {
    const { mood } = this.cut, sessiz = mood === 'off', iz = el('span', null);
    if (sessiz) iz.innerHTML = '<i data-icon="mute"></i>';
    else iz.innerHTML = '<i data-icon="volume"></i>';
    iz.append(el('b', null, MOOD_LABEL[mood]));
    applyIcons(iz);
    this.audio.replaceChildren(iz);
    this.audio.classList.toggle('off', sessiz);
  }

  // ---------------------------------------------------------------- klip
  clipEl(k) { return this.strip.querySelector(`[data-k="${k}"]`); }
  clipName(k) { return translateText(this.chapters.find((q) => q.k === k).name); }
  clip(q) {
    const { info, on, sec } = q, k = info.k, { trans } = this.cut.ch[k], nm = translateText(info.name), b = button('pd-clip' + (on ? '' : ' off'));
    b.setAttribute('role', 'listitem');
    b.dataset.k = k;
    b.dataset.evre = EVRE[k] || 'ay';
    b.style.flexGrow = String(q.w);
    b.title = on ? `${nm} · ≈ ${mmss(sec)}` : `${nm} · ${translateText('fragmanda yok')}`;
    b.setAttribute('aria-label', b.title);
    b.classList.toggle('changed', chapterChanged(this.cut, k));
    b.classList.toggle('now', k === this.now);
    this.isaretle(b);
    if (on) {
      const t = el('span', 'pd-clipt');
      t.append(el('b', null, nm), el('small', null, mmss(sec)));
      b.append(t);
      if (trans !== 'auto') b.append(this.gecisIsareti(trans));
      if (k !== 'asc') b.append(this.kirpmaKolu(q, b));
    }
    this.bindClip(b, info);
    return b;
  }
  // seçili klip
  isaretle(b) {
    const secili = b.dataset.k === this.sel;
    b.classList.toggle('sel', secili);
    b.setAttribute('aria-current', String(secili));
  }
  gecisIsareti(trans) {
    const t = el('i', 'pd-trmk pd-tr-' + trans);
    t.title = `${translateText('Bölüme giriş')}: ${translateText(TRANS_LABEL[trans])}`;
    return t;
  }
  // sağ kenar: sürükleyerek kısa / normal / uzun
  kirpmaKolu(q, b) {
    const h = el('i', 'pd-trim');
    h.title = translateText('Sürükle: uzunluk (kısa / normal / uzun)');
    h.onpointerdown = (e) => this.trim(e, q.info.k, b, q);
    return h;
  }
  bindClip(b, info) {
    b.onclick = () => this.selectClip(info.k);
    b.ondblclick = () => { if (info.k !== 'asc' && this.h.onPreview) this.preview(info.k); };
    b.oncontextmenu = (e) => {
      e.preventDefault();
      this.selectClip(info.k);
      this.clipMenu(info.k, e.clientX, e.clientY, b);
    };
    b.onkeydown = (e) => this.clipKey(e, info.k, b);
    // Efektler panelinden sürükle-bırak (geçiş, kamera açısı, uzunluk)
    b.ondragover = (e) => {
      if (!e.dataTransfer.types.includes(FX_MIME)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      b.classList.add('drop');
    };
    b.ondragleave = () => b.classList.remove('drop');
    b.ondrop = (e) => {
      const d = e.dataTransfer.getData(FX_MIME);
      b.classList.remove('drop');
      if (!d) return;
      e.preventDefault();
      this.selectClip(info.k);
      this.applyFx(info.k, JSON.parse(d));
    };
  }
  // ←/→ klipler arasında, Home/End uçlara; Del, Ctrl+C/V, +/−, menü tuşu
  clipKey(e, k, b) {
    const mod = e.ctrlKey || e.metaKey, harf = mod && !e.altKey ? e.key.toLowerCase() : '';
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      const r = b.getBoundingClientRect();
      e.preventDefault();
      this.clipMenu(k, r.left + 12, r.bottom - 4, b);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      this.toggleClip(k);
    } else if (harf === 'c' || harf === 'v') {
      e.preventDefault();
      e.stopPropagation();
      if (harf === 'c') this.copyClip(k);
      else this.pasteClip(k);
    } else if (!mod && (e.key === '+' || e.key === '=' || e.key === '-')) {
      e.preventDefault();
      this.stepLen(k, e.key === '-' ? -1 : 1);
    } else if (!mod && GEZINME[e.key]) {
      e.preventDefault();
      this.gez(k, GEZINME[e.key]);
      this.clipEl(this.sel).focus();
    }
  }
  // k'den d klip ötedekini seç
  gez(k, d) {
    const ks = this.chapters.map((q) => q.k);
    this.selectClip(ks[sinirla(ks.indexOf(k) + d, 0, ks.length - 1)]);
  }
  // klip seç: Denetçi'de o klibin paneli, zaman çizelgesinde işaret, monitörde başlık kartı
  selectClip(k, show = true) {
    this.sel = k;
    for (const p of this.panes.ch.children) p.hidden = p.dataset.k !== k;
    if (this.strip) for (const b of this.strip.children) this.isaretle(b);
    if (show && this.tab !== 'fx') this.setTab('ch');
    this.placeHead();
    this.syncMon();
  }

  // ---------------------------------------------------------------- klip işlemleri (menü, kısayol, sürükle-bırak ortak)
  // aç/kapa: en az bir klip açık kalır; geri alınabilir
  toggleClip(k, on = !this.cut.ch[k].on) {
    const baskasiVar = this.chapters.some((c) => c.k !== k && this.cut.ch[c.k].on);
    if (!on && !baskasiVar) {
      this.say('En az bir bölüm kalmalı.');
      return false;
    }
    this.setClip(k, (c) => { c.on = on; }, `${this.clipName(k)} ${translateText(on ? 'fragmana eklendi.' : 'kapatıldı.')}`);
    return true;
  }
  setClip(k, f, msg) {
    this.update((c) => f(c.ch[k]));
    if (msg) this.say(msg, true);
  }
  // klibin seçenekli ayarı (t: 'trans' | 'cam' | 'len'); bildirimde klibin ve seçeneğin adı
  setClipOption(k, t, v) { this.setClip(k, (c) => { c[t] = v; }, `${this.clipName(k)}: ${translateText(FX_LABEL[t][v])}`); }
  // klip ayarlarını kopyala / yapıştır: kamera (özel kamera değerleri dahil), uzunluk, geçiş, başlığın yeri; yazılar ve aç/kapa taşınmaz
  copyClip(k) {
    const v = structuredClone(this.cut.ch[k]);
    for (const tasinmaz of ['title', 'sub', 'narr', 'on']) delete v[tasinmaz];
    this.clipBoard = { from: k, v };
    this.say('Klip ayarları kopyalandı: kamera, uzunluk, geçiş, başlığın yeri.');
  }
  pasteClip(k) {                                                                 // k yoksa bütün kliplere
    if (!this.clipBoard) {
      this.say('Önce bir klibin ayarlarını kopyala (Ctrl+C).');
      return;
    }
    const hedef = k ? [k] : this.chapters.map((q) => q.k).filter((q) => q !== 'asc');
    this.update((c) => { for (const t of hedef) Object.assign(c.ch[t], structuredClone(this.clipBoard.v)); });
    this.say(k ? `${this.clipName(k)}: ${translateText('ayarlar yapıştırıldı.')}` : translateText('Ayarlar bütün kliplere yapıştırıldı.'), true);
  }
  stepLen(k, d) {
    if (k === 'asc') return;
    const { len } = this.cut.ch[k], n = ORDER.len[sinirla(ORDER.len.indexOf(len) + d, 0, 2)];
    if (n !== len) this.setClipOption(k, 'len', n);
  }
  // Efektler panelinden gelen değer: { t: 'trans' | 'cam' | 'len', v }
  applyFx(k, { t, v }) {
    if (k === 'asc' && t !== 'trans') this.say('Kalkışta kamera ve uzunluk uçuşa bağlı: değiştirilemez.');
    else if (k === 'uydu' && t === 'cam') this.say('Bu bölümün kamerası uyduna bağlı: değiştirilemez.');
    else if (Object.hasOwn(FX_LABEL, t) && OPT[t].includes(v)) this.setClipOption(k, t, v);
  }
  // klibin sağ kenarını sürükle: genişlik kısa (×0,6) / normal / uzun (×1,6) basamaklarına oturur; Esc vazgeçer
  trim(e, k, b, q) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const w0 = b.getBoundingClientRect().width, cur = this.cut.ch[k].len, x0 = e.clientX;
    const enYakin = (oran) => ORDER.len.reduce((a, z) => (Math.abs(LEN_K[z] - oran) < Math.abs(LEN_K[a] - oran) ? z : a), cur);
    let pick = cur;
    b.classList.add('trimming');
    this.selectClip(k);
    this.surukle(e, e.currentTarget, (ev) => {
      pick = enYakin(Math.max(0.2, (w0 + ev.clientX - x0) / w0) * LEN_K[cur]);
      b.style.flexGrow = String(q.w / LEN_K[cur] * LEN_K[pick]);
      b.dataset.trim = translateText(LEN_LABEL[pick]);
    }, (ok) => {
      b.classList.remove('trimming');
      delete b.dataset.trim;
      b.style.flexGrow = String(q.w);
      if (ok && pick !== cur) this.setClipOption(k, 'len', pick);
    });
  }
  // node'u sürükle: move her harekette, end(bırakıldı mı) bitince; Esc vazgeçer
  surukle(e, node, move, end) {
    const bitir = (ok) => {
      node.onpointermove = node.onpointerup = node.onpointercancel = null;
      window.removeEventListener('keydown', esc, true);
      end(ok);
    };
    const esc = (ev) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      bitir(false);
    };
    node.setPointerCapture(e.pointerId);
    node.onpointermove = move;
    node.onpointerup = () => bitir(true);
    node.onpointercancel = () => bitir(false);
    window.addEventListener('keydown', esc, true);
  }

  // ---------------------------------------------------------------- oynatma çizgisi
  // cetvelde sürükleme: oran (0–1) → klip ve fragman zamanı
  scrubTo(fr) {
    if (!this.tl) return;
    const { segs, W } = this.tl, x = sinirla(fr, 0, 1) * W;
    let acc = 0, t = 0;
    for (const s of segs) {
      if (x <= acc + s.w) {
        if (this.sel !== s.info.k) this.selectClip(s.info.k);
        this.scrubT = s.on ? t + (s.sec * (x - acc) / s.w) : t;
        this.placeHead();
        this.syncMon();
        return;
      }
      acc += s.w;
      if (s.on) t += s.sec;
    }
  }
  // seçili klibin başı ya da (o klibin içindeyse) cetvelde sürüklenen an
  placeHead() {
    if (!this.tl || !this.ph) return;
    const { segs, W } = this.tl;
    let acc = 0, t = 0, seg = null;
    for (const s of segs) {
      if (s.info.k === this.sel) { seg = s; break; }
      acc += s.w;
      if (s.on) t += s.sec;
    }
    if (!seg || !(this.scrubT >= t && this.scrubT <= t + seg.sec)) this.scrubT = null;
    if (this.scrubT != null && seg.on && seg.sec) acc += (this.scrubT - t) / seg.sec * seg.w;
    this.ph.style.left = `${acc / W * 100}%`;
  }
}
