// Yapımcı masasının (producerui.js) sağ tık menüleri: klip, monitör, müzik izi. DeskMenus, ProducerDesk sınıfına karıştırılır.
//   role=menu: ok tuşları, alt menü (→ / ←), Enter, Esc; dışarı tıklayınca kapanır.
//   Öge: { label, act, kbd, disabled, checked (onay), radio (tek seçim), sub (alt menü ögeleri) } ya da { head } ya da { sep: true }
import { OPT, DEFAULT_CH, chapterChanged } from './producer.js';
import { applyIcons } from './icons.js';
import { translateText } from './i18n.js';
import { el, ata, button } from './producerdom.js';
import { CAM_LABEL, LEN_LABEL, TRANS_LABEL, POS_LABEL, CUEPOS_LABEL, BUGPOS_LABEL, AR_LABEL, MOOD_LABEL, ORDER } from './producerlabel.js';

const AYRAC = { sep: true };
const PAY = 8;                                                                     // ekran kenarına en az uzaklık (px)
// tek seçimli ögeler: order sırasıyla; cur seçili, seçilen f'ye gider
const secenekler = (labels, order, cur, f) => order.map((v) => ({ label: labels[v], checked: cur === v, radio: true, act: () => f(v) }));
const altMenuluMu = (b) => !!b && !!b.getAttribute('aria-haspopup');
const etkinler = (m) => m.ogeler.filter((b) => !b.disabled);
const ilkEtkin = (m) => m.querySelector('.pd-mi:not(:disabled)');
function rolu(it) {
  if (it.checked == null) return 'menuitem';
  return it.radio ? 'menuitemradio' : 'menuitemcheckbox';
}
function altlariKapaliGoster(m) { for (const b of m.ogeler) if (altMenuluMu(b)) b.setAttribute('aria-expanded', 'false'); }
// ekrana sığdır; açılma köşesi transform-origin olur (menü tıklanan noktadan büyür). flipX: sağa sığmazsa sağ kenarın yeri (alt menü)
function yerlestir(m, x, y, flipX) {
  const r = m.getBoundingClientRect(), sagaSigar = x + r.width <= innerWidth - PAY, altaSigar = y + r.height <= innerHeight - PAY;
  const altMenu = +m.dataset.level > 0;
  if (!sagaSigar) x = (flipX ?? innerWidth - PAY) - r.width;
  if (!altaSigar) y = (altMenu ? innerHeight - PAY : y) - r.height;
  m.style.left = `${Math.max(PAY, x)}px`;
  m.style.top = `${Math.max(PAY, y)}px`;
  m.style.transformOrigin = `${sagaSigar ? 'left' : 'right'} ${altaSigar ? 'top' : 'bottom'}`;
}

export class DeskMenus {
  // back: kapanınca odağın döneceği öge
  menu(x, y, items, back = document.activeElement) {
    this.closeMenus();
    this.menuBack = back;
    this.menuAbort = new AbortController();
    const ilk = ilkEtkin(this.openMenu(items, x, y, 0));
    if (ilk) ilk.focus({ preventScroll: true });
    const { signal } = this.menuAbort, kapat = () => this.closeMenus();
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest || !e.target.closest('.pd-menu')) kapat(); }, { capture: true, signal });
    window.addEventListener('blur', kapat, { signal });
    window.addEventListener('resize', kapat, { signal });
    this.body.addEventListener('scroll', kapat, { signal });
  }
  // level: 0 ana menü, sonrası alt menüler
  openMenu(items, x, y, level, flipX = null) {
    const m = ata(el('div', 'pd-menu'), { role: 'menu' });
    m.dataset.level = level;
    m.ogeler = [];
    for (const it of items) {
      if (it.sep) m.append(ata(el('div', 'pd-msep'), { role: 'separator' }));
      else if (it.head) m.append(el('div', 'pd-mhead', it.head));
      else m.append(this.menuItem(it, m, level));
    }
    m.onkeydown = (e) => this.menuKey(e, m, level);
    this.root.append(m);
    this.menus.push(m);
    yerlestir(m, x, y, flipX);
    return m;
  }
  menuItem(it, m, level) {
    const b = ata(button('pd-mi'), { role: rolu(it) }), isaret = el('span', 'pd-mck');
    b.tabIndex = -1;
    b.disabled = !!it.disabled;
    if (it.checked != null) b.setAttribute('aria-checked', String(!!it.checked));
    if (it.checked && !it.radio) {
      isaret.innerHTML = '<i data-icon="check"></i>';
      applyIcons(isaret);
    }
    b.append(isaret, el('span', 'pd-ml', it.label));
    if (it.kbd) b.append(el('kbd', null, it.kbd));
    if (it.sub) {
      ata(b, { 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
      b.append(el('span', 'pd-marr'));
    }
    const altMenu = () => this.openSub(it, b, m, level);
    b.onclick = () => {
      if (it.sub) {
        const f = ilkEtkin(altMenu());
        if (f) f.focus();
        return;
      }
      this.leaveMenus();
      if (it.act) it.act();
    };
    b.onpointerenter = () => {
      if (b.disabled) return;
      b.focus({ preventScroll: true });
      if (it.sub) {
        altMenu();
        return;
      }
      this.closeMenus(level + 1);
      for (const o of m.ogeler) o.setAttribute('aria-expanded', 'false');
    };
    m.ogeler.push(b);
    return b;
  }
  // b ögesinin alt menüsü (açıksa olduğu gibi)
  openSub(it, b, m, level) {
    if (b.getAttribute('aria-expanded') === 'true') return this.menus.find((z) => z.opener === b);
    this.closeMenus(level + 1);
    altlariKapaliGoster(m);
    const r = b.getBoundingClientRect(), alt = this.openMenu(it.sub, r.right - 2, r.top - 5, level + 1, r.left + 2);
    alt.opener = b;
    b.setAttribute('aria-expanded', 'true');
    return alt;
  }
  menuKey(e, m, level) {
    const en = etkinler(m), a = document.activeElement, j = en.indexOf(a);
    e.stopPropagation();                                                         // masanın Esc / Ctrl+Z / Tab işleyicisine gitmesin
    const is = {
      ArrowDown: () => (en[(j + 1) % en.length] || en[0]).focus(),
      ArrowUp: () => (en[(j - 1 + en.length) % en.length] || en[0]).focus(),
      Home: () => en[0].focus(),
      End: () => en[en.length - 1].focus(),
      ArrowRight: altMenuluMu(a) ? () => a.click() : null,
      ArrowLeft: level > 0 ? () => this.closeSub(m, level) : null,
      Escape: () => (level > 0 ? this.closeSub(m, level) : this.leaveMenus()),
      Tab: () => this.leaveMenus(),
    }[e.key];
    if (!is) return;
    e.preventDefault();
    is();
  }
  closeSub(m, level) {
    this.closeMenus(level);
    m.opener.setAttribute('aria-expanded', 'false');
    m.opener.focus();
  }
  // hepsini kapat, odak menüyü açan ögeye
  leaveMenus() {
    const back = this.menuBack;
    this.closeMenus();
    if (back && back.focus && document.contains(back)) back.focus();
  }
  // from düzeyi ve üstündeki menüleri kapat
  closeMenus(from = 0) {
    const kapanan = (m) => +m.dataset.level >= from;
    for (const m of this.menus) if (kapanan(m)) m.remove();
    this.menus = this.menus.filter((m) => !kapanan(m));
    if (this.menus.length || !this.menuAbort) return;
    this.menuAbort.abort();
    this.menuAbort = null;
  }

  // ---------------------------------------------------------------- menüler
  clipMenu(k, x, y, back) {
    const c = this.cut.ch[k], asc = k === 'asc', nm = this.clipName(k), ayar = (t) => (v) => this.setClipOption(k, t, v);
    const yeri = (v) => this.setClip(k, (z) => { z.pos = v; }, `${nm}: ${translateText(POS_LABEL[v])}`);
    this.menu(x, y, [
      { head: this.chapters.find((q) => q.k === k).name },
      { label: 'Önizle', disabled: asc || !this.h.onPreview, act: () => this.preview(k) },
      { label: 'Buradan oynat', act: () => this.playFrom(k) },
      AYRAC,
      { label: 'Fragmanda', checked: c.on, kbd: 'Del', act: () => this.toggleClip(k) },
      { label: 'Uzunluk', disabled: asc, sub: secenekler(LEN_LABEL, ORDER.len, c.len, ayar('len')) },
      { label: 'Bölüme giriş', sub: secenekler(TRANS_LABEL, OPT.trans, c.trans, ayar('trans')) },
      { label: 'Kamera', disabled: asc || k === 'uydu', sub: secenekler(CAM_LABEL, OPT.cam, c.cam, ayar('cam')) },
      { label: 'Başlığın yeri', disabled: k === 'outro', sub: secenekler(POS_LABEL, OPT.pos, c.pos, yeri) },
      AYRAC,
      { label: 'Ayarları kopyala', kbd: 'Ctrl+C', act: () => this.copyClip(k) },
      { label: 'Ayarları yapıştır', kbd: 'Ctrl+V', disabled: !this.clipBoard, act: () => this.pasteClip(k) },
      { label: 'Bütün kliplere yapıştır', disabled: !this.clipBoard, act: () => this.pasteClip(null) },
      AYRAC,
      { label: 'Bölümü sıfırla', disabled: !chapterChanged(this.cut, k), act: () => this.resetClip(k) },
    ], back);
  }
  resetClip(k) {
    this.update((c) => { c.ch[k] = { ...DEFAULT_CH }; });
    this.say(`${this.clipName(k)} ${translateText('yönetmenin haline döndü.')}`, true);
  }
  // menüden ya da sürükleyerek seçilen genel ayar; msg: bildirim
  setGeneral(key, v, msg) {
    this.update((z) => { z[key] = v; }, key);
    this.say(translateText(msg), true);
  }
  // monitörün menüsü: yazıların yerleri ve ekran oranı
  monitorMenu(x, y, back) {
    const c = this.cut, k = this.sel, genel = (key, labels, order) => secenekler(labels, order, c[key], (v) => this.setGeneral(key, v, labels[v]));
    const buBolum = secenekler(POS_LABEL, OPT.pos, c.ch[k].pos, (v) => this.setClip(k, (z) => { z.pos = v; }, translateText(POS_LABEL[v])));
    this.menu(x, y, [
      { label: 'Bu bölümün başlığı', disabled: k === 'outro', sub: buBolum },
      { label: 'Bütün bölüm başlıkları', sub: genel('cardPos', POS_LABEL, OPT.cardPos) },
      { label: 'Alt yazılar ve anlatıcı', sub: genel('cuePos', CUEPOS_LABEL, ORDER.cuePos) },
      { label: 'Köşe logosu', sub: genel('bugPos', BUGPOS_LABEL, ORDER.bugPos) },
      AYRAC,
      { label: 'Ekran oranı', sub: genel('aspect', AR_LABEL, ORDER.aspect) },
    ], back);
  }
  // müzik izinin menüsü
  audioMenu(x, y, back) {
    const c = this.cut, anahtar = (key, label) => ({ label, checked: c[key], act: () => this.setGeneral(key, !c[key], label) });
    this.menu(x, y, [
      { head: 'Ses' },
      ...secenekler(MOOD_LABEL, ORDER.mood, c.mood, (v) => this.setGeneral('mood', v, MOOD_LABEL[v])),
      AYRAC,
      anahtar('voice', 'Görev kontrol anonsları'),
      anahtar('narrate', 'Anlatıcı notlarını seslendir'),
    ], back);
  }
}
