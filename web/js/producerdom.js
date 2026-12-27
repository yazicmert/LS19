// Yapımcı masasının (producerui.js) DOM yardımcıları ve ayar denetimleri: düğme grubu, yazı alanı, sürgü, seçim, onay, renk örneği, konum seçici.
// Her denetim get/set ile kurguya bağlanır ve sync() ile kurgudan tazelenir. Kullanıcı metni yalnız textContent/value ile yazılır (innerHTML'e girmez).
// DeskControls, ProducerDesk sınıfına karıştırılır.
import { applyIcons } from './icons.js';
import { translateText } from './i18n.js';
import { SPOT, POS_LABEL } from './producerlabel.js';

const SVGNS = 'http://www.w3.org/2000/svg';
let uid = 0;
export const nextId = (p) => `${p}${++uid}`;
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
export function svg(tag, attrs = {}) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
// öznitelikler, ör. { role: 'status', 'aria-live': 'polite' }
export function ata(e, oz) {
  for (const [k, v] of Object.entries(oz)) e.setAttribute(k, v);
  return e;
}
export function button(cls, text, onclick = null) {
  const b = el('button', cls, text);
  b.type = 'button';
  if (onclick) b.onclick = onclick;
  return b;
}
// yalnız simge taşıyan düğme (ad: aria-label ve ipucu); html sabit simge işaretlemesidir
export function iconBtn(cls, html, label, onclick = null) {
  const b = button(cls, null, onclick);
  b.innerHTML = html;
  b.setAttribute('aria-label', label);
  b.title = label;
  applyIcons(b);
  return b;
}
export function option(v, text, title = null) {
  const o = el('option', null, text);
  o.value = v;
  if (title != null) o.title = title;
  return o;
}
export const labelFor = (id, text) => { const l = el('label', null, text); l.htmlFor = id; return l; };
// denetimin altındaki açıklama: ekran okuyucuya bağlı, ipucunda da
function aciklama(w, girdi, hint) {
  if (!hint) return;
  const h = el('small', 'pd-hint', hint);
  h.id = girdi.id + 'h';
  girdi.setAttribute('aria-describedby', h.id);
  girdi.title = translateText(hint);
  w.append(h);
}
// tek seçimli düğme grubu (radiogroup): ok tuşlarıyla gezilir. yap(v): v değerinin düğmesi
const YON = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
function radioGroup(cls, label, order, get, set, yap) {
  const g = ata(el('div', cls), { role: 'radiogroup', 'aria-label': label });
  const btns = order.map((v, i) => {
    const b = yap(v);
    b.setAttribute('role', 'radio');
    b.dataset.v = v;
    b.onclick = () => set(v);
    b.onkeydown = (e) => {
      const d = YON[e.key];
      if (!d) return;
      e.preventDefault();
      const n = (i + d + order.length) % order.length;
      set(order[n]);
      btns[n].focus();
    };
    return b;
  });
  g.append(...btns);
  g.sync = () => {
    const cur = get();
    for (const b of btns) {
      const on = b.dataset.v === cur;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle('on', on);
    }
  };
  return g;
}

export class DeskControls {
  // tek seçimli düğmeler: labels: değer → ad, tips: değer → ipucu
  seg(label, order, labels, get, set, tips = {}) {
    return radioGroup('pd-seg', label, order, get, set, (v) => {
      const b = button(null, labels[v]);
      if (tips[v]) b.title = tips[v];
      return b;
    });
  }
  // renk örnekleri
  swatches(label, order, colors, labels, get, set) {
    const g = this.seg(label, order, labels, get, set);
    g.classList.add('pd-swatches');
    for (const b of g.children) {
      const v = b.dataset.v;
      b.style.setProperty('--sw', colors[v]);
      b.setAttribute('aria-label', translateText(labels[v]));
      b.title = labels[v];
      b.textContent = '';
    }
    return g;
  }
  // kart konumu seçicisi: küçük ekran üzerinde tıklanan noktalar
  spotPicker(label, get, set) {
    return radioGroup('pd-spots', label, ['tl', 'tr', 'c', 'bl', 'bc', 'br'], get, set, (v) => {
      const b = button();
      b.style.left = SPOT[v][0] + '%';
      b.style.top = SPOT[v][1] + '%';
      b.setAttribute('aria-label', translateText(POS_LABEL[v]));
      b.title = POS_LABEL[v];
      return b;
    });
  }
  // adı üstünde denetim
  labeled(t, n, hint = '') {
    const w = el('div', 'pd-field');
    w.append(el('span', 'pd-k', t), n);
    if (hint) w.append(el('small', 'pd-hint', hint));
    w.sync = () => n.sync();
    return w;
  }
  // yazı alanı: harf sayacıyla; multiline: iki satır
  field(label, max, placeholder, get, set, { multiline = false, hint = '' } = {}) {
    const w = el('div', 'pd-field'), i = el(multiline ? 'textarea' : 'input'), n = ata(el('small', 'pd-count'), { 'aria-hidden': 'true' });
    const say = () => { n.textContent = `${[...i.value].length}/${max}`; };
    Object.assign(i, { id: nextId('pdf'), maxLength: max, placeholder: placeholder || '', spellcheck: true, autocomplete: 'off' });
    if (multiline) i.rows = 2;
    else i.type = 'text';
    i.oninput = () => {
      this.duzenle(() => set(i.value));
      say();
    };
    i.onblur = () => {                                                              // süzülmüş biçim (boşluklar) ayrılınca görünür; yazma adımı biter
      if (i.value !== get()) i.value = get();
      this.hist.seal();
    };
    w.append(labelFor(i.id, label), i, n);
    aciklama(w, i, hint);
    w.sync = () => {
      if (document.activeElement !== i) i.value = get();
      say();
    };
    return w;
  }
  // sürgü: range = [alt, üst, adım]; fmt: değer → gösterilen metin; def: varsayılan (değişmişse ↺ düğmesi döndürür); map/unmap: sürgü ölçeği (logaritmik uzaklık); ends: uç etiketleri
  slider(label, range, get, set, fmt, { map = null, unmap = Number, ends = null, def = null } = {}) {
    const w = el('div', 'pd-field pd-slider'), top = el('div', 'pd-sltop'), r = el('input'), out = el('output', 'pd-out');
    const [min, max, step] = (map ? [0, 1000, 1] : range).map(String), varsayilan = () => { if (def != null) set(def); };
    const rs = iconBtn('pd-mini', '<i data-icon="restart"></i>', `${translateText(label)}: ${translateText('varsayılana dön')}`, varsayilan);
    Object.assign(r, { type: 'range', id: nextId('pds'), min, max, step });
    out.htmlFor = r.id;
    rs.hidden = true;
    // sürüklenirken topuz kullanıcının elindedir; bırakılınca, geri almada ve varsayılana dönüşte modele uyar (odak sürgüde kalsa da)
    let surukleniyor = false;
    r.oninput = () => {
      surukleniyor = true;
      this.duzenle(() => set(unmap(r.value)));
    };
    // sürgü bırakıldı: sürükleme tek geri alma adımı. Değer başladığı yere döndüyse tarayıcı 'change' göndermez: parmağın kalkması ve odağın gitmesi de bırakmadır
    const birak = () => {
      if (!surukleniyor) return;
      surukleniyor = false;
      this.hist.seal();
      w.sync();
    };
    r.onchange = r.onpointerup = r.onpointercancel = r.onblur = birak;
    r.ondblclick = varsayilan;
    top.append(labelFor(r.id, label), out, rs);
    w.append(top, r);
    if (ends) {
      const e = ata(el('div', 'pd-ends'), { 'aria-hidden': 'true' });
      e.append(...ends.map((t) => el('span', null, t)));
      w.append(e);
    }
    w.sync = () => {
      const v = get();
      if (!surukleniyor) r.value = String(map ? map(v) : v);
      out.textContent = fmt(v);
      r.setAttribute('aria-valuetext', out.textContent);
      rs.hidden = def == null || v === def;
    };
    return w;
  }
  select(label, order, labels, get, set, { cls = '', hint = '' } = {}) {
    const w = el('div', ('pd-field ' + cls).trim()), s = el('select');
    s.id = nextId('pdl');
    s.append(...order.map((v) => option(v, labels[v])));
    s.onchange = () => set(s.value);
    w.append(labelFor(s.id, label), s);
    aciklama(w, s, hint);
    w.sel = s;
    w.sync = () => { s.value = get(); };
    return w;
  }
  check(label, get, set, tip = '') {
    const l = el('label', 'pd-check'), i = el('input'), t = el('span', 'pd-checkt');
    i.type = 'checkbox';
    i.onchange = () => set(i.checked);
    t.append(el('span', null, label));
    if (tip) t.append(el('small', 'pd-hint', tip));
    l.append(i, t);
    l.sync = () => { i.checked = get(); };
    return l;
  }
  group(title, hint, ...nodes) {
    const g = el('fieldset', 'pd-group');
    g.append(el('legend', null, title));
    if (hint) g.append(el('p', 'pd-ghint', hint));
    g.append(...nodes);
    return g;
  }
}
