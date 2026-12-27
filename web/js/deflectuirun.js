// Asteroit saptırma paneli: hesabın denetimi ve başlatılması (DeflectUI'ye karıştırılır). Sonuç hesaplandığı ayarlarındır; hesap sonuçsuz biterse önceki sonuç geri gelir.
import { $ } from './uiutil.js';
import { dateLong } from './labtext.js';

const GUN = 86400;
// yöntemin kendi alanları → hata metni
const YONTEM_HATASI = {
  kinetic: (p) => (p.m > 0 && p.U > 0 && p.beta >= 1 ? '' : 'Araç kütlesi ve çarpma hızı pozitif, β ≥ 1 olmalı.'),
  thrust: (p) => (p.F > 0 && p.days > 0 ? '' : 'Kuvvet ve süre pozitif olmalı.'),
  tractor: (p) => {
    if (!(p.gm > 0 && p.days > 0 && p.R > 0)) return 'Araç kütlesi, süre ve asteroidin çapı pozitif olmalı.';
    return p.gk >= 1.2 ? '' : 'Araç yüzeyin üstünde durmalı: uzaklık en az 1,2 yarıçap.';
  },
};
function zamanHatasi(p, ca, scanEt0) {
  if (!Number.isFinite(p.etApply)) return 'İtki tarihini seç.';
  if (p.etApply < scanEt0) return `İtki tarihi tarama başlangıcından (${dateLong(scanEt0)}) önce olamaz.`;
  return p.etApply < ca.et - 3600 ? '' : 'İtki, yakın geçişten önce olmalı.';
}

export class DeflectRun {
  setMsg(t, err = false) { const el = $('#dfStatus'); el.textContent = t; el.classList.toggle('err', !!err); }
  // geçerliyse '', değilse kullanıcıya söylenecek ilk hata
  validate(p, ca) {
    if (!(p.M > 0)) return 'Gelişmiş bölümünde hedefin çapını ve yoğunluğunu gir.';
    const hata = zamanHatasi(p, ca, this.scanEt0) || YONTEM_HATASI[p.method](p);
    if (hata) return hata;
    if (p.dir === 'vec' && !p.dirVec) return 'Önleme yönü yok: önce fırlatma penceresini hesapla ya da başka bir yön seç.';
    if (p.method !== 'kinetic' && p.etApply + p.days * GUN >= ca.et - 3600) return 'İtki süresi yakın geçişe kadar bitmeli: süreyi kısalt ya da daha erken başlat.';
    return '';
  }
  compute() {
    const ca = this.cas[this.caSel]; if (!this.target || !ca) { this.setStep(2); return; }
    const q = this.readParams(), bad = this.mass() > 0 ? this.validate(q, ca) : 'Hedefin çapı ve yoğunluğu gerekli: JPL bu cismin çapını vermiyorsa bir değer gir.';
    if (bad) { this.setMsg(bad, true); this.setStep(3); this.emit('error', bad); return; }
    const p = { ca: this.caSel, ...q, D: parseFloat($('#dfD').value), rho: parseFloat($('#dfRho').value), elleKutle: this.massEdited };
    const link = this.linkState(), girdi = this.girdiNo;                    // sonuç bu ayarlarındır: beklerken alanlar değişirse "eski" sayılır
    this.isci.iptal(); this.setMsg(''); this.hide3d();
    this.hesapBekle();
    this.isci.iste('deflect', { p }, {
      ilerleme: (m) => { $('#dfRunning').textContent = m; this.emit('progress', m); },
      bitti: (d) => {
        this.result = d.r; this.lastP = p; this.stale = this.girdiNo !== girdi;
        this.renderResult(); this.refresh(); this.remember(link); this.emit('deflect', d.r);
      },
      hata: (m) => { this.oncekiSonuc(); this.setMsg('Hata: ' + m, true); this.setStep(3); this.refresh(); this.emit('error', m); },
      iptal: () => this.oncekiSonuc(),
    });
    if (this.isci.kind === 'deflect') this.setStep(4);
    this.refresh();
  }
  hesapBekle() {
    $('#dfStale').hidden = true; $('#dfResult').hidden = true; $('#df3d').disabled = true;
    $('#dfRunning').hidden = false; $('#dfRunning').textContent = 'Hesaplanıyor…';
  }
  // hesap sonuçsuz bitti: varsa önceki sonuç, kendi ayarlarıyla ve "ayarlar değişti" uyarısıyla geri gelir
  oncekiSonuc() {
    $('#dfRunning').hidden = true; if (!this.result) return;
    this.stale = true; $('#dfResult').hidden = false; $('#dfStale').hidden = false; $('#df3d').disabled = false;
  }
}
