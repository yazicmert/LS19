// Yapımcı masasının (producerui.js) paylaşımı: kurguyu taşıyan bağlantı, telefonda masanın yerini tutan "bilgisayarda düzenle" penceresi, destek sorusu.
// DeskShare, ProducerDesk sınıfına karıştırılır.
import { encodeCut, isDefault } from './producer.js';
import { applyIcons } from './icons.js';
import { destekGerekli, destekSoruldu, destekAc, destekReddet, DESTEK_METIN } from './destek.js';
import { uydum, uydumArsivle, paylasimParam } from './usersat.js';
import { translateText } from './i18n.js';
import { el, ata, button } from './producerdom.js';

export class DeskShare {
  // ---------------------------------------------------------------- telefonda: masa yerine "bilgisayarda düzenle" penceresi (fragmanı izle, bağlantıyı bilgisayara gönder)
  openMobil(cut, shared = false) {
    this.begin(cut, shared);
    this.setDock(false);
    if (!this.mobil) this.buildMobil();
    this.mobSt.textContent = '';
    this.root.classList.add('mobil');
    this.root.setAttribute('aria-labelledby', 'pdMobTitle');
    this.show();
    this.mobWatch.focus();
  }
  buildMobil() {
    const m = this.mobil = ata(el('section', 'pd-mobil'), { role: 'document' }), ic = el('span', 'pd-mobic'), h = el('h2', null, 'Yapımcı masası bilgisayarda'), acts = el('div', 'pd-mobacts');
    const send = button(null, null, () => this.sendToDesktop()), watch = this.mobWatch = button('primary', null, () => this.play());
    ic.innerHTML = '<i data-icon="clapper"></i>';
    send.innerHTML = '<i data-icon="link"></i><span>Bilgisayara gönder</span>';
    watch.innerHTML = '<i data-icon="play"></i><span>Fragmanı izle</span>';
    h.id = 'pdMobTitle';
    this.mobSt = ata(el('p', 'pd-mobst'), { role: 'status' });
    acts.append(send, watch);
    m.append(
      ata(button('pd-close', '×', () => this.close()), { 'aria-label': 'Kapat' }), ic, h,
      el('p', null, 'Fragmanın kurgusu (zaman çizelgesi, kamera açıları, yazılar) geniş ekran ve fare ister. Bağlantıyı bilgisayarına gönder: masa aynı kurguyla açılır.'),
      acts, this.mobSt);
    applyIcons(m);
    this.root.append(m);
  }
  async sendToDesktop() {
    const u = new URL(location.href);
    u.searchParams.delete('seek');
    u.searchParams.delete('cine');                                                  // cine yok: bilgisayarda masa açılır (fragman hemen oynamaz)
    u.hash = isDefault(this.cut) ? '' : new URLSearchParams({ kurgu: encodeCut(this.cut) }).toString();
    const url = u.toString();
    if (navigator.share) {
      try {
        await navigator.share({ title: 'LS19 · ' + translateText('Yapımcı masası'), text: translateText('Fragman kurgum: bilgisayarda aç, Yapımcı masasında düzenle.'), url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      this.mobSt.textContent = translateText('Bağlantı kopyalandı: bilgisayarında aç.');
    } catch (e) {
      window.prompt(translateText('Bilgisayara gönder'), url);
    }
  }

  // ---------------------------------------------------------------- bağlantıyı kopyala
  // filmin adresi: ayrı pencerede (yapimci.html) LS19'un kendisi; o pencerenin bağlantı kimliği (ana) taşınmaz
  filmAdresi() {
    const u = new URL(location.href);
    if (!this.h.standalone) return u;
    u.pathname = new URL('./', u).pathname;
    u.searchParams.delete('ana');
    return u;
  }
  async share() {
    const u = this.filmAdresi(), h = new URLSearchParams();
    u.searchParams.delete('seek');
    u.searchParams.set('cine', '1');
    if (!isDefault(this.cut)) h.set('kurgu', encodeCut(this.cut));
    const uyari = await this.uyduyuEkle(h);
    u.hash = h.toString();
    const link = u.toString();
    try {
      await navigator.clipboard.writeText(link);
      this.say(uyari || (h.has('uydu') ? 'Bağlantı kopyalandı: açan kişi fragmanı senin kurgun ve uydunla izler.' : 'Bağlantı kopyalandı: açan kişi fragmanı senin kurgunla izler.'));
    } catch (e) {
      window.prompt(translateText('Bağlantıyı kopyala'), link);
      if (uyari) this.say(uyari);
    }
    this.askSupport();
  }
  // kendi uydun fragmandaysa önce arşive yüklenir (kullanım şartı bunu kapsar); bağlantı arşivdeki model adresini taşır. Arşiv kapalıysa bağlantı uydusuz → uyarı metni
  async uyduyuEkle(h) {
    if (!uydum() || !this.cut.ch.uydu.on) return null;
    this.say('Uydun paylaşım için LS19 arşivine yükleniyor…');
    try {
      const a = await uydumArsivle(encodeCut(this.cut));
      if (a) h.set('uydu', paylasimParam(uydum(), a));
      return null;
    } catch (e) {
      return 'LS19 arşivi şu an kapalı: bağlantıyı açan kişi fragmanı uydun olmadan izler.';
    }
  }
  // özel kurgu paylaşıldı: bantta bir kez, engellemeden destek sorulur (destek.js)
  askSupport() {
    if (!destekGerekli(this.cut)) return;
    destekSoruldu();
    const ismarla = () => {
      destekAc();
      this.setBanner('');
      this.say('Teşekkürler! Destek sayfası yeni sekmede açıldı.');
    };
    const gec = () => {
      destekReddet();
      this.setBanner('');
    };
    this.setBanner(DESTEK_METIN, [['Kahve ısmarla', ismarla], ['Şimdi değil', gec]], 'destek');
  }
}
