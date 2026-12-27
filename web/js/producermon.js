// Yapımcı masasının (producerui.js) Program monitörü: seçili klibin başlık kartı, seçilen yazı tipi, renk, yer ve ekran oranıyla (ayarlar burada canlı görünür);
// yazılar ekranda tutulup taşınır. DeskMonitor, ProducerDesk sınıfına karıştırılır.
import { ACCENTS, INKS, FONTS, WEIGHTS, TRACKS } from './producer.js';
import { translateText } from './i18n.js';
import { el, ata, iconBtn } from './producerdom.js';
import { SPOT, BUG_SPOT, CUE_SPOT, POS_LABEL, CUEPOS_LABEL, BUGPOS_LABEL, mmss } from './producerlabel.js';

const iki = (n) => String(n).padStart(2, '0');
// (l, t) yüzde noktasına en yakın bırakma noktası (dikey uzaklık ekran oranına göre daha az sayılır)
function enYakin(spots, l, t) {
  let ad = null, enAz = Infinity;
  for (const [k, [sl, st]] of Object.entries(spots)) {
    const d = Math.hypot(sl - l, (st - t) * 0.56);
    if (d < enAz) { enAz = d; ad = k; }
  }
  return ad;
}
// bırakma noktalarının ekrandaki işaretleri
function noktalar(spots) {
  const m = el('div', 'pf-drops');
  for (const [k, [l, t]] of Object.entries(spots)) {
    const d = el('i');
    d.dataset.k = k;
    d.style.left = `${l}%`;
    d.style.top = `${t}%`;
    m.append(d);
  }
  return m;
}

export class DeskMonitor {
  buildMonitor() {
    const mon = ata(el('section', 'pd-mon'), { 'aria-label': 'Program monitörü' }), top = el('div', 'pd-montop');
    this.monName = el('b', 'pd-ptitle');
    this.monTc = el('span', 'pd-tc');
    top.append(this.monName, this.monTc);
    mon.append(top, this.sahneMaketi(), this.tasimaDugmeleri());
    this.syncs.push(() => this.syncMon());
    return mon;
  }
  // sinematik bindirmelerin küçük kopyası; doğrudan düzenleme: sağ tık menüsü, yazıları tutup bırakma
  sahneMaketi() {
    const fr = ata(el('figure', 'pd-frame'), { 'aria-label': 'Sahne maketi' }), scr = el('div', 'pf-screen'), strip = el('div', 'pf-strip'), bugT = el('span', 'pf-bugt');
    const M = this.maket = {
      scr, bug: el('div', 'pf-bug'), bugTitle: el('b'), bugOver: el('span'), cue: el('div', 'pf-cue'),
      card: el('div', 'pf-card'), idx: el('span', 'pf-idx'), title: el('b', 'pf-h'), sub: el('span', 'pf-sub'),
    };
    scr.translate = false;
    bugT.append(M.bugTitle, M.bugOver);
    M.bug.append(el('i'), bugT);
    M.card.append(M.idx, M.title, el('i', 'pf-rule'), M.sub);
    strip.append(...['T+0g 02:41:08', 'TLI', '312 km', '10,84 km/s'].map((t) => el('span', null, t)));
    scr.append(el('i', 'pf-scrim'), el('i', 'pf-bar top'), el('i', 'pf-bar bottom'), M.bug, M.card, M.cue, strip, el('div', 'pf-off', 'Fragmanda yok: süresi hızla geçilir'));
    fr.append(scr);
    this.bindMaket(M);
    return fr;
  }
  bindMaket({ scr, card, bug, cue }) {
    const tasi = (node, spots, ad, key, labels) => (e) => this.monDrag(e, node, scr, spots, (v) => this.setGeneral(key, v, `${translateText(ad)}: ${translateText(labels[v])}`));
    scr.oncontextmenu = (e) => {
      e.preventDefault();
      this.monitorMenu(e.clientX, e.clientY, scr);
    };
    card.title = bug.title = cue.title = translateText('Sürükle: yerini değiştir');
    card.onpointerdown = (e) => {
      if (this.sel === 'outro') {
        this.say('Kapanış yazısının yeri Yazılar sekmesinde.');
        return;
      }
      this.monDrag(e, card, scr, SPOT, (v) => this.setClip(this.sel, (z) => { z.pos = v; }, `${this.clipName(this.sel)}: ${translateText(POS_LABEL[v])}`));
    };
    bug.onpointerdown = tasi(bug, BUG_SPOT, 'Köşe logosu', 'bugPos', BUGPOS_LABEL);
    cue.onpointerdown = tasi(cue, CUE_SPOT, 'Alt yazılar ve anlatıcı', 'cuePos', CUEPOS_LABEL);
  }
  // sürükle-bırak: bırakınca en yakın yere oturur (apply), Esc vazgeçer
  monDrag(e, node, scr, spots, apply) {
    if (e.button !== 0) return;
    e.preventDefault();
    const r = scr.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, marks = noktalar(spots);
    let best = null;
    scr.append(marks);
    node.classList.add('dragging');
    this.surukle(e, node, (ev) => {
      node.style.translate = `${ev.clientX - x0}px ${ev.clientY - y0}px`;
      best = enYakin(spots, (ev.clientX - r.left) / r.width * 100, (ev.clientY - r.top) / r.height * 100);
      for (const d of marks.children) d.classList.toggle('on', d.dataset.k === best);
    }, (ok) => {
      node.style.translate = '';
      node.classList.remove('dragging');
      marks.remove();
      if (ok && best) apply(best);
    });
  }
  // önceki / sonraki klip, bu bölümden oynat, önizle (gerçek sahnede)
  tasimaDugmeleri() {
    const tr = el('div', 'pd-transport');
    const oynat = `${translateText('Buradan oynat')}: ${translateText('Önceki bölümler bu oynatmada atlanır (kurgun değişmez)')}`;
    this.monPv = iconBtn('pd-iconbtn', '<i data-icon="eye"></i>', translateText('Bölümü sahnede canlı önizle (kamera, kart, yazı)'), () => this.preview(this.sel));
    tr.append(
      iconBtn('pd-iconbtn', '<i data-icon="back"></i>', translateText('Önceki klip'), () => this.gez(this.sel, -1)),
      iconBtn('pd-tplay', '<i data-icon="play"></i>', oynat, () => this.playFrom(this.sel)),
      iconBtn('pd-iconbtn', '<i data-icon="fwd"></i>', translateText('Sonraki klip'), () => this.gez(this.sel, 1)),
      this.monPv);
    return tr;
  }

  // ---------------------------------------------------------------- monitörü kurgudan tazele
  syncMon() {
    const c = this.cut, k = this.sel, info = this.chapters && this.chapters.find((q) => q.k === k);
    if (!info) return;
    const M = this.maket, { scr } = M;
    this.typeVars(scr);
    Object.assign(scr.dataset, { ar: c.aspect, cue: c.cuePos, bug: c.bugPos, shade: c.shade });
    scr.classList.toggle('off', !c.ch[k].on);
    this.syncCard(info);
    M.bugTitle.textContent = c.title || 'LS19';
    M.bugOver.textContent = c.over || translateText('Ay görevi');
    M.cue.textContent = c.ch[k].narr || '';
    M.cue.hidden = !c.ch[k].narr;
    this.monName.textContent = translateText(info.name);
    this.monPv.disabled = k === 'asc' || !this.h.onPreview;
    this.monTc.textContent = this.zamanKodu();
  }
  // başlık kartı: yeri, numarası, başlığı, alt yazısı
  syncCard(info) {
    const c = this.cut, ch = c.ch[info.k], { card, idx, title, sub } = this.maket;
    const pos = ch.pos !== 'auto' ? ch.pos : c.cardPos, acik = this.chapters.filter((q) => c.ch[q.k].on), n = acik.indexOf(info);
    card.className = 'pf-card pos-' + (pos === 'none' ? c.cardPos : pos);
    card.hidden = pos === 'none';
    idx.hidden = !c.chNum || n < 0;
    idx.textContent = `${iki(n + 1)} / ${iki(acik.length)}`;
    title.textContent = ch.title || translateText(info.title || info.name);
    sub.textContent = ch.sub || translateText(info.live ? 'Canlı veriden (ör. irtifa, hız)' : info.sub || '');
  }
  // seçili klibin fragmandaki başlangıcı (ya da cetvelde sürüklenen an) / toplam
  zamanKodu() {
    const T = this.h.cinema.estimate(this.cut, true), parts = (T && T.parts) || {};
    if (!T) return '';
    let t0 = 0;
    for (const q of this.chapters) {
      if (q.k === this.sel) break;
      if (this.cut.ch[q.k].on) t0 += parts[q.k] || 0;
    }
    const icinde = this.scrubT != null && this.scrubT >= t0 && this.scrubT <= t0 + (parts[this.sel] || 0);
    return `${mmss(icinde ? this.scrubT : t0)} / ${mmss(T.total || 0)}`;
  }
  // yazı ve renk değişkenleri (masadaki önizlemeler, sinematik bindirmeyle aynı değerler)
  typeVars(n) {
    const c = this.cut, ink = INKS[c.ink] || INKS.cream;
    const degerler = {
      acc: ACCENTS[c.accent], ink: ink[0], ink2: ink[1], hf: FONTS[c.hFont].css, tf: FONTS[c.tFont].css, hw: WEIGHTS[c.hWeight],
      k: c.hSize, tk: c.tSize, ls: TRACKS[c.track], tt: c.upper ? 'uppercase' : 'none',
    };
    for (const [ad, v] of Object.entries(degerler)) n.style.setProperty(`--pd-${ad}`, String(v));
  }
}
