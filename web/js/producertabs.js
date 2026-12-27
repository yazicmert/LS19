// Yapımcı masasının (producerui.js) genel ayar sekmeleri: İsimler, Yazılar, Görüntü ve ses, Efektler. DeskTabs, ProducerDesk sınıfına karıştırılır.
import { OPT, MAX, RANGE, ACCENTS, INKS, FONTS, DEFAULT_CUT, loadFonts } from './producer.js';
import { translateText } from './i18n.js';
import { el, ata, button } from './producerdom.js';
import * as L from './producerlabel.js';
import { FX_MIME } from './producertl.js';

const { ORDER, nf } = L;
const kat = (basamak) => (v) => `×${nf(v, basamak)}`;

export class DeskTabs {
  // ---------------------------------------------------------------- kurgunun genel ayarlarına bağlı denetimler (key: kurgudaki alan)
  oku(key) { return () => this.cut[key]; }
  yaz(key) {
    return (v) => {
      this.update((c) => { c[key] = v; }, key);
      if (key === 'hFont' || key === 'tFont') loadFonts([v]).then(() => this.fill());
    };
  }
  genelYazi(key, label, ornek, hint) { return this.field(label, MAX[key], ornek, this.oku(key), this.yaz(key), { hint: translateText(hint) }); }
  genelSurgu(key, label, basamak, ends) { return this.slider(label, RANGE[key], this.oku(key), this.yaz(key), kat(basamak), { ends, def: DEFAULT_CUT[key] }); }
  genelOnay(key, label, tip) { return this.check(label, this.oku(key), this.yaz(key), tip); }
  // ad: ekran okuyucuya söylenen ad (görünenden farklıysa)
  genelSecim(key, label, order, labels, { ad = label, hint = '', tips } = {}) {
    return this.labeled(label, this.seg(ad, order, labels, this.oku(key), this.yaz(key), tips), hint && translateText(hint));
  }
  genelRenk(key, label, colors, labels, hint = '') {
    return this.labeled(label, this.swatches(label, OPT[key], colors, labels, this.oku(key), this.yaz(key)), hint && translateText(hint));
  }
  // denetimleri grup içinde sekmeye ekle; kurgu değişince tazelenirler
  grupEkle(pane, title, hint, denetimler) {
    pane.append(this.group(title, hint, ...denetimler));
    this.syncs.push(...denetimler.map((d) => d.sync));
  }

  // ---------------------------------------------------------------- İsimler
  buildCredits() {
    const pane = this.panes.credits, grid = el('div', 'pd-grid');
    const alanlar = [
      this.genelYazi('title', 'Fragman adı', 'LS19', 'Başlık kartında ve sol üstteki logoda görünür.'),
      this.genelYazi('over', 'Üst yazı', translateText('Ay görevi'), 'Fragman adının üstündeki kısa satır, ör. “Okul projesi”.'),
      this.genelYazi('producer', 'Yapımcı', translateText('Adın ya da ekibinin adı'), 'Başlıkta “… sunar”, kapanışta jenerikte görünür.'),
    ];
    grid.append(...alanlar);
    grid.sync = () => alanlar.forEach((f) => f.sync());
    this.grupEkle(pane, 'Fragmanın isimleri', 'Hepsi isteğe bağlı; boş bırakırsan LS19 adı kullanılır.', [grid]);
    pane.append(this.baslikOnizlemesi());
  }
  baslikOnizlemesi() {
    const pv = ata(el('figure', 'pd-preview'), { 'aria-label': 'Başlık kartı önizlemesi' });
    const over = el('span', 'pdp-over'), title = el('b', 'pdp-title'), sub = el('span', 'pdp-sub');
    over.translate = title.translate = sub.translate = false;
    pv.append(over, title, el('i', 'pdp-rule'), sub, el('figcaption', null, 'Başlık kartı önizlemesi (yazı tipi ve renkler Yazılar sekmesinde)'));
    this.syncs.push(() => {
      const c = this.cut;
      over.textContent = c.producer ? `${c.producer} ${translateText('sunar')}` : c.over || translateText('Ay görevi');
      title.textContent = c.title || 'LS19';
      sub.textContent = c.producer && c.over ? c.over : translateText('Kalkış tarihi · roket · rampa');
      this.typeVars(pv);
    });
    return pv;
  }

  // ---------------------------------------------------------------- Yazılar (sonuç Program monitöründe, seçili klibin başlık kartında canlı görünür)
  buildType() {
    const pane = this.panes.type, yaziRenkleri = Object.fromEntries(OPT.ink.map((k) => [k, INKS[k][0]]));
    this.grupEkle(pane, 'Yazı tipi ve görünüş', '', [
      this.yaziTipi('hFont', 'Başlık yazı tipi'),
      this.yaziTipi('tFont', 'Metin yazı tipi', 'Alt yazılar, bilgi şeridi ve anlatıcı notları.'),
      this.genelSurgu('hSize', 'Başlık boyutu', 2, ['küçük', 'büyük']),
      this.genelSurgu('tSize', 'Metin boyutu', 2, ['küçük', 'büyük']),
      this.genelSecim('hWeight', 'Başlık kalınlığı', ORDER.hWeight, L.WEIGHT_LABEL),
      this.genelSecim('track', 'Harf aralığı', ORDER.track, L.TRACK_LABEL),
      this.genelRenk('ink', 'Yazı rengi', yaziRenkleri, L.INK_LABEL),
      this.genelSecim('shade', 'Yazı arkası gölge', ORDER.shade, L.SHADE_LABEL, { hint: 'Parlak Ay ya da Dünya önünde yazıyı okunur tutar.' }),
      this.genelOnay('upper', 'Başlıklar büyük harf'),
    ]);
    const kartYeri = this.spotPicker('Bölüm başlıklarının yeri', this.oku('cardPos'), this.yaz('cardPos'));
    this.grupEkle(pane, 'Yazıların yeri', '', [
      this.labeled('Bölüm başlıklarının yeri', kartYeri, translateText('Ekranda bir noktaya dokun. Bölüm bazında da değiştirilebilir.')),
      this.genelSecim('titlePos', 'Fragman adının yeri', ORDER.titlePos, L.TITLEPOS_LABEL),
      this.genelSecim('closePos', 'Kapanış yazısının yeri', ORDER.closePos, L.CLOSEPOS_LABEL),
      this.genelSecim('cuePos', 'Alt yazılar ve anlatıcı', ORDER.cuePos, L.CUEPOS_LABEL, { ad: 'Alt yazı konumu' }),
      this.genelSecim('bugPos', 'Köşe logosu', ORDER.bugPos, L.BUGPOS_LABEL),
      this.genelSurgu('hold', 'Başlıkların ekranda kalma süresi', 1, ['kısa', 'uzun']),
      this.genelOnay('chNum', 'Bölüm numarası (01 / 09)'),
    ]);
  }
  yaziTipi(key, label, hint = '') {
    const s = this.select(label, OPT[key], L.FONT_LABEL, this.oku(key), this.yaz(key), { cls: 'pd-font', hint: hint && translateText(hint) });
    for (const o of s.sel.options) o.style.fontFamily = FONTS[o.value].css;
    return s;
  }

  // ---------------------------------------------------------------- Görüntü ve ses
  buildLook() {
    const pane = this.panes.look, tempo = this.genelSurgu('tempo', 'Fragman hızı', 2, ['daha kısa', 'daha uzun']);
    tempo.classList.add('pd-tempo');
    this.grupEkle(pane, 'Görüntü', translateText('Renk ve film efekti güçlü ekran kartında görünür; zayıf cihazda kendiliğinden kapanabilir.'), [
      tempo,
      this.genelSecim('aspect', 'Ekran oranı', ORDER.aspect, L.AR_LABEL, { tips: { 239: 'Üstte ve altta siyah bantlı sinema görünümü', full: 'Bant yok, bütün ekran' } }),
      this.genelSecim('film', 'Film efekti', ORDER.film, L.FILM_LABEL, { tips: { off: 'Vinyet, tane ve renk sapması kapalı', strong: 'Belirgin vinyet ve film tanesi' } }),
      this.genelSecim('grade', 'Renk düzeni', ORDER.grade, L.GRADE_LABEL, { tips: { teal: 'Gişe filmi görünümü: gölgeler mavi, parlak alanlar turuncu', bw: 'Renksiz, kontrast yüksek', sepia: 'Eski film tonu' } }),
      this.genelRenk('accent', 'Vurgu rengi', ACCENTS, L.ACC_LABEL, 'Çizgiler, numaralar ve işaretler.'),
    ]);
    this.grupEkle(pane, 'Ekrandaki bilgiler', '', [
      this.genelOnay('strip', 'Bilgi şeridi', 'Altta görev süresi, aşama, irtifa ve hız'),
      this.genelOnay('timeline', 'Zaman çizelgesi', 'En altta bölüm noktaları'),
      this.genelOnay('cues', 'Olay alt yazıları', 'Gerçek olaylar: ayrılmalar, irtifa çağrıları, sinyal kaybı…'),
      this.genelOnay('tags', 'Cisim etiketleri', 'Geniş çekimlerde Dünya, Ay ve araç adları'),
    ]);
    this.grupEkle(pane, 'Ses', '', [
      this.genelSecim('mood', 'Müzik', ORDER.mood, L.MOOD_LABEL),
      this.genelOnay('voice', 'Görev kontrol anonsları', 'Geri sayım ve görev kontrolünün sözleri'),
      this.genelOnay('narrate', 'Anlatıcı notlarını seslendir', 'Bölümlere yazdığın notlar sesli okunur'),
      this.genelOnay('sfx', 'Motor ve efekt sesleri', 'Motor uğultusu, ayrılma, temas ışığı, tıklar'),
    ]);
  }

  // ---------------------------------------------------------------- Efektler: geçişler, kamera açıları ve uzunluk; zaman çizelgesindeki klibe sürüklenir ya da tıklayınca seçili klibe uygulanır
  buildFx() {
    this.panes.fx.append(
      el('p', 'pd-note', 'Bir efekti zaman çizelgesindeki klibin üstüne sürükle. Tıklarsan seçili klibe uygulanır.'),
      this.fxGroup('Bölüme giriş', 'trans', OPT.trans, L.TRANS_LABEL, L.TRANS_TIP),
      this.fxGroup('Kamera', 'cam', OPT.cam.filter((v) => v !== 'custom'), L.CAM_LABEL, L.CAM_TIP),
      this.fxGroup('Uzunluk', 'len', ORDER.len, L.LEN_LABEL),
      el('p', 'pd-note', 'Kısayollar: Del klibi çıkarır ya da ekler · Ctrl+C / Ctrl+V klip ayarlarını kopyalar · + / − uzunluk · çift tık önizler · sağ tık menü.'));
  }
  fxGroup(title, t, order, labels, tips = {}) {
    const g = el('fieldset', 'pd-group pd-fxg');
    g.append(el('legend', null, title), ...order.map((v) => this.fxButton(t, v, labels[v], tips[v])));
    return g;
  }
  fxButton(t, v, ad, tip) {
    const b = button('pd-fx', null, () => this.applyFx(this.sel, { t, v }));
    b.draggable = true;
    b.dataset.t = t;
    b.dataset.v = v;
    b.append(el('i', `pd-fxi pd-fxi-${t}`), el('span', null, ad));
    if (tip) b.title = translateText(tip);
    b.ondragstart = (e) => {
      e.dataTransfer.setData(FX_MIME, JSON.stringify({ t, v }));
      e.dataTransfer.effectAllowed = 'copy';
      this.strip.classList.add('dropping');
    };
    b.ondragend = () => this.strip.classList.remove('dropping');
    return b;
  }
}
