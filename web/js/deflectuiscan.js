// Asteroit saptırma paneli, 2. adım (DeflectUI'ye karıştırılır): yakın geçişlerin taranması ve geçiş listesi.
import { fmt } from './format.js';
import { $, mk } from './uiutil.js';
import { caDist, dateLong, etToISO, etFromISO, jplText } from './labtext.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const enYakinSira = (cas) => cas.reduce((b, c, k) => (c.dist < cas[b].dist ? k : b), 0);
// geçişin gününü JPL listesinin biçiminde yazar (2029-Apr-13)
function jplGunu(et) {
  const [yy, mo, dd] = etToISO(et).slice(0, 10).split('-');
  return `${yy}-${MON[+mo - 1]}-${dd}`;
}
// tekil ayrı metindir: İngilizcede çoğulla aynı değil
function gecisSayisi(n) {
  if (!n) return 'yakın geçiş yok';
  return n === 1 ? '1 yakın geçiş (0,05 AB\'den yakın)' : n + ' yakın geçiş (0,05 AB\'den yakın)';
}

export class DeflectScan {
  // seçili geçiş değişti (k; -1: yok): ona bağlı her şey — süren hesap, sonuç, fırlatma penceresi, itki seçenekleri — birlikte sıfırlanır
  gecisDegisti(k) {
    this.isci.iptal();
    this.caSel = k; this.result = null; this.lastP = null; this.verdict = null; this.resLink = ''; this.stale = false; this.leadsFor = '';
    this.clearResult(); this.hide3d(); this.resetIc();
  }
  taramaHatasi(m) { this.scanSt = 'hata'; $('#dfScanStatus').textContent = m; this.refresh(); this.emit('error', m); }
  scan() {
    const T = this.target; if (!T || !T.el) return;
    const start = $('#dfStart').value, years = Math.max(1, Math.min(120, Math.round(+$('#dfYears').value) || 50));          // tam yıl: bağlantı da tam yıl taşır
    if (!/^\d{4}-\d\d-\d\d$/.test(start)) { this.tarihGecersiz(); return; }
    this.gecisDegisti(-1); this.cas = []; this.scanId++; this.scanSt = 'suruyor'; this.scanIn = { start, years };
    $('#dfScanStatus').textContent = 'Yakın geçişler taranıyor…';
    this.isci.iste('scan', { el: T.el, ng: T.ng || null, cov: T.cov || null, etStart: etFromISO(start), years, name: T.name }, {
      ilerleme: (m) => { $('#dfScanStatus').textContent = m; this.emit('progress', m); },
      bitti: (d) => this.taramaBitti(d),
      hata: (m) => this.taramaHatasi('Hata: ' + m),
      iptal: () => { this.scanSt = 'yok'; },
    });
    this.renderCas(); this.refresh();
  }
  // geçerli bir tarama varsa o kalır, yalnız uyarı yazılır
  tarihGecersiz() {
    const m = 'Başlangıç tarihi geçersiz.';
    if (this.scanned) $('#dfScanStatus').textContent = m; else this.taramaHatasi(m);
  }
  taramaBitti(d) {
    this.cas = d.cas; this.scanSt = 'bitti'; this.scanEt0 = d.et0; this.scanEt1 = d.et1; this.scanMs = d.ms;
    if (d.cas.length) this.caSel = enYakinSira(d.cas);
    this.renderCas(); this.refresh();
    if (this.linkRun) this.continueLink();
    this.emit('scan', this.cas);
  }

  renderCas() {
    const enYakin = this.cas.length > 1 ? enYakinSira(this.cas) : -1;
    $('#dfCas').replaceChildren(...this.cas.map((c, k) => this.gecisKarti(c, k, k === enYakin)));
    if (this.scanned) {
      $('#dfScanStatus').textContent = `${dateLong(this.scanEt0)} – ${dateLong(this.scanEt1)} arası: ${gecisSayisi(this.cas.length)} · ${fmt(this.scanMs / 1000, 1)} s`;
    }
    this.bosTarama(this.scanned && !this.cas.length);
    $('#dfNext2').disabled = this.caSel < 0;
  }
  gecisKarti(c, k, enYakin) {
    const li = mk('li'), b = mk('button', 'cacard'), head = mk('span', 'cd', dateLong(c.et)), cd = caDist(c.dist), gun = jplGunu(c.et);
    b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === this.caSel ? 'true' : 'false');
    const jpl = (this.target.ca || []).find((x) => x.cd && x.cd.slice(0, 11) === gun);
    const sub = [cd.sub, c.bp ? `v∞ ${fmt(c.bp.vinf, 1)} km/s` : '', jplText(c.dist, jpl, this.target.cc)].filter(Boolean).join(' · ');
    if (enYakin) head.appendChild(mk('span', 'badge', 'en yakın'));
    b.append(head, mk('span', 'cm', cd.main), mk('span', 'cs', sub));
    b.addEventListener('click', () => this.selectCa(k));
    li.appendChild(b);
    return li;
  }
  // tarama bitti ama geçiş yok: ne yapılabileceği
  bosTarama(bos) {
    $('#dfCasEmpty').hidden = !bos;
    if (!bos) return;
    const uzar = this.scanIn.years < 120;
    $('#dfEmptyTxt').textContent = uzar ? 'Bu hedef taranan aralıkta Dünya\'ya yaklaşmıyor. Taramayı uzatabilir ya da başka bir hedef seçebilirsin.' : 'Bu hedef 120 yıl boyunca Dünya\'ya yaklaşmıyor. Başka bir hedef seç.';
    $('#dfLonger').hidden = !uzar;
  }
}
