// Yapımcı masası, "Uydum" sekmesi: kullanıcı kendi uydusunun 3B modelini ya da CAD çıktısını (GLB, STL, OBJ) ekler.
// Yüklemeden önce kullanım şartı onaylanmalı (dosya düğmesi ve bırakma alanı o zamana dek kapalı). Model eklenince: dönen önizleme, ad, boy, renk, fragmanda aç/kapa, değiştir, kaldır.
// Kullanıcı metni yalnız textContent/value ile yazılır. Önizleme three.js'i yalnız bu sekme açılınca yükler (arac3b/kullanici.js).
import { KareHizi } from './karehizi.js';
import { SART_METNI, SART_SURUM, SINIR, RENKLER, BICIMLER, KALDIRMA, uydum, uydumKayit, uydumYukle, uydumGuncelle, uydumSil, uydumArsivle, arsivDurumu } from './usersat.js';
import { translateText, LOC } from './i18n.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = translateText(String(text)); return e; };
const mb = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3)).toLocaleString(LOC)} KB` : `${(b / 1e6).toLocaleString(LOC, { maximumFractionDigits: 1 })} MB`);
const HATA = {
  sart: 'Önce kullanım şartını onayla.',
  bicim: 'Bu dosya türü desteklenmiyor. CAD programından STEP (.stp) ya da STL olarak dışa aktar; birden çok dosyayı zip’leyebilirsin.',
  boyut: 'Dosya 40 MB’tan büyük (zip 120 MB). Modeli sadeleştirip yeniden dışa aktar.',
  catia: 'Bunlar CATIA’nın kendi dosyaları (.CATPart / .CATProduct): şekiller kapalı bir biçimde, açık araçlarla okunamıyor. CATIA’da montajı aç, File › Save As › STEP (.stp) ile kaydedip o dosyayı (ya da zip’ini) yükle.',
  'zip-bos': 'Zip’te desteklenen bir CAD dosyası yok (STEP, IGES, GLB, STL, OBJ).',
  zip: 'Zip açılamadı (şifreli, bozuk ya da çok büyük olabilir). Dosyayı zip’lemeden yüklemeyi dene.',
  cad: 'CAD dosyası okunamadı: geçerli bir STEP ya da IGES değil gibi. CAD programından yeniden dışa aktarmayı dene.',
  'cad-sure': 'CAD dosyası 3 dakikada üçgenlere çevrilemedi: montaj çok büyük. Gereksiz parçaları (vida, kablo) çıkarıp yeniden dışa aktar.',
  occt: 'CAD dönüştürücüsü yüklenemedi. Sayfayı yenileyip yeniden dene.',
  ucgen: 'Model 1,5 milyon üçgenden fazla. CAD programında daha kaba bir ağla (mesh) dışa aktar.',
  parca: 'Model 20 000’den fazla ayrı parçadan oluşuyor. Parçaları birleştirip (join) yeniden dışa aktar.',
  doku: 'Modelde 8192 pikselden büyük bir doku var. Dokuları küçültüp yeniden dışa aktar.',
  bos: 'Dosyada çizilebilir bir yüzey bulunamadı.',
  'dis-kaynak': 'Model başka adreslerdeki dosyalara bağlı. Dokuları ve geometriyi dosyanın içine gömerek (GLB) yeniden dışa aktar.',
};
// boy sürgüsü: logaritmik (0,1–120 m)
const L0 = Math.log(SINIR.boyMin), L1 = Math.log(SINIR.boyMax);
const boyTo = (v) => Math.round(((Math.log(v) - L0) / (L1 - L0)) * 1000), toBoy = (u) => { const b = Math.exp(L0 + (u / 1000) * (L1 - L0)); return b < 10 ? Math.round(b * 10) / 10 : Math.round(b); };

export class SatPane {
  // desk: ProducerDesk (update, say, cut); pane: sekme gövdesi
  constructor(desk, pane) { this.d = desk; this.p = pane; this.yeni = false; this.view = null; this.no = 0; this.goz = null; this.zaman = []; this.build(); }
  build() {
    if (this.goz) this.goz.disconnect(); for (const t of this.zaman) clearTimeout(t);          // bekleyen ad/boy yazması eski modelindi
    const p = this.p; this.goz = null; this.zaman = []; p.replaceChildren(); this.stopView(); this.onSw = null; const m = uydum();
    p.append(el('p', 'pd-note', 'Kendi uydunun 3B modelini ya da CAD çiziminin dışa aktarımını ekle: uydun fragmanda park yörüngesinde araçtan ayrılır, kamera ona döner.'));
    if (m && !this.yeni) this.loaded(m); else this.upload(m);
  }
  // ---- yükleme: kullanım şartı + dosya
  upload(m) {
    const p = this.p, g = el('fieldset', 'pd-group us-sart'); g.append(el('legend', null, 'Kullanım şartı'));
    const ol = el('ol', 'us-terms'); for (const t of SART_METNI) ol.append(el('li', null, t)); g.append(ol, el('small', 'pd-hint us-version', `${translateText('Sürüm')} ${translateText(SART_SURUM)}`));
    const lab = el('label', 'pd-check us-ok'), cb = el('input'); cb.type = 'checkbox';
    lab.append(cb, el('span', null, 'Şartları okudum. Yüklediğim modelin haklarının bende olduğunu ve bu modelle fragman üretilir ya da paylaşılırsa LS19 arşivinde saklanıp gösterilmesine izin verdiğimi beyan ederim.'));
    g.append(lab);
    const drop = el('div', 'us-drop'), inp = el('input'); inp.type = 'file'; inp.accept = '.step,.stp,.iges,.igs,.glb,.stl,.obj,.zip'; inp.hidden = true;
    const pick = el('button', 'us-pick', 'Dosya seç'); pick.type = 'button';
    const fmts = Object.values(BICIMLER).map((v) => translateText(v.ad)).join(', ');
    drop.append(el('b', null, 'Modelini buraya bırak'), el('span', null, `${fmts}, ZIP · ${translateText('en çok')} 40 MB`), pick, inp,
      el('small', 'pd-hint', 'En iyisi STEP: CATIA, SolidWorks, Fusion 360 ya da FreeCAD’de File › Save As › STEP (.stp). Montajın tamamı ve renkleri gelir. Birden çok dosya varsa zip’le. Boyutu sonra metre olarak ayarlarsın.'));
    const err = el('p', 'us-err'); err.setAttribute('role', 'alert'); err.hidden = true;
    const busy = el('p', 'pd-note us-busy', 'Model okunuyor… (STEP montajları üçgenlere çevrilirken bir dakika sürebilir)'); busy.hidden = true;
    const durum = () => { const on = cb.checked; pick.disabled = !on; drop.classList.toggle('kapali', !on); drop.title = on ? '' : translateText('Önce kullanım şartını onayla.'); };
    cb.onchange = durum; durum();
    const al = async (f) => {
      if (!f) return;
      if (this.okunuyor) { err.textContent = translateText('Önceki dosya hâlâ okunuyor; bitince yenisini bırak.'); err.hidden = false; return; }          // geç biten ilk dosya sonrakinin üstüne yazmasın
      if (!cb.checked) { err.textContent = translateText(HATA.sart); err.hidden = false; return; }
      this.okunuyor = true; err.hidden = true; busy.hidden = false; pick.disabled = true;
      try {
        const eski = uydum();
        await uydumYukle(f, { onay: true, boy: eski ? eski.boy : 3, renk: eski ? eski.renk : RENKLER[0] });
        this.yeni = false; this.d.say('Uydun eklendi: fragmanda park yörüngesinde araçtan ayrılacak.');
        this.d.update((c) => { c.ch.uydu.on = true; });                              // eklenen uydu fragmanda (kapalıysa açılır)
        this.d.selectClip('uydu', false);
      } catch (e) {
        const k = e && HATA[e.message] ? e.message : null;
        err.textContent = translateText(k ? HATA[k] : 'Model okunamadı. Dosya bozuk ya da desteklenmeyen bir glTF uzantısı kullanıyor olabilir.'); err.hidden = false;
        if (!k) console.warn('uydum:', e);
      } finally { this.okunuyor = false; busy.hidden = true; durum(); }
    };
    pick.onclick = () => inp.click(); inp.onchange = () => { al(inp.files[0]); inp.value = ''; };
    drop.ondragover = (e) => { if (![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); drop.classList.add('ust'); };
    drop.ondragleave = () => drop.classList.remove('ust');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('ust'); al(e.dataTransfer.files[0]); };
    p.append(g, drop, busy, err);
    if (m) { const b = el('button', 'pd-link', 'Vazgeç, mevcut modelim kalsın'); b.type = 'button'; b.onclick = () => { this.yeni = false; this.build(); }; p.append(b); }
  }
  // ---- eklenmiş model
  loaded(m) {
    const p = this.p, card = el('div', 'us-card'), cv = el('canvas', 'us-view'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `${m.ad}: ${translateText('3B önizleme')}`);
    const info = el('div', 'us-info');
    const row = (k, v) => { const r = el('div', 'us-row'); r.append(el('span', null, k), Object.assign(document.createElement('b'), { textContent: v })); return r; };
    info.append(row('Dosya', m.dosyaAdi), row('Biçim', translateText(BICIMLER[m.bicim] ? BICIMLER[m.bicim].ad : m.bicim)), row('Boyut', mb(m.bayt)), row('Üçgen', m.ucgen.toLocaleString(LOC)));
    card.append(cv, info); p.append(card);
    // ad
    const fAd = el('div', 'pd-field'), lAd = el('label', null, 'Uydunun adı'), iAd = el('input'); iAd.type = 'text'; iAd.id = 'usAd'; lAd.htmlFor = iAd.id; iAd.maxLength = SINIR.ad; iAd.value = m.ad; iAd.autocomplete = 'off';
    let tAd = 0; iAd.oninput = () => { clearTimeout(tAd); this.zaman.push(tAd = setTimeout(() => uydumGuncelle({ ad: iAd.value }), 400)); };
    iAd.onblur = () => { clearTimeout(tAd); uydumGuncelle({ ad: iAd.value }).then((n) => { if (n) iAd.value = n.ad; }); };
    fAd.append(lAd, iAd, el('small', 'pd-hint', 'Bölüm kartında büyük harfle görünür.'));
    // boy
    const fB = el('div', 'pd-field pd-slider'), top = el('div', 'pd-sltop'), lB = el('label', null, 'Gerçek boyu'), r = el('input'), out = el('output', 'pd-out');
    r.type = 'range'; r.id = 'usBoy'; lB.htmlFor = r.id; r.min = '0'; r.max = '1000'; r.step = '1'; r.value = String(boyTo(m.boy));
    const yaz = (b) => { out.textContent = `${b.toLocaleString(LOC)} m`; r.setAttribute('aria-valuetext', out.textContent); };
    yaz(m.boy); let tB = 0;
    r.oninput = () => { const b = toBoy(+r.value); yaz(b); clearTimeout(tB); this.zaman.push(tB = setTimeout(() => uydumGuncelle({ boy: b }), 250)); };
    top.append(lB, out); fB.append(top, r, el('small', 'pd-hint', 'En uzun kenarı (ör. küp uydu 0,3 m, iletişim uydusu 7 m). Model birimi ne olursa olsun bu boya ölçeklenir.'));
    p.append(fAd, fB);
    // renk (renksiz STL/OBJ)
    if (m.boyanir) {
      const fR = el('div', 'pd-field'), lR = el('span', 'pd-k', 'Renk'), sw = el('div', 'us-sw'); sw.setAttribute('role', 'radiogroup'); sw.setAttribute('aria-label', translateText('Renk'));
      const ADLAR = ['Alüminyum', 'Altın folyo', 'Beyaz boya', 'Lacivert panel', 'Bordo'];
      RENKLER.forEach((c, i) => {
        const b = el('button', 'us-c'); b.type = 'button'; b.style.setProperty('--c', c); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(c === m.renk)); b.title = translateText(ADLAR[i]); b.setAttribute('aria-label', translateText(ADLAR[i]));
        b.onclick = () => { for (const x of sw.children) x.setAttribute('aria-checked', String(x === b)); uydumGuncelle({ renk: c }); if (this.view) this.view.renk(c); };
        sw.append(b);
      });
      fR.append(lR, sw); p.append(fR);
    }
    // fragmanda
    const lOn = el('label', 'pd-check'), cOn = el('input'); cOn.type = 'checkbox'; cOn.setAttribute('role', 'switch'); cOn.checked = this.d.cut.ch.uydu.on;
    lOn.append(cOn, el('span', null, 'Fragmanda göster'));
    cOn.onchange = () => this.d.toggleClip('uydu', cOn.checked); this.onSw = cOn;
    p.append(lOn);
    const acts = el('div', 'pd-acts'), ch = el('button', null, 'Modeli değiştir'), rm = el('button', 'us-rm', 'Kaldır'); ch.type = rm.type = 'button';
    ch.onclick = () => { this.yeni = true; this.build(); };
    rm.onclick = async () => {
      if (!window.confirm(translateText('Uydun bu tarayıcıdan silinsin mi? Bu geri alınamaz.'))) return;
      await uydumSil(); this.d.say('Uydun kaldırıldı.');
    };
    acts.append(ch, rm); p.append(acts);
    const tarih = new Date(m.onay.t).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });
    p.append(el('p', 'pd-note us-legal', `${translateText('Kullanım şartını onayladın')}: ${tarih} (${translateText('sürüm')} ${translateText(m.onay.surum)}).`));
    this.arsivSatiri(m);
    this.izle(cv);
  }
  // Önizleme yalnız tuval gerçekten görünürken yaşar (masa ve sekme açık): sayfa açılışında ve fragman oynarken model çözülmez, ikinci çizim bağlamı açılmaz.
  // Gizlenince bağlam bırakılır, yerine boş tuval konur (bırakılan bağlam aynı tuvalde yeniden açılamaz)
  izle(cv) {
    this.goz = new ResizeObserver(() => {
      if (cv.clientWidth > 0) { if (!this.view && !this.acilan) this.startView(cv); return; }
      const vardi = this.view; this.stopView(); if (!vardi || !cv.isConnected) return;
      const y = cv.cloneNode(false); cv.replaceWith(y); this.goz.disconnect(); this.izle(y);
    });
    this.goz.observe(cv);
  }
  // arşiv durumu: arşivde (kimlik, kaldırma yolu) · bekliyor (arşiv kapalı ya da ağ yok) · henüz gerekmedi
  async arsivSatiri(m) {
    const n = el('p', 'pd-note us-archive'); this.p.append(n);
    const kaldir = `${translateText('Arşivden kaldırmak için')}: ${KALDIRMA}`;
    if (m.arsiv) { n.textContent = `${translateText('LS19 arşivinde')} · ${translateText('Arşiv kimliği')}: ${m.arsiv.id}. ${kaldir}`; return; }
    if (m.uretim.length) {
      const acik = await arsivDurumu();
      n.textContent = `${translateText('Bu modelle üretilen fragman')}: ${m.uretim.length}. ${translateText(acik ? 'Arşive yükleniyor…' : 'LS19 arşivi şu an kapalı: model bu tarayıcıda bekliyor, arşiv açılınca yüklenecek.')}`;
      if (acik) uydumArsivle().catch(() => { n.textContent = translateText('Arşive yüklenemedi; sonraki açılışta yeniden denenecek.'); });
      return;
    }
    n.textContent = translateText('Bu modelle fragman ürettiğinde ya da uydulu bir bağlantı paylaştığında LS19 arşivine yüklenir.');
  }
  sync() { if (this.onSw) this.onSw.checked = this.d.cut.ch.uydu.on; }
  // ---- dönen önizleme (loaded açar ve kapatır). Çözme sürerken kapanırsa (no değişir) sonuç atılır
  async startView(cv) {
    const no = ++this.no, gecerli = () => this.no === no && cv.isConnected; this.acilan = true;
    try {
      let M, THREE;
      try { [M, THREE] = await Promise.all([import('./arac3b/kullanici.js'), import('three')]); } catch (e) { if (gecerli()) cv.replaceWith(el('p', 'pd-note', 'Önizleme bu pencerede açılamadı.')); return; }
      const r = await uydumKayit(); if (!r || !gecerli()) return;
      let model; try { model = (await M.uydumModel(r)).g; } catch (e) { return; }
      if (!gecerli()) { M.modelBirak(model); return; }
      let ren; try { ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { M.modelBirak(model); return; }
      const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
      scene.add(new THREE.HemisphereLight(0xdfe6f2, 0x1a1c22, 0.9)); const sun = new THREE.DirectionalLight(0xfff4e2, 2.6); sun.position.set(3, 2, 4); scene.add(sun);
      M.modelBoya(model, r.renk); const obj = M.modelOlcekle(model, 2, 1); scene.add(obj);              // önizleme: en uzun kenar 2 birim
      cam.position.set(0, 0.9, 4.2); cam.lookAt(0, 0, 0);
      let raf = 0, a = 0.6, once = 0; const hiz = new KareHizi(), oran = Math.min(devicePixelRatio, 2), az = matchMedia('(prefers-reduced-motion: reduce)'); ren.setPixelRatio(oran);
      const ciz = (t = performance.now()) => {
        raf = requestAnimationFrame(ciz); if (document.hidden || !hiz.ciz(t, 'sakin')) return;
        const dt = Math.min(0.1, (t - once) / 1000); once = t;
        const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.floor(w * oran) || cv.height !== Math.floor(h * oran)) { ren.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }
        if (!az.matches) a += 0.36 * dt; obj.rotation.y = a; ren.render(scene, cam);
      };
      ciz();
      this.view = { stop: () => { cancelAnimationFrame(raf); M.modelBirak(obj); ren.dispose(); ren.forceContextLoss(); }, renk: (c) => M.modelBoya(model, c) };
    } finally { if (this.no === no) this.acilan = false; }
  }
  stopView() { this.no++; this.acilan = false; if (this.view) { this.view.stop(); this.view = null; } }
}
