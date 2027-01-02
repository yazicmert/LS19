// Fırlatmalar sekmesi: Geçmiş görünümü (launchpanel.js'ten ayrıldı; LaunchPanel'e karıştırılır): arama ve süzgeçler, liste, veritabanı kaydının ayrıntısı.
import { catalogObjects } from './launchdata.js';
import { ilkYorunge, aracDahil, cosparMi, canliUyar, yeniler, veriBoslugu, row, size, filterIdx, countryName, countryOf } from './launchdb.js';
import { GROUPS, groupOf, groupName } from './payloads.js';
import { fmt } from './format.js';
import { mk } from './uiutil.js';
import { applyIcons } from './icons.js';
import { t } from './i18n.js';
import { noTr, dateLong, hmUtc, yearUtc, orbitText, dots, button, outcomeChip, ddl, dd, launchRow } from './launchrow.js';

export const PAGE = 40;                                   // listede bir seferde gösterilen fırlatma
export const NOF = () => ({ q: '', yil: null, ulke: null, sonuc: null, amac: null, roket: null, yer: null });          // boş süzgeç

// açılır seçim kutusu; opts: [[değer, yazı]]
export function selectBox(label, opts, val, on) {
  const s = mk('select'); s.setAttribute('aria-label', label);
  for (const [v, txt] of opts) { const o = mk('option', null, txt); o.value = v; if (String(val ?? '') === v) o.selected = true; s.appendChild(o); }
  s.addEventListener('change', () => on(s.value));
  return s;
}
const yearOptions = (db) => {
  const y1 = yearUtc(db.c.t[size(db) - 1] * 1000), out = [['', 'Her yıl']];
  for (let y = y1; y >= 1957; y--) out.push([String(y), String(y)]);
  return out;
};
// en çok fırlatan ülke önce
function countryOptions(db) {
  const say = new Map();
  for (let i = 0; i < size(db); i++) { const c = countryOf(db, i); say.set(c, (say.get(c) || 0) + 1); }
  return [['', 'Her ülke'], ...[...say.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => [c, t(countryName(c))])];
}
function timeText({ t: ms, zamanK }) {
  if (zamanK === 2) return `${dateLong(ms)} · ${t('saati bilinmiyor')}`;
  return `${dateLong(ms)} ${zamanK === 1 ? '≈ ' : ''}${hmUtc(ms)}`;
}
function massRow(dl, { kg, roket }) {
  if (!kg) return;
  const txt = kg >= 1000 ? `${fmt(kg / 1000, 1)} t` : `${fmt(kg, 0)} kg`;
  if (aracDahil(roket)) dd(dl, 'Toplam kütle', `${txt} (${t('araç dahil')})`, true); else dd(dl, 'Yük kütlesi', txt);
}
// GCAT'in perije/apojesi yörüngeye giriş anına aittir: derin uzay görevinde park yörüngesi, öbürlerinde yükün ilk yörüngesi (bugünkü yükte)
function orbitRows(dl, r) {
  const ilk = ilkYorunge(r), ulasamadi = !ilk && r.sonuc === 'F' && r.perije != null && r.perije < 80;
  dd(dl, 'Yörünge', dots(orbitText(r.yorunge), ulasamadi && t('yörüngeye ulaşamadı')));
  if (ilk) dd(dl, r.yorunge === 'DSO' ? 'Park yörüngesi' : 'İlk yörünge', dots(`${fmt(ilk.perije, 0)} × ${fmt(ilk.apoje, 0)} km`, ilk.egim != null && `${fmt(ilk.egim, 1)}°`));
}
function dbTable(r) {
  const dl = ddl();
  dd(dl, 'Zaman', timeText(r), true);
  dd(dl, 'Roket', dots(r.roket, r.surum), true);
  dd(dl, 'Uçuş', r.ucus, true);
  if (!r.nYuk) dd(dl, 'Yük', r.yuk || null, true);
  dd(dl, 'Kuruluş', `${r.kurulus} · ${t(countryName(r.ulke))}`);
  dd(dl, 'Fırlatma yeri', dots(r.yer, r.rampa), true);
  orbitRows(dl, r); massRow(dl, r);
  if (r.oran !== null) dd(dl, 'Başarı oranı', `${r.oran}/100`);
  dd(dl, cosparMi(r.tag) ? 'COSPAR' : 'GCAT kodu', r.tag);
  return dl;
}

export class LaunchHistory {
  renderHistory() {
    this.list = mk('div', 'lp-hist');
    this.body.replaceChildren(this.searchBox(), ...(this.db ? [this.filters(this.db)] : []), this.list);
    this.renderHistoryList();
  }
  // veritabanı indi: süzgeçler eklenir; arama kutusu yerinde kalır, yazan kişinin odağı ve yazdığı kaybolmaz
  historyLoaded() {
    if (this.db) this.body.insertBefore(this.filters(this.db), this.list);
    this.renderHistoryList(); applyIcons(this.body);
  }
  // süzgeç değişti: liste baştan (setFilter boş çağrıda yalnız listeyi başa alır)
  setFilter(f) { Object.assign(this.f, f); this.shown = PAGE; this.open = null; this.renderHistoryList(); }
  searchBox() {
    const box = mk('div', 'tk-search lp-search'), inp = mk('input'); let tmr = null;
    box.innerHTML = '<i data-icon="search"></i>';
    Object.assign(inp, { type: 'search', placeholder: 'Ara: roket, görev, uydu, COSPAR, yer', value: this.f.q, autocomplete: 'off', spellcheck: false });
    inp.setAttribute('aria-label', 'Fırlatma ara');
    inp.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => this.setFilter({ q: inp.value }), 140); });
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { inp.value = ''; this.f.q = ''; this.renderHistoryList(); } });
    box.appendChild(inp);
    return box;
  }
  filters(db) {
    const box = mk('div', 'lp-filters'), { f } = this;
    box.append(selectBox('Yıl', yearOptions(db), f.yil, (v) => this.setFilter({ yil: v ? +v : null })),
      selectBox('Ülke', countryOptions(db), f.ulke, (v) => this.setFilter({ ulke: v || null })),
      selectBox('Sonuç', [['', 'Her sonuç'], ['S', 'Başarılı'], ['F', 'Başarısız']], f.sonuc, (v) => this.setFilter({ sonuc: v || null })),
      selectBox('Amaç', [['', 'Her amaç'], ...GROUPS.map(([g, ad]) => [g, t(ad)])], f.amac, (v) => this.setFilter({ amac: v || null })));
    return box;
  }
  // veritabanı gelmediyse yazılacak satır
  dbWait() { return mk('p', 'tk-empty', this.dbErr ? `Fırlatma veritabanı alınamadı (${this.dbErr})` : 'Fırlatma veritabanı yükleniyor…'); }
  renderHistoryList() {
    const db = this.db, box = this.list; if (!box) return;
    if (!db) { box.replaceChildren(this.dbWait()); this.setSrc(null, true); return; }
    // veritabanından yeni son günler (canlı LL2), aynı süzgeçle
    const idx = filterIdx(db, this.f), now = Date.now(), cat = this.launches.cat, fresh = (cat ? yeniler(db, cat.gecmis) : []).filter((l) => canliUyar(l, this.f));
    const n = idx.length + fresh.length, ul = mk('ul', 'tk-passes lp-list'), kids = [this.countRow(n), ul];
    for (const l of fresh) ul.appendChild(this.liveItem(l, true, now));
    const bos = cat && this.gapText(veriBoslugu(db, cat.gecmis));
    if (bos) ul.appendChild(mk('li', 'tk-empty', bos));
    for (const i of idx.slice(0, Math.max(0, this.shown - fresh.length))) ul.appendChild(this.dbItem(db, i));
    if (!n) ul.appendChild(mk('li', 'tk-empty', 'Bu süzgeçle fırlatma yok.'));
    if (n > this.shown) kids.push(button('xs lp-more', `Daha fazla göster (${fmt(n - this.shown, 0)})`, () => { this.shown += PAGE * 2; this.renderHistoryList(); }));
    box.replaceChildren(...kids); applyIcons(box);
    this.setSrc(cat, true);
  }
  // yıl dışında süzgeç var mı
  narrowed() { const { yil: _yil, ...f } = this.f; return Object.values(f).some(Boolean); }
  countRow(n) {
    const head = mk('div', 'lp-count'), tamAd = dots(this.f.roket, this.f.yer);                       // İstatistik'ten gelen tam ad (arama kutusunda değil)
    head.append(mk('span', null, `${fmt(n, 0)} fırlatma`));
    if (tamAd) head.appendChild(noTr(mk('b', 'lp-exact', tamAd)));
    if (this.f.yil !== null || this.narrowed()) head.appendChild(button('xs lp-clear', 'Süzgeci temizle', () => { this.f = NOF(); this.shown = PAGE; this.open = null; this.renderHistory(); applyIcons(this.body); }));
    return head;
  }
  // veritabanı eskidikçe canlı listenin son 20 fırlatmasıyla arasında boşluk kalır: liste eksiksiz sanılmasın
  gapText(bos) {
    if (!bos || this.narrowed() || (this.f.yil !== null && ![bos.from, bos.to].some((x) => yearUtc(x) === this.f.yil))) return null;
    return `${dateLong(bos.from)} – ${dateLong(bos.to)} arasındaki fırlatmalar bu listede yok: veritabanı henüz yenilenmedi.`;
  }
  dbItem(db, i) {
    const r = row(db, i), key = 'd:' + r.tag, g = groupOf(r.amac);
    // amaç (ana yük) tarihten hemen sonra: dar panelde kırpılan yer ve ülke olsun
    const meta = [mk('span', 'lp-date', dateLong(r.t)), ...(g ? [mk('span', 'lp-pur', t(groupName(g, true)))] : []), noTr(mk('span', null, r.yer)), mk('span', null, t(countryName(r.ulke)))];
    return launchRow({ on: this.open === key, ad: [r.roket, r.gorev], meta, sol: mk('span', 'lp-yr', String(yearUtc(r.t))), sag: outcomeChip(db, i), toggle: () => this.toggle(key), ayrinti: () => this.dbDetail(r) });
  }
  dbDetail(r) {
    const box = mk('div', 'tk-pdet lp-det');
    // yükler (veri yoksa — çok yeni fırlatma — etkin uydu kataloğundaki nesneler)
    box.append(dbTable(r), this.pv.section(r.tag, yearUtc(r.t), /^\d{4}-\d{3}$/.test(r.tag) ? () => this.catalogRow(r.tag) : null, r.t));
    return box;
  }
  // COSPAR -> etkin uydu kataloğundaki nesneler ve İzle
  catalogRow(cospar) {
    const omm = this.sats && (this.sats.byId || this.sats.omm), el = mk('div', 'lc-cat'), objs = catalogObjects(cospar, omm);
    if (!omm || !objs.length) { el.append(mk('span', 'k', omm ? 'Bu fırlatmadan etkin uydu kataloğunda nesne yok' : 'Uydu verisi bekleniyor…')); return el; }
    const [ilk] = objs, b = button('xs', 'İzle', () => this.follow(ilk.id));
    b.title = `${ilk.ad} (#${ilk.id}): kamerayı uyduya kilitle`;
    el.append(mk('span', 'k', `Katalogda ${fmt(objs.length, 0)} nesne`), b);
    el.title = objs.slice(0, 12).map((o) => `${o.parca} ${o.ad}`).join('\n') + (objs.length > 12 ? '\n…' : '');
    return el;
  }
}
