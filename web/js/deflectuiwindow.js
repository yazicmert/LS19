// Asteroit saptırma: önleme görevinin fırlatma penceresi (DeflectUI'ye karıştırılır). Çözüm yalnız hesaplandığı roket ve geçiş için geçerlidir.
// Grafiğin çizimi: deflectuiporkchop.js.
import { fmt } from './format.js';
import { $, mk } from './uiutil.js';
import { t as tr } from './i18n.js';
import { dateLong, etToISO, interceptRows, kmText } from './labtext.js';
import { ROCKET_IDS, rocketOf, tliCapacity } from './rockets.js';
import { prepTuval } from './deflectuidraw.js';
import { drawPorkchop, porkHucre } from './deflectuiporkchop.js';

const vecSecenegi = () => $('#dfDir').querySelector('option[value=vec]');

export class DeflectWindow {
  // roketler (başarımı yayımlanmış olanlar), fırlatma penceresi, en iyi çözümü uygula
  bindPencere() {
    const rs = $('#dfRocket'), pork = $('#dfPork');
    for (const id of ROCKET_IDS) if (tliCapacity(id) > 0) {
      const o = document.createElement('option'); o.value = id; o.textContent = rocketOf(id).name;
      rs.appendChild(o);
    }
    rs.value = 'FH';
    for (const ev of ['pointermove', 'pointerdown']) pork.addEventListener(ev, (e) => this.porkOku(e));
    pork.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.porkOku(null); });
    $('#dfIcRun').addEventListener('click', () => this.porkchop());
    $('#dfIcUse').addEventListener('click', () => this.useIntercept());
    rs.addEventListener('change', () => {
      const yon = $('#dfDir').value;
      this.resetIc();
      if ($('#dfDir').value !== yon) this.inputsChanged();                                       // önleme yönü silindiyse sonuç artık bu ayarların değil
    });
  }
  // çözüm yalnız hesaplandığı roket ve geçiş için geçerlidir: biri değişince süren hesap bırakılır, sonuç ve önleme yönü silinir
  resetIc() {
    if (this.isci.kind === 'porkchop') this.isci.iptal();
    this.pc = this.pcG = null; $('#dfIcOut').hidden = true; $('#dfIcMsg').textContent = '';
    if ($('#dfDir').value === 'vec') $('#dfDir').value = 'along';
    this.icDir = null; vecSecenegi().disabled = true;
  }
  setIcDir(u) { this.icDir = u; vecSecenegi().disabled = false; $('#dfDir').value = 'vec'; }

  // ---------------------------------------------------------------- hesap
  // tüm roketler için (tek örgü; panelin çizimi seçili roketle): olay 'intercepts' → r.bests { roket: en iyi çözüm } (brifing)
  intercepts(rockets, rocket = rockets[0]) {
    if (!this.pencereGirdisi()) return false;
    $('#dfRocket').value = rocket; this.resetIc(); this.prepareStep3();
    return this.pencere(rocket, rockets);
  }
  porkchop() {
    if (!this.target || !this.cas[this.caSel] || this.busy) return;
    if (!this.pencereGirdisi()) { $('#dfIcMsg').textContent = 'Gelişmiş bölümünde kütle ve β geçerli olmalı.'; return; }
    this.pencere($('#dfRocket').value);
  }
  pencereGirdisi() {
    if (!this.target || !this.cas[this.caSel] || this.busy) return null;
    const M = this.mass(), beta = +$('#dfBeta').value; return M > 0 && beta >= 1 ? { M, beta } : null;
  }
  // penceredeki kaymalar hesaplandığı kütle ve β içindir: biri değişince yazıyla söylenir, eski değere dönülünce uyarı kalkar
  pencereMesaji(m = this.icMsg) {
    this.icMsg = m; const g = this.pcG, eski = g && (g.M !== this.mass() || g.beta !== +$('#dfBeta').value);
    $('#dfIcMsg').textContent = eski ? 'Asteroidin kütlesi ya da β değişti: bu pencere eski değerlerle, yeniden hesapla.' : m;
  }
  // fırlatma penceresini iste; rockets verilirse (brifing) her roketin en iyi çözümü de döner
  pencere(rocket, rockets = null) {
    const dugme = (kapali, metin = '') => { $('#dfIcRun').disabled = kapali; $('#dfIcMsg').textContent = metin; };
    this.isci.iptal(); dugme(true, 'Hesaplanıyor…'); const girdi = this.pencereGirdisi();
    this.isci.iste('porkchop', { p: { ca: this.caSel, rocket, ...(rockets ? { rockets } : {}), ...girdi } }, {
      ilerleme: (m) => { $('#dfIcMsg').textContent = m; this.emit('progress', m); },
      bitti: (d) => { dugme(false); this.pcG = girdi; this.renderPork(d.r, rocket); this.emit('intercepts', d.r); },
      hata: (m) => { dugme(false, 'Hata: ' + m); this.emit('error', m); },
      iptal: () => { dugme(false); this.emit('iptal', 'intercepts'); },
    });
    return true;
  }

  // ---------------------------------------------------------------- sonuç
  renderPork(r, rocket) {
    const b = r.best;
    this.pc = r; $('#dfIcOut').hidden = false; $('#dfIcUse').disabled = !b;
    this.pencereMesaji(b ? this.pencereOzeti(r) : 'Bu roketle bu geçişten önce ulaşılabilen bir önleme yörüngesi bulunamadı.');
    $('#dfIcBest').replaceChildren(...(b ? [this.cozumTablosu(r, rocket)] : []));
    this.drawPork();
  }
  pencereOzeti(r) {
    const b = r.best, parcalar = this.parcalanma(b.m, b.U).ratio >= 1;
    return tr(`${fmt(r.nL * r.nT, 0)} yörünge denendi. En büyük kayma ${kmText(b.shift)}: yakalama yarıçapının %${fmt(100 * b.shift / r.bE, b.shift < 0.1 * r.bE ? 1 : 0)}.`)
      + (parcalar ? ' ' + tr('Ama bu çarpıcı asteroidi parçalar: kaymalar geçersiz.') : '');
  }
  cozumTablosu(r, rocket) {
    const tb = mk('table', 'tbl');
    for (const [k, v] of interceptRows(r.best, r.bE, rocketOf(rocket).name)) {
      const satir = mk('tr'); satir.append(mk('td', null, k), mk('td', 'num', v));
      tb.appendChild(satir);
    }
    return tb;
  }
  drawPork() {
    const P = this.pc && prepTuval($('#dfPork')); if (!P) return;
    this.porkG = drawPorkchop(P, this.pc);
  }
  // fırlatma penceresinde işaretçinin altındaki hücrenin değeri (fare ya da dokunma); e null: ipucu
  porkOku(e) {
    const r = this.pc, h = e && r && this.porkG && porkHucre(r, this.porkG, $('#dfPork').getBoundingClientRect(), e), el = $('#dfPorkVal');
    if (!h) { el.textContent = 'Bir noktanın değerini okumak için grafiğin üstüne gel ya da dokun.'; return; }
    const v = r.shift[h.i * r.nT + h.j];
    el.textContent = tr('Fırlatma günü {0}, uçuş {1} gün: {2}', dateLong(r.L0 + h.i * r.h), fmt((r.j0 + h.j) * r.h / 86400, 0), Number.isFinite(v) ? tr('kayma {0}', kmText(v)) : tr('çözüm yok'));
  }
  // en iyi çözümü itkiye uygula (brifing: seçilen roketin en iyisi; b ve roket verilir)
  useIntercept(b = this.pc && this.pc.best, rocket = null) {
    if (!b) return;
    if (rocket) $('#dfRocket').value = rocket;
    this.yontemSec('kinetic');
    $('#dfMass').value = Math.floor(b.m); $('#dfU').value = +b.U.toFixed(2);
    $('#dfApply').value = etToISO(b.etA, false); this.leadId = null; this.renderLeads();
    this.setIcDir(b.uDir); this.inputsChanged();
    this.pencereMesaji('Çözüm uygulandı: kütle, çarpma hızı, çarpma günü ve yönü önleme yörüngesinden. Şimdi Hesapla.');
  }
}
