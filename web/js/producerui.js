// Yapımcı masası (arayüz): izleyici fragmanın yapımcısı olur. Video düzenleyici düzeni: üstte Program monitörü ve Denetçi, altta zaman çizelgesi. Denetçinin sekmeleri:
//   · Klip: seçili bölümün yazıları (başlık, alt yazı, anlatıcı notu), kamerası (hazır açılar ya da sürgülerle özel kamera + kroki), uzunluğu, geçişi, başlığının yeri
//   · İsimler: fragman adı, üst yazı, yapımcı; başlık kartı önizlemesi
//   · Yazılar: yazı tipleri, boyut, kalınlık, harf aralığı, büyük harf, renk, yazı arkası gölge; başlıkların, alt yazıların ve köşe logosunun yeri
//   · Görüntü ve ses: fragman hızı, ekran oranı, film efekti, renk düzeni, vurgu rengi, ekrandaki bilgiler, müzik, sesler
//   · Efektler: klibe sürüklenen geçiş, kamera ve uzunluk; Uydum: kullanıcının uydusu (usersatui.js)
// Kullanım kolaylığı: geri al / yinele (Ctrl+Z, Ctrl+Y; yazı ve sürgü düzenlemeleri tek adımda birleşir), sekmelerde değişiklik sayısı, değişen bölüm işareti,
// sürgülerde varsayılana dönüş, "Kaydedildi" göstergesi; sıfırlama ve hazır kurgu seçimi uyarı satırından geri alınır.
// Her değişiklik tarayıcıda saklanır (producer.js saveCut); "Bağlantıyı kopyala" kurguyu adresin # kısmına kodlar (sunucuya gitmez).
// Bu dosya: pencerenin iskeleti, açma/kapama, oynatma, geçmiş, kayıt, paylaşım. Sınıfın öteki yöntemleri karıştırılır (mixin): producerdom.js (denetimler), producertl.js
// (zaman çizelgesi), producermenu.js (sağ tık), producermon.js (monitör), producerclip.js (klip Denetçisi), producertabs.js (genel ayar sekmeleri), producershare.js (paylaşım, telefon).
// Kurgu mantığı ve süzgeç producer.js'tedir; masa yalnız DOM kurar. Kullanıcı metni yalnız textContent/value ile yazılır (innerHTML'e girmez).
import { PRESETS, normalize, applyPreset, presetOf, saveCut, isDefault, loadFonts, History, changedCounts } from './producer.js';
import { applyIcons } from './icons.js';
import { hasChannel } from './producersync.js';
import { uydumDinle, hazirla as uydumHazirla } from './usersat.js';
import { SatPane } from './usersatui.js';
import { translateText } from './i18n.js';
import { mixin } from './mixin.js';
import { DeskControls, el, ata, button, iconBtn, option } from './producerdom.js';
import { PRESET_TIP } from './producerlabel.js';
import { DeskTimeline } from './producertl.js';
import { DeskMenus } from './producermenu.js';
import { DeskMonitor } from './producermon.js';
import { DeskInspector } from './producerclip.js';
import { DeskTabs } from './producertabs.js';
import { DeskShare } from './producershare.js';

const INTRO_KEY = 'ls19.deskIntro';
// Editör telefonda ve dokunmatik tablette kapalı: zaman çizelgesi, Denetçi ve monitör geniş ekran ve fare ister. Orada masa yerine kısa bir pencere
// fragmanı izletir ve kurguyu taşıyan bağlantıyı bilgisayara gönderir (bilgisayarda masa aynı kurguyla açılır).
export const EDITOR_KAPALI_MQ = '(max-width: 760px), (hover: none) and (pointer: coarse)';
export const editorKapali = () => typeof matchMedia === 'function' && matchMedia(EDITOR_KAPALI_MQ).matches;
// [anahtar, ad, dar ekranda kısa ad]
const SEKMELER = [['ch', 'Klip'], ['credits', 'İsimler'], ['type', 'Yazılar'], ['look', 'Görüntü ve ses', 'Görüntü'], ['fx', 'Efektler'], ['sat', 'Uydum']];
const ODAKLANIR = 'button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
const yaziAlaniMi = (n) => !!n && (n.tagName === 'TEXTAREA' || (n.tagName === 'INPUT' && n.type === 'text'));
function ipucuAcikMi() {
  try { return localStorage.getItem(INTRO_KEY) !== '1'; } catch (e) { return true; }
}

export class ProducerDesk {
  // host: { cinema (chapterInfo, estimate), onPlay(cut), onPreview(cut, k), onChange(cut) (yerel düzenleme: canlı uygulama, eşitleme), onPopOut() (ayrı pencere),
  //         onDock(on) (yanaşık masa: sahne yeniden boyutlanır), standalone (ayrı pencerenin kendisi) }
  constructor(host) {
    this.h = host;
    this.cut = normalize({});
    this.hist = new History();
    this.shared = this.docked = false;                                             // paylaşılan bağlantıdan geldi; sağa yanaşık
    this.back = null;
    this.tab = 'ch';
    this.syncs = [];                                                               // kurgudan tazeleme işlevleri (fill)
    this.menus = [];
    this.introOn = ipucuAcikMi();
    const root = this.root = el('div', 'pdesk' + (host.standalone ? ' standalone' : '')), box = el('div', 'pd-box'), insp = el('div', 'pd-insp'), work = el('div', 'pd-work');
    root.id = 'cineDesk';
    root.hidden = true;
    ata(root, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pdTitle' });
    insp.append(...this.buildTabs());
    work.append(this.buildMonitor(), insp);
    this.tlw = ata(el('section', 'pd-tlw'), { 'aria-label': 'Zaman çizelgesi' });
    box.append(this.buildHead(), work, this.tlw, this.buildToast());
    root.append(box);
    document.body.append(root);
    applyIcons(root);
    root.addEventListener('click', (e) => { if (e.target === root && !this.docked && !host.standalone) this.close(); });
    root.addEventListener('keydown', (e) => this.key(e));
    this.buildCredits();
    this.buildType();
    this.buildLook();
    this.buildFx();
    this.buildSat();
  }
  get isOpen() { return !this.root.hidden; }

  // ---------------------------------------------------------------- iskelet
  // üst çubuk: ad, hazır kurgu, eylemler (video düzenleyicideki gibi oynat ve dışa aktar sağ üstte), geçmiş ve pencere düğmeleri
  buildHead() {
    const head = el('header', 'pd-head'), brand = el('div', 'pd-brand'), h2 = el('h2', null, 'Yapımcı masası');
    h2.id = 'pdTitle';
    this.live = el('span', 'pd-live', 'Canlı');
    this.live.title = 'Değişiklikler oynayan fragmana anında yansır';
    this.live.hidden = true;
    h2.append(' ', this.live);
    brand.append(h2);
    head.append(brand, this.sablonSecici(), this.eylemler(), this.pencereDugmeleri());
    return head;
  }
  // şablon (hazır kurgu); kurgu elle değişince "Özel kurgu" görünür
  sablonSecici() {
    const l = el('label', 'pd-tpl'), tpl = this.tpl = el('select'), ozel = option('custom', 'Özel kurgu');
    ozel.disabled = true;
    tpl.title = translateText('Şablon');
    tpl.append(...Object.entries(PRESETS).map(([k, p]) => option(k, p.name, PRESET_TIP[k] || '')), ozel);
    tpl.onchange = () => {
      const k = tpl.value;
      if (!PRESETS[k] || presetOf(this.cut) === k) return;
      this.replace(applyPreset(this.cut, k), `${translateText(PRESETS[k].name)} ${translateText('seçildi; yazdıkların korundu.')}`);
      loadFonts([this.cut.hFont, this.cut.tFont]).then(() => this.fill());
    };
    l.append(el('span', 'pd-sr', 'Şablon'), tpl);
    return l;
  }
  eylemler() {
    const acts = el('div', 'pd-headacts'), st = el('div', 'pd-statusbox');
    this.saved = el('span', 'pd-saved');
    this.saved.innerHTML = '<i data-icon="check"></i><span>Kaydedildi</span>';
    st.append(this.saved);
    // yalnız simgeyle görünenlerin adı aria-label ve ipucunda
    const reset = button('pd-reset pd-iconbtn', null, () => this.reset());
    reset.innerHTML = '<i data-icon="restart"></i><span>Hepsini sıfırla</span>';
    reset.title = 'Yönetmenin kurgusuna dön (geri alınabilir)';
    reset.setAttribute('aria-label', translateText('Hepsini sıfırla'));
    const share = button('pd-iconbtn', null, () => this.share());
    share.innerHTML = '<i data-icon="link"></i><span>Bağlantıyı kopyala</span>';
    share.title = 'Kurgunu paylaş: bağlantıyı açan fragmanı senin kurgunla izler';
    share.setAttribute('aria-label', translateText('Bağlantıyı kopyala'));
    const xp = button('pd-export', null, () => this.h.onExport && this.h.onExport(this.cut));
    xp.innerHTML = '<i data-icon="download"></i><span>Dışa aktar</span>';
    xp.title = 'Fragmanı 4K (ya da 1440p, 1080p) MP4 video olarak dışa aktar';
    xp.setAttribute('aria-label', translateText('Video olarak kaydet'));
    xp.hidden = !this.h.onExport;
    const play = this.playBtn = button('primary', null, () => this.play());
    play.innerHTML = '<i data-icon="play"></i><span>Fragmanı oynat</span>';
    this.playLabel = play.querySelector('span');
    acts.append(st, reset, share, xp, play);
    return acts;
  }
  pencereDugmeleri() {
    const h = this.h, hb = el('div', 'pd-headbtns');
    this.undoBtn = iconBtn('pd-iconbtn', '<i data-icon="undo"></i>', translateText('Geri al (Ctrl+Z)'), () => this.undo());
    this.redoBtn = iconBtn('pd-iconbtn', '<i data-icon="redo"></i>', translateText('Yinele (Ctrl+Y)'), () => this.redo());
    const pop = this.popBtn = iconBtn('pd-iconbtn pd-popbtn', '<i data-icon="external"></i>', translateText('Ayrı pencerede aç: LS19 öbür pencerede oynarken düzenle, değişiklikler anında yansır'), () => h.onPopOut && h.onPopOut());
    pop.hidden = !!h.standalone || !h.onPopOut || !hasChannel();
    this.helpBtn = iconBtn('pd-iconbtn', '<i data-icon="help"></i>', translateText('Hızlı başlangıç ve ipuçları'), () => {
      this.setIntro(!this.introOn);
      if (this.introOn && this.intro) this.intro.scrollIntoView({ block: 'nearest' });
    });
    this.helpBtn.setAttribute('aria-pressed', 'false');
    const kapat = button('pd-close', '×', () => (h.standalone ? window.close() : this.close()));
    kapat.setAttribute('aria-label', h.standalone ? translateText('Pencereyi kapat') : 'Kapat');
    hb.append(this.undoBtn, this.redoBtn, ata(el('i', 'pd-hsep'), { 'aria-hidden': 'true' }), pop, this.helpBtn, kapat);
    return hb;
  }
  // Denetçi: sekmeler (ok tuşlarıyla gezilir; rozet: o sekmede kaç şey değişti), bilgi bandı, sekme panelleri
  buildTabs() {
    const tabs = ata(el('div', 'pd-tabs'), { role: 'tablist', 'aria-label': 'Yapımcı masası bölümleri' });
    this.body = el('div', 'pd-body');
    this.banner = ata(el('div', 'pd-banner'), { role: 'status' });
    this.banner.hidden = true;
    this.panes = {};
    this.tabBtns = {};
    this.badges = {};
    for (const [k, name, kisa] of SEKMELER) {
      const b = this.tabBtns[k] = ata(button(), { role: 'tab', 'aria-controls': `pdPane-${k}` }), rozet = this.badges[k] = el('span', 'pd-badge');
      const pane = this.panes[k] = ata(el('section', 'pd-pane'), { role: 'tabpanel', 'aria-labelledby': `pdTab-${k}` });
      b.id = `pdTab-${k}`;
      pane.id = `pdPane-${k}`;
      pane.tabIndex = -1;
      rozet.hidden = true;
      b.append(el('span', kisa ? 'pd-long' : null, name));
      if (kisa) b.append(el('span', 'pd-short', kisa));
      b.append(rozet);
      b.onclick = () => this.setTab(k);
      b.onkeydown = (e) => this.tabKey(e, k);
      tabs.append(b);
      this.body.append(pane);
    }
    return [tabs, this.banner, this.body];
  }
  tabKey(e, k) {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const ks = Object.keys(this.tabBtns), n = ks[(ks.indexOf(k) + d + ks.length) % ks.length];
    this.setTab(n);
    this.tabBtns[n].focus();
  }
  setTab(k) {
    this.tab = k;
    for (const [n, b] of Object.entries(this.tabBtns)) {
      const on = n === k;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle('on', on);
      this.panes[n].hidden = !on;
    }
  }
  // durum: kısa süre görünen bildirim
  buildToast() {
    this.toast = ata(el('div', 'pd-toast'), { role: 'status', 'aria-live': 'polite' });
    this.status = el('span', 'pd-status');
    this.toast.append(this.status);
    return this.toast;
  }
  // Uydum sekmesi (usersatui.js): model değişince (yeni, kaldırıldı ya da başka pencerede) sekme yeniden kurulur; ad/boy/renk değişince yalnız bölümler tazelenir
  buildSat() {
    this.satPane = new SatPane(this, this.panes.sat);
    this.satKey = '';
    uydumDinle((m) => {
      const key = m ? `${m.ozet}:${m.onay && m.onay.t}:${m.arsiv ? m.arsiv.id : ''}` : '';
      if (key !== this.satKey) {
        this.satKey = key;
        this.satPane.yeni = false;
        this.satPane.build();
      }
      if (this.isOpen) this.refreshChapters();
    });
    uydumHazirla();
  }

  // ---------------------------------------------------------------- klavye: masa açıkken uygulama kısayolları (C, Boşluk, M…) çalışmaz
  key(e) {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!this.h.standalone) this.close();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !yaziAlaniMi(e.target)) this.gecmisTusu(e);        // yazı alanında tarayıcının kendi geri alması
    if (e.key === 'Tab' && !this.docked && !this.h.standalone) this.odagiTut(e);
  }
  // Ctrl+Z / Ctrl+Y (ya da Ctrl+Shift+Z)
  gecmisTusu(e) {
    const k = e.key.toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    e.preventDefault();
    if (k === 'z' && !e.shiftKey) this.undo(true);
    else this.redo(true);
  }
  // odak masada kalır: son ögeden sonra ilk, ilkten önce son
  odagiTut(e) {
    const f = [...this.root.querySelectorAll(ODAKLANIR)].filter((n) => !n.disabled && n.offsetParent !== null);
    if (!f.length) return;
    const [sinir, oteki] = e.shiftKey ? [f[0], f[f.length - 1]] : [f[f.length - 1], f[0]];
    if (document.activeElement !== sinir) return;
    e.preventDefault();
    oteki.focus();
  }

  // ---------------------------------------------------------------- açma / kapama
  // cut: başlangıç kurgusu; shared: paylaşılan bağlantıdan geldi (ilk değişikliğe dek saklanmaz)
  // dock: fragman oynarken sağa yanaşık açılır (sahne solda oynar, değişiklikler canlı)
  // instant: klavye kısayoluyla açıldı (Y) — kısayol anında açar, giriş animasyonu yok
  open(cut, { shared = false, dock = false, instant = false } = {}) {
    this.root.classList.toggle('instant', !!instant);
    if (editorKapali()) { this.openMobil(cut, shared); return; }
    this.root.classList.remove('mobil');
    this.begin(cut, shared);
    this.hist.clear();
    this.setDock(dock);
    loadFonts([this.cut.hFont, this.cut.tFont]).then(() => this.isOpen && this.fill());
    this.refreshChapters();
    this.show();
    this.say(shared ? 'Paylaşılan kurgu yüklendi: değiştirirsen bu tarayıcıya kaydedilir.' : '');
    this.setTab(this.tab);
    this.playBtn.focus();
  }
  // kurguyu al; kapanınca odak şimdiki ögeye döner
  begin(cut, shared) {
    this.cut = normalize(cut);
    this.shared = shared;
    this.back = document.activeElement;
  }
  // bölüm listesi yeniden (açılış; kullanıcının uydusu eklendi, kaldırıldı ya da adı değişti)
  refreshChapters() {
    this.chapters = this.h.cinema.chapterInfo();
    this.buildChapters();
    this.fill();
  }
  show() {
    this.root.hidden = false;
    document.body.classList.add('pd-open');
    if (!this.root.classList.contains('mobil')) this.root.setAttribute('aria-labelledby', 'pdTitle');
  }
  // önizlemeden dönüş: masa olduğu gibi (açık bölümler, kaydırma, geçmiş) yeniden görünür
  reopen() {
    if (!this.chapters) { this.open(this.cut); return; }
    const y = this.body.scrollTop, k = this.lastPreview;
    this.show();
    this.fill();
    this.body.scrollTop = y;
    if (k) this.selectClip(k, false);
    ((k && this.strip && this.clipEl(k)) || this.playBtn).focus();
  }
  hide() {
    this.root.hidden = true;
    this.root.classList.remove('mobil');
    document.body.classList.remove('pd-open');
  }
  close() {
    if (this.root.hidden) return;
    this.hide();
    this.setDock(false);
    if (this.back && this.back.focus && document.contains(this.back)) this.back.focus();
  }
  // yanaşık kip: modal değil (arka plan, odak tuzağı yok), sağda dar sütun; host sahneyi daraltır
  setDock(on) {
    on = !!on && !this.h.standalone;
    if (on === this.docked) return;
    this.docked = on;
    this.root.classList.toggle('docked', on);
    this.root.setAttribute('aria-modal', String(!on && !this.h.standalone));
    document.body.classList.toggle('pd-docked', on);
    this.live.hidden = !on && !this.h.standalone;
    if (this.playLabel) this.playLabel.textContent = translateText(on ? 'Baştan oynat' : 'Fragmanı oynat');
    if (this.h.onDock) this.h.onDock(on);
  }

  // ---------------------------------------------------------------- oynatma ve önizleme
  play() {
    const c = this.cut;
    if (!this.h.standalone) this.close();
    this.h.onPlay(c);
    if (this.h.standalone) this.say('Fragman LS19 penceresinde oynatılıyor.');
  }
  // bu bölümden oynat: önceki bölümler bu oynatma için kapanır (kurgu değişmez)
  playFrom(k) {
    const c = structuredClone(this.cut);
    for (const q of this.chapters) {
      if (q.k === k) break;
      c.ch[q.k].on = false;
    }
    c.ch[k].on = true;
    if (!this.h.standalone && !this.docked) this.close();
    this.h.onPlay(normalize(c));
  }
  // bölümü canlı önizle (kapalı bölüm de önizlenir): masa gizlenir, Esc ya da "Masaya dön" geri getirir
  preview(k) {
    const c = structuredClone(this.cut);
    this.lastPreview = k;
    c.ch[k].on = true;
    if (this.h.standalone) this.say('Önizleme LS19 penceresinde: Esc ile kapanır.');
    else this.hide();
    this.h.onPreview(normalize(c), k);
  }
  // oynayan bölüm: zaman şeridinde ve klip panelinde işaretli (canlı ve ayrı pencerede)
  setNowPlaying(k, on = true) {
    this.now = on ? k : null;
    const klipler = this.strip ? this.strip.children : [];
    for (const n of [...this.root.querySelectorAll('.pd-ci'), ...klipler]) n.classList.toggle('now', n.dataset.k === this.now);
    this.syncMon();
  }

  // ---------------------------------------------------------------- bildirimler
  // bilgi bandı (bağlantı durumu): text, düğmeler [[ad, işlev]]; boş metin gizler
  setBanner(text, buttons = [], kind = 'info') {
    const b = this.banner;
    b.replaceChildren();
    b.hidden = !text;
    b.dataset.kind = kind;
    if (!text) return;
    b.append(el('span', null, translateText(text)));
    for (const [name, fn] of buttons) b.append(' ', button('pd-link', name, fn));
  }
  // durum satırı; undo: yanında "Geri al" düğmesi
  say(text, undo = false, instant = false) {
    const t = this.toast;
    clearTimeout(this.toastT);
    this.status.replaceChildren();
    if (!text) {
      t.classList.remove('in', 'instant');
      return;
    }
    this.status.append(document.createTextNode(translateText(text)));
    if (undo && this.hist.canUndo) this.status.append(' ', button('pd-link', 'Geri al', () => this.undo()));
    t.classList.toggle('instant', instant);
    t.classList.add('in');
    this.toastT = setTimeout(() => t.classList.remove('in', 'instant'), undo ? 7000 : 4500);          // çıkış her zaman yumuşak sönme
  }
  setIntro(on) {
    this.introOn = on;
    try { localStorage.setItem(INTRO_KEY, on ? '0' : '1'); } catch (e) { /* özel pencere */ }
    if (this.intro) this.intro.hidden = !on;
    this.helpBtn.setAttribute('aria-pressed', String(on));
  }
  flashSaved() {
    const s = this.saved;
    s.classList.remove('in');
    void s.offsetWidth;                                                             // canlandırma baştan başlasın
    s.classList.add('in');
    clearTimeout(this.savedT);
    this.savedT = setTimeout(() => s.classList.remove('in'), 1600);
  }

  // ---------------------------------------------------------------- değişiklik, geçmiş, kayıt
  // değişiklik: süzülür, geçmişe yazılır, saklanır, görünüm tazelenir (yazı alanları yeniden kurulmaz: imleç yerinde kalır).
  // key: sürmekte olan düzenleme (yazma, sürükleme) tek geri alma adımıdır; adım, alandan çıkınca ya da sürgü bırakılınca biter (hist.seal). Düğme ve seçimlerde key yok
  // sayılır: her seçim ayrı adım
  update(mut, key = null) {
    const prev = JSON.stringify(this.cut), c = structuredClone(this.cut);
    mut(c);
    const next = normalize(c);
    if (JSON.stringify(next) === prev) {
      this.fill();
      return;
    }
    this.hist.record(prev, this.duzenleniyor ? key : null, Date.now(), Infinity);
    this.sakla(next);
  }
  // alan düzenlemesi: içindeki değişiklikler tek adımda birleşir
  duzenle(fn) {
    this.duzenleniyor = true;
    try { fn(); } finally { this.duzenleniyor = false; }
  }
  // tüm kurguyu değiştir (hazır kurgu, sıfırlama): tek geri alınabilir adım
  replace(cut, msg) {
    this.hist.record(JSON.stringify(this.cut), null);
    this.sakla(normalize(cut));
    this.say(msg, true);
  }
  reset() {
    if (isDefault(this.cut)) this.say('Zaten yönetmenin kurgusundasın.');
    else this.replace({}, 'Yönetmenin kurgusuna dönüldü.');
  }
  // key: Ctrl+Z / Ctrl+Y — sık tekrarlanan klavye işlemi: bildirim kaymadan, anında görünür
  undo(key = false) {
    const s = this.hist.undo(JSON.stringify(this.cut));
    if (s == null) return;
    this.restore(s);
    this.say('Geri alındı.', false, key);
  }
  redo(key = false) {
    const s = this.hist.redo(JSON.stringify(this.cut));
    if (s == null) return;
    this.restore(s);
    this.say('Yinelendi.', false, key);
  }
  restore(s) { this.sakla(normalize(JSON.parse(s))); }
  // başka yerden gelen kurgu (ayrı pencere ya da sayfa içi masa): kaydedilmiş sayılır, geçmişe yazılmaz, yayınlanmaz
  load(cut) {
    this.cut = normalize(cut);
    this.shared = false;
    if (this.isOpen || this.h.standalone) this.fill();
  }
  // kurgunun tek kayıt yolu (düzenleme, geri alma): tarayıcıya yazılır, öteki pencereye bildirilir, görünüm tazelenir. Yazılamazsa (depolama dolu ya da kapalı)
  // "Kaydedildi" denmez; kalıcı bant söyler, ilk başarılı kayıtta kalkar
  sakla(cut) {
    const ok = saveCut(cut), sorunVardi = this.saklanamadi;
    this.cut = cut;
    this.saklanamadi = !ok;
    if (this.h.onChange) this.h.onChange(cut);
    if (this.shared && ok) this.say('Kurgu bu tarayıcıya kaydedildi.');
    this.shared = false;
    this.fill();
    if (ok) this.flashSaved();
    if (ok && sorunVardi) this.setBanner('');
    if (!ok && !sorunVardi) this.setBanner('Kurgu bu tarayıcıda saklanamıyor (depolama dolu ya da kapalı). Sayfayı kapatmadan bağlantısını kopyala.', [['Bağlantıyı kopyala', () => this.share()]], 'warn');
  }
  // görünümü kurgudan tazele: denetimler, şablon, zaman çizelgesi, sekme rozetleri, geri al / yinele
  fill() {
    for (const f of this.syncs) f();
    if (this.satPane) this.satPane.sync();
    this.tpl.value = presetOf(this.cut) || 'custom';
    this.buildStrip();
    const cnt = changedCounts(this.cut);
    for (const [k, b] of Object.entries(this.badges)) {
      const v = cnt[k] || 0;
      b.hidden = !v;
      b.textContent = String(v);
      b.title = `${v} ${translateText('değişiklik')}`;
    }
    this.undoBtn.disabled = !this.hist.canUndo;
    this.redoBtn.disabled = !this.hist.canRedo;
  }
}
mixin(ProducerDesk, DeskControls, DeskTimeline, DeskMenus, DeskMonitor, DeskInspector, DeskTabs, DeskShare);
