// Yapımcı masasının (producerui.js) klip Denetçisi: her bölümün paneli (ekrandaki yazılar, kamera, zamanlama) ve özel kameranın sürgüleriyle krokisi.
// DeskInspector, ProducerDesk sınıfına karıştırılır.
import { OPT, MAX, RANGE, DEFAULT_CH, camMove, chapterChanged } from './producer.js';
import { applyIcons } from './icons.js';
import { translateText } from './i18n.js';
import { el, ata, svg, button, option, labelFor, nextId } from './producerdom.js';
import { CAM_LABEL, CAM_TIP, LEN_LABEL, TRANS_LABEL, TRANS_TIP, POS_LABEL, MOVE_LABEL, ORDER, nf, distOran, distToS, sToDist, azWord } from './producerlabel.js';

const CANLI = 'Canlı veriden (ör. irtifa, hız)';
const bolum = (baslik, ...nodes) => { const s = el('section', 'pd-sec'); s.append(el('h4', null, baslik), ...nodes); return s; };

// ---------------------------------------------------------------- özel kamera krokisi: üstten (yatay açı, uzaklık, hareket yayı, görüş konisi) ve yandan (yükseklik)
const RAD = Math.PI / 180;
const VB = '-60 -60 120 120';
const f1 = (v) => v.toFixed(1);
const yaricap = (d) => 14 + distOran(d) * 34;                                      // uzaklık (m) → kroki yarıçapı (logaritmik)
const ustten = (a, r) => [Math.sin(a * RAD) * r, -Math.cos(a * RAD) * r];          // 0° yukarıda (önden), saat yönünde artar
const yandan = (a, r) => [-Math.cos(a * RAD) * r, -Math.sin(a * RAD) * r];
const nokta = ([x, y]) => `${f1(x)} ${f1(y)}`;
// başlangıçtan bitişe hareket yolu (tam tur: çember); sabit ve yükselen kamerada üstten görünmez
function hareketYolu(hareket, p0, p1, r) {
  const yay = `M${nokta(p0)} A${f1(r)} ${f1(r)} 0`;
  switch (hareket) {
    case 'orbit': return `${yay} 1 1 ${(p0[0] - 0.01).toFixed(2)} ${f1(p0[1])}`;
    case 'left': return `${yay} 0 0 ${nokta(p1)}`;
    case 'right': return `${yay} 0 1 ${nokta(p1)}`;
    case 'in': case 'out': return `M${nokta(p0)} L${nokta(p1)}`;
    default: return '';
  }
}
function kroki() {
  const kok = ata(el('figure', 'pd-kroki'), { 'aria-hidden': 'true' });
  const top = svg('svg', { viewBox: VB, class: 'pk-top' }), side = svg('svg', { viewBox: VB, class: 'pk-side' });
  const arc = svg('path', { class: 'pk-arc' }), camT = svg('g', { class: 'pk-cam' }), koni = svg('path', { class: 'pk-cone' });
  const ray = svg('path', { class: 'pk-ray' }), camS = svg('circle', { r: 5, class: 'pk-camdot' });
  camT.append(svg('circle', { r: 5 }), koni);
  top.append(
    svg('circle', { r: 48, class: 'pk-ring' }), svg('circle', { r: 24, class: 'pk-ring' }),
    svg('path', { d: 'M0 -9 L5 6 L0 3 L-5 6 Z', class: 'pk-veh' }), svg('path', { d: 'M0 -14 L0 -30 M-4 -25 L0 -30 L4 -25', class: 'pk-fwd' }), arc, camT);
  side.append(svg('path', { d: 'M-56 30 L56 30', class: 'pk-ground' }), svg('rect', { x: -4, y: -8, width: 8, height: 16, rx: 2, class: 'pk-veh' }), ray, camS);
  kok.append(top, side, el('figcaption', null, 'Kroki: üstten (yukarısı aracın gidiş yönü) ve yandan. Mavi nokta kamera.'));
  kok.ciz = (c) => {
    const m = camMove(c), r0 = yaricap(m.dist[0]), p0 = ustten(m.az[0], r0), p1 = ustten(m.az[1], yaricap(m.dist[1]));
    const bakis = Math.atan2(-p0[1], -p0[0]), yari = c.cFov * RAD / 2, kenar = (a) => `M0 0 L${nokta([Math.cos(a) * 16, Math.sin(a) * 16])}`;
    camT.setAttribute('transform', `translate(${nokta(p0)})`);
    koni.setAttribute('d', `${kenar(bakis - yari)} ${kenar(bakis + yari)}`);
    arc.setAttribute('d', hareketYolu(c.cMove, p0, p1, r0));
    const r = yaricap(c.cDist), s0 = yandan(m.el[0], r), s1 = yandan(m.el[1], r);
    camS.setAttribute('cx', f1(s0[0]));
    camS.setAttribute('cy', f1(s0[1]));
    ray.setAttribute('d', `M${nokta(s0)} L0 0` + (c.cMove === 'rise' ? ` M${nokta(s0)} A${f1(r)} ${f1(r)} 0 0 1 ${nokta(s1)}` : ''));
  };
  return kok;
}

export class DeskInspector {
  // Klip denetçisi (her bölüm için bir panel; yalnız seçili görünür) ve zaman çizelgesi. Bölüm listesi yok: gezinme zaman çizelgesindendir
  buildChapters() {
    this.syncs = this.syncs.filter((f) => !f.ch);
    if (!this.chapters.some((c) => c.k === this.sel)) this.sel = (this.chapters.find((c) => this.cut.ch[c.k].on) || this.chapters[0]).k;
    this.panes.ch.replaceChildren(...this.chapters.map((info) => this.chapterInspector(info)));
    this.buildTimeline();
    this.selectClip(this.sel, false);
  }
  // bir klibin paneli: başlık ve aç/kapa, ekrandaki yazılar, kamera, zamanlama, sıfırlama. Parçaların her biri sync() taşır
  chapterInspector(info) {
    const k = info.k, sec = el('section', 'pd-ci'), offNote = el('p', 'pd-note', 'Fragmanda yok: süresi hızla geçilir');
    const ch = () => this.cut.ch[k], set = (ad, v, key = null) => this.update((c) => { c.ch[k][ad] = v; }, key && `${k}.${key}`);
    const [head, ...govde] = [this.ciHead(info), this.ciTexts(info, ch, set), this.ciCamera(k, ch, set), this.ciTiming(k, ch, set), this.ciReset(k)];
    sec.dataset.k = k;
    sec.hidden = true;
    sec.append(head, offNote, ...govde);
    const sync = () => {
      const { on } = ch();
      sec.classList.toggle('off', !on);
      sec.classList.toggle('now', k === this.now);
      offNote.hidden = on;
      for (const p of [head, ...govde]) p.sync();
    };
    sync.ch = true;
    this.syncs.push(sync);
    return sec;
  }
  // başlık (değişti ve oynuyor işaretleriyle) ve aç/kapa anahtarı: klip fragmanda mı
  ciHead({ k, name }) {
    const head = el('div', 'pd-cihead'), ttl = el('h3', 'pd-cititle'), chg = el('span', 'pd-chg', 'değişti'), sw = el('label', 'pd-onsw'), cb = el('input', 'pd-switch');
    ttl.tabIndex = -1;
    ttl.append(el('span', null, name), chg, el('span', 'pd-nowchip', 'oynuyor'));       // oynayan bölüm (canlı ve ayrı pencerede)
    cb.type = 'checkbox';
    ata(cb, { role: 'switch', 'aria-label': `${translateText(name)}: ${translateText('fragmanda')}` });
    cb.onchange = () => { if (!this.toggleClip(k, cb.checked)) cb.checked = true; };
    sw.title = translateText('Kapatırsan bu bölümün süresi ekran karartılıp hızla geçilir');
    sw.append(cb, el('span', null, 'Fragmanda'));
    head.append(ttl, sw);
    head.sync = () => {
      cb.checked = this.cut.ch[k].on;
      chg.hidden = !chapterChanged(this.cut, k);
    };
    return head;
  }
  // ekrandaki yazılar: başlık, alt yazı, anlatıcı notu
  ciTexts(info, ch, set) {
    const kapanis = info.k === 'outro', alan = (ad, label, max, ornek, ek) => this.field(label, max, ornek, () => ch()[ad], (v) => set(ad, v, ad), ek);
    const alanlar = [
      alan('title', kapanis ? 'Kapanış başlığı' : 'Başlık', MAX.chTitle, info.title, { hint: translateText('Boş bırakırsan yönetmenin başlığı kalır.') }),
      alan('sub', kapanis ? 'Kapanış sözü' : 'Alt yazı', MAX.chSub, info.live ? translateText(CANLI) : info.sub, { hint: info.live ? translateText('Boşsa o anki irtifa ya da hız yazar.') : '' }),
      alan('narr', 'Anlatıcı notu', MAX.narr, translateText('Bu bölümde ekranda görünecek ve istersen seslendirilecek söz'), { multiline: true }),
    ];
    const grid = el('div', 'pd-sgrid'), s = bolum('Ekrandaki yazılar', grid);
    alanlar[2].classList.add('pd-wide');
    grid.append(...alanlar);
    s.sync = () => alanlar.forEach((f) => f.sync());
    return s;
  }
  // kamera: açı seçimi ve özel kamera paneli
  ciCamera(k, ch, set) {
    const satir = el('div', 'pd-field'), cam = el('select', 'pd-cam'), aciklama = el('p', 'pd-camdesc');
    cam.id = nextId('pdc');
    cam.append(...OPT.cam.map((v) => option(v, CAM_LABEL[v], CAM_TIP[v])));
    cam.onchange = () => set('cam', cam.value);
    satir.append(labelFor(cam.id, 'Açı'), cam);
    const ozel = this.cameraPanel(ch, set), s = k === 'uydu' ? this.uyduKamerasi() : bolum('Kamera', satir, aciklama, ozel);
    if (k === 'asc') s.hidden = true;                                              // kalkışta yayın kameraları gerçek görünürlükle çalışır
    s.sync = () => {
      const { cam: secili } = ch();
      cam.value = secili;
      aciklama.textContent = translateText(CAM_TIP[secili]);
      ozel.hidden = secili !== 'custom';
      if (!ozel.hidden) ozel.sync();
    };
    return s;
  }
  uyduKamerasi() {
    return bolum('Kamera', el('p', 'pd-note', 'Kamera uyduna bağlı: ayrılırken etrafında döner, araç arkada görünür.'),
      button('pd-link', 'Modeli, adı ve boyu Uydum sekmesinde', () => this.setTab('sat')));
  }
  // uzunluk, bölüme giriş, başlığın yeri
  ciTiming(k, ch, set) {
    const grup = (ad, label, order, labels, tips) => this.labeled(label, this.seg(label, order, labels, () => ch()[ad], (v) => set(ad, v), tips));
    const len = grup('len', 'Uzunluk', ORDER.len, LEN_LABEL), trans = grup('trans', 'Bölüme giriş', OPT.trans, TRANS_LABEL, TRANS_TIP);
    const pos = this.select('Başlığın yeri', OPT.pos, POS_LABEL, () => ch().pos, (v) => set('pos', v), { hint: translateText('“Genel ayar”: Yazılar sekmesindeki yer.') });
    const opts = el('div', 'pd-opts'), s = bolum('Zamanlama', opts);
    if (k === 'outro') pos.hidden = true;                                          // kapanış kartının yeri Yazılar sekmesinde
    if (k === 'asc') len.hidden = trans.hidden = true;                             // kalkış açılışı uçuş zamanına bağlı (çekim değil)
    opts.append(len, trans, pos);
    s.sync = () => [len, trans, pos].forEach((f) => f.sync());
    return s;
  }
  ciReset(k) {
    const acts = el('div', 'pd-acts'), rs = button('pd-reset', null, () => this.resetClip(k));
    rs.innerHTML = '<i data-icon="restart"></i><span>Bölümü sıfırla</span>';
    applyIcons(rs);
    acts.append(rs);
    acts.sync = () => { rs.disabled = !chapterChanged(this.cut, k); };
    return acts;
  }
  // özel kamera: yatay açı, yükseklik, uzaklık (logaritmik), görüş açısı, kaydırma, titreşim, hareket; kroki
  cameraPanel(ch, set) {
    const box = el('div', 'pd-camera'), sliders = el('div', 'pd-camgrid'), kro = kroki(), deg = (v) => `${nf(v)}°`;
    const surgu = (label, ad, fmt, ends, olcek) => this.slider(label, RANGE[ad], () => ch()[ad], (v) => set(ad, v, ad), fmt, { ends, def: DEFAULT_CH[ad], ...olcek });
    sliders.append(
      surgu('Kamera yönü', 'cAz', (v) => `${deg(v)} · ${translateText(azWord(v))}`, ['arkadan', 'önden', 'arkadan']),
      surgu('Yükseklik', 'cEl', deg, ['alttan', 'tepeden']),
      surgu('Uzaklık', 'cDist', (v) => (v >= 1000 ? `${nf(v / 1000, 2)} km` : `${nf(v)} m`), ['yakın', 'uzak'], { map: distToS, unmap: sToDist }),
      surgu('Yakınlaştırma', 'cFov', (v) => `${deg(v)} ${translateText('görüş açısı')}`, ['yakın çekim', 'geniş açı']),
      surgu('Aracı yana kaydır', 'cYaw', deg, ['araç sağda', 'araç solda']),
      surgu('El kamerası titreşimi', 'cShake', (v) => `%${nf(v * 100)}`, ['tripod', 'omuzda']));
    const move = this.labeled('Hareket', this.seg('Kamera hareketi', OPT.cMove, MOVE_LABEL, () => ch().cMove, (v) => set('cMove', v)));
    box.append(sliders, move, kro);
    box.sync = () => {
      for (const s of sliders.children) s.sync();
      move.sync();
      kro.ciz(ch());
    };
    return box;
  }
}
